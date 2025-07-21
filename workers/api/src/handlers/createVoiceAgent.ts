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
      console.error('Auth verification failed:', authError);
      return Response.json({ 
        error: 'Invalid or expired authentication token' 
      }, { status: 401 });
    }

    // Ensure the userEmail matches the authenticated user
    if (user.email !== userEmail) {
      console.error('Email mismatch:', { authEmail: user.email, requestEmail: userEmail });
      return Response.json({ 
        error: 'User email mismatch with authentication token' 
      }, { status: 403 });
    }

    console.log('Creating agent for authenticated user:', user.email);

    // Check if agent already exists for this user/domain combination
    const { data: existingAgent } = await supabase
      .from('voice_agents')
      .select('agent_id, vapi_assistant_id, widget_code, first_message, status')
      .eq('user_id', user.id)
      .eq('domain', domain)
      .single();

    if (existingAgent) {
      console.log('Agent already exists for user/domain:', existingAgent.agent_id);
      return Response.json({ 
        success: true,
        agentId: existingAgent.agent_id,
        assistantId: existingAgent.vapi_assistant_id,
        domain: domain,
        widgetCode: existingAgent.widget_code,
        firstMessage: existingAgent.first_message,
        status: existingAgent.status,
        message: 'Agent already exists for this domain'
      });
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
        user_id: user.id, // Always use authenticated user ID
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