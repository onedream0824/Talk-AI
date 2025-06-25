import { RateLimitInfo } from '../types';

/**
 * Rate limiting configuration
 */
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute window
const RATE_LIMIT_MAX_REQUESTS = 10; // 10 requests per minute
const MIN_KV_TTL = 60; // Cloudflare KV minimum TTL

/**
 * Get client identifier from request (IP address)
 */
export function getClientId(request: Request): string {
  const clientIP = request.headers.get('CF-Connecting-IP') || 
                   request.headers.get('X-Forwarded-For') || 
                   'unknown';
  return `rate_limit:${clientIP}`;
}

/**
 * Check if request should be rate limited
 */
export async function isRateLimited(kv: KVNamespace, clientId: string): Promise<boolean> {
  try {
    const rateLimitData = await kv.get(clientId);
    
    if (!rateLimitData) {
      // First request from this client
      const newData: RateLimitInfo = {
        count: 1,
        windowStart: Date.now(),
        lastRequest: Date.now()
      };
      
      // Use minimum TTL of 60 seconds for KV
      await kv.put(clientId, JSON.stringify(newData), { expirationTtl: MIN_KV_TTL });
      return false;
    }
    
    const data: RateLimitInfo = JSON.parse(rateLimitData);
    const now = Date.now();
    
    // Check if we're in a new window
    if (now - data.windowStart > RATE_LIMIT_WINDOW) {
      // Reset window
      const newData: RateLimitInfo = {
        count: 1,
        windowStart: now,
        lastRequest: now
      };
      
      await kv.put(clientId, JSON.stringify(newData), { expirationTtl: MIN_KV_TTL });
      return false;
    }
    
    // Check if rate limit exceeded
    if (data.count >= RATE_LIMIT_MAX_REQUESTS) {
      return true;
    }
    
    // Increment counter
    const updatedData: RateLimitInfo = {
      ...data,
      count: data.count + 1,
      lastRequest: now
    };
    
    await kv.put(clientId, JSON.stringify(updatedData), { expirationTtl: MIN_KV_TTL });
    return false;
    
  } catch (error) {
    console.error('Rate limit check error:', error);
    // On error, allow the request to proceed
    return false;
  }
}

/**
 * Create rate limit exceeded response
 */
export function createRateLimitResponse(): Response {
  return new Response(
    JSON.stringify({
      error: 'Rate limit exceeded',
      message: 'Too many requests. Please try again later.',
      retryAfter: 60
    }),
    {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        'Retry-After': '60'
      }
    }
  );
} 