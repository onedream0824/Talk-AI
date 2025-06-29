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
    systemPrompt: string;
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
        systemPrompt
      },
      voice: {
        provider: "11labs",
        voiceId
      }
    }, env.VAPI_PROD_KEY);

    // Generate unique agent ID for customer
    const agentId = `agent_${domain.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}`;

    // Generate widget code
    const widgetCode = generateWidgetCode(agentId);

    // Store agent configuration in database
    await storeAgentConfiguration({
      agentId,
      vapiAssistantId: assistant.id,
      domain,
      userEmail,
      userName,
      plan,
      voicePreference,
      firstMessage,
      widgetCode,
      scrapedContent,
      createdAt: new Date().toISOString()
    }, env);

    return Response.json({
      success: true,
      agentId,
      assistantId: assistant.id,
      widgetCode,
      firstMessage,
      domain,
      voice: voicePreference
    });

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

async function storeAgentConfiguration(config: any, env: any): Promise<void> {
  try {
    // Create Supabase client with service key for server-side operations
    const { createClient } = await import('@supabase/supabase-js');
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

    // First, find or create user by email
    const { data: authUser, error: authError } = await supabase.auth.admin.getUserByEmail(config.userEmail);
    
    let userId: string;
    
    if (authError || !authUser.user) {
      // User doesn't exist, create them
      const { data: newUser, error: createError } = await supabase.auth.admin.createUser({
        email: config.userEmail,
        user_metadata: {
          full_name: config.userName
        },
        email_confirm: true
      });
      
      if (createError || !newUser.user) {
        throw new Error(`Failed to create user: ${createError?.message}`);
      }
      
      userId = newUser.user.id;
    } else {
      userId = authUser.user.id;
    }

    // Store the voice agent
    const { error: insertError } = await supabase
      .from('voice_agents')
      .insert({
        user_id: userId,
        agent_id: config.agentId,
        vapi_assistant_id: config.vapiAssistantId,
        domain: config.domain,
        voice_preference: config.voicePreference,
        first_message: config.firstMessage,
        plan: config.plan,
        widget_code: config.widgetCode,
        scraped_content: config.scrapedContent || '',
        customization: {
          color: '#667eea',
          position: 'bottom-right',
          theme: 'modern'
        }
      });

    if (insertError) {
      throw new Error(`Failed to store agent: ${insertError.message}`);
    }

    console.log('Successfully stored agent configuration for user:', config.userEmail);
  } catch (error) {
    console.error('Error storing agent configuration:', error);
    throw error;
  }
}

function generateWidgetCode(agentId: string): string {
  return `<script src="/widget.js" data-agent="${agentId}"></script>`;
} 