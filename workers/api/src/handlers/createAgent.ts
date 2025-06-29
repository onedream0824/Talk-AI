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

    // Verify JWT token
    const authHeader = request.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Initialize Supabase client
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
      global: {
        headers: {
          Authorization: authHeader
        }
      }
    });

    // Get user from JWT
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Load site data and verify ownership
    const { data: site, error: siteError } = await supabase
      .from('sites')
      .select('*')
      .eq('id', siteId)
      .eq('user_id', user.id)
      .single();

    if (siteError || !site) {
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
        'Content-Type': 'application/json',
        'Authorization': authHeader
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

    const schemaData = await generateResponse.json();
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
        voice: {
          provider: 'elevenlabs',
          voiceId: 'sarah' // Default voice
        },
        transcriber: {
          provider: 'deepgram',
          model: 'nova-2',
          language: 'en-US'
        }
      };

      const vapiResponse = await fetch('https://api.vapi.ai/assistant', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${env.VAPI_PRIVATE_KEY}`,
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

      const vapiResult = await vapiResponse.json();
      assistantId = vapiResult.id;

    } else if (existingAssistant.schema_hash !== newSchemaHash && !regenerate) {
      // UPDATE flow
      assistantId = existingAssistant.assistant_id;

      const updateConfig = {
        firstMessage: schemaData.firstMessage,
        model: {
          messages: [
            {
              role: 'system',
              content: schemaData.systemMessage || schemaData.instructions
            }
          ]
        }
      };

      const vapiResponse = await fetch(`https://api.vapi.ai/assistant/${assistantId}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${env.VAPI_PRIVATE_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(updateConfig)
      });

      if (!vapiResponse.ok) {
        return new Response(JSON.stringify({ error: 'vapi_error' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        });
      }

    } else {
      // No changes needed
      return new Response(JSON.stringify({ 
        error: 'already_up_to_date',
        assistantId: existingAssistant.assistant_id 
      }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Persist/Update in database
    try {
      if (isCreate || !existingAssistant) {
        const { error: dbError } = await supabase
          .from('assistants')
          .insert({
            site_id: siteId,
            assistant_id: assistantId,
            schema_hash: newSchemaHash,
            status: 'active'
          });

        if (dbError) {
          // Rollback: delete VAPI assistant if DB write fails
          if (isCreate) {
            await fetch(`https://api.vapi.ai/assistant/${assistantId}`, {
              method: 'DELETE',
              headers: {
                'Authorization': `Bearer ${env.VAPI_PRIVATE_KEY}`
              }
            });
          }
          throw dbError;
        }
      } else {
        const { error: dbError } = await supabase
          .from('assistants')
          .update({
            schema_hash: newSchemaHash,
            updated_at: new Date().toISOString(),
            status: 'active'
          })
          .eq('id', existingAssistant.id);

        if (dbError) throw dbError;
      }

      // Log audit event (simplified for MVP)
      console.log(`Assistant ${isCreate ? 'created' : 'updated'}: ${assistantId} for site ${siteId} by user ${user.id}`);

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
      }, env.VAPI_API_KEY);

      // Generate unique agent ID for customer
      const agentId = `agent_${domain.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}`;

      // Store agent configuration in database (you'll need to implement this)
      await storeAgentConfiguration({
        agentId,
        vapiAssistantId: assistant.id,
        domain,
        userEmail,
        userName,
        plan,
        voicePreference,
        createdAt: new Date().toISOString()
      }, env.DB);

      return new Response(JSON.stringify({ 
        success: true,
        assistantId,
        action: isCreate ? 'created' : 'updated',
        agentId,
        widgetCode: generateWidgetCode(agentId)
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });

    } catch (dbError) {
      console.error('Database error:', dbError);
      
      // Mark as error if assistant was created but DB failed
      if (!isCreate && existingAssistant) {
        await supabase
          .from('assistants')
          .update({ status: 'error' })
          .eq('id', existingAssistant.id);
      }

      return new Response(JSON.stringify({ error: 'database_error' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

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
    throw new Error(`VAPI API error: ${response.status}`);
  }

  return await response.json();
}

async function storeAgentConfiguration(config: any, db: any): Promise<void> {
  // This would store in your database (D1, Supabase, etc.)
  // For now, we'll just log it
  console.log('Would store agent config:', config);
  
  // Example D1 SQL:
  // await db.prepare(`
  //   INSERT INTO agents (agent_id, vapi_assistant_id, domain, user_email, user_name, plan, voice_preference, created_at)
  //   VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  // `).bind(
  //   config.agentId,
  //   config.vapiAssistantId,
  //   config.domain,
  //   config.userEmail,
  //   config.userName,
  //   config.plan,
  //   config.voicePreference,
  //   config.createdAt
  // ).run();
}

function generateWidgetCode(agentId: string): string {
  return `<script src="https://talkai.com/widget.js" data-agent="${agentId}"></script>`;
} 