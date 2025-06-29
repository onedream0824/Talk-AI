import { Env, PricingRequest, PricingResponse, ErrorResponse, DomainLookupResponse, PricingTier, VoicePresetMultiplier } from '../types';
import { getClientId, isRateLimited, createRateLimitResponse } from '../utils/rateLimit';
import { signJWT } from '../utils/jwt';

/**
 * Pricing configuration
 */
const PRICING_TIERS: PricingTier[] = [
  { name: 'starter', minVisits: 0, maxVisits: 10000, basePrice: 2900 }, // $29.00
  { name: 'growth', minVisits: 10001, maxVisits: 100000, basePrice: 9900 }, // $99.00
  { name: 'scale', minVisits: 100001, maxVisits: Infinity, basePrice: 29900 }, // $299.00
];

const VOICE_MULTIPLIERS: VoicePresetMultiplier = {
  standard: 1.0,
  neural: 1.3,
  premium: 1.6,
};

const CACHE_PREFIX = 'traffic:';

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
    
    if (!body.domain || !body.voicePreset) {
      return createErrorResponse('Domain and voicePreset are required', 400);
    }

    // Validate voice preset
    if (!Object.keys(VOICE_MULTIPLIERS).includes(body.voicePreset)) {
      return createErrorResponse('Invalid voice preset. Must be: standard, neural, or premium', 400);
    }

    // Step 1: Retrieve traffic usage from KV
    const trafficData = await getTrafficFromKV(env.CACHE, body.domain);
    
    if (!trafficData) {
      return createErrorResponse('Domain not found. Please run domain lookup first.', 404);
    }

    // Step 2: Compute plan tier from traffic rules
    const tier = computePlanTier(trafficData.monthlyVisits);
    
    // Step 3: Apply voice preset multiplier
    const pricingResult = applyVoiceMultiplier(tier, body.voicePreset);
    
    // Step 4: Sign pricePayload JWT for Stripe metadata
    const pricePayload = {
      domain: body.domain,
      monthlyVisits: trafficData.monthlyVisits,
      tier: tier.name,
      voicePreset: body.voicePreset,
      basePrice: tier.basePrice,
      finalPrice: pricingResult.finalPrice,
      multiplier: pricingResult.multiplier,
      timestamp: Date.now(),
      exp: Math.floor(Date.now() / 1000) + (60 * 60), // 1 hour expiration
    };

    const priceJWT = await signJWT(pricePayload, env.JWT_SECRET || 'fallback-secret');

    const response: PricingResponse = {
      domain: body.domain,
      monthlyVisits: trafficData.monthlyVisits,
      tier: tier.name,
      voicePreset: body.voicePreset,
      basePrice: tier.basePrice,
      finalPrice: pricingResult.finalPrice,
      multiplier: pricingResult.multiplier,
      priceJWT,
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
 * Retrieve traffic usage from KV store
 */
async function getTrafficFromKV(cache: KVNamespace | undefined, domain: string): Promise<DomainLookupResponse | null> {
  if (!cache) {
    console.warn('KV cache not available');
    return null;
  }

  try {
    const cacheKey = `${CACHE_PREFIX}${domain.toLowerCase()}`;
    const cachedResult = await cache.get(cacheKey);
    
    if (!cachedResult) {
      console.log(`No traffic data found for domain: ${domain}`);
      return null;
    }

    const trafficData = JSON.parse(cachedResult) as DomainLookupResponse;
    
    if (!trafficData.valid) {
      console.log(`Invalid domain data for: ${domain}`);
      return null;
    }

    return trafficData;
  } catch (error) {
    console.error('Error retrieving traffic data from KV:', error);
    return null;
  }
}

/**
 * Compute plan tier based on monthly visits
 */
function computePlanTier(monthlyVisits: number): PricingTier {
  for (const tier of PRICING_TIERS) {
    if (monthlyVisits >= tier.minVisits && monthlyVisits <= tier.maxVisits) {
      return tier;
    }
  }
  
  // Fallback to scale tier for very high traffic
  return PRICING_TIERS[PRICING_TIERS.length - 1];
}

/**
 * Apply voice preset multiplier to base pricing
 */
function applyVoiceMultiplier(tier: PricingTier, voicePreset: keyof VoicePresetMultiplier): { finalPrice: number; multiplier: number } {
  const multiplier = VOICE_MULTIPLIERS[voicePreset];
  const finalPrice = Math.round(tier.basePrice * multiplier);
  
  return {
    finalPrice,
    multiplier,
  };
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