import { Env, StripeCheckoutRequest, StripeCheckoutResponse } from '../types';
import { createStripeClient, verifyPriceJWT, jsonResponse, errorResponse } from '../utils/stripe';
import { isRateLimited, getClientId } from '../utils/rateLimit';

export async function handleStripeCheckout(request: Request, env: Env): Promise<Response> {
  try {
    // Rate limiting check
    if (!env.CACHE) {
      return errorResponse('Service temporarily unavailable', 503);
    }
    
    const clientId = getClientId(request);
    const isLimited = await isRateLimited(env.CACHE, clientId, 'stripe-checkout', 10, 3600); // 10 requests per hour
    
    if (isLimited) {
      return errorResponse(
        'Rate limit exceeded. Please try again later.',
        429
      );
    }

    // Parse request body
    let body: StripeCheckoutRequest;
    try {
      body = await request.json();
    } catch (error) {
      return errorResponse('Invalid JSON in request body', 400);
    }

    // Validate required fields
    if (!body.priceToken) {
      return errorResponse('Missing required field: priceToken', 400);
    }

    // Verify price JWT
    let pricePayload;
    try {
      pricePayload = await verifyPriceJWT(body.priceToken, env);
    } catch (error) {
      return errorResponse(
        `Invalid price token: ${error instanceof Error ? error.message : 'Unknown error'}`,
        400
      );
    }

    // Initialize Stripe client
    let stripeClient;
    try {
      stripeClient = createStripeClient(env);
    } catch (error) {
      console.error('Failed to initialize Stripe client:', error);
      return errorResponse('Payment service configuration error', 500);
    }

    // Extract base URL from request for success/cancel URLs
    const url = new URL(request.url);
    const baseUrl = `${url.protocol}//${url.host}`;
    
    // Build success and cancel URLs with siteId
    const successUrl = `${baseUrl}/payment/success?siteId=${encodeURIComponent(pricePayload.siteId)}&sessionId={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `${baseUrl}/payment/cancel?siteId=${encodeURIComponent(pricePayload.siteId)}`;

    // Create product name based on plan
    const productName = `TalkAI ${pricePayload.tier.charAt(0).toUpperCase() + pricePayload.tier.slice(1)} Plan`;
    const productDescription = `Voice AI chat widget for ${pricePayload.domain} (${pricePayload.voicePreset} voice preset)`;

    // Create Stripe checkout session
    let session;
    try {
      session = await stripeClient.createCheckoutSession({
        mode: 'payment',
        line_items: [
          {
            price_data: {
              currency: pricePayload.currency.toLowerCase(),
              product_data: {
                name: productName,
                description: productDescription,
              },
              unit_amount: pricePayload.amount, // amount is already in cents
            },
            quantity: 1,
          },
        ],
        success_url: successUrl,
        cancel_url: cancelUrl,
        metadata: {
          siteId: pricePayload.siteId,
          vapiPlanId: pricePayload.vapiPlanId,
          domain: pricePayload.domain,
          tier: pricePayload.tier,
          voicePreset: pricePayload.voicePreset,
        },
      });
    } catch (error) {
      console.error('Stripe checkout session creation failed:', error);
      return errorResponse(
        'Failed to create payment session. Please try again.',
        500
      );
    }

    // Check Accept header to determine response format
    const acceptHeader = request.headers.get('Accept') || '';
    const wantsJson = acceptHeader.includes('application/json');

    if (wantsJson) {
      // Return JSON response with session details
      const response: StripeCheckoutResponse = {
        sessionUrl: session.url,
        sessionId: session.id,
      };
      return jsonResponse(response);
    } else {
      // Return 303 redirect to Stripe checkout
      return new Response(null, {
        status: 303,
        headers: {
          Location: session.url,
        },
      });
    }

  } catch (error) {
    console.error('Unexpected error in stripe checkout handler:', error);
    return errorResponse('Internal server error', 500);
  }
} 