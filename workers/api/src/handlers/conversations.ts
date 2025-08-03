import { createClient } from '@supabase/supabase-js';
import { Env } from '../types';
import { generateRecordingUrl } from './recordingStream';

interface ConversationRecord {
  id: string;
  call_id: string;
  agent_id: string;
  status: string;
  call_type: string;
  started_at: string;
  ended_at?: string;
  duration_seconds: number;
  cost_usd: number;
  transcript?: string;
  summary?: string;
  sentiment: string;
  messages_count: number;
  recording_url?: string;
  local_recording_path?: string;
  voice_agent: {
    id: string;
    domain: string;
    vapi_assistant_id: string;
  };
}

/**
 * Enhanced conversations API that serves data from our local call_records table
 * This provides better agent filtering and includes our branded recording URLs
 */
export async function handleConversations(request: Request, env: Env): Promise<Response> {
  try {
    const url = new URL(request.url);
    
    // Extract query parameters
    const agentId = url.searchParams.get('agentId'); // Our internal agent_id
    const voiceAgentId = url.searchParams.get('voiceAgentId'); // UUID reference 
    const cursor = url.searchParams.get('cursor');
    const limit = parseInt(url.searchParams.get('limit') || '50');
    
    if (!agentId && !voiceAgentId) {
      return new Response(JSON.stringify({
        error: 'Missing agent identifier',
        message: 'Please provide either agentId or voiceAgentId parameter'
      }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    
    // Get authorization token and verify user
    const authHeader = request.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({
        error: 'Unauthorized',
        message: 'Valid authentication token required'
      }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    
    const token = authHeader.slice(7);
    
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) {
      return new Response(JSON.stringify({
        error: 'Configuration error',
        message: 'Supabase configuration missing'
      }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
    
    // Verify the token and get user info
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return new Response(JSON.stringify({
        error: 'Invalid token',
        message: 'Authentication failed'
      }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    
    // Build query to get conversations from our call_records table
    // Note: Using explicit foreign key reference to avoid ambiguity
    let query = supabase
      .from('call_records')
      .select(`
        id,
        call_id,
        agent_id,
        status,
        call_type,
        started_at,
        ended_at,
        end_reason,
        duration_seconds,
        cost_usd,
        transcript,
        summary,
        sentiment,
        messages_count,
        recording_url,
        local_recording_path,
        customer_name,
        customer_email,
        inquiry_type,
        voice_agents!call_records_voice_agent_id_fkey(id, domain, vapi_assistant_id, organization_id)
      `)
      .order('started_at', { ascending: false })
      .limit(limit);
    
    // Filter by agent
    if (voiceAgentId) {
      query = query.eq('voice_agent_id', voiceAgentId);
    } else if (agentId) {
      query = query.eq('agent_id', agentId);
    }
    
    // Add cursor-based pagination if provided
    if (cursor) {
      query = query.lt('started_at', cursor);
    }
    
    const { data: callRecords, error: queryError } = await query;
    
    if (queryError) {
      console.error('Error fetching conversations:', queryError);
      return new Response(JSON.stringify({
        error: 'Failed to fetch conversations',
        message: queryError.message,
        calls: [],
        totalCount: 0,
        hasNextPage: false
      }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    
    // Verify user has access to these conversations (through organization membership)
    if (callRecords && callRecords.length > 0) {
      const organizationId = (callRecords[0].voice_agents as any).organization_id;
      
      if (organizationId) {
        const { data: membership, error: memberError } = await supabase
          .from('organization_members')
          .select('id')
          .eq('organization_id', organizationId)
          .eq('user_id', user.id)
          .single();
        
        if (memberError || !membership) {
          return new Response(JSON.stringify({
            error: 'Access denied',
            message: 'You do not have permission to access these conversations'
          }), {
            status: 403,
            headers: { 'Content-Type': 'application/json' }
          });
        }
      }
    }
    
    // Process calls to match VAPI format and add branded recording URLs
    const baseUrl = new URL(request.url).origin;
    const processedCalls = (callRecords || []).map((record: any) => {
      // Generate branded recording URL if recording exists
      let recordingUrl = null;
      if (record.recording_url || record.local_recording_path) {
        recordingUrl = generateRecordingUrl(record.call_id, baseUrl);
      }
      
      return {
        id: record.call_id,
        assistantId: record.voice_agents.vapi_assistant_id,
        status: record.status,
        type: record.call_type || 'webCall',
        startedAt: record.started_at,
        endedAt: record.ended_at,
        duration: record.duration_seconds || 0,
        cost: record.cost_usd || 0,
        transcript: record.transcript,
        summary: record.summary,
        sentiment: record.sentiment || 'neutral',
        messagesCount: record.messages_count || 0,
        recordingUrl,
        // Customer data and call details
        endedReason: record.end_reason,
        customerName: record.customer_name,
        customerEmail: record.customer_email,
        inquiryType: record.inquiry_type,
        // Additional fields for enhanced functionality
        agentId: record.agent_id,
        domain: record.voice_agents.domain,
        createdAt: record.started_at,
        updatedAt: record.started_at
      };
    });
    
    // Determine pagination info
    const hasNextPage = processedCalls.length === limit;
    const nextCursor = hasNextPage && processedCalls.length > 0 
      ? processedCalls[processedCalls.length - 1].startedAt 
      : null;
    
    return new Response(JSON.stringify({
      calls: processedCalls,
      totalCount: processedCalls.length,
      nextCursor,
      hasNextPage,
      source: 'local_database', // Indicate this is from our database
      agentFilter: agentId || voiceAgentId
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
    
  } catch (error) {
    console.error('Error in handleConversations:', error);
    
    return new Response(JSON.stringify({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred',
      calls: [],
      totalCount: 0,
      hasNextPage: false
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}