import { createClient } from '@supabase/supabase-js';
import { Env } from '../types';

interface VapiCall {
  id: string;
  assistantId: string;
  status: 'ringing' | 'in-progress' | 'forwarding' | 'ended' | 'busy' | 'failed' | 'no-answer' | 'canceled' | 'completed';
  type: 'inboundPhoneCall' | 'outboundPhoneCall' | 'webCall';
  startedAt: string;
  endedAt?: string;
  endedReason?: string;
  cost?: number;
  costBreakdown?: {
    transport?: number;
    stt?: number;
    llm?: number;
    tts?: number;
    vapi?: number;
  };
  messages?: Array<{
    role: 'assistant' | 'user' | 'system';
    message: string;
    time: number;
    endTime?: number;
    secondsFromStart: number;
  }>;
  recordingUrl?: string;
  summary?: string;
  transcript?: string;
  analysis?: {
    summary?: string;
    structuredData?: {
      email?: string;
      full_name?: string;
      inquiry_overview?: string;
      [key: string]: any;
    };
    successEvaluation?: string;
  };
  createdAt: string;
  updatedAt: string;
}

interface VapiListCallsResponse {
  calls: VapiCall[];
  totalCount: number;
  nextCursor?: string;
  hasNextPage: boolean;
}

/**
 * Polls VAPI for new calls and updates usage records
 * This should be called periodically (e.g., every 5-10 minutes)
 */
export async function pollAndUpdateCalls(env: Env): Promise<Response> {
  try {
    console.log('Starting call polling process...');
    
    if (!env.SUPABASE_SERVICE_KEY || !env.SUPABASE_URL) {
      return Response.json({ error: 'Missing Supabase configuration' }, { status: 500 });
    }
    
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
    
    // Get all active agents to poll their calls
    const { data: agents, error: agentsError } = await supabase
      .from('voice_agents')
      .select('id, agent_id, vapi_assistant_id, user_id, organization_id, domain')
      .eq('status', 'active');
    
    if (agentsError) {
      console.error('Error fetching agents:', agentsError);
      return Response.json({ error: 'Failed to fetch agents' }, { status: 500 });
    }
    
    if (!agents || agents.length === 0) {
      console.log('No active agents found');
      return Response.json({ message: 'No active agents to poll' });
    }
    
    console.log(`Found ${agents.length} active agents to poll`);
    
    let totalNewCalls = 0;
    let totalUpdatedCalls = 0;
    const errors: string[] = [];
    
    // Process each agent
    for (const agent of agents) {
      try {
        console.log(`Polling calls for agent: ${agent.agent_id} (${agent.domain})`);
        
        // Get the last processed call timestamp for this agent
        const { data: lastCall } = await supabase
          .from('call_records')
          .select('started_at')
          .eq('agent_id', agent.agent_id)
          .order('started_at', { ascending: false })
          .limit(1)
          .single();
        
        const lastProcessedTime = lastCall?.started_at || '2024-01-01T00:00:00Z';
        console.log(`Last processed call time for ${agent.agent_id}: ${lastProcessedTime}`);
        
        // Fetch calls from VAPI for this assistant
        const { newCalls, updatedCalls } = await fetchAndProcessCalls(
          env,
          agent.vapi_assistant_id,
          agent.agent_id,
          agent.user_id,
          agent.id, // voice_agent_id (UUID)
          agent.organization_id || '',
          lastProcessedTime,
          supabase
        );
        
        totalNewCalls += newCalls;
        totalUpdatedCalls += updatedCalls;
        
        console.log(`Agent ${agent.agent_id}: ${newCalls} new calls, ${updatedCalls} updated calls`);
        
      } catch (error) {
        const errorMsg = `Error processing agent ${agent.agent_id}: ${error instanceof Error ? error.message : 'Unknown error'}`;
        console.error(errorMsg);
        errors.push(errorMsg);
      }
    }
    
    // Update daily usage aggregates
    try {
      await supabase.rpc('update_daily_usage_from_calls');
      console.log('Updated daily usage aggregates');
    } catch (error) {
      console.error('Error updating daily usage:', error);
      errors.push('Failed to update daily usage aggregates');
    }
    
    const result = {
      success: true,
      totalNewCalls,
      totalUpdatedCalls,
      agentsProcessed: agents.length,
      errors: errors.length > 0 ? errors : undefined,
      processedAt: new Date().toISOString()
    };
    
    console.log('Call polling completed:', result);
    return Response.json(result);
    
  } catch (error) {
    console.error('Call polling error:', error);
    return Response.json({ 
      error: 'Call polling failed', 
      details: error instanceof Error ? error.message : 'Unknown error' 
    }, { status: 500 });
  }
}

