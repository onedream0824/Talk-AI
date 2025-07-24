import { Env } from '../types';
import { createStripeClient } from '../utils/stripe';
import { createClient } from '@supabase/supabase-js';

interface CustomerPortalRequest {
  returnUrl?: string;
}

export async function handleStripeCustomerPortal(request: Request, env: Env): Promise<Response> {
  try {
    // Get authenticated user from JWT token
    const authHeader = request.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return Response.json({ 
        error: 'Missing or invalid Authorization header' 
      }, { status: 401 });
    }

    // Initialize Supabase with service role for auth verification
    const supabase = createClient(
      env.SUPABASE_URL!,
      env.SUPABASE_SERVICE_KEY!
    );

    // Verify the JWT token and get user
    const jwt = authHeader.substring(7);
    console.log('Customer portal: JWT token length:', jwt.length);
    console.log('Customer portal: JWT token preview:', jwt.substring(0, 50) + '...');
    
    const { data: { user }, error: authError } = await supabase.auth.getUser(jwt);
    
    console.log('Customer portal: Auth verification result:', { 
      hasUser: !!user, 
      userId: user?.id, 
      userEmail: user?.email,
      authError: authError?.message 
    });
    
    if (authError || !user) {
      console.error('Customer portal: Auth verification failed:', authError);
      return Response.json({ 
        error: 'Invalid or expired authentication token' 
      }, { status: 401 });
    }

    // Parse request body
    const body: CustomerPortalRequest = await request.json().catch(() => ({}));
    
    // Get user's voice agent to find their Stripe customer ID
    console.log('Looking for voice agent for user:', user.id);
    const { data: voiceAgent, error: agentError } = await supabase
      .from('voice_agents')
      .select('stripe_session_id, customer_email, stripe_customer_id')
      .eq('user_id', user.id)
      .single();

    console.log('Voice agent query result:', { voiceAgent, agentError });

    if (agentError || !voiceAgent) {
      console.log('No voice agent found for user:', user.id, agentError);
      return Response.json({ 
        error: 'No active subscription found' 
      }, { status: 404 });
    }

    // Initialize Stripe client
    const stripeClient = createStripeClient(env);

    let customerId = voiceAgent.stripe_customer_id;

    // If we don't have a stored customer ID, try to find it by email
    if (!customerId && voiceAgent.customer_email) {
      try {
        const customers = await stripeClient.searchCustomers(voiceAgent.customer_email);
        if (customers.data && customers.data.length > 0) {
          customerId = customers.data[0].id;
          
          // Store the customer ID for future use
          await supabase
            .from('voice_agents')
            .update({ stripe_customer_id: customerId })
            .eq('user_id', user.id);
        }
      } catch (error) {
        console.warn('Could not search for customer:', error);
      }
    }

    if (!customerId) {
      return Response.json({ 
        error: 'No Stripe customer found. Please contact support.' 
      }, { status: 404 });
    }

    // Create Customer Portal session
    const url = new URL(request.url);
    const defaultReturnUrl = `${url.protocol}//${url.host}/dashboard?section=settings`;
    const returnUrl = body.returnUrl || defaultReturnUrl;

    const session = await stripeClient.createCustomerPortalSession(customerId, returnUrl);

    console.log('Created customer portal session:', {
      userId: user.id,
      customerId,
      sessionId: session.id
    });

    return Response.json({
      success: true,
      portalUrl: session.url
    });

  } catch (error: any) {
    console.error('Customer portal creation error:', error);
    return Response.json({ 
      error: 'Failed to create customer portal session', 
      details: error.message 
    }, { status: 500 });
  }
} 