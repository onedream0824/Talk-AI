import { createClient } from '@supabase/supabase-js';

interface CreateVoiceAgentRequest {
  domain: string;
  voicePreference: string;
  scrapedContent: string;
  plan: string;
  userEmail: string;
  userName: string;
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
      
      // Continue without database storage for demo purposes
      console.log('Agent created successfully but database storage failed - continuing...');
      
      return new Response(JSON.stringify({
        success: true,
        agentId,
        assistantId: assistant.id,
        widgetCode,
        firstMessage,
        domain,
        voice: voicePreference,
        tempUserId: crypto.randomUUID(),
        userEmail,
        userName,
        warning: 'Database storage failed but agent creation succeeded'
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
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