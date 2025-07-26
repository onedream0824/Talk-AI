import { createClient } from '@supabase/supabase-js';

// Request interfaces
interface CreateVoiceAgentRequest {
  domain: string;
  voicePreference: string;
  scrapedContent?: string;
  plan: string;
  userEmail: string;
  userName: string;
}

// Main agent creation function for authenticated users
export async function createVoiceAgent(request: Request, env: any): Promise<Response> {
  try {
    const { domain, voicePreference, scrapedContent, plan, userEmail, userName }: CreateVoiceAgentRequest = await request.json();

    console.log('Creating voice agent for authenticated user:', {
      domain,
      voicePreference,
      plan,
      userEmail,
      userName,
      contentLength: scrapedContent?.length || 0
    });

    // Validate required fields
    if (!domain || !voicePreference || !userEmail) {
      return Response.json({ 
        error: 'Missing required fields',
        required: ['domain', 'voicePreference', 'userEmail']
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

    if (membershipError || !memberships || memberships.length === 0) {
      console.error('Failed to get user organization:', membershipError);
      return Response.json({ 
        error: 'User not associated with any organization' 
      }, { status: 403 });
    }

    const membership = memberships[0];
    const organization = membership.organization;
    const userRole = membership.role;

    // Check permissions - only owners and admins can create agents
    if (userRole !== 'owner' && userRole !== 'admin') {
      return Response.json({ 
        error: 'Insufficient permissions to create voice agents' 
      }, { status: 403 });
    }

    console.log('Organization verified:', {
      organizationId: organization.id,
      organizationName: organization.name,
      userRole
    });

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

    // Use provided scraped content or fetch it
    let finalScrapedContent = scrapedContent || '';
    
    if (!finalScrapedContent) {
      try {
        console.log('No scraped content provided, fetching from domain:', domain);
        const scrapeResponse = await fetch(`${env.WORKER_URL}/api/scrape?url=${encodeURIComponent(`https://${domain}`)}`, {
          method: 'GET',
          headers: { 'Accept': 'application/json' }
        });
        
        if (scrapeResponse.ok) {
          const scrapeData = await scrapeResponse.json();
          finalScrapedContent = scrapeData.content || '';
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

    // Create VAPI assistant
    const firstMessage = `Hi! Welcome to ${domain}. How can I help you today?`;
    
    console.log('Creating VAPI assistant...');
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
          messages: [
            {
              role: 'system',
              content: `You are a helpful customer service assistant for ${domain}. Use this information about the business: ${finalScrapedContent.substring(0, 1000)}. Keep responses concise and helpful.`
            }
          ]
        },
        voice: voicePreference === 'male' ? {
          provider: '11labs',
          voiceId: '21m00Tcm4TlvDq8ikWAM', // Male voice
        } : {
          provider: '11labs', 
          voiceId: 'EXAVITQu4vr4xnSDxMaL', // Female voice
        },
        firstMessage: firstMessage,
        transcriber: {
          provider: 'deepgram',
          model: 'nova-2',
          language: 'en-US',
        },
      }),
    });

    if (!assistantResponse.ok) {
      const errorText = await assistantResponse.text();
      console.error('VAPI assistant creation failed:', assistantResponse.status, errorText);
      throw new Error(`VAPI assistant creation failed: ${assistantResponse.status} - ${errorText}`);
    }

    const assistantData = await assistantResponse.json();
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