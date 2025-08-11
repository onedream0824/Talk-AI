import { createClient } from '@supabase/supabase-js';
import { hashContent } from '../utils/hashUtils';

interface CreateAgentRequest {
  siteId: string;
  regenerate?: boolean;
  domain: string;
  voicePreference: string;
  scrapedContent: string;
  plan: string;
  userEmail: string;
  userName: string;
}

interface VAPIAssistantConfig {
  name: string;
  firstMessage: string;
  model: {
    provider: string;
    model: string;
    messages: Array<{ role: string; content: string }>;
    temperature: number;
    maxTokens: number;
  };
  voice: {
    provider: string;
    voiceId: string;
  };
  transcriber: {
    provider: string;
    model: string;
    language: string;
  };
  server?: {
    url: string;
    secret: string;
    headers?: Record<string, string>;
  };
}

interface VapiAssistant {
  id: string;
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

export async function createAgent(request: Request, env: any): Promise<Response> {
  try {
    // Validate request method
    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Parse request body
    const body: CreateAgentRequest = await request.json();
    const { siteId, regenerate = false, domain, voicePreference, scrapedContent, plan, userEmail, userName } = body;

    if (!siteId) {
      return new Response(JSON.stringify({ error: 'missing_site' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Skip JWT verification - working directly with user data

    // Initialize Supabase client
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

    // Look up user by email
    const { data: user } = await supabase
      .from('user_profiles')
      .select('id, current_organization_id')
      .eq('email', userEmail)
      .single();

    if (!user) {
      return new Response(JSON.stringify({ error: 'user_not_found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Load site data and verify ownership (create if doesn't exist)
    let { data: site, error: siteError } = await supabase
      .from('sites')
      .select('*')
      .eq('id', siteId)
      .eq('user_id', user.id)
      .single();

    if (siteError && siteError.code === 'PGRST116') {
      // Site doesn't exist, create it
      const { data: newSite, error: createSiteError } = await supabase
        .from('sites')
        .insert({
          id: siteId,
          user_id: user.id,
          domain: domain,
          scraped_content: scrapedContent,
          company_name: domain.replace(/^www\./, '').replace(/\.(com|org|net|io)$/, ''),
          status: 'active'
        })
        .select('*')
        .single();

      if (createSiteError) {
        return new Response(JSON.stringify({ error: 'site_creation_failed' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        });
      }
             site = newSite;
     } else if (siteError || !site) {
       return new Response(JSON.stringify({ error: 'site_not_found' }), {
         status: 404,
         headers: { 'Content-Type': 'application/json' }
       });
     }

    // Generate latest schema by calling /api/generate-agent
    const generateUrl = new URL('/api/generate-agent', request.url);
    const generateRequest = new Request(generateUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        domain: site.domain,
        content: site.scraped_content,
        companyName: site.company_name
      })
    });

    const generateResponse = await fetch(generateRequest);
    if (!generateResponse.ok) {
      return new Response(JSON.stringify({ error: 'schema_generation_failed' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const schemaData: any = await generateResponse.json();
    const newSchemaHash = await hashContent(JSON.stringify(schemaData));

    // Check for existing assistant
    const { data: existingAssistant } = await supabase
      .from('assistants')
      .select('*')
      .eq('site_id', siteId)
      .single();

    // Determine flow: CREATE or UPDATE
    let assistantId: string;
    let isCreate = false;

    if (!existingAssistant || (regenerate && !existingAssistant.assistant_id)) {
      // CREATE flow
      isCreate = true;
      
      // Generate webhook secret for this agent
      const webhookSecret = crypto.randomUUID();
      
      // Create VAPI assistant
      const vapiConfig: VAPIAssistantConfig = {
        name: `${site.company_name || site.domain} Assistant`,
        firstMessage: schemaData.firstMessage || `Hello! I'm here to help you learn more about ${site.company_name || site.domain}. How can I assist you today?`,
        model: {
          provider: 'openai',
          model: 'gpt-4',
          messages: [
            {
              role: 'system',
              content: schemaData.systemMessage || schemaData.instructions
            }
          ],
          temperature: 0.7,
          maxTokens: 1000
        },
        voice: mapVoicePreference('sarah'), // Default voice
        transcriber: {
          provider: 'deepgram',
          model: 'nova-3',
          language: 'en-US'
        }
      };
      
      // Add webhook configuration if environment variable is set
      if (env.WEBHOOK_BASE_URL) {
        vapiConfig.server = {
          url: `${env.WEBHOOK_BASE_URL}/api/vapi-webhook`,
          secret: webhookSecret,
          headers: {
            'X-Agent-Domain': site.domain,
            'X-User-ID': user.id,
            ...(user.current_organization_id && { 'X-Organization-ID': user.current_organization_id })
          }
        };
        // Only subscribe to end-of-call-report for complete data
        (vapiConfig as any).serverMessages = ['end-of-call-report'];
      }

      const vapiResponse = await fetch('https://api.vapi.ai/assistant', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${env.VAPI_PROD_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(vapiConfig)
      });

      if (!vapiResponse.ok) {
        const vapiError = await vapiResponse.text();
        console.error('VAPI creation failed:', vapiError);
        return new Response(JSON.stringify({ error: 'vapi_error' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      const vapiResult: any = await vapiResponse.json();
      assistantId = vapiResult.id;

      // Store in database
      const assistantData: any = {
        site_id: siteId,
        assistant_id: assistantId,
        schema: schemaData,
        schema_hash: newSchemaHash,
        first_message: schemaData.firstMessage,
        system_prompt: schemaData.systemMessage || schemaData.instructions,
        voice_preference: voicePreference,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      
      // Add webhook secret if configured
      if (env.WEBHOOK_BASE_URL) {
        assistantData.webhook_secret = webhookSecret;
        assistantData.webhook_url = `${env.WEBHOOK_BASE_URL}/api/vapi-webhook`;
      }
      
      const { error: insertError } = await supabase
        .from('assistants')
        .insert(assistantData);

      if (insertError) {
        console.error('Database insert error:', insertError);
        return new Response(JSON.stringify({ error: 'database_error' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        });
      }

    } else if (existingAssistant && existingAssistant.schema_hash !== newSchemaHash) {
      // UPDATE flow - schema has changed
      assistantId = existingAssistant.assistant_id;

      // Update VAPI assistant
      const updateConfig = {
        name: `${site.company_name || site.domain} Assistant`,
        firstMessage: schemaData.firstMessage,
        model: {
          provider: 'openai',
          model: 'gpt-4',
          messages: [
            {
              role: 'system',
              content: schemaData.systemMessage || schemaData.instructions
            }
          ],
          temperature: 0.7,
          maxTokens: 1000
        },
        voice: mapVoicePreference(voicePreference),
        transcriber: {
          provider: 'deepgram',
          model: 'nova-3',
          language: 'en-US'
        }
      };

      const vapiUpdateResponse = await fetch(`https://api.vapi.ai/assistant/${assistantId}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${env.VAPI_PROD_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(updateConfig)
      });

      if (!vapiUpdateResponse.ok) {
        const vapiError = await vapiUpdateResponse.text();
        console.error('VAPI update failed:', vapiError);
        return new Response(JSON.stringify({ error: 'vapi_update_error' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      // Update database
      const { error: updateError } = await supabase
        .from('assistants')
        .update({
          schema: schemaData,
          schema_hash: newSchemaHash,
          first_message: schemaData.firstMessage,
          system_prompt: schemaData.systemMessage || schemaData.instructions,
          voice_preference: voicePreference,
          updated_at: new Date().toISOString()
        })
        .eq('id', existingAssistant.id);

      if (updateError) {
        console.error('Database update error:', updateError);
        return new Response(JSON.stringify({ error: 'database_update_error' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        });
      }

    } else {
      // NO CHANGE - use existing assistant
      assistantId = existingAssistant.assistant_id;
    }

    // Create assistant configuration for response
    const assistantConfig = {
      id: assistantId,
      name: `${site.company_name || site.domain} Assistant`,
      firstMessage: schemaData.firstMessage,
      model: {
        provider: 'openai',
        model: 'gpt-4',
        systemPrompt: schemaData.systemMessage || schemaData.instructions
      },
      voice: mapVoicePreference(voicePreference)
    };

    // Generate widget code
    const companyName = site.company_name || site.domain.replace(/^www\./, '').replace(/\.(com|org|net|io)$/, '');
    const widgetCode = generateWidgetCode(assistantId, env.VAPI_PUBLIC_KEY, companyName);

    // Create final response
    const response = {
      success: true,
      assistantId,
      widgetCode,
      assistant: assistantConfig,
      isCreate,
      schemaChanged: existingAssistant ? existingAssistant.schema_hash !== newSchemaHash : true
    };

    return new Response(JSON.stringify(response), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (error) {
    console.error('Create agent error:', error);
    return new Response(JSON.stringify({ error: 'internal_error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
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

function mapVoicePreference(preference: string): any {
  const voiceMap: Record<string, any> = {
    'sarah': {
      provider: '11labs',
      voiceId: 'pNInz6obpgDQGcFmaJgB',
      model: 'eleven_flash_v2',
      style: 0.3,
      stability: 0.5,
      similarityBoost: 0.75
    },
    'james': {
      provider: 'vapi',
      voiceId: 'Elliot'
    },
    'emma': {
      provider: '11labs',
      voiceId: 'ThT5KcBeYPX3keUQqHPh',
      model: 'eleven_flash_v2',
      style: 0.3,
      stability: 0.5,
      similarityBoost: 0.75
    }
  };
  
  return voiceMap[preference] || voiceMap.sarah;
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
    const error = await response.text();
    throw new Error(`VAPI assistant creation failed: ${error}`);
  }

  const result: any = await response.json();
  return { id: result.id };
}

function generateWidgetCode(assistantId: string, publicKey: string, companyName: string): string {
  // Use the new official Vapi Web Widget instead of custom implementation
  return `<!-- TalkAI Voice Widget - Powered by Vapi -->
<vapi-widget 
  mode="voice" 
  theme="light" 
  base-color="#ffffff" 
  accent-color="#7e04ad" 
  button-base-color="#000000" 
  button-accent-color="#ffffff" 
  radius="large" 
  size="compact" 
  position="bottom-right" 
  main-label="Talk with ${companyName}" 
  start-button-text="Start" 
  end-button-text="End Call" 
  voice-empty-message="Powered by Talk AI"
  require-consent="true" 
  local-storage-key="talkai_widget_consent" 
  show-transcript="true" 
  public-key="${publicKey}" 
  assistant-id="${assistantId}">
</vapi-widget>

<script src="https://unpkg.com/@vapi-ai/client-sdk-react/dist/embed/widget.umd.js" async type="text/javascript"></script>`;
} 