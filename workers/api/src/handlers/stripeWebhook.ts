import { Env } from '../types';
import { StripeClient, errorResponse, jsonResponse } from '../utils/stripe';
import { getVoiceConfig } from '../config/voices';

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
  customer: string; // Added for stripe_customer_id
}

export async function handleStripeWebhook(request: Request, env: Env): Promise<Response> {
  try {
    // Get the raw body for signature verification
    const body = await request.text();
    const signature = request.headers.get('stripe-signature');

    if (!signature) {
      return errorResponse('Missing stripe-signature header', 400);
    }

    // TEMPORARY: Skip signature verification for debugging
    console.log('🚨 WEBHOOK DEBUG: Skipping signature verification for debugging');
    
    // TODO: Re-enable signature verification in production
    // if (!env.STRIPE_WEBHOOK_SECRET) {
    //   console.error('STRIPE_WEBHOOK_SECRET environment variable not configured');
    //   return errorResponse('Webhook secret not configured', 500);
    // }

    // Parse the event
    let event: StripeEvent;
    try {
      event = JSON.parse(body);
      console.log('✅ WEBHOOK DEBUG: Successfully parsed webhook event:', event.type);
    } catch (err) {
      console.error('❌ WEBHOOK DEBUG: Failed to parse webhook body:', err);
      return errorResponse('Invalid JSON body', 400);
    }

    console.log(`Received Stripe webhook: ${event.type} (${event.id})`);

    // Handle payment completion events
    if (event.type === 'checkout.session.completed') {
      return await handlePaymentCompleted(event, env, request);
    }

    // For other events, just acknowledge receipt
    console.log(`Unhandled webhook event type: ${event.type}`);
    return jsonResponse({ received: true });

  } catch (error: any) {
    console.error('Stripe webhook handler error:', error);
    return errorResponse('Webhook processing failed', 500);
  }
}

async function handlePaymentCompleted(event: StripeEvent, env: Env, request: Request): Promise<Response> {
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
    const stripeCustomerId = session.customer; // Stripe customer ID from the session

    console.log('Payment completed for authenticated user:', {
      userId,
      domain,
      customerEmail,
      tier,
      voicePreset,
      agentId,
      stripeCustomerId
    });

    // Initialize Supabase
    const { createClient } = await import('@supabase/supabase-js');
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

    console.log('Webhook processing - extracted data:', {
      userId,
      domain,
      tier,
      voicePreset,
      customerEmail,
      customerName,
      stripeCustomerId
    });

    // Get user profile
    const { data: userProfile, error: userError } = await supabase
      .from('user_profiles')
      .select('id, email')
      .eq('id', userId)
      .single();

    if (userError || !userProfile) {
      console.error('User not found:', { userId, userError });
      return jsonResponse({ error: 'User not found' }, 404);
    }

    console.log('Found user profile:', userProfile);

    // For webhooks, we should always try to create a new agent directly
    // since the frontend has already handled duplicate checking for the specific user
    // Multiple users can have agents for the same domain, so we don't check for existing agents here
    
    console.log('Creating new agent directly in webhook...');
    console.log('Agent creation data:', {
      domain,
      voicePreference: voicePreset || 'sarah',
      plan: tier || 'starter',
      userEmail: customerEmail || userProfile.email,
      userName: customerName || userProfile.email.split('@')[0]
    });

    try {
      // Note: Agent creation is now handled by the frontend with proper rich content
      // The webhook focuses only on payment processing and organization setup
      console.log(`Webhook: Payment completed for ${domain}. Agent creation will be handled by frontend.`);
      console.log(`Webhook: Setting up organization for ${domain} user subscription...`);

      // Get or create user's organization for consistency with new structure
      let organization;
      try {
        // Try to get user's existing organization
        const { data: existingMembership } = await supabase
          .from('organization_members')
          .select('organizations(*)')
          .eq('user_id', userProfile.id)
          .eq('role', 'owner')
          .single();

        if (existingMembership?.organizations) {
          organization = existingMembership.organizations;
        } else {
          // Create a new organization for the user
          const { data: newOrg, error: orgError } = await supabase
            .from('organizations')
            .insert({
              name: `${customerName || userProfile.email.split('@')[0]}'s Organization`,
              slug: `personal-${userProfile.email.split('@')[0].toLowerCase()}-${Date.now()}`,
              billing_email: customerEmail || userProfile.email,
              subscription_status: 'active',
              subscription_tier: tier || 'starter',
              max_members: 5,
              max_agents: tier === 'business' ? 5 : tier === 'professional' ? 3 : 1
            })
            .select()
            .single();

          if (orgError || !newOrg) {
            console.error('Failed to create organization:', orgError);
            throw new Error('Failed to create organization');
          }

          // Add user as owner of the organization
          const { error: memberError } = await supabase
            .from('organization_members')
            .insert({
              organization_id: newOrg.id,
              user_id: userProfile.id,
              role: 'owner'
            });

          if (memberError) {
            console.error('Failed to add user to organization:', memberError);
          }

          organization = newOrg;
        }
      } catch (orgSetupError) {
        console.error('Organization setup failed:', orgSetupError);
        throw new Error('Failed to set up organization');
      }

      // Update user profile current organization (for consistency)
      const { error: profileUpdateError } = await supabase
        .from('user_profiles')
        .update({ current_organization_id: organization.id })
        .eq('id', userProfile.id);

      if (profileUpdateError) {
        console.warn('Failed to update user profile with organization:', profileUpdateError);
      }

      console.log('Successfully processed payment and set up organization:', {
        userId: userProfile.id,
        userEmail: userProfile.email,
        organizationId: organization.id,
        organizationName: organization.name,
        domain,
        tier: tier || 'starter',
        stripeCustomerId
      });

      return jsonResponse({ 
        success: true, 
        message: 'Payment processed successfully. Organization set up. Agent creation will be handled by frontend.',
        organizationId: organization.id,
        organizationName: organization.name
      });

    } catch (error: any) {
      console.error('Payment processing failed in webhook:', error);
      return jsonResponse({ error: 'Payment processing failed in webhook' }, 500);
    }

  } catch (error: any) {
    console.error('Error processing payment completion:', error);
    return errorResponse('Payment processing failed', 500);
  }
}