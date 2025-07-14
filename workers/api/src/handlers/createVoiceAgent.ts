import { createClient } from '@supabase/supabase-js';

interface CreateVoiceAgentRequest {
  domain: string;
  voicePreference: string;
  scrapedContent: string;
  plan: string;
  userEmail: string;
  userName: string;
}

// NEW: Session-based agent creation for authenticated users
interface CreateAgentForAuthUserRequest {
  onboardingSessionId: string;
  domain: string;
  voicePreference: string;
  plan: string;
  paymentEmail?: string;
  paymentName?: string;
  stripeSessionId?: string;
}

interface VapiAssistant {
  name: string;
  firstMessage: string;
  model: {
    provider: string;
    model: string;
    messages: Array<{
      role: string;
      content: string;
    }>;
  };
  voice: {
    provider: string;
    voiceId: string;
  };
}

export async function createVoiceAgent(request: Request, env: any): Promise<Response> {
  try {
    const { domain, voicePreference, scrapedContent, plan, userEmail, userName }: CreateVoiceAgentRequest = await request.json();

    // Validate required fields
    if (!domain || !voicePreference || !userEmail) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Store agent in database using direct table insertion
    try {
      const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
      
      // Generate a proper UUID for the user (or use existing user)
      const { data: existingUser } = await supabase
        .from('user_profiles')
        .select('id')
        .eq('email', userEmail)
        .single();
      
      let tempUserId: string;
      
      if (existingUser) {
        tempUserId = existingUser.id;
      } else {
        // Create a new user profile with auto-generated UUID
        const { data: newUser, error: profileError } = await supabase
          .from('user_profiles')
          .insert({
            email: userEmail,
            full_name: userName
          })
          .select('id')
          .single();
        
        if (profileError) {
          console.warn('User profile creation failed:', profileError);
          throw new Error(`User profile creation failed: ${profileError.message}`);
        }
        
        tempUserId = newUser.id;
      }

      // Check if agent already exists for this user/domain combination
      const { data: existingAgent } = await supabase
        .from('voice_agents')
        .select('*')
        .eq('user_id', tempUserId)
        .eq('domain', domain)
        .single();

      if (existingAgent) {
        console.log('Agent already exists for user/domain:', {
          agentId: existingAgent.agent_id,
          tempUserId,
          assistantId: existingAgent.vapi_assistant_id,
          domain
        });

        // Return existing agent data
        return new Response(JSON.stringify({
          success: true,
          agentId: existingAgent.agent_id,
          assistantId: existingAgent.vapi_assistant_id,
          widgetCode: existingAgent.widget_code,
          firstMessage: existingAgent.first_message,
          domain: existingAgent.domain,
          voice: existingAgent.voice_preference,
          tempUserId,
          userEmail,
          userName,
          existing: true
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      // Create system prompt based on scraped content
      const systemPrompt = generateSystemPrompt(domain, scrapedContent);
      
      // Generate first message based on domain
      const firstMessage = generateFirstMessage(domain);
      
      // Map voice preference to VAPI voice ID
      const voiceId = mapVoicePreference(voicePreference);

      // Create VAPI assistant
      const assistant = await createVapiAssistant({
        name: `${domain} Voice Assistant`,
        firstMessage,
        model: {
          provider: "openai",
          model: "gpt-4o-mini",
          messages: [
            { role: "system", content: systemPrompt }
          ]
        },
        voice: {
          provider: "11labs",
          voiceId
        }
      }, env.VAPI_PROD_KEY);

      // Generate unique agent ID for customer
      const agentId = `agent_${domain.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}`;

      // Generate widget code with the actual VAPI assistant ID
      const widgetCode = generateWidgetCode(assistant.id, env.VAPI_PUBLIC_KEY, domain);

      // Insert the voice agent record
      const { data: agentRecord, error: agentError } = await supabase
        .from('voice_agents')
        .insert({
          user_id: tempUserId,
          agent_id: agentId,
          vapi_assistant_id: assistant.id,
          domain: domain,
          voice_preference: voicePreference,
          first_message: firstMessage,
          plan: plan,
          status: 'active',
          widget_code: widgetCode,
          scraped_content: scrapedContent,
          customization: {
            color: '#667eea',
            position: 'bottom-right',
            theme: 'modern'
          }
        })
        .select()
        .single();

      if (agentError) {
        console.error('Voice agent insertion error:', {
          message: agentError.message,
          details: agentError.details,
          hint: agentError.hint,
          code: agentError.code
        });
        
        // If it's a duplicate key error, that means agent already exists
        if (agentError.code === '23505') {
          // Try to get the existing agent
          const { data: existingAgent } = await supabase
            .from('voice_agents')
            .select('*')
            .eq('user_id', tempUserId)
            .eq('domain', domain)
            .single();

          if (existingAgent) {
            console.log('Found existing agent after duplicate key error:', existingAgent.agent_id);
            return new Response(JSON.stringify({
              success: true,
              agentId: existingAgent.agent_id,
              assistantId: existingAgent.vapi_assistant_id,
              widgetCode: existingAgent.widget_code,
              firstMessage: existingAgent.first_message,
              domain: existingAgent.domain,
              voice: existingAgent.voice_preference,
              tempUserId,
              userEmail,
              userName,
              existing: true
            }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' }
            });
          }
        }
        
        throw new Error(`Agent insertion failed: ${agentError.message}`);
      }

      console.log('Agent and user created successfully in database:', {
        agentId,
        tempUserId,
        assistantId: assistant.id,
        agentRecordId: agentRecord?.id
      });

      // Return success response with all necessary data
      return new Response(JSON.stringify({
        success: true,
        agentId,
        assistantId: assistant.id,
        widgetCode,
        firstMessage,
        domain,
        voice: voicePreference,
        tempUserId,
        userEmail,
        userName
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });

    } catch (dbError: any) {
      console.error('Database storage error:', {
        message: dbError.message,
        details: dbError.details || dbError.stack,
        hint: dbError.hint || '',
        code: dbError.code || ''
      });
      
      // For demo purposes, we'll still return an error instead of creating orphaned VAPI assistants
      return Response.json({ 
        error: 'Database storage failed',
        details: dbError.message,
        retryable: true
      }, { status: 500 });
    }

  } catch (error) {
    console.error('Error creating voice agent:', error);
    return Response.json({ 
      error: 'Failed to create voice agent',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}

function generateSystemPrompt(domain: string, scrapedContent: string): string {
  const basePrompt = `You are a helpful voice assistant for ${domain}. You help visitors with questions about the business and services.`;
  
  if (scrapedContent && scrapedContent.length > 50) {
    return `${basePrompt}

Here's information about the business:
${scrapedContent.slice(0, 2000)}

Keep responses brief and conversational since this is voice chat. Always be helpful and direct visitors to take action when appropriate.`;
  }
  
  return `${basePrompt}

Keep responses brief and conversational since this is voice chat. Help visitors learn about the business and encourage them to get in touch or take action.`;
}

function generateFirstMessage(domain: string): string {
  const domainName = domain.replace(/^www\./, '').replace(/\.(com|org|net|io)$/, '');
  return `Hi! I'm the voice assistant for ${domainName}. How can I help you today?`;
}

function mapVoicePreference(preference: string): string {
  const voiceMap: Record<string, string> = {
    'sarah': 'pNInz6obpgDQGcFmaJgB', // 11Labs Sarah
    'james': 'TxGEqnHWrfWFTfGW9XjX', // 11Labs James  
    'emma': 'ThT5KcBeYPX3keUQqHPh', // 11Labs Emma
    'default': 'pNInz6obpgDQGcFmaJgB' // Default to Sarah
  };
  
  return voiceMap[preference] || voiceMap.default;
}

async function createVapiAssistant(config: VapiAssistant, apiKey: string): Promise<{ id: string }> {
  const response = await fetch('https://api.vapi.ai/assistant', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(config)
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`VAPI API error: ${response.status} - ${errorText}`);
  }

  return await response.json();
}

function generateWidgetCode(assistantId: string, publicKey: string, domain: string): string {
  // Use the new official Vapi Web Widget instead of custom implementation
  const companyName = domain.replace(/^www\./, '').replace(/\.(com|org|net|io)$/, '');
  const widgetHtml = `<vapi-widget 
    mode="voice" 
    theme="light" 
    base-color="#ffffff" 
    accent-color="#cf57ff" 
    button-base-color="#ffffff" 
    button-accent-color="#000000" 
    radius="large" 
    size="compact" 
    position="bottom-right" 
    main-label="Talk with ${companyName}" 
    start-button-text="Start" 
    end-button-text="End Call" 
    require-consent="true" 
    local-storage-key="talkai_widget_consent" 
    show-transcript="true" 
    public-key="${publicKey}" 
    assistant-id="${assistantId}">
  </vapi-widget>
  <script src="https://unpkg.com/@vapi-ai/client-sdk-react/dist/embed/widget.umd.js" async type="text/javascript"></script>`;
  return widgetHtml;
}

// NEW: Production-ready agent creation for authenticated users
export async function createAgentForAuthUser(request: Request, env: any): Promise<Response> {
  try {
    const { 
      onboardingSessionId, 
      domain, 
      voicePreference, 
      plan, 
      paymentEmail, 
      paymentName, 
      stripeSessionId 
    }: CreateAgentForAuthUserRequest = await request.json();

    // Validate required fields
    if (!onboardingSessionId || !domain || !voicePreference) {
      return Response.json({ 
        error: 'Missing required fields',
        required: ['onboardingSessionId', 'domain', 'voicePreference']
      }, { status: 400 });
    }

    // Get authenticated user from JWT token
    const authHeader = request.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return Response.json({ 
        error: 'Missing or invalid Authorization header' 
      }, { status: 401 });
    }

    // Initialize Supabase with service role for auth verification
    const supabase = createClient(
      env.SUPABASE_URL,
      env.SUPABASE_SERVICE_KEY
    );

    // Verify the JWT token and get user
    const jwt = authHeader.substring(7);
    const { data: { user }, error: authError } = await supabase.auth.getUser(jwt);
    
    if (authError || !user) {
      console.error('Auth verification failed:', authError);
      return Response.json({ 
        error: 'Invalid or expired authentication token' 
      }, { status: 401 });
    }

    console.log('Creating agent for authenticated user:', user.email);

    // Check for existing agent directly
    const { data: existingAgent } = await supabase
      .from('voice_agents')
      .select('agent_id, vapi_assistant_id, widget_code, first_message')
      .eq('user_id', user.id)
      .eq('domain', domain)
      .single();

    if (existingAgent) {
      console.log('Agent already exists for this domain:', existingAgent.agent_id);
      
      return Response.json({ 
        success: false,
        error: 'Agent already exists for this domain',
        agentId: existingAgent.agent_id,
        assistantId: existingAgent.vapi_assistant_id,
        widgetCode: existingAgent.widget_code,
        firstMessage: existingAgent.first_message,
        existing: true
      }, { status: 409 });
    }

    // Generate unique agent ID
    const timestamp = Date.now();
    const sanitizedDomain = domain.replace(/[^a-zA-Z0-9]/g, '_');
    const agentId = `agent_${sanitizedDomain}_${timestamp}`;

    // For production, scrape the domain content
    let scrapedContent = '';
    try {
      const scrapeResponse = await fetch(`${env.WORKER_URL}/api/scrape?url=${encodeURIComponent(`https://${domain}`)}`);
      if (scrapeResponse.ok) {
        const scrapeData = await scrapeResponse.json();
        scrapedContent = scrapeData.content || '';
      }
    } catch (scrapeError) {
      console.warn('Could not scrape domain content:', scrapeError);
      scrapedContent = `Website content for ${domain} - a business that provides services to customers.`;
    }

    // Create VAPI assistant
    const assistantResponse = await fetch('https://api.vapi.ai/assistant', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.VAPI_PROD_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: `${domain} Voice Assistant`,
        model: {
          provider: 'openai',
          model: 'gpt-4o-mini',
          temperature: 0.7,
          maxTokens: 250,
          messages: [{
            role: 'system',
            content: `You are a helpful customer service assistant for ${domain}. Use this information about the business: ${scrapedContent.substring(0, 1000)}. Keep responses concise and helpful.`
          }]
        },
        voice: voicePreference === 'male' ? {
          provider: '11labs',
          voiceId: '21m00Tcm4TlvDq8ikWAM', // Male voice
        } : {
          provider: '11labs', 
          voiceId: 'EXAVITQu4vr4xnSDxMaL', // Female voice
        },
        firstMessage: `Hi! Welcome to ${domain}. How can I help you today?`,
        transcriber: {
          provider: 'deepgram',
          model: 'nova-2',
          language: 'en-US',
        },
      }),
    });

    if (!assistantResponse.ok) {
      const error = `VAPI assistant creation failed: ${assistantResponse.status}`;
      console.error('VAPI Error:', error);
      throw new Error(error);
    }

    const assistantData = await assistantResponse.json();
    const assistantId = assistantData.id;

    // Generate widget code
    const widgetCode = `<!-- TalkAI Widget -->\n<script src=\"https://cdn.talkai.au/widget.js\" data-agent-id=\"${agentId}\" async></script>`;
    const firstMessage = `Hi! Welcome to ${domain}. How can I help you today?`;

    // Store in Supabase directly - linked to authenticated user
    const { error: insertError } = await supabase
      .from('voice_agents')
      .insert({
        agent_id: agentId,
        vapi_assistant_id: assistantId,
        domain: domain,
        user_id: user.id, // Authenticated user ID
        voice_preference: voicePreference,
        plan: plan,
        customer_name: paymentName,
        customer_email: paymentEmail,
        widget_code: widgetCode,
        first_message: firstMessage,
        scraped_content: scrapedContent,
        stripe_session_id: stripeSessionId,
        status: 'active',
        content_source: 'scraping'
      });

    if (insertError) {
      console.error('Database insertion failed:', insertError);
      throw new Error(`Database insertion failed: ${insertError.message}`);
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
      message: 'Voice agent created successfully for authenticated user'
    });

  } catch (error: any) {
    console.error('Agent creation error for authenticated user:', error);
    return Response.json({ 
      error: 'Failed to create voice agent for authenticated user', 
      details: error.message 
    }, { status: 500 });
  }
} 