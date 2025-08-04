import { createClient } from '@supabase/supabase-js';
import { Env } from '../types';
import { getVoiceConfig } from '../config/voices';

interface UpdateVoiceAgentRequest {
  agentId: string;
  assistantId: string;
  firstMessage?: string;
  voiceTone?: 'professional' | 'friendly' | 'casual';
  voicePreference?: string;
  domain?: string;
  systemPrompt?: string;
  speechRate?: string;
  language?: string;
}

interface VAPIAssistantUpdate {
  firstMessage?: string;
  model?: {
    provider: string;
    model: string;
    messages: Array<{
      role: string;
      content: string;
    }>;
    temperature?: number;
    maxTokens?: number;
  };
  voice?: {
    provider: string;
    voiceId: string;
    speed?: number; // For speech rate
    model?: string; // For 11Labs
    style?: number; // For 11Labs
    stability?: number; // For 11Labs
    similarityBoost?: number; // For 11Labs
  };
  transcriber?: {
    provider: string;
    model: string;
    language: string;
  };
}

export async function updateVoiceAgent(request: Request, env: Env): Promise<Response> {
  try {
    const {
      agentId,
      assistantId,
      firstMessage,
      voiceTone,
      voicePreference,
      domain,
      systemPrompt,
      speechRate,
      language
    }: UpdateVoiceAgentRequest = await request.json();

    // Validate required fields
    if (!agentId || !assistantId) {
      return Response.json({
        error: 'Missing required fields',
        required: ['agentId', 'assistantId']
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

    console.log('Updating voice agent for user:', user.email);

    // Get user's organization and permissions
    const { data: memberships, error: membershipError } = await supabase
      .from('organization_members')
      .select('organization_id, role, organization:organizations(*)')
      .eq('user_id', user.id);

    if (membershipError || !memberships || memberships.length === 0) {
      console.error('Failed to get user organizations:', membershipError);
      return Response.json({
        error: 'User not associated with any organization'
      }, { status: 403 });
    }

    // Get the agent and verify it belongs to one of user's organizations
    const { data: agent, error: agentError } = await supabase
      .from('voice_agents')
      .select('*')
      .eq('agent_id', agentId);

    if (agentError || !agent || agent.length === 0) {
      console.error('Agent not found:', agentError);
      return Response.json({
        error: 'Agent not found'
      }, { status: 404 });
    }

    const agentData = agent[0];

    // Check if user has permission to update this agent
    const userMembership = memberships.find(m => m.organization_id === agentData.organization_id);
    
    if (!userMembership) {
      return Response.json({
        error: 'Access denied: Agent belongs to different organization'
      }, { status: 403 });
    }

    // Check role permissions - owners/admins can update any agent, members can only update agents they created
    const canUpdate = userMembership.role === 'owner' || 
                     userMembership.role === 'admin' || 
                     (userMembership.role === 'member' && agentData.user_id === user.id);

    if (!canUpdate) {
      return Response.json({
        error: 'Insufficient permissions to update this agent'
      }, { status: 403 });
    }

    console.log('Agent update permissions verified:', {
      organizationId: agentData.organization_id,
      userRole: userMembership.role,
      canUpdate: true
    });

    // Prepare VAPI update payload
    const vapiUpdate: VAPIAssistantUpdate = {};

    // Update first message if provided
    if (firstMessage) {
      vapiUpdate.firstMessage = firstMessage;
    }

    // Update voice settings if provided
    if (voicePreference || speechRate) {
      const selectedVoice = voicePreference || agentData.voice_preference;
      const voiceConfig = getVoiceConfig(selectedVoice);
      
      // Use the correct provider and voiceId from shared config
      vapiUpdate.voice = voiceConfig.provider === 'vapi'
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
          };
      
      // Add speech rate if provided
      if (speechRate) {
        const speedMap: { [key: string]: number } = {
          'slow': 0.8,
          'normal': 1.0,
          'fast': 1.2
        };
        vapiUpdate.voice.speed = speedMap[speechRate] || 1.0;
      }
    }

    // Update language/transcriber settings if provided
    if (language) {
      vapiUpdate.transcriber = {
        provider: 'deepgram',
        model: 'nova-2',
        language: language
      };
    }

    // Update system prompt based on voice tone or custom prompt
    if (voiceTone || systemPrompt) {
      const currentContent = agentData.scraped_content || '';
      const agentDomain = domain || agentData.domain;
      
      let newSystemPrompt = systemPrompt;
      
      if (voiceTone && !systemPrompt) {
        // Generate system prompt based on voice tone
        newSystemPrompt = generateSystemPromptWithTone(agentDomain, currentContent, voiceTone);
      }

      if (newSystemPrompt) {
        vapiUpdate.model = {
          provider: 'openai',
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content: newSystemPrompt
            }
          ],
          temperature: 0.7,
          maxTokens: 250
        };
      }
    }

    // Update VAPI assistant if there are changes
    if (Object.keys(vapiUpdate).length > 0) {
      console.log('Updating VAPI assistant:', assistantId, vapiUpdate);
      
      const vapiResponse = await fetch(`https://api.vapi.ai/assistant/${assistantId}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${env.VAPI_PROD_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(vapiUpdate)
      });

      if (!vapiResponse.ok) {
        const errorText = await vapiResponse.text();
        console.error('VAPI update failed:', errorText);
        return Response.json({
          error: 'Failed to update VAPI assistant',
          details: errorText
        }, { status: 500 });
      }

      console.log('VAPI assistant updated successfully');
    }

    // Update local database
    const dbUpdate: any = {
      updated_at: new Date().toISOString()
    };

    if (firstMessage) {
      dbUpdate.first_message = firstMessage;
    }

    if (voicePreference) {
      dbUpdate.voice_preference = voicePreference;
    }

    if (voiceTone) {
      dbUpdate.voice_tone = voiceTone;
    }

    if (domain) {
      dbUpdate.domain = domain;
    }

    if (systemPrompt || voiceTone) {
      dbUpdate.system_prompt = vapiUpdate.model?.messages[0]?.content || agentData.system_prompt;
    }

    if (speechRate) {
      dbUpdate.speech_rate = speechRate;
    }

    if (language) {
      dbUpdate.language = language;
    }

    const { error: updateError } = await supabase
      .from('voice_agents')
      .update(dbUpdate)
      .eq('organization_id', agentData.organization_id)
      .eq('agent_id', agentId);

    if (updateError) {
      console.error('Database update failed:', updateError);
      return Response.json({
        error: 'Failed to update agent in database',
        details: updateError.message
      }, { status: 500 });
    }

    console.log('Voice agent updated successfully:', {
      agentId,
      assistantId,
      organizationId: agentData.organization_id,
      userId: user.id,
      updatedFields: Object.keys(dbUpdate)
    });

    return Response.json({
      success: true,
      message: 'Voice agent updated successfully',
      updatedFields: Object.keys(dbUpdate).filter(key => key !== 'updated_at')
    });

  } catch (error: any) {
    console.error('Update voice agent error:', error);
    return Response.json({
      error: 'Failed to update voice agent',
      details: error.message
    }, { status: 500 });
  }
}

// Note: Voice preference mapping now handled by shared config in ../config/voices.ts

// Helper function to generate system prompt with specific tone
function generateSystemPromptWithTone(domain: string, content: string, tone: 'professional' | 'friendly' | 'casual'): string {
  const basePrompt = `You are a helpful customer service assistant for ${domain}.`;
  
  const toneInstructions = {
    professional: `You are a professional, knowledgeable, and courteous representative. Maintain a formal yet approachable tone. Use clear, concise language and always provide accurate information. Address customers respectfully and focus on solving their problems efficiently.`,
    friendly: `You are a warm, friendly, and approachable assistant. Use a conversational tone that makes customers feel welcome and comfortable. Be enthusiastic about helping and show genuine interest in their needs. Keep the interaction pleasant and positive.`,
    casual: `You are a relaxed, down-to-earth assistant who speaks in a casual, conversational manner. Use everyday language and don't be overly formal. Be helpful and genuine, like talking to a friend who knows about the business.`
  };

  const contentSummary = content ? content.substring(0, 800) : `a business that provides services to customers`;

  return `${basePrompt} ${toneInstructions[tone]}

Use this information about the business: ${contentSummary}

Keep responses concise and helpful. If you don't know specific details, politely direct customers to contact the business directly for more information.`;
} 