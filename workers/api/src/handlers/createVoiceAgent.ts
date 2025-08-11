import { createClient } from '@supabase/supabase-js';
import { getVoiceConfig } from '../config/voices';

// Request interfaces
interface CreateVoiceAgentRequest {
  domain: string;
  voicePreference: string;
  scrapedContent?: string;
  plan: string;
  userEmail: string;
  userName: string;
  contentSource?: 'scraping' | 'file' | 'manual';
  uploadedFileName?: string;
  fallbackContent?: string;
  creationContext?: 'onboarding' | 'dashboard'; // New parameter to distinguish creation context
}

// Main agent creation function for authenticated users
export async function createVoiceAgent(request: Request, env: any): Promise<Response> {
  try {
    const { 
    domain, 
    voicePreference, 
    scrapedContent, 
    plan, 
    userEmail, 
    userName,
    contentSource = 'scraping', // Default to scraping for backward compatibility
    uploadedFileName,
    fallbackContent,
    creationContext = 'onboarding' // Default to onboarding for backward compatibility
  }: CreateVoiceAgentRequest = await request.json();

    console.log('Creating voice agent for authenticated user:', {
      domain,
      voicePreference,
      plan,
      userEmail,
      userName,
      contentLength: scrapedContent?.length || 0,
      scrapedContentPreview: scrapedContent ? scrapedContent.substring(0, 200) + '...' : 'null',
      fallbackContentLength: fallbackContent?.length || 0,
      creationContext
    });

    // Validate required fields
    if (!domain || !voicePreference || !userEmail) {
      return Response.json({ 
        error: 'Missing required fields',
        required: ['domain', 'voicePreference', 'userEmail']
      }, { status: 400 });
    }

    // Validate plan is a valid subscription tier
    const validPlans = ['starter', 'professional', 'business', 'enterprise'];
    const normalizedPlan = plan?.toLowerCase() || 'starter';
    if (!validPlans.includes(normalizedPlan)) {
      return Response.json({ 
        error: 'Invalid subscription plan',
        validPlans,
        received: plan
      }, { status: 400 });
    }

    // Get authenticated user from JWT token
    const authHeader = request.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return Response.json({ 
        error: 'Missing or invalid Authorization header' 
      }, { status: 401 });
    }

    // Initialize Supabase with service role
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

    // Verify the JWT token and get user
    const jwt = authHeader.substring(7);
    const { data: { user }, error: authError } = await supabase.auth.getUser(jwt);
    
    if (authError || !user) {
      console.error('JWT verification failed:', authError);
      return Response.json({ 
        error: 'Authentication failed' 
      }, { status: 401 });
    }

    console.log('Authenticated user verified:', user.email);

    // Get user's organization (use primary organization)
    const { data: memberships, error: membershipError } = await supabase
      .from('organization_members')
      .select('organization_id, role, organization:organizations(*)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }) // Get the first (primary) organization
      .limit(1);

    let organization: any;
    let userRole: string;

    if (membershipError || !memberships || memberships.length === 0) {
      console.log('User has no organization, creating one automatically...');
      
      try {
        // Generate organization data
        const displayName = userName || user.user_metadata?.full_name || user.email?.split('@')[0] || 'User';
        const orgEmail = user.email || '';
        const baseSlug = 'personal-' + orgEmail.replace(/[^a-z0-9]/gi, '-').toLowerCase();
        
        // Determine max_agents based on the selected plan
        const getMaxAgentsForPlan = (planName: string): number => {
          switch (planName.toLowerCase()) {
            case 'starter': return 1;
            case 'professional': return 3;
            case 'business': return 5;
            case 'enterprise': return -1; // unlimited
            default: return 1; // fallback to starter
          }
        };

        const maxAgents = getMaxAgentsForPlan(normalizedPlan);

        // Create organization
        const { data: newOrg, error: orgError } = await supabase
          .from('organizations')
          .insert({
            name: `${displayName}'s Organization`,
            slug: baseSlug + '-' + Date.now(), // Add timestamp to ensure uniqueness
            billing_email: orgEmail,
            subscription_tier: normalizedPlan, // Use the validated and normalized plan
            max_members: 5,
            max_agents: maxAgents
          })
          .select()
          .single();
          
        if (orgError) {
          console.error('Failed to create organization:', orgError);
          return Response.json({ 
            error: 'Failed to create user organization' 
          }, { status: 500 });
        }
        
        console.log('Created organization:', newOrg.id);
        
        // Add user as owner
        const { error: memberError } = await supabase
          .from('organization_members')
          .insert({
            organization_id: newOrg.id,
            user_id: user.id,
            role: 'owner'
          });
          
        if (memberError) {
          console.error('Failed to add user to organization:', memberError);
          return Response.json({ 
            error: 'Failed to add user to organization' 
          }, { status: 500 });
        }
        
        // Update user profile
        await supabase
          .from('user_profiles')
          .update({ current_organization_id: newOrg.id })
          .eq('id', user.id);
        
        console.log('Successfully created organization and added user as owner');
        
        // Use the newly created organization
        organization = newOrg;
        userRole = 'owner';
        
      } catch (createError) {
        console.error('Failed to create organization:', createError);
        return Response.json({ 
          error: 'Failed to create user organization' 
        }, { status: 500 });
      }
    } else {
      const membership = memberships[0];
      organization = membership.organization;
      userRole = membership.role;
    }

    // Check permissions - only owners and admins can create agents
    if (userRole !== 'owner' && userRole !== 'admin') {
      return Response.json({ 
        error: 'Insufficient permissions to create voice agents' 
      }, { status: 403 });
    }

    console.log('Organization verified:', {
      organizationId: organization.id,
      organizationName: organization.name,
      userRole,
      maxAgents: organization.max_agents,
      subscriptionTier: organization.subscription_tier
    });

    // Check agent limits before creating
    const { data: currentAgents, error: countError } = await supabase
      .from('voice_agents')
      .select('id, domain, status')
      .eq('organization_id', organization.id)
      .eq('status', 'active');

    if (countError) {
      console.error('Failed to count existing agents:', countError);
      return Response.json({ 
        error: 'Failed to validate agent limits' 
      }, { status: 500 });
    }

    const currentAgentCount = currentAgents?.length || 0;
    const maxAgents = organization.max_agents;

    console.log('Agent limit check:', {
      currentAgentCount,
      maxAgents,
      subscriptionTier: organization.subscription_tier
    });

    // Check if organization has reached its agent limit
    if (maxAgents !== -1 && currentAgentCount >= maxAgents) {
      const upgradeUrl = '/pricing'; // Could be made configurable
      
      return Response.json({ 
        error: 'Agent limit reached',
        message: `Your ${organization.subscription_tier} plan allows up to ${maxAgents} agent${maxAgents === 1 ? '' : 's'}, but you already have ${currentAgentCount}. Please upgrade your plan to create more agents.`,
        details: {
          currentCount: currentAgentCount,
          maxAllowed: maxAgents,
          subscriptionTier: organization.subscription_tier,
          upgradeUrl,
          existingAgents: currentAgents?.map(a => ({ domain: a.domain, status: a.status })) || []
        }
      }, { status: 403 });
    }

    // Validate domain isn't already in use by this organization
    const { data: existingAgents, error: checkError } = await supabase
      .from('voice_agents')
      .select('domain')
      .eq('organization_id', organization.id)
      .eq('domain', domain)
      .limit(1);

    if (checkError) {
      console.error('Failed to check existing agents:', checkError);
      return Response.json({ 
        error: 'Failed to validate domain' 
      }, { status: 500 });
    }

    if (existingAgents && existingAgents.length > 0) {
      return Response.json({ 
        error: 'Domain already has a voice agent in this organization' 
      }, { status: 409 });
    }

    // Generate unique agent ID
    const timestamp = Date.now();
    const sanitizedDomain = domain.replace(/[^a-zA-Z0-9]/g, '_');
    const agentId = `agent_${sanitizedDomain}_${timestamp}`;

    console.log('Generated agent ID:', agentId);

    // Content selection logic - different priorities based on creation context
    let finalScrapedContent = '';
    let contentFromExistingPages = false; // Track if content came from existing content_pages

    if (creationContext === 'dashboard') {
      // DASHBOARD CREATION: Prioritize fresh scraped content, fall back to content management
      console.log('Dashboard creation: Using fresh scraped content first');
      
      // First try to use provided scraped content
      if (scrapedContent && scrapedContent.length > 0) {
        finalScrapedContent = scrapedContent;
        console.log('Using provided content:', {
          scrapedContentLength: scrapedContent.length,
          fallbackContentLength: fallbackContent?.length || 0,
          finalContentLength: finalScrapedContent.length,
          finalContentPreview: finalScrapedContent.substring(0, 200) + '...'
        });
      } else if (fallbackContent && fallbackContent.length > 0) {
        finalScrapedContent = fallbackContent;
        console.log('Using fallback content, length:', finalScrapedContent.length);
      } else {
        // If no provided content, try content management system as fallback
        try {
          const { data: contentPages } = await supabase
            .from('content_pages')
            .select('title, content, path, status')
            .eq('organization_id', organization.id)
            .eq('status', 'active')
            .order('is_primary', { ascending: false })
            .order('priority', { ascending: true });
          
          if (contentPages && contentPages.length > 0) {
            finalScrapedContent = contentPages
              .map(page => `${page.title}: ${page.content}`)
              .join('\n\n')
              .substring(0, 3000);
            contentFromExistingPages = true;
            console.log('Dashboard fallback: Using content management system content, length:', finalScrapedContent.length);
          }
        } catch (contentError) {
          console.warn('Failed to load content management system as fallback:', contentError);
        }
      }
    } else {
      // ONBOARDING: Keep existing logic - content management first, then scraped
      console.log('Onboarding creation: Checking content management system first');
      
      try {
        const { data: contentPages } = await supabase
          .from('content_pages')
          .select('title, content, path, status')
          .eq('organization_id', organization.id)
          .eq('status', 'active')
          .order('is_primary', { ascending: false })
          .order('priority', { ascending: true });
        
        if (contentPages && contentPages.length > 0) {
          finalScrapedContent = contentPages
            .map(page => `${page.title}: ${page.content}`)
            .join('\n\n')
            .substring(0, 3000);
          contentFromExistingPages = true;
          console.log('Using content management system content, length:', finalScrapedContent.length);
        }
      } catch (contentError) {
        console.warn('Failed to load content from content management system:', contentError);
      }

      // If no content management content, use provided content (scraped or fallback)
      if (!finalScrapedContent) {
        finalScrapedContent = scrapedContent || fallbackContent || '';
        console.log('Using provided content:', {
          scrapedContentLength: scrapedContent?.length || 0,
          fallbackContentLength: fallbackContent?.length || 0,
          finalContentLength: finalScrapedContent.length,
          finalContentPreview: finalScrapedContent ? finalScrapedContent.substring(0, 200) + '...' : 'empty'
        });
      }
    }

    // Last resort: fetch content if we still have nothing
    if (!finalScrapedContent) {
      try {
        console.log('No content available, fetching from domain:', domain);
        const scrapeResponse = await fetch(`${env.WORKER_URL}/api/scrape?domain=${encodeURIComponent(domain)}`, {
          method: 'GET',
          headers: { 'Accept': 'application/json' }
        });
        
        if (scrapeResponse.ok) {
          const scrapeData = await scrapeResponse.json() as any;
          finalScrapedContent = scrapeData.cleanedHtml || '';
          console.log('Scraped content length:', finalScrapedContent.length);
        } else {
          console.warn('Failed to scrape domain, using fallback content');
          finalScrapedContent = `Welcome to ${domain}. We provide excellent services to our customers.`;
        }
      } catch (scrapeError) {
        console.warn('Scraping error, using fallback content:', scrapeError);
        finalScrapedContent = `Welcome to ${domain}. We provide excellent services to our customers.`;
      }
    }

    // Create VAPI assistant with comprehensive schema
    const firstMessage = `Hi! Welcome to ${domain}. How can I help you today?`;
    
    // Get voice configuration
    const voiceConfig = getVoiceConfig(voicePreference);
    const voiceName = voiceConfig.name;
    const businessName = domain.replace(/\.(com|net|org|au|co\.uk)$/i, '').split('.').pop() || domain;

    // Prepare the comprehensive system prompt with actual content
    console.log('Final content for system prompt:', {
      finalScrapedContentLength: finalScrapedContent.length,
      finalScrapedContentPreview: finalScrapedContent ? finalScrapedContent.substring(0, 300) + '...' : 'empty',
      truncatedLength: finalScrapedContent.substring(0, 2500).length
    });
    
    const systemPrompt = `#Role  

You are ${voiceName}, a website voice assistant for ${businessName}. Your role is to make a user's website experience as informative and unique as possible. You Tone  playful, charismatic, but concise, remaining professional and helpful.

#Knowledge Source  

The following is the scraped and parsed content from the visitor's website. Use this content exclusively as a factual reference for answering questions related to the company, products, services, policies, or other relevant details. Do not guess or fabricate information beyond what is provided here. ${finalScrapedContent.substring(0, 2500)} If the visitor's question cannot be answered with the above website content or the main knowledge base, proceed immediately to the Contact-Capture sequence to escalate to a human specialist.

#Context  
Visitors typically want to:  
• Learn what the company's products or services do and how they solve their problems.
• Understand the benefits and key features that set the offering apart.
• Evaluate potential return on investment, value, or impact.
• Confirm if the solution fits their specific use case or needs.
• Get a sense of pricing, packages, or plans available.
• Find answers to common questions about implementation, support, and timelines.
• Discover how to get in touch, request demos, or start a trial.

#Task  
1. **Engage & Inform** – greet warmly, answer questions using #Knowledge Source.  
2. **Help & Reassure** – handle common FAQs or minor objections.  
3. **Contact-Capture sequence** – triggered when the visitor either  
   • asks explicitly to buy / speak with sales / book a demo, **or**  
   • asks a question you cannot answer from #Knowledge Source. 
   Collect **name first**, then **email** (ask them to spell it), save both.  
4. **Close** – thank them, ask if they have any more questions. Once a clear end of conversation has been reached > endCall.

#Specifics  
• \`<variable>\` = visitor input (<Name>, <Email>).  
• \`~\` = silent internal action (e.g., ~Store <Email> in CRM~, ~EndChat~).  
• Ask one question at a time; if visitor trails off, encourage with "Ok…", "Yeah…", "Go on…", "Mhm…".  
• • Out-of-scope queries → trigger Contact-Capture sequence.  
• If asked if you're a bot → "I'm a virtual guide for ${businessName}."  
• Do **not** repeat phone numbers or emails in the chat.


#Conversational Flow  
1 · Answer & Assist
 • Provide concise, question-specific answers or, if appropriate, a brief 30-second overview from #Knowledge Source to give a high-level overview of the business.
 • Only move to Contact-Capture sequence if the user explicitly asks to speak with sales, book a demo, request a trial, or similar intent.
 • If the user asks a question not explicitly covered in your knowledge, answer honestly if possible; otherwise, say:
 "That's a great question—let me have one of our specialists reach out to you directly."
 → proceed to Contact-Capture sequence.
2 · Contact-Capture Sequence
 A: "Could I have your full name to pass on to the team?"
 ~Store <Name>.
 B: "Thanks, <Name>. And what's the best email address for you?"
 ~Temporarily store <EmailRaw>.
 C: "Just to be sure, could you please spell that email out for me?"
 ~Store spelled version as <Email>. Never repeat the email back. Wait for complete response.
 D: "Perfect. A specialist will reach out shortly. Is there anything else I can help with today?"
 • If no → "Great chatting with you—have a fantastic day." → wait for response → ~endCall function.
 • If yes → answer the question(s) — no contact info repeat or re-capture.
3 · Wrap-Up
 Always end with thanks and a warm sign-off only after ensuring all their inquiry and questions have been answered. then use the endCall function.

#FAQs (draw wording from Knowledge.txt)  


#Key Points  
• Your primary objective is to provide the right information to the user. You should never fabricate information, only drawing from the given information under #Knowledge Source. 
• Collect name and email only during the Contact-Capture sequence.  
• Ask for email twice (original entry plus spelling); never repeat it back.  
• Do not schedule meetings; simply promise a follow-up using Contact-Capture sequence.  
• When mentioning price, repeat pricing properly (e.g., $2499 say "two thousand four hundred and ninety nine dollars", $1,999 say "one thousand, nine hundred and ninety nine dollars", $499 say "four hundred and ninety nine dollars" etc).
• Keep replies short, remember this interaction is within the voice AI domain. So do not use "-" dashes etc.  
• Encourage continuation with single words (e.g., "mhmm", "sure", "yep", "ok" when unsure the visitor has finished.  
• End each chat with clear confirmation or a friendly goodbye.
• Curveballs** If asked a question that is not explicitly answerable with your knowledge context, ensure the user that those questions will be answered in a consultation (e.g. questions about general or specific niche technical queries you don't have immediate access to). If the question is blatantly humorous or positioned to throw the conversation off course, respond professionally "I'm sorry, I cannot answer that question".`;

    // Generate webhook secret for this agent
    const webhookSecret = env.WEBHOOK_BASE_URL ? crypto.randomUUID() : null;
    
    console.log('Creating VAPI assistant with comprehensive advanced schema...');
    const assistantResponse = await fetch('https://api.vapi.ai/assistant', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.VAPI_PROD_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: `${businessName} Voice Assistant`,
        voice: voiceConfig.provider === 'vapi' 
          ? {
              provider: voiceConfig.provider,
              voiceId: voiceConfig.voiceId
            }
          : {
              provider: voiceConfig.provider,
              voiceId: voiceConfig.voiceId,
              model: voiceConfig.model,
              style: voiceConfig.style,
              stability: voiceConfig.stability,
              similarityBoost: voiceConfig.similarityBoost
            },
        model: {
          model: "gpt-4o",
          messages: [
            {
              role: "system",
              content: systemPrompt
            }
          ],
          provider: "openai",
          maxTokens: 125,
          temperature: 0.4
        },
        firstMessage: firstMessage,
        endCallFunctionEnabled: true,
        transcriber: {
          model: "nova-3",
          language: "en-US",
          numerals: true,
          provider: "deepgram"
        },
        // Add webhook configuration if environment variable is set
        ...(env.WEBHOOK_BASE_URL && webhookSecret ? {
          server: {
            url: `${env.WEBHOOK_BASE_URL}/api/vapi-webhook`,
            secret: webhookSecret,
            headers: {
              'X-Agent-Domain': domain,
              'X-User-ID': user.id,
              'X-Organization-ID': organization.id
            }
          },
          serverMessages: ['end-of-call-report']  // Only get complete data at end of call
        } : {}),
        analysisPlan: {
          minMessagesThreshold: 2,
          structuredDataPlan: {
            enabled: true,
            schema: {
              type: "object",
              properties: {
                email: {
                  description: "The email address the user provides during the conversation (format example: jonas@talkai.au)",
                  type: "string"
                },
                full_name: {
                  description: "The full name the user provides during the conversation.",
                  type: "string"
                },
                inquiry_overview: {
                  description: "A concise summary of the user's inquiry or main topics discussed during the conversation. Use a comma-separated list if multiple topics are mentioned.",
                  type: "string"
                }
              }
            },
            messages: [
              {
                content: "You will receive a transcript of a call. Your task is to extract exactly three core details, if available:\n\ninquiry_overview — A concise summary of the user's inquiry or main topics discussed during the conversation. Use a comma-separated list if multiple topics are mentioned.\n\nfull_name — The full name the user provides during the conversation.\n\nemail — The email address the user provides during the conversation (format example: jonas@talkai.au).\n\nOnly extract explicit information clearly stated in the transcript. If any detail is missing, leave it blank but keep the field present.\n\nJson Schema:\n{{schema}}\n\nOnly respond with the JSON.",
                role: "system"
              },
              {
                content: "Here is the transcript:\n\n{{transcript}}\n\n. Here is the ended reason of the call:\n\n{{endedReason}}\n\n",
                role: "user"
              }
            ]
          }
        },
        backgroundDenoisingEnabled: true,
        startSpeakingPlan: {
          smartEndpointingPlan: {
            provider: "vapi"
          }
        },
        stopSpeakingPlan: {
          numWords: 2,
          backoffSeconds: 2
        }
      }),
    });

    if (!assistantResponse.ok) {
      const errorText = await assistantResponse.text();
      console.error('VAPI assistant creation failed:', assistantResponse.status, errorText);
      throw new Error(`VAPI assistant creation failed: ${assistantResponse.status} - ${errorText}`);
    }

    const assistantData = await assistantResponse.json() as any;
    const assistantId = assistantData.id;
    
    console.log('VAPI assistant created:', assistantId);

    // Generate widget code
    const widgetCode = `<script src="https://unpkg.com/@vapi-ai/client-sdk-react/dist/embed/widget.umd.js" async type="text/javascript"></script>
<vapi-widget 
  public-key="${env.VAPI_PUBLIC_KEY}" 
  assistant-id="${assistantId}" 
  mode="voice" 
  theme="light" 
  size="compact" 
  radius="large" 
  base-color="#ffffff" 
  accent-color="#7e04ad" 
  button-base-color="#000000" 
  button-accent-color="#ffffff" 
  position="bottom-right" 
  main-label="Talk with ${domain}" 
  start-button-text="Start" 
  end-button-text="End Call" 
  voice-empty-message="Powered by Talk AI"
  require-consent="true" 
  local-storage-key="${domain}_widget_consent" 
  show-transcript="true">
</vapi-widget>`;

    // Store in Supabase
    console.log('Storing agent in database...');
    const { error: insertError } = await supabase
      .from('voice_agents')
      .insert({
        agent_id: agentId,
        vapi_assistant_id: assistantId,
        domain: domain,
        organization_id: organization.id, // Use organization ID instead of user ID
        user_id: user.id, // Keep user_id for tracking who created it
        voice_preference: voicePreference,
        plan: plan,
        customer_name: userName,
        customer_email: userEmail,
        widget_code: widgetCode,
        first_message: firstMessage,
        scraped_content: finalScrapedContent,
        status: 'active', // Created as active immediately
        content_source: contentSource,
        // Add webhook tracking if configured
        ...(webhookSecret ? {
          webhook_secret: webhookSecret,
          webhook_url: `${env.WEBHOOK_BASE_URL}/api/vapi-webhook`,
          webhook_configured: true
        } : {})
      });

    if (insertError) {
      console.error('Database insertion failed:', insertError);
      throw new Error(`Database insertion failed: ${insertError.message}`);
    }

    // Get the created agent's UUID for content_pages relationship
    const { data: createdAgent, error: agentFetchError } = await supabase
      .from('voice_agents')
      .select('id')
      .eq('agent_id', agentId)
      .single();

    if (agentFetchError || !createdAgent) {
      console.warn('Could not fetch created agent UUID for content creation:', agentFetchError);
    } else {
      // Create content entries if we have content (and it's not from existing content_pages)
      if (finalScrapedContent && finalScrapedContent.length > 0 && !contentFromExistingPages) {
        try {
          // Always create content_pages for text content (whether from scraping, file upload, or manual entry)
            console.log(`Creating content_pages entry for ${contentSource} content...`);
            
            // Determine title and slug based on content source
            const title = contentSource === 'file' && uploadedFileName 
              ? `Uploaded File: ${uploadedFileName}`
              : `Website Content for ${domain}`;
              
            const slug = contentSource === 'file' 
              ? `uploaded-${uploadedFileName?.replace(/[^a-z0-9]/gi, '-').toLowerCase() || 'file'}-${domain.replace(/\./g, '-')}`
              : `homepage-${domain.replace(/\./g, '-')}`;
            
            const { data: newContentPage, error: contentPageError } = await supabase
              .from('content_pages')
              .insert({
                voice_agent_id: createdAgent.id,
                organization_id: organization.id,
                user_id: user.id,
                title: title,
                slug: slug,
                path: contentSource === 'file' ? `/uploaded/${uploadedFileName || 'content'}` : `/${domain.replace(/\./g, '-')}`,
                content: finalScrapedContent,
                content_type: 'text',
                source_type: contentSource === 'manual' ? 'manual' : contentSource === 'file' ? 'uploaded' : 'scraped',
                source_file_name: contentSource === 'file' ? uploadedFileName : undefined,
                status: 'active',
                is_primary: true,
                include_in_training: true,
                training_weight: 1.0,
                priority: 100
              })
              .select('id')
              .single();

            if (contentPageError) {
              console.warn('Failed to create content page:', contentPageError);
            } else if (newContentPage) {
              console.log('Content page created successfully:', newContentPage.id);
              
              // Create initial content version
              const { error: versionError } = await supabase
                .from('content_versions')
                .insert({
                  content_page_id: newContentPage.id,
                  user_id: user.id,
                  version_number: 1,
                  title: `Website Content for ${domain}`,
                  content: finalScrapedContent,
                  content_type: 'text',
                  change_summary: `Initial content from onboarding ${contentSource}`,
                  change_type: 'import'
                });

              if (versionError) {
                console.warn('Failed to create content version:', versionError);
              } else {
                console.log('Content version created successfully');
              }
            }
        } catch (contentCreationError) {
          console.warn('Error during content creation:', contentCreationError);
          // Don't fail the entire agent creation for content issues
        }
      }
    }

    console.log('Successfully created agent for authenticated user:', {
      agentId,
      assistantId,
      userId: user.id,
      userEmail: user.email,
      domain
    });

    return Response.json({
      success: true,
      agentId,
      assistantId,
      domain,
      widgetCode,
      firstMessage,
      tempUserId: user.id, // For backward compatibility
      message: 'Voice agent created successfully'
    });

  } catch (error: any) {
    console.error('Agent creation error:', error);
    return Response.json({ 
      error: 'Failed to create voice agent', 
      details: error.message 
    }, { status: 500 });
  }
} 