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
      
      // Use the voice configuration (handle both vapi and 11labs providers)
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
        model: 'nova-3',
        language: language
      };
    }

    // Update system prompt based on voice tone or custom prompt
    // Only update if voiceTone has actually changed from the current stored value
    const currentVoiceTone = agentData.voice_tone;
    const voiceToneChanged = voiceTone && voiceTone !== currentVoiceTone;
    
    console.log('🎤 Voice tone check:', { voiceTone, currentVoiceTone, voiceToneChanged, systemPrompt });
    
    if (voiceToneChanged || systemPrompt) {
      let newSystemPrompt = systemPrompt;
      
      if (voiceToneChanged && !systemPrompt) {
        // Get the current system prompt from the agent and modify only the tone part
        const currentSystemPrompt = agentData.system_prompt || '';
        console.log('🔄 Updating system prompt tone from', currentVoiceTone, 'to', voiceTone);
        console.log('📋 Current system prompt preview:', currentSystemPrompt.substring(0, 200) + '...');
        
        newSystemPrompt = updateSystemPromptTone(currentSystemPrompt, voiceTone);
        
        console.log('📤 Final system prompt preview:', newSystemPrompt.substring(0, 200) + '...');
        console.log('📏 Original length:', currentSystemPrompt.length, '| New length:', newSystemPrompt.length);
      }

      if (newSystemPrompt) {
        console.log('📨 Sending to VAPI - system prompt length:', newSystemPrompt.length);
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
      updatedFields: Object.keys(dbUpdate).filter(key => key !== 'updated_at'),
      // DEBUG: Include debug info in response
      debug: {
        voiceToneChanged: voiceTone && voiceTone !== agentData.voice_tone,
        currentVoiceTone: agentData.voice_tone,
        newVoiceTone: voiceTone,
        systemPromptUpdated: !!(vapiUpdate.model?.messages?.[0]?.content),
        systemPromptLength: vapiUpdate.model?.messages?.[0]?.content?.length || 0,
        systemPromptPreview: vapiUpdate.model?.messages?.[0]?.content?.substring(0, 200) + '...' || 'No system prompt update',
        dbUpdateHasSystemPrompt: !!dbUpdate.system_prompt,
        dbSystemPromptLength: dbUpdate.system_prompt?.length || 0
      }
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

// Helper function to update only the tone part of an existing system prompt
function updateSystemPromptTone(currentPrompt: string, tone: 'professional' | 'friendly' | 'casual'): string {
  if (!currentPrompt) {
    console.log('⚠️ No current prompt provided');
    return currentPrompt;
  }

  const toneDescriptions = {
    professional: 'professional, authoritative, and helpful',
    friendly: 'warm, friendly, and enthusiastic while being helpful and informative', 
    casual: 'relaxed, conversational, and down-to-earth while staying informative'
  };

  console.log('🔍 Original prompt length:', currentPrompt.length);
  console.log('🔍 Looking for "You Tone" pattern...');
  
  // Find and replace the "You Tone [description]" part while preserving everything else
  const tonePattern = /You Tone\s+[^.]+\./;
  const toneMatch = currentPrompt.match(tonePattern);
  
  if (toneMatch) {
    console.log('✅ Found existing tone:', toneMatch[0]);
    const updatedPrompt = currentPrompt.replace(tonePattern, `You Tone ${toneDescriptions[tone]}.`);
    console.log('🔄 Replaced with:', `You Tone ${toneDescriptions[tone]}.`);
    console.log('✅ Updated prompt length:', updatedPrompt.length);
    console.log('📋 Returning FULL prompt with tone change only');
    return updatedPrompt;
  }
  
  // Alternative pattern: "You Tone" without period (handle edge cases)
  const tonePatternNoPeriod = /You Tone\s+[^\n\r]+/;
  const toneMatchNoPeriod = currentPrompt.match(tonePatternNoPeriod);
  
  if (toneMatchNoPeriod) {
    console.log('✅ Found tone without period:', toneMatchNoPeriod[0]);
    const updatedPrompt = currentPrompt.replace(tonePatternNoPeriod, `You Tone ${toneDescriptions[tone]}.`);
    console.log('🔄 Replaced with:', `You Tone ${toneDescriptions[tone]}.`);
    console.log('✅ Updated prompt length:', updatedPrompt.length);
    console.log('📋 Returning FULL prompt with tone change only');
    return updatedPrompt;
  }
  
  console.log('⚠️ No "You Tone" pattern found in prompt');
  console.log('📋 Returning original prompt unchanged');
  return currentPrompt;
} 