/**
 * Fetches calls from VAPI and processes them into call_records
 */
async function fetchAndProcessCalls(
  env: Env,
  assistantId: string,
  agentId: string,
  userId: string,
  voiceAgentId: string,
  organizationId: string,
  lastProcessedTime: string,
  supabase: any
): Promise<{ newCalls: number; updatedCalls: number }> {
  
  let newCalls = 0;
  let updatedCalls = 0;
  let cursor: string | undefined;
  let hasMore = true;
  
  while (hasMore) {
    // Build VAPI API URL
    const vapiUrl = new URL('https://api.vapi.ai/call');
    vapiUrl.searchParams.set('assistantId', assistantId);
    vapiUrl.searchParams.set('limit', '100'); // Max limit
    
    if (cursor) {
      vapiUrl.searchParams.set('cursor', cursor);
    }
    
    // Fetch calls from VAPI
    const vapiResponse = await fetch(vapiUrl.toString(), {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${env.VAPI_PROD_KEY}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      }
    });
    
    if (!vapiResponse.ok) {
      throw new Error(`VAPI API error: ${vapiResponse.status} ${vapiResponse.statusText}`);
    }
    
    const vapiData: unknown = await vapiResponse.json();
    
    // Handle both response formats:
    // 1. Direct array: [{call1}, {call2}] 
    // 2. Wrapped object: {calls: [...], totalCount: ...}
    const calls: VapiCall[] = Array.isArray(vapiData) 
      ? vapiData as VapiCall[]
      : (vapiData as VapiListCallsResponse).calls || [];
    
    console.log(`Fetched ${calls.length} calls from VAPI for assistant ${assistantId}`);
    
    // Process each call
    for (const call of calls) {
      try {
        // Skip calls older than our last processed time
        if (call.startedAt && call.startedAt <= lastProcessedTime) {
          console.log(`Skipping old call ${call.id}: ${call.startedAt} <= ${lastProcessedTime}`);
          continue;
        }
        
        // Check if call already exists
        const { data: existingCall } = await supabase
          .from('call_records')
          .select('id, status, updated_at')
          .eq('call_id', call.id)
          .single();
        
        const callData = processCallData(call, agentId, userId, assistantId, voiceAgentId, organizationId);
        
        if (existingCall) {
          // Update existing call if status changed or more recent
          if (existingCall.status !== call.status || 
              new Date(call.updatedAt) > new Date(existingCall.updated_at)) {
            
            const { error } = await supabase
              .from('call_records')
              .update({
                ...callData,
                updated_at: new Date().toISOString()
              })
              .eq('call_id', call.id);
            
            if (error) {
              console.error(`Error updating call ${call.id}:`, error);
            } else {
              updatedCalls++;
              console.log(`Updated call ${call.id} with status ${call.status}`);
            }
          }
        } else {
          // Insert new call
          const { error } = await supabase
            .from('call_records')
            .insert(callData);
          
          if (error) {
            console.error(`Error inserting call ${call.id}:`, error);
          } else {
            newCalls++;
            console.log(`Inserted new call ${call.id} with status ${call.status}`);
          }
        }
        
        // Download and store recording if available and not already downloaded
        if (call.recordingUrl && !callData.local_recording_path) {
          try {
            await downloadAndStoreRecording(call.id, call.recordingUrl, agentId, organizationId, supabase);
          } catch (error) {
            console.error(`Error downloading recording for call ${call.id}:`, error);
          }
        }
        
      } catch (error) {
        console.error(`Error processing call ${call.id}:`, error);
      }
    }
    
    // Check if we need to fetch more pages (only for wrapped object format)
    if (!Array.isArray(vapiData)) {
      const response = vapiData as VapiListCallsResponse;
      cursor = response.nextCursor;
      hasMore = response.hasNextPage && !!cursor;
    } else {
      // Direct array responses don't have pagination
      hasMore = false;
    }
    
    // Safety check to avoid infinite loops
    if (calls.length === 0) {
      hasMore = false;
    }
  }
  
  return { newCalls, updatedCalls };
}

