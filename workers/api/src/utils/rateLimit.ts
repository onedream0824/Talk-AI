import { RateLimitInfo } from '../types';

/**
 * Rate limiting configuration
 */
const DEFAULT_RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute window
const DEFAULT_RATE_LIMIT_MAX_REQUESTS = 10; // 10 requests per minute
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
 * Check if request should be rate limited with custom limits
 */
export async function isRateLimited(
  kv: KVNamespace, 
  clientId: string, 
  endpoint?: string,
  maxRequests?: number,
  windowSeconds?: number
): Promise<boolean> {
  try {
    const window = windowSeconds ? windowSeconds * 1000 : DEFAULT_RATE_LIMIT_WINDOW;
    const maxReqs = maxRequests || DEFAULT_RATE_LIMIT_MAX_REQUESTS;
    const key = endpoint ? `${clientId}:${endpoint}` : clientId;
    
    const rateLimitData = await kv.get(key);
    
    if (!rateLimitData) {
      // First request from this client for this endpoint
      const newData: RateLimitInfo = {
        count: 1,
        windowStart: Date.now(),
        lastRequest: Date.now()
      };
      
      // Use the larger of MIN_KV_TTL or window time for TTL
      const ttl = Math.max(MIN_KV_TTL, Math.ceil(window / 1000));
      await kv.put(key, JSON.stringify(newData), { expirationTtl: ttl });
      return false;
    }
    
    const data: RateLimitInfo = JSON.parse(rateLimitData);
    const now = Date.now();
    
    // Check if we're in a new window
    if (now - data.windowStart > window) {
      // Reset window
      const newData: RateLimitInfo = {
        count: 1,
        windowStart: now,
        lastRequest: now
      };
      
      const ttl = Math.max(MIN_KV_TTL, Math.ceil(window / 1000));
      await kv.put(key, JSON.stringify(newData), { expirationTtl: ttl });
      return false;
    }
    
    // Check if rate limit exceeded
    if (data.count >= maxReqs) {
      return true;
    }
    
    // Increment counter
    const updatedData: RateLimitInfo = {
      ...data,
      count: data.count + 1,
      lastRequest: now
    };
    
    const ttl = Math.max(MIN_KV_TTL, Math.ceil(window / 1000));
    await kv.put(key, JSON.stringify(updatedData), { expirationTtl: ttl });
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
export function createRateLimitResponse(retryAfter: number = 60): Response {
  return new Response(
    JSON.stringify({
      error: 'Rate limit exceeded',
      message: 'Too many requests. Please try again later.',
      retryAfter
    }),
    {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        'Retry-After': retryAfter.toString()
      }
    }
  );
} 