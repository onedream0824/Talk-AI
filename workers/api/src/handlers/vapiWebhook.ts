import { createClient } from '@supabase/supabase-js';
import { updateUsageFromCall, checkUsageNotifications } from './usageTracking';

interface VapiWebhookPayload {
  type: 'call.started' | 'call.ended' | 'call.updated' | 'end-of-call-report';
  message?: {
    type: 'end-of-call-report';
    call?: any;  // Full call object from end-of-call-report
  };
  call?: {
    id: string;
    assistantId: string;
    status: string;
    endedReason?: string;
    startedAt: string;
    endedAt?: string;
    duration?: number;
    cost?: number;
    transcript?: string;
    summary?: string;
    analysis?: {
      summary?: string;
      sentiment?: string;
      structuredData?: {
        full_name?: string;
        email?: string;
        inquiry_overview?: string;
      };
    };
    recordingUrl?: string;
    messages?: Array<{
      role: string;
      message: string;
      time: number;
    }>;
  };
}

export async function handleVapiWebhook(request: Request, env: any): Promise<Response> {
  try {
    // Log all headers for debugging
    const headers = {};
    request.headers.forEach((value, key) => {
      headers[key] = value;
    });
    console.log('🔍 Webhook headers:', JSON.stringify(headers, null, 2));

    // Try multiple possible header names for the secret
    const vapiSecret = request.headers.get('X-Vapi-Signature') || 
                       request.headers.get('X-Vapi-Secret') ||
                       request.headers.get('Authorization')?.replace('Bearer ', '');
    
    const agentDomain = request.headers.get('X-Agent-Domain');
    const userId = request.headers.get('X-User-ID');
    
    if (!vapiSecret) {
      console.error('Missing webhook secret in any expected header');
      console.error('Available headers:', Object.keys(headers));
      return Response.json({ error: 'Missing secret' }, { status: 401 });
    }

    console.log('🔐 Found webhook secret in header, length:', vapiSecret.length);
    
    // Initialize Supabase client
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
    
    // Verify secret against stored webhook_secret in database
    const { data: agent, error: agentError } = await supabase
      .from('voice_agents')
      .select('id, user_id, domain, organization_id, webhook_secret, agent_id')
      .eq('webhook_secret', vapiSecret)
      .single();
      
    if (agentError || !agent) {
      console.error('Webhook verification failed:', agentError?.message || 'Agent not found for secret');
      return Response.json({ error: 'Invalid secret' }, { status: 401 });
    }
    
    // Parse the webhook payload
    const webhookData: VapiWebhookPayload = await request.json();
    
    // Determine the webhook type - handle both nested and direct structures
    const webhookType = webhookData.type || webhookData.message?.type;
    console.log('🔍 Webhook type determined:', webhookType);
    
    // Handle end-of-call-report which has a different structure
    let callData = null;
    if (webhookType === 'end-of-call-report' && webhookData.message) {
      // For end-of-call-report, the call data is mixed in the message object
      // Merge message-level data with the nested call object
      callData = {
        ...webhookData.message.call,  // Basic call info (id, assistantId, etc.)
        ...webhookData.message,       // Full payload data (duration, summary, analysis, etc.)
        call: undefined               // Remove the nested call to avoid confusion
      };
      console.log(`📞 End-of-call-report received for call ${callData.id}`);
    } else if (webhookData.call) {
      callData = webhookData.call;
      console.log(`📞 Webhook received: ${webhookType} for call ${callData.id}`);
    }
    
    // Process based on webhook type
    switch (webhookType) {
      case 'end-of-call-report':
        // This is the complete end-of-call data with all information
        if (callData) {
          await processCallEnded(callData, agent, supabase, env);
        }
        break;
        
      case 'call.ended':
        // Legacy event (if serverMessages not configured)
        if (callData) {
          await processCallEnded(callData, agent, supabase, env);
        }
        break;
        
      case 'call.started':
        // Optional: Track call start for real-time monitoring
        console.log(`Call started: ${callData?.id || 'unknown'}`);
        break;
        
      case 'call.updated':
        // Optional: Track status changes during call
        console.log(`Call updated: ${callData?.id || 'unknown'} - Status: ${callData?.status || 'unknown'}`);
        break;
        
      default:
        console.log(`Unknown webhook type: ${webhookType}`);
    }
    
    return Response.json({ success: true });
    
  } catch (error) {
    console.error('Webhook processing error:', error);
    return Response.json({ error: 'Processing failed' }, { status: 500 });
  }
}

async function processCallEnded(
  call: VapiWebhookPayload['call'],
  agent: any,
  supabase: any,
  env: any
) {
  try {
    console.log(`📞 Processing end-of-call webhook for agent ${agent.domain}, call ${call.id}`);
    
    // Extract contact information from analysis
    const customerName = call.analysis?.structuredData?.full_name || null;
    const customerEmail = call.analysis?.structuredData?.email || null;
    const inquiryType = call.analysis?.structuredData?.inquiry_overview || null;
    
    // Extract sentiment from analysis (correct location)
    const sentiment = call.analysis?.sentiment || 'neutral';
    
    // Count messages if available
    const messagesCount = call.messages?.length || 0;
    
    // Prepare call record data matching the call_records table schema
    const callData = {
      call_id: call.id,
      agent_id: agent.agent_id,  // Text agent ID (required, NOT NULL)
      voice_agent_id: agent.id,  // Foreign key to voice_agents table
      user_id: agent.user_id,
      organization_id: agent.organization_id,
      vapi_assistant_id: call.assistantId,
      status: 'completed',
      call_type: call.type || 'inbound',
      started_at: call.startedAt,
      ended_at: call.endedAt || new Date().toISOString(),
      duration_seconds: Math.round(call.durationSeconds || call.duration || 0),
      cost_usd: call.cost || 0,
      transcript: call.transcript || '',
      summary: call.summary || call.analysis?.summary || '',
      sentiment: sentiment,
      messages_count: messagesCount,
      end_reason: call.endedReason || 'unknown',
      inquiry_type: inquiryType,
      customer_name: customerName,
      customer_email: customerEmail,
      recording_url: call.recordingUrl || null,
      processed_at: new Date().toISOString(),
      created_at: new Date().toISOString()
    };
    
    // Insert into call_records table
    const { error: insertError } = await supabase
      .from('call_records')
      .insert(callData);
      
    if (insertError) {
      console.error('Failed to insert call record:', insertError);
      console.error('Call data:', callData);
      throw insertError;
    }
    
    console.log(`✅ Call record stored via webhook: ${call.id}`);
    console.log(`   Domain: ${agent.domain}`);
    console.log(`   Customer: ${customerName} (${customerEmail})`);
    console.log(`   Inquiry: ${inquiryType}`);
    console.log(`   Duration: ${call.durationSeconds || call.duration || 0}s`);
    
    // Update usage tracking
    const durationMinutes = Math.ceil((call.durationSeconds || call.duration || 0) / 60); // Convert seconds to minutes, round up
    if (durationMinutes > 0) {
      await updateUsageFromCall(
        agent.organization_id,
        agent.id,
        durationMinutes,
        supabase
      );
      
      // Check for usage notifications
      await checkUsageNotifications(
        agent.organization_id,
        supabase,
        env
      );
      
      console.log(`📊 Usage updated: +${durationMinutes} minutes for org ${agent.organization_id}`);
    }
    
  } catch (error) {
    console.error('Error processing call ended webhook:', error);
    console.error('Call data:', JSON.stringify(call, null, 2));
    console.error('Agent data:', JSON.stringify(agent, null, 2));
    throw error;
  }
}
