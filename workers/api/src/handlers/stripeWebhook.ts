import { Env } from '../types';
import { StripeClient, errorResponse, jsonResponse } from '../utils/stripe';

interface StripeEvent {
  id: string;
  type: string;
  data: {
    object: any;
  };
  created: number;
  livemode: boolean;
  pending_webhooks: number;
  request: {
    id: string;
    idempotency_key?: string;
  };
}

interface StripeCheckoutSession {
  id: string;
  object: 'checkout.session';
  amount_total: number;
  currency: string;
  customer_details: {
    email?: string;
    name?: string;
  };
  metadata: {
    userId: string;           // Authenticated user ID from Supabase
    domain: string;
    tier: string;
    voicePreset: string;
    agentId?: string;         // May be present if agent was pre-created
  };
  payment_status: string;
  status: string;
}

export async function handleStripeWebhook(request: Request, env: Env): Promise<Response> {
  try {
    // Get the raw body for signature verification
    const body = await request.text();
    const signature = request.headers.get('stripe-signature');

    if (!signature) {
      return errorResponse('Missing stripe-signature header', 400);
    }

    if (!env.STRIPE_WEBHOOK_SECRET) {
      console.error('STRIPE_WEBHOOK_SECRET environment variable not configured');
      return errorResponse('Webhook secret not configured', 500);
    }

    // Verify webhook signature
    const isValidSignature = await StripeClient.verifyWebhookSignature(
      body,
      signature,
      env.STRIPE_WEBHOOK_SECRET
    );

    if (!isValidSignature) {
      console.error('Invalid webhook signature');
      return errorResponse('Invalid signature', 401);
    }

    // Parse the event
    const event: StripeEvent = JSON.parse(body);
    console.log(`Received Stripe webhook: ${event.type} (${event.id})`);

    // Handle payment completion events
    if (event.type === 'checkout.session.completed' || event.type === 'invoice.payment_succeeded') {
      return await handlePaymentCompleted(event, env);
    }

    // For other events, just acknowledge receipt
    console.log(`Unhandled webhook event type: ${event.type}`);
    return jsonResponse({ received: true });

  } catch (error: any) {
    console.error('Stripe webhook handler error:', error);
    return errorResponse('Webhook processing failed', 500);
  }
}

async function handlePaymentCompleted(event: StripeEvent, env: Env): Promise<Response> {
  try {
    const session = event.data.object as StripeCheckoutSession;
    
    console.log('Processing payment completion:', {
      sessionId: session.id,
      customerEmail: session.customer_details?.email,
      metadata: session.metadata
    });

    // Validate required metadata
    if (!session.metadata?.userId || !session.metadata?.domain) {
      console.error('Missing required metadata in Stripe session:', session.metadata);
      return errorResponse('Invalid session metadata', 400);
    }

    const { userId, domain, tier, voicePreset, agentId } = session.metadata;
    const customerEmail = session.customer_details?.email;
    const customerName = session.customer_details?.name;

    console.log('Payment completed for authenticated user:', {
      userId,
      domain,
      customerEmail,
      tier,
      voicePreset,
      agentId
    });

    // Initialize Supabase
    const { createClient } = await import('@supabase/supabase-js');
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

    // Verify the user exists
    const { data: userProfile, error: userError } = await supabase
      .from('user_profiles')
      .select('id, email')
      .eq('id', userId)
      .single();

    if (userError || !userProfile) {
      console.error('User not found for payment:', { userId, error: userError });
      return errorResponse('User not found', 404);
    }

    console.log('Verified user for payment:', userProfile.email);

    // Check if agent already exists and is active
    const { data: existingAgent, error: agentError } = await supabase
      .from('voice_agents')
      .select('agent_id, status, stripe_session_id')
      .eq('user_id', userId)
      .eq('domain', domain)
      .single();

    if (agentError && agentError.code !== 'PGRST116') {
      console.error('Error checking for existing agent:', agentError);
      return errorResponse('Database query failed', 500);
    }

    if (existingAgent) {
      if (existingAgent.status === 'active') {
        console.log('Agent already active for user/domain:', {
          agentId: existingAgent.agent_id,
          userId,
          domain
        });
        return jsonResponse({ 
          success: true, 
          message: 'Agent already active',
          agentId: existingAgent.agent_id
        });
      }

      // Agent exists but not active - activate it
      console.log('Activating existing agent:', existingAgent.agent_id);
      
      const { error: updateError } = await supabase
        .from('voice_agents')
        .update({
          status: 'active',
          stripe_session_id: session.id,
          customer_email: customerEmail,
          customer_name: customerName,
          plan: tier,
          updated_at: new Date().toISOString()
        })
        .eq('agent_id', existingAgent.agent_id);

      if (updateError) {
        console.error('Failed to activate existing agent:', updateError);
        return errorResponse('Agent activation failed', 500);
      }

      console.log('Successfully activated existing agent:', existingAgent.agent_id);
      return jsonResponse({ 
        success: true, 
        message: 'Agent activated',
        agentId: existingAgent.agent_id
      });
    }

    // No existing agent - this shouldn't happen with the new flow
    // but we'll handle it gracefully by creating one
    console.log('No existing agent found for user/domain, creating new one');

    try {
      // Create agent via the authenticated endpoint
      const agentResponse = await fetch(`${env.WORKER_URL}/api/create-voice-agent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${env.SUPABASE_SERVICE_KEY}` // Use service key for internal calls
        },
        body: JSON.stringify({
          domain,
          voicePreference: voicePreset || 'sarah',
          plan: tier || 'starter',
          userEmail: customerEmail || userProfile.email,
          userName: customerName || userProfile.email.split('@')[0]
        })
      });

      if (!agentResponse.ok) {
        const errorText = await agentResponse.text();
        console.error('Agent creation failed in webhook:', agentResponse.status, errorText);
        throw new Error(`Agent creation failed: ${agentResponse.status}`);
      }

      const agentData = await agentResponse.json();
      
      // Update the agent with payment information
      const { error: paymentUpdateError } = await supabase
        .from('voice_agents')
        .update({
          stripe_session_id: session.id,
          customer_email: customerEmail,
          customer_name: customerName,
          plan: tier,
          updated_at: new Date().toISOString()
        })
        .eq('agent_id', agentData.agentId);

      if (paymentUpdateError) {
        console.warn('Failed to update agent with payment info:', paymentUpdateError);
        // Don't fail the webhook - agent was created successfully
      }

      console.log('Successfully created and activated agent via webhook:', agentData.agentId);
      return jsonResponse({ 
        success: true, 
        message: 'Agent created and activated',
        agentId: agentData.agentId
      });

    } catch (createError: any) {
      console.error('Failed to create agent in webhook:', createError);
      return errorResponse('Agent creation failed', 500);
    }

  } catch (error: any) {
    console.error('Error processing payment completion:', error);
    return errorResponse('Payment processing failed', 500);
  }
} 