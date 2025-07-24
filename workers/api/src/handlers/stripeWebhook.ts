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
      // Generate unique agent ID
      const timestamp = Date.now();
      const sanitizedDomain = domain.replace(/[^a-zA-Z0-9]/g, '_');
      const agentId = `agent_${sanitizedDomain}_${timestamp}`;

      // For production, scrape the domain content
      let scrapedContent = '';
      try {
        const url = new URL(request.url);
        const workerBaseUrl = `${url.protocol}//${url.host}`;
        const scrapeResponse = await fetch(`${workerBaseUrl}/api/scrape?url=${encodeURIComponent(`https://${domain}`)}`);
        if (scrapeResponse.ok) {
          const scrapeData = await scrapeResponse.json();
          scrapedContent = scrapeData.content || '';
        }
      } catch (scrapeError) {
        console.warn('Could not scrape domain content:', scrapeError);
        scrapedContent = `Website content for ${domain} - a business that provides services to customers.`;
      }

      // Create VAPI assistant
      const voiceConfig = voicePreset === 'james' ? {
        provider: '11labs',
        voiceId: '21m00Tcm4TlvDq8ikWAM', // Male voice
      } : voicePreset === 'emma' ? {
        provider: '11labs',
        voiceId: 'EXAVITQu4vr4xnSDxMaL', // Female voice
      } : {
        provider: '11labs', 
        voiceId: 'EXAVITQu4vr4xnSDxMaL', // Default to female
      };

      const assistantResponse = await fetch('https://api.vapi.ai/assistant', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${env.VAPI_PROD_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: `${domain} Voice Assistant`,
          model: {
            provider: 'openai',
            model: 'gpt-4o-mini',
            temperature: 0.7,
            maxTokens: 250,
            messages: [
              {
                role: 'system',
                content: `You are a helpful customer service assistant for ${domain}. Use this information about the business: ${scrapedContent.substring(0, 1000)}. Keep responses concise and helpful.`
              }
            ]
          },
          voice: voiceConfig,
          firstMessage: `Hi! Welcome to ${domain}. How can I help you today?`,
          transcriber: {
            provider: 'deepgram',
            model: 'nova-2',
            language: 'en-US',
          },
        }),
      });

      if (!assistantResponse.ok) {
        const errorText = await assistantResponse.text();
        console.error('VAPI assistant creation failed:', {
          status: assistantResponse.status,
          error: errorText
        });
        throw new Error(`VAPI assistant creation failed: ${assistantResponse.status} - ${errorText}`);
      }

      const assistantData = await assistantResponse.json();
      const assistantId = assistantData.id;

      console.log('VAPI assistant created:', assistantId);

      // Generate widget code
      const widgetCode = `<script src="https://unpkg.com/@vapi-ai/client-sdk-react/dist/embed/widget.umd.js" async type="text/javascript"></script>
<vapi-widget 
  public-key="${env.VAPI_PUBLIC_KEY}" 
  assistant-id="${assistantId}" 
  mode="voice" 
  theme="light" 
  size="compact" 
  radius="large" 
  base-color="#ffffff" 
  accent-color="#7e04ad" 
  button-base-color="#000000" 
  button-accent-color="#ffffff" 
  position="bottom-right" 
  main-label="Talk with ${domain}" 
  start-button-text="Start" 
  end-button-text="End Call" 
  require-consent="true" 
  local-storage-key="${domain}_widget_consent" 
  show-transcript="true">
</vapi-widget>`;

      // Store in Supabase - linked to authenticated user
      const { error: insertError } = await supabase
        .from('voice_agents')
        .insert({
          agent_id: agentId,
          vapi_assistant_id: assistantId,
          domain: domain,
          user_id: userProfile.id, // Authenticated user ID
          voice_preference: voicePreset || 'sarah',
          plan: tier || 'starter',
          customer_name: customerName,
          customer_email: customerEmail,
          widget_code: widgetCode,
          first_message: `Hi! Welcome to ${domain}. How can I help you today?`,
          scraped_content: scrapedContent,
          stripe_session_id: session.id,
          stripe_customer_id: stripeCustomerId,
          status: 'active',
          content_source: 'scraping',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        });

      if (insertError) {
        console.error('Database insertion failed:', insertError);
        throw new Error(`Database insertion failed: ${insertError.message}`);
      }

      console.log('Successfully created agent in webhook:', {
        agentId,
        assistantId,
        userId: userProfile.id,
        userEmail: userProfile.email,
        domain,
        stripeCustomerId
      });

      return jsonResponse({ 
        success: true, 
        message: 'Agent created successfully via webhook',
        agentId: agentId 
      });

    } catch (error: any) {
      console.error('Agent creation failed in webhook:', error);
      return jsonResponse({ error: 'Agent creation failed in webhook' }, 500);
    }

  } catch (error: any) {
    console.error('Error processing payment completion:', error);
    return errorResponse('Payment processing failed', 500);
  }
}