/**
 * Processes raw VAPI call data into our call_records format
 */
function processCallData(call: VapiCall, agentId: string, userId: string, assistantId: string, voiceAgentId: string, organizationId: string) {
  // Calculate duration
  let duration = 0;
  if (call.startedAt && call.endedAt) {
    const start = new Date(call.startedAt).getTime();
    const end = new Date(call.endedAt).getTime();
    duration = Math.floor((end - start) / 1000);
  }
  
  // Extract transcript from messages if not provided
  let transcript = call.transcript;
  if (!transcript && call.messages?.length) {
    transcript = call.messages
      .filter(msg => msg.role === 'user' || msg.role === 'assistant')
      .map(msg => `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.message}`)
      .join('\n');
  }
  
  // Simple sentiment analysis
  let sentiment = 'neutral';
  if (call.messages?.length) {
    const userMessages = call.messages.filter(msg => msg.role === 'user');
    if (userMessages.length > 0) {
      const lastMessage = userMessages[userMessages.length - 1].message.toLowerCase();
      if (lastMessage.includes('thank') || lastMessage.includes('great') || 
          lastMessage.includes('good') || lastMessage.includes('helpful')) {
        sentiment = 'positive';
      } else if (lastMessage.includes('bad') || lastMessage.includes('terrible') || 
                 lastMessage.includes('awful') || lastMessage.includes('worst')) {
        sentiment = 'negative';
      }
    }
  }
  
  return {
    call_id: call.id,
    agent_id: agentId,
    user_id: userId,
    vapi_assistant_id: assistantId,
    voice_agent_id: voiceAgentId,
    organization_id: organizationId,
    status: call.status,
    call_type: call.type,
    started_at: call.startedAt,
    ended_at: call.endedAt,
    end_reason: call.endedReason || null,
    duration_seconds: duration,
    cost_usd: call.cost || 0,
    cost_breakdown: call.costBreakdown || null,
    transcript,
    summary: call.summary,
    sentiment,
    messages_count: call.messages?.length || 0,
    recording_url: call.recordingUrl,
    customer_name: call.analysis?.structuredData?.full_name || null,
    customer_email: call.analysis?.structuredData?.email || null,
    inquiry_type: call.analysis?.structuredData?.inquiry_overview || null,
    local_recording_path: null, // Will be populated when recording is downloaded
    recording_downloaded_at: null, // Will be set when recording is downloaded
    processed_at: new Date().toISOString()
  };
}

/**
 * Downloads recording from VAPI and stores it in Supabase Storage
 */
async function downloadAndStoreRecording(
  callId: string,
  recordingUrl: string,
  agentId: string,
  organizationId: string,
  supabase: any
): Promise<void> {
  try {
    console.log(`Downloading recording for call ${callId} from ${recordingUrl}`);
    
    // Download the recording from VAPI
    const recordingResponse = await fetch(recordingUrl);
    if (!recordingResponse.ok) {
      throw new Error(`Failed to download recording: ${recordingResponse.status} ${recordingResponse.statusText}`);
    }
    
    const recordingBuffer = await recordingResponse.arrayBuffer();
    const recordingBlob = new Uint8Array(recordingBuffer);
    
    // Determine file extension from URL or default to .wav
    const url = new URL(recordingUrl);
    const urlPath = url.pathname;
    const extension = urlPath.includes('.') ? urlPath.split('.').pop() : 'wav';
    
    // Create storage path: recordings/{organizationId}/{agentId}/{callId}.{extension}
    const storagePath = `recordings/${organizationId}/${agentId}/${callId}.${extension}`;
    
    // Upload to Supabase Storage
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('call-recordings') // Storage bucket name
      .upload(storagePath, recordingBlob, {
        contentType: `audio/${extension}`,
        cacheControl: '3600', // Cache for 1 hour
        upsert: true // Overwrite if exists
      });
    
    if (uploadError) {
      throw new Error(`Failed to upload recording to storage: ${uploadError.message}`);
    }
    
    console.log(`Recording uploaded successfully to: ${storagePath}`);
    
    // Update call record with local recording path
    const { error: updateError } = await supabase
      .from('call_records')
      .update({
        local_recording_path: storagePath,
        recording_downloaded_at: new Date().toISOString()
      })
      .eq('call_id', callId);
    
    if (updateError) {
      console.error(`Failed to update call record with recording path:`, updateError);
    } else {
      console.log(`Updated call ${callId} with local recording path: ${storagePath}`);
    }
    
  } catch (error) {
    console.error(`Error in downloadAndStoreRecording for call ${callId}:`, error);
    throw error;
  }
}

/**
 * Manual endpoint to trigger call polling
 */
export async function handleCallPolling(request: Request, env: Env): Promise<Response> {
  // Optional: Add authentication check here
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  
  return await pollAndUpdateCalls(env);
}

/**
 * Get usage statistics for a specific user
 */
export async function getUserUsageStats(request: Request, env: Env): Promise<Response> {
  try {
    const url = new URL(request.url);
    const userId = url.searchParams.get('userId');
    const daysBack = parseInt(url.searchParams.get('daysBack') || '30');
    
    if (!userId) {
      return Response.json({ error: 'Missing userId parameter' }, { status: 400 });
    }
    
    if (!env.SUPABASE_SERVICE_KEY || !env.SUPABASE_URL) {
      return Response.json({ error: 'Missing Supabase configuration' }, { status: 500 });
    }
    
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
    
    // Get total usage stats
    const { data: totalUsage, error: usageError } = await supabase
      .rpc('get_user_total_usage', { 
        user_uuid: userId, 
        days_back: daysBack 
      })
      .single();
    
    if (usageError) {
      console.error('Error fetching usage stats:', usageError);
      return Response.json({ error: 'Failed to fetch usage stats' }, { status: 500 });
    }
    
    // Get recent calls
    const { data: recentCalls, error: callsError } = await supabase
      .rpc('get_user_recent_calls', { 
        user_uuid: userId, 
        call_limit: 10 
      });
    
    if (callsError) {
      console.error('Error fetching recent calls:', callsError);
      return Response.json({ error: 'Failed to fetch recent calls' }, { status: 500 });
    }
    
    // Get daily usage breakdown - simplified query
    const { data: dailyUsage, error: dailyError } = await supabase
      .from('agent_usage')
      .select(`
        date,
        calls,
        seconds,
        total_minutes,
        cost_usd,
        assistant_id
      `)
      .gte('date', new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000).toISOString().split('T')[0])
      .order('date', { ascending: false });
    
    if (dailyError) {
      console.error('Error fetching daily usage:', dailyError);
      return Response.json({ error: 'Failed to fetch daily usage' }, { status: 500 });
    }
    
    return Response.json({
      totalUsage: totalUsage || {
        total_calls: 0,
        total_seconds: 0,
        total_minutes: 0,
        total_cost: 0,
        avg_call_duration: 0
      },
      recentCalls: recentCalls || [],
      dailyUsage: dailyUsage || [],
      period: {
        daysBack,
        startDate: new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        endDate: new Date().toISOString().split('T')[0]
      }
    });
    
  } catch (error) {
    console.error('Error in getUserUsageStats:', error);
    return Response.json({ 
      error: 'Internal server error', 
      details: error instanceof Error ? error.message : 'Unknown error' 
    }, { status: 500 });
  }
} 