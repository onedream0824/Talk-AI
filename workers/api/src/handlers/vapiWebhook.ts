import { createClient } from '@supabase/supabase-js';

interface VapiWebhookPayload {
  type: 'call.started' | 'call.ended' | 'call.updated';
  call: {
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
      structuredData?: {
        full_name?: string;
        email?: string;
        inquiry_overview?: string;
      };
    };
    sentiment?: string;
    recordingUrl?: string;
  };
}

export async function handleVapiWebhook(request: Request, env: any): Promise<Response> {
  try {
    // Verify the webhook secret
    const vapiSecret = request.headers.get('X-Vapi-Secret');
    const agentDomain = request.headers.get('X-Agent-Domain');
    const userId = request.headers.get('X-User-ID');
    
    if (!vapiSecret) {
      console.error('Missing webhook secret');
      return Response.json({ error: 'Missing secret' }, { status: 401 });
    }
    
    // Initialize Supabase client
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
    
    // Verify secret against stored webhook_secret in database
    const { data: agent, error: agentError } = await supabase
      .from('voice_agents')
      .select('id, user_id, domain, organization_id, webhook_secret')
      .eq('webhook_secret', vapiSecret)
      .single();
      
    if (agentError || !agent) {
      console.error('Webhook verification failed:', agentError?.message || 'Agent not found for secret');
      return Response.json({ error: 'Invalid secret' }, { status: 401 });
    }
    
    // Parse the webhook payload
    const webhookData: VapiWebhookPayload = await request.json();
    
    console.log(`📞 Webhook received: ${webhookData.type} for call ${webhookData.call.id}`);
    
    // Process based on webhook type
    switch (webhookData.type) {
      case 'call.ended':
        // This is the main event we care about - end-of-call report
        await processCallEnded(webhookData.call, agent, supabase, env);
        break;
        
      case 'call.started':
        // Optional: Track call start for real-time monitoring
        console.log(`Call started: ${webhookData.call.id}`);
        break;
        
      case 'call.updated':
        // Optional: Track status changes during call
        console.log(`Call updated: ${webhookData.call.id} - Status: ${webhookData.call.status}`);
        break;
        
      default:
        console.log(`Unknown webhook type: ${webhookData.type}`);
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
    
    // Prepare call record data matching the call_records table schema
    const callData = {
      call_id: call.id,
      voice_agent_id: agent.id,  // Foreign key to voice_agents table
      user_id: agent.user_id,
      organization_id: agent.organization_id,
      vapi_assistant_id: call.assistantId,
      status: 'completed',
      call_type: 'inbound',
      started_at: call.startedAt,
      ended_at: call.endedAt || new Date().toISOString(),
      duration_seconds: call.duration || 0,
      cost_usd: call.cost || 0,
      transcript: call.transcript || '',
      summary: call.summary || '',
      sentiment: call.sentiment || 'neutral',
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
    console.log(`   Duration: ${call.duration}s`);
    
  } catch (error) {
    console.error('Error processing call ended webhook:', error);
    throw error;
  }
}
