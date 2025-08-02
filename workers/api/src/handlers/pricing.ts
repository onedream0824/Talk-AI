import { Env, PricingRequest, PricingResponse, ErrorResponse, PricingTier } from '../types';
import { getClientId, isRateLimited, createRateLimitResponse } from '../utils/rateLimit';
import { signJWT } from '../utils/jwt';

/**
 * Simplified pricing configuration - Static daily rates based on conversation limits
 * Now includes real Stripe product IDs for integration
 */
const PRICING_TIERS: PricingTier[] = [
  { 
    name: 'starter', 
    conversationLimit: 100, 
    agentLimit: 1, // 1 voice agent
    dailyPrice: 500, // $5.00/day
    monthlyPrice: 15000, // $150/month (30 days)
    description: 'Perfect for small websites',
    stripeProductId: 'prod_Safgj38g956f1q' // Real Stripe product ID
  },
  { 
    name: 'professional', 
    conversationLimit: 500, 
    agentLimit: 3, // Up to 3 voice agents
    dailyPrice: 2000, // $20.00/day
    monthlyPrice: 60000, // $600/month (30 days)
    description: 'Ideal for growing businesses',
    stripeProductId: 'prod_SafgtkMbkPpjSh' // Real Stripe product ID
  },
  { 
    name: 'business', 
    conversationLimit: 1000, 
    agentLimit: 5, // Up to 5 voice agents
    dailyPrice: 3000, // $30.00/day
    monthlyPrice: 90000, // $900/month (30 days)
    description: 'Perfect for scaling companies',
    stripeProductId: 'prod_SafhQrdJwv577g' // Real Stripe product ID
  },
  { 
    name: 'enterprise', 
    conversationLimit: -1, // Unlimited
    agentLimit: -1, // Unlimited voice agents
    dailyPrice: -1, // Contact us
    monthlyPrice: -1, // Contact us
    description: 'Custom solutions for enterprise'
    // No Stripe product ID for enterprise (contact sales)
  }
];

/**
 * Main pricing engine handler
 */
export async function handlePricing(request: Request, env: Env): Promise<Response> {
  try {
    // Rate limiting check
    const clientId = getClientId(request);
    if (env.CACHE && await isRateLimited(env.CACHE, clientId)) {
      return createRateLimitResponse();
    }

    // Parse request body
    const body = await request.json() as PricingRequest;
    
    if (!body.domain || !body.selectedPlan) {
      return createErrorResponse('Domain and selectedPlan are required', 400);
    }

    // Validate plan selection
    const tier = PRICING_TIERS.find(t => t.name === body.selectedPlan);
    if (!tier) {
      return createErrorResponse('Invalid plan selection. Must be: starter, professional, business, or enterprise', 400);
    }

    // For enterprise, return contact info instead of pricing
    if (tier.name === 'enterprise') {
      const response: PricingResponse = {
        domain: body.domain,
        tier: tier.name,
        conversationLimit: tier.conversationLimit,
        dailyPrice: tier.dailyPrice,
        monthlyPrice: tier.monthlyPrice,
        description: tier.description,
        isEnterprise: true,
        contactRequired: true,
        priceJWT: null, // No JWT for enterprise
      };

      return new Response(JSON.stringify(response), {
        headers: {
          'Content-Type': 'application/json',
        },
      });
    }

    // Check JWT_SECRET is available (required for signing)
    if (!env.JWT_SECRET) {
      console.error('JWT_SECRET environment variable is required for pricing');
      return createErrorResponse('Service configuration error', 500);
    }

    console.log('JWT_SECRET is available:', !!env.JWT_SECRET, 'Length:', env.JWT_SECRET?.length || 0);

    // Step 1: Sign pricePayload JWT for Stripe metadata
    const pricePayload = {
      domain: body.domain,
      tier: tier.name,
      conversationLimit: tier.conversationLimit,
      dailyPrice: tier.dailyPrice,
      monthlyPrice: tier.monthlyPrice,
      stripeProductId: tier.stripeProductId, // Include real Stripe product ID
      siteId: body.domain, // Use domain as siteId for now
      timestamp: Date.now(),
      exp: Math.floor(Date.now() / 1000) + (60 * 60), // 1 hour expiration
    };

    const priceJWT = await signJWT(pricePayload, env.JWT_SECRET);

    const response: PricingResponse = {
      domain: body.domain,
      tier: tier.name,
      conversationLimit: tier.conversationLimit,
      dailyPrice: tier.dailyPrice,
      monthlyPrice: tier.monthlyPrice,
      description: tier.description,
      isEnterprise: false,
      contactRequired: false,
      priceJWT,
      stripeProductId: tier.stripeProductId, // Include in response
    };

    return new Response(JSON.stringify(response), {
      headers: {
        'Content-Type': 'application/json',
      },
    });

  } catch (error) {
    console.error('Pricing engine error:', error);
    return createErrorResponse('Internal server error', 500);
  }
}

/**
 * Get all available pricing tiers
 */
export function getPricingTiers(): PricingTier[] {
  return PRICING_TIERS;
}

/**
 * Create error response
 */
function createErrorResponse(message: string, status: number): Response {
  const errorResponse: ErrorResponse = {
    error: status === 400 ? 'Bad Request' : status === 404 ? 'Not Found' : 'Internal Server Error',
    message: message,
    code: status,
  };
  
  return new Response(JSON.stringify(errorResponse), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  });
} 