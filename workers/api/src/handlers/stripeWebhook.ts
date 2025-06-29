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
    siteId: string;
    vapiPlanId: string;
    domain: string;
    tier: string;
    voicePreset: string;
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
      return errorResponse('Webhook configuration error', 500);
    }

    // Verify the webhook signature
    const isValidSignature = await StripeClient.verifyWebhookSignature(
      body,
      signature,
      env.STRIPE_WEBHOOK_SECRET
    );

    if (!isValidSignature) {
      console.error('Invalid webhook signature');
      return errorResponse('Invalid signature', 400);
    }

    // Parse the event
    let event: StripeEvent;
    try {
      event = JSON.parse(body);
    } catch (error) {
      console.error('Failed to parse webhook body:', error);
      return errorResponse('Invalid JSON', 400);
    }

    // Log the received event for debugging
    console.log(`Received Stripe webhook: ${event.type} (${event.id})`);

    // Immediately acknowledge the webhook
    const acknowledgeResponse = jsonResponse({ received: true }, 200);

    // Process the event asynchronously (don't wait for completion)
    // This ensures we respond within Stripe's timeout requirements
    processStripeEvent(event, env).catch(error => {
      console.error('Error processing Stripe event:', error);
    });

    return acknowledgeResponse;

  } catch (error) {
    console.error('Unexpected error in stripe webhook handler:', error);
    return errorResponse('Internal server error', 500);
  }
}

/**
 * Process Stripe events asynchronously
 */
async function processStripeEvent(event: StripeEvent, env: Env): Promise<void> {
  try {
    switch (event.type) {
      case 'checkout.session.completed':
        await handleCheckoutSessionCompleted(event, env);
        break;
      
      case 'payment_intent.succeeded':
        console.log(`Payment succeeded for session: ${event.data.object.id}`);
        // Additional payment confirmation logic could go here
        break;
      
      case 'payment_intent.payment_failed':
        console.log(`Payment failed for session: ${event.data.object.id}`);
        // Handle failed payments (e.g., notify user, clean up resources)
        break;
      
      default:
        console.log(`Unhandled event type: ${event.type}`);
    }
  } catch (error) {
    console.error(`Error processing event ${event.type} (${event.id}):`, error);
    throw error; // Re-throw to be caught by the calling function
  }
}

/**
 * Handle successful checkout session completion
 */
async function handleCheckoutSessionCompleted(event: StripeEvent, env: Env): Promise<void> {
  const session = event.data.object as StripeCheckoutSession;
  
  console.log(`Processing checkout session completed: ${session.id}`);
  
  // Validate session data
  if (!session.metadata || !session.metadata.siteId || !session.metadata.vapiPlanId) {
    console.error('Missing required metadata in checkout session:', session.id);
    return;
  }

  // Check if this session has already been processed (idempotency)
  if (env.CACHE) {
    const processedKey = `processed_session:${session.id}`;
    const alreadyProcessed = await env.CACHE.get(processedKey);
    
    if (alreadyProcessed) {
      console.log(`Session ${session.id} already processed, skipping`);
      return;
    }
    
    // Mark as processed (TTL: 7 days)
    await env.CACHE.put(processedKey, 'true', { expirationTtl: 7 * 24 * 3600 });
  }

  // Extract metadata
  const { siteId, vapiPlanId, domain, tier, voicePreset } = session.metadata;
  const customerEmail = session.customer_details?.email;
  const customerName = session.customer_details?.name;

  // Prepare provisioning job payload
  const provisioningJob = {
    sessionId: session.id,
    siteId,
    vapiPlanId,
    domain,
    tier,
    voicePreset,
    customerEmail,
    customerName,
    amountPaid: session.amount_total,
    currency: session.currency,
    timestamp: new Date().toISOString(),
  };

  // Enqueue provisioning job
  if (env.PROVISION_QUEUE) {
    try {
      await env.PROVISION_QUEUE.send(provisioningJob);
      console.log(`Provisioning job enqueued for session ${session.id}`);
    } catch (error) {
      console.error(`Failed to enqueue provisioning job for session ${session.id}:`, error);
      throw error;
    }
  } else {
    console.warn('PROVISION_QUEUE not configured, provisioning job not enqueued');
    
    // Fallback: log the provisioning data for manual processing
    console.log('Provisioning data (manual processing required):', JSON.stringify(provisioningJob, null, 2));
  }

  // Log successful processing
  console.log(`Successfully processed checkout session: ${session.id} for site: ${siteId}`);
} 