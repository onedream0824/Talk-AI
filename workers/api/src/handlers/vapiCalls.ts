import { Env } from '../types';
import { generateRecordingUrl } from './recordingStream';

interface VapiCall {
  id: string;
  assistantId: string;
  status: 'ringing' | 'in-progress' | 'forwarding' | 'ended' | 'busy' | 'failed' | 'no-answer' | 'canceled' | 'completed';
  type: 'inboundPhoneCall' | 'outboundPhoneCall' | 'webCall';
  startedAt: string;
  endedAt?: string;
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
  createdAt: string;
  updatedAt: string;
}

interface VapiListCallsResponse {
  calls: VapiCall[];
  totalCount: number;
  nextCursor?: string;
  hasNextPage: boolean;
}

export async function handleVapiCalls(request: Request, env: Env): Promise<Response> {
  try {
    const url = new URL(request.url);
    
    // Extract query parameters
    const assistantId = url.searchParams.get('assistantId');
    const cursor = url.searchParams.get('cursor');
    const limit = url.searchParams.get('limit') || '50';
    
    if (!assistantId) {
      return new Response(JSON.stringify({
        error: 'Missing assistantId parameter',
        message: 'Please provide assistantId in query parameters'
      }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Get VAPI API key
    const vapiKey = env.VAPI_PROD_KEY;
    if (!vapiKey) {
      return new Response(JSON.stringify({
        error: 'VAPI configuration error',
        message: 'VAPI API key not configured'
      }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Build VAPI API URL with parameters
    const vapiUrl = new URL('https://api.vapi.ai/call');
    vapiUrl.searchParams.set('assistantId', assistantId);
    vapiUrl.searchParams.set('limit', limit);
    
    if (cursor) {
      vapiUrl.searchParams.set('cursor', cursor);
    }

    console.log('🔍 VAPI API Debug:', {
      url: vapiUrl.toString(),
      assistantId,
      limit,
      cursor,
      vapiKeyExists: !!vapiKey,
      vapiKeyLength: vapiKey?.length
    });

    // Fetch calls from VAPI
    const vapiResponse = await fetch(vapiUrl.toString(), {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${vapiKey}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      }
    });

    console.log('📡 VAPI Response:', {
      status: vapiResponse.status,
      statusText: vapiResponse.statusText,
      headers: Object.fromEntries(vapiResponse.headers.entries())
    });

    if (!vapiResponse.ok) {
      const errorText = await vapiResponse.text();
      console.error('VAPI API error:', vapiResponse.status, errorText);
      
      return new Response(JSON.stringify({
        error: 'Failed to fetch conversations',
        message: `VAPI API returned ${vapiResponse.status}: ${errorText}`,
        calls: [],
        totalCount: 0,
        hasNextPage: false
      }), {
        status: vapiResponse.status === 404 ? 200 : vapiResponse.status, // Treat 404 as empty result
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const vapiData: VapiCall[] | VapiListCallsResponse = await vapiResponse.json();

    console.log('✅ VAPI Data received:', {
      isArray: Array.isArray(vapiData),
      callsCount: Array.isArray(vapiData) ? vapiData.length : (vapiData as VapiListCallsResponse).calls?.length || 0,
      totalCount: Array.isArray(vapiData) ? vapiData.length : (vapiData as VapiListCallsResponse).totalCount,
      hasNextPage: Array.isArray(vapiData) ? false : (vapiData as VapiListCallsResponse).hasNextPage,
      firstCallId: Array.isArray(vapiData) ? vapiData[0]?.id : (vapiData as VapiListCallsResponse).calls?.[0]?.id
    });

    // Handle both array format (direct calls) and object format (with calls property)
    const calls: VapiCall[] = Array.isArray(vapiData) ? vapiData : (vapiData as VapiListCallsResponse).calls || [];

    // Process and enhance call data
    const baseUrl = new URL(request.url).origin;
    const processedCalls = calls.map(call => {
      // Calculate duration if not provided
      let duration = 0;
      if (call.startedAt && call.endedAt) {
        const start = new Date(call.startedAt).getTime();
        const end = new Date(call.endedAt).getTime();
        duration = Math.floor((end - start) / 1000); // Duration in seconds
      }

      // Extract transcript from messages if not directly provided
      let transcript = call.transcript;
      if (!transcript && call.messages?.length) {
        transcript = call.messages
          .filter(msg => msg.role === 'user' || msg.role === 'assistant')
          .map(msg => `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.message}`)
          .join('\n');
      }

      // Analyze sentiment from messages (basic implementation)
      let sentiment = 'neutral';
      if (call.messages?.length) {
        const userMessages = call.messages.filter(msg => msg.role === 'user');
        if (userMessages.length > 0) {
          const lastMessage = userMessages[userMessages.length - 1].message.toLowerCase();
          if (lastMessage.includes('thank') || lastMessage.includes('great') || lastMessage.includes('good') || lastMessage.includes('helpful')) {
            sentiment = 'positive';
          } else if (lastMessage.includes('bad') || lastMessage.includes('terrible') || lastMessage.includes('awful') || lastMessage.includes('worst')) {
            sentiment = 'negative';
          }
        }
      }

      // Replace VAPI recording URL with our branded URL
      let recordingUrl = call.recordingUrl;
      if (recordingUrl) {
        recordingUrl = generateRecordingUrl(call.id, baseUrl);
      }

      return {
        ...call,
        duration,
        transcript,
        sentiment,
        recordingUrl, // Use our branded URL
        // Ensure we have a cost value
        cost: call.cost || 0
      };
    });

    // Return processed data
    return new Response(JSON.stringify({
      calls: processedCalls,
      totalCount: Array.isArray(vapiData) ? processedCalls.length : (vapiData as VapiListCallsResponse).totalCount || processedCalls.length,
      nextCursor: Array.isArray(vapiData) ? undefined : (vapiData as VapiListCallsResponse).nextCursor,
      hasNextPage: Array.isArray(vapiData) ? false : (vapiData as VapiListCallsResponse).hasNextPage || false
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (error) {
    console.error('Error fetching VAPI calls:', error);
    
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