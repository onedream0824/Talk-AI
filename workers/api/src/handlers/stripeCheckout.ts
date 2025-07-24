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
    const isLimited = await isRateLimited(env.CACHE, clientId, 'stripe-checkout', 1000, 3600); // 1000 requests per hour for development
    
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

    // Use success and cancel URLs from request body, or build defaults
    const successUrl = body.successUrl || `${url.protocol}//${url.host}/payment/success?siteId=${encodeURIComponent(pricePayload.siteId)}&sessionId={CHECKOUT_SESSION_ID}`;
    const cancelUrl = body.cancelUrl || `${url.protocol}//${url.host}/payment/cancel?siteId=${encodeURIComponent(pricePayload.siteId)}`;

    // Create Stripe checkout session
    let session;
    try {
      // Check if we have a Stripe product ID (new method with real products)
      if (pricePayload.stripeProductId) {
        console.log(`Using real Stripe product: ${pricePayload.stripeProductId} for tier: ${pricePayload.tier}`);
        
        // Get prices for this product
        const pricesResponse = await stripeClient.listPricesForProduct(pricePayload.stripeProductId);
        
        if (!pricesResponse.data || pricesResponse.data.length === 0) {
          throw new Error(`No active prices found for product ${pricePayload.stripeProductId}`);
        }

        // Find the appropriate price - look for recurring prices since this is a subscription service
        // First try to find a recurring price that matches the monthly amount
        const selectedPrice = pricesResponse.data.find((price: any) => 
          price.active && 
          price.type === 'recurring' && 
          price.unit_amount === pricePayload.monthlyPrice && 
          price.recurring?.interval === 'month'
        ) || pricesResponse.data.find((price: any) => 
          price.active && 
          price.type === 'recurring' && 
          price.recurring?.interval === 'month'
        ) || pricesResponse.data[0]; // Fallback to first active price

        if (!selectedPrice) {
          throw new Error(`No suitable price found for product ${pricePayload.stripeProductId}`);
        }

        console.log(`Using Stripe price ID: ${selectedPrice.id} (${selectedPrice.unit_amount} ${selectedPrice.currency}) - Type: ${selectedPrice.type}`);

        // Create checkout session with existing price ID - use subscription mode for recurring prices
        const mode = selectedPrice.type === 'recurring' ? 'subscription' : 'payment';
        
        session = await stripeClient.createCheckoutSessionWithPriceId({
          mode: mode,
          line_items: [
            {
              price: selectedPrice.id,
              quantity: 1,
            },
          ],
          success_url: successUrl,
          cancel_url: cancelUrl,
          metadata: {
            siteId: pricePayload.siteId,
            domain: pricePayload.domain,
            tier: pricePayload.tier,
            stripeProductId: pricePayload.stripeProductId,
            stripePriceId: selectedPrice.id,
            userId: body.metadata?.userId,
            voicePreset: body.metadata?.voicePreset || 'emma', // Forward voicePreset from frontend
          },
        });
      } else {
        // Fallback to legacy method (creating price on-the-fly)
        console.log(`Using legacy pricing method for tier: ${pricePayload.tier}`);
        
        const productName = `TalkAI ${pricePayload.tier.charAt(0).toUpperCase() + pricePayload.tier.slice(1)} Plan`;
        const productDescription = `Voice AI chat widget for ${pricePayload.domain}`;

        session = await stripeClient.createCheckoutSession({
          mode: 'payment',
          line_items: [
            {
              price_data: {
                currency: 'usd',
                product_data: {
                  name: productName,
                  description: productDescription,
                },
                unit_amount: pricePayload.monthlyPrice, // Use monthly price
              },
              quantity: 1,
            },
          ],
          success_url: successUrl,
          cancel_url: cancelUrl,
          metadata: {
            siteId: pricePayload.siteId,
            domain: pricePayload.domain,
            tier: pricePayload.tier,
            userId: body.metadata?.userId,
            voicePreset: body.metadata?.voicePreset || 'emma', // Forward voicePreset from frontend
          },
        });
      }
    } catch (error) {
      console.error('Stripe checkout session creation failed:', error);
      return errorResponse(
        `Failed to create payment session: ${error instanceof Error ? error.message : 'Unknown error'}`,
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