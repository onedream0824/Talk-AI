import { Env } from '../types';
import { createClient } from '@supabase/supabase-js';

interface SnippetRequest {
  siteId: string;
  domain?: string;
}

interface VoiceAgentRecord {
  id: string;
  agent_id: string;
  vapi_assistant_id: string;
  domain: string;
  voice_preference: string;
  status: string;
  plan: string;
}

export async function handleSnippet(request: Request, env: Env): Promise<Response> {
  try {
    const url = new URL(request.url);
    
    // Extract siteId from query parameters
    const siteId = url.searchParams.get('siteId');
    
    if (!siteId) {
      return new Response(JSON.stringify({
        error: 'Missing siteId parameter',
        message: 'Please provide siteId in query parameters'
      }), {
        status: 400,
        headers: {
          'Content-Type': 'application/json'
        }
      });
    }

    // Look up agent configuration from Supabase
    const agentConfig = await getAgentConfig(siteId, env);
    
    if (!agentConfig) {
      return new Response(JSON.stringify({
        error: 'Agent not found',
        message: `No agent found for siteId: ${siteId}`
      }), {
        status: 404,
        headers: {
          'Content-Type': 'application/json'
        }
      });
    }

    // Generate JWT using the Durable Object
    if (!env.AGENT_CONFIG) {
      return new Response(JSON.stringify({
        error: 'Configuration error',
        message: 'Agent configuration service not available'
      }), {
        status: 500,
        headers: {
          'Content-Type': 'application/json'
        }
      });
    }

    // Get a Durable Object instance (one per environment)
    const doId = env.AGENT_CONFIG.idFromName('global');
    const doStub = env.AGENT_CONFIG.get(doId);

    // Determine rate limits based on plan
    const rateLimits = getRateLimitsForPlan(agentConfig.plan);
    
    // Request JWT from Durable Object
    const jwtResponse = await doStub.fetch('http://localhost/sign-jwt', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        siteId: siteId,
        vapiAssistantId: agentConfig.vapi_assistant_id,
        audience: agentConfig.domain,
        rateLimits
      })
    });

    if (!jwtResponse.ok) {
      const errorText = await jwtResponse.text();
      console.error('JWT generation failed:', errorText);
      return new Response(JSON.stringify({
        error: 'JWT generation failed',
        message: 'Unable to generate authentication token'
      }), {
        status: 500,
        headers: {
          'Content-Type': 'application/json'
        }
      });
    }

    const { jwt } = await jwtResponse.json();

    // Generate the HTML snippet with JWT
    const snippet = generateSnippetHTML(jwt, agentConfig);

    return new Response(snippet, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'max-age=3600, stale-while-revalidate=86400', // Cache for 1 hour, serve stale for 1 day
        'X-Agent-ID': agentConfig.agent_id,
        'X-Site-ID': siteId
      }
    });

  } catch (error) {
    console.error('Snippet generation error:', error);
    return new Response(JSON.stringify({
      error: 'Internal server error',
      message: 'Failed to generate snippet'
    }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }
}

async function getAgentConfig(siteId: string, env: Env): Promise<VoiceAgentRecord | null> {
  try {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) {
      console.error('Supabase credentials not configured');
      return null;
    }

    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
    
    // Look up agent by agent_id (which is used as siteId)
    const { data, error } = await supabase
      .from('voice_agents')
      .select('id, agent_id, vapi_assistant_id, domain, voice_preference, status, plan')
      .eq('agent_id', siteId)
      .eq('status', 'active')
      .single();

    if (error) {
      console.error('Agent lookup error:', error);
      return null;
    }

    return data;
  } catch (error) {
    console.error('Database error:', error);
    return null;
  }
}

function getRateLimitsForPlan(plan: string): { callsPerHour: number; callsPerDay: number } {
  switch (plan.toLowerCase()) {
    case 'starter':
      return { callsPerHour: 50, callsPerDay: 200 };
    case 'professional':
      return { callsPerHour: 200, callsPerDay: 1000 };
    case 'business':
      return { callsPerHour: 500, callsPerDay: 5000 };
    case 'enterprise':
      return { callsPerHour: 2000, callsPerDay: 20000 };
    default:
      return { callsPerHour: 50, callsPerDay: 200 }; // Default to starter limits
  }
}

function generateSnippetHTML(jwt: string, agentConfig: VoiceAgentRecord): string {
  return `<script 
  src="https://cdn.vapi.ai/web.js"
  crossorigin="anonymous">
</script>
<script>
(function() {
  // TalkAI Voice Assistant - Powered by VAPI
  const jwt = '${jwt}';
  
  if (typeof window.Vapi !== 'undefined') {
    // Initialize VAPI with JWT
    const vapi = new window.Vapi({
      publicKey: jwt,
      baseUrl: 'https://api.vapi.ai'
    });
    
    // Create voice bubble with customization
    vapi.createBubble({
      position: 'bottom-right',
      color: '#667eea',
      size: 'medium',
      theme: 'modern'
    });
    
    // Optional: Add event listeners
    vapi.on('call-start', () => {
      console.log('Voice call started');
    });
    
    vapi.on('call-end', () => {
      console.log('Voice call ended');
    });
    
    // Store reference for debugging
    window.talkaiVapi = vapi;
  } else {
    console.error('VAPI not loaded. Please check your internet connection.');
  }
})();
</script>
<!-- 
  TalkAI Voice Widget
  Domain: ${agentConfig.domain}
  Agent ID: ${agentConfig.agent_id}
  Plan: ${agentConfig.plan}
  Generated: ${new Date().toISOString()}
-->`;
} 