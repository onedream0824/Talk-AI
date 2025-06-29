import { Env, DomainLookupResponse, ErrorResponse } from '../types';
import { validateDomain } from '../utils/domainValidator';
import { getClientId, isRateLimited, createRateLimitResponse } from '../utils/rateLimit';
import { fetchDomainTraffic, processDomainTrafficData } from '../services/domainTrafficService';

/**
 * Cache configuration
 */
const CACHE_TTL = 12 * 60 * 60; // 12 hours in seconds
const CACHE_PREFIX = 'traffic:';

/**
 * Main domain lookup handler
 */
export async function handleDomainLookup(request: Request, env: Env): Promise<Response> {
  try {
    // Extract domain from query parameters
    const url = new URL(request.url);
    const domain = url.searchParams.get('domain');
    
    if (!domain) {
      return createErrorResponse('Domain parameter is required', 400);
    }
    
    // Rate limiting check - only if CACHE is available
    if (env.CACHE) {
      const clientId = getClientId(request);
      if (await isRateLimited(env.CACHE, clientId)) {
        return createRateLimitResponse();
      }
    }
    
    // Validate domain first - return 400 for invalid domains
    console.log(`Validating domain: ${domain}`);
    const validationResult = await validateDomain(domain);
    
    if (!validationResult.isValid) {
      return createErrorResponse(validationResult.error || 'Invalid domain format', 400);
    }
    
    // Check cache after validation - only if CACHE is available
    let cachedResult = null;
    const cacheKey = `${CACHE_PREFIX}${domain.toLowerCase()}`;
    
    if (env.CACHE) {
      cachedResult = await env.CACHE.get(cacheKey);
      
      if (cachedResult) {
        console.log(`Cache hit for domain: ${domain}`);
        return new Response(cachedResult, {
          headers: {
            'Content-Type': 'application/json',
            'X-Cache': 'HIT',
          },
        });
      }
    }
    
    // Fetch traffic data
    console.log(`Fetching traffic data for domain: ${domain}`);
    const trafficData = await fetchDomainTraffic(domain);
    
    if (!trafficData) {
      const response: DomainLookupResponse = {
        valid: true,
        monthlyVisits: 0,
        locale: 'unknown',
      };
      
      return new Response(JSON.stringify(response), {
        headers: {
          'Content-Type': 'application/json',
          'X-Cache': 'MISS',
        },
      });
    }
    
    // Process traffic data
    const processedData = processDomainTrafficData(trafficData);
    
    const response: DomainLookupResponse = {
      valid: true,
      monthlyVisits: processedData.monthlyVisits,
      locale: processedData.locale,
      visitDuration: processedData.visitDuration,
    };
    
    const responseJson = JSON.stringify(response);
    
    // Cache the result - only if CACHE is available
    if (env.CACHE) {
      try {
        await env.CACHE.put(cacheKey, responseJson, {
          expirationTtl: CACHE_TTL,
        });
        console.log(`Cached result for domain: ${domain}`);
      } catch (error) {
        console.error('Failed to cache result:', error);
        // Continue without caching
      }
    }
    
    return new Response(responseJson, {
      headers: {
        'Content-Type': 'application/json',
        'X-Cache': 'MISS',
      },
    });
    
  } catch (error) {
    console.error('Domain lookup error:', error);
    return createErrorResponse('Internal server error', 500);
  }
}

/**
 * Create error response
 */
function createErrorResponse(message: string, status: number): Response {
  const errorResponse: ErrorResponse = {
    error: 'Bad Request',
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