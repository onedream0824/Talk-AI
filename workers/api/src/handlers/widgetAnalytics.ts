import { Env, ErrorResponse } from '../types';
import { getClientId, isRateLimited, createRateLimitResponse } from '../utils/rateLimit';

/**
 * Widget Analytics Event Types
 */
interface WidgetAnalyticsEvent {
  type: 'session_started' | 'min_spoken' | 'user_feedback' | 'widget_opened' | 'widget_closed';
  timestamp: string;
  sessionId?: string;
  data: {
    agentId: string;
    siteId?: string;
    [key: string]: any;
  };
}

interface AnalyticsEvent extends WidgetAnalyticsEvent {
  clientId: string;
  userAgent: string;
  country: string;
}

/**
 * Analytics response
 */
export interface AnalyticsResponse {
  success: boolean;
  eventId?: string;
  message?: string;
}

/**
 * Handle widget analytics events
 */
export async function handleWidgetAnalytics(request: Request, env: Env): Promise<Response> {
  try {
    // Only allow POST requests
    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Check Do Not Track header - respect user privacy
    if (request.headers.get('DNT') === '1') {
      return new Response(JSON.stringify({ success: true, message: 'Tracking disabled' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Rate limiting - only if CACHE is available
    if (env.CACHE) {
      const clientId = getClientId(request);
      if (await isRateLimited(env.CACHE, clientId, 'analytics', 100, 3600)) { // 100 requests per hour
        return createRateLimitResponse(3600); // Retry after 1 hour
      }
    }

    // Parse and validate request body
    const body = await request.json();
    const validationResult = validateAnalyticsEvent(body);
    
    if (!validationResult.valid) {
      return new Response(JSON.stringify({ 
        error: 'Invalid request', 
        details: validationResult.errors 
      }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const event = validationResult.data!;

    // Generate anonymous client ID for session tracking
    const clientIP = request.headers.get('CF-Connecting-IP') || 
                     request.headers.get('X-Forwarded-For') || 
                     'unknown';
    const anonymousId = await hashClientId(clientIP);

    // Prepare analytics data for storage
    const analyticsData: AnalyticsEvent = {
      ...event,
      timestamp: new Date().toISOString(),
      clientId: anonymousId,
      userAgent: request.headers.get('User-Agent') || 'unknown',
      country: request.cf?.country as string || 'unknown'
    };

    // Store in KV with 30-day retention - only if CACHE is available
    if (env.CACHE) {
      const eventKey = `analytics:${event.data.agentId}:${Date.now()}:${Math.random().toString(36).substr(2, 9)}`;
      
      try {
        await env.CACHE.put(eventKey, JSON.stringify(analyticsData), {
          expirationTtl: 30 * 24 * 60 * 60 // 30 days
        });

        // Update daily counter
        const dateKey = `analytics:daily:${event.data.agentId}:${new Date().toISOString().split('T')[0]}`;
        const currentCount = await env.CACHE.get(dateKey);
        const newCount = currentCount ? parseInt(currentCount) + 1 : 1;
        
        await env.CACHE.put(dateKey, newCount.toString(), {
          expirationTtl: 31 * 24 * 60 * 60 // 31 days (slightly longer than event data)
        });
      } catch (error) {
        console.error('Failed to store analytics:', error);
        // Continue without storing - don't fail the request
      }
    }

    // Return success response
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      }
    });

  } catch (error) {
    console.error('Widget analytics error:', error);
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

/**
 * Validate analytics event schema
 */
function validateAnalyticsEvent(event: any): { valid: boolean; errors: string[]; data?: WidgetAnalyticsEvent } {
  if (!event || typeof event !== 'object') {
    return { valid: false, errors: ['Event must be an object'] };
  }

  // Validate required fields
  if (!event.type || typeof event.type !== 'string') {
    return { valid: false, errors: ['Event type is required and must be a string'] };
  }

  const validTypes = ['session_started', 'min_spoken', 'user_feedback', 'widget_opened', 'widget_closed'];
  if (!validTypes.includes(event.type)) {
    return { valid: false, errors: [`Event type must be one of: ${validTypes.join(', ')}`] };
  }

  if (!event.timestamp || typeof event.timestamp !== 'string') {
    return { valid: false, errors: ['Timestamp is required and must be a string'] };
  }

  // Validate timestamp format
  try {
    new Date(event.timestamp);
  } catch (error) {
    return { valid: false, errors: ['Timestamp must be a valid ISO date string'] };
  }

  // Validate data object if present
  if (event.data && typeof event.data !== 'object') {
    return { valid: false, errors: ['Data field must be an object if provided'] };
  }

  if (event.data && !event.data.agentId) {
    return { valid: false, errors: ['agentId is required in data object'] };
  }

  // Validate sessionId if present
  if (event.sessionId && typeof event.sessionId !== 'string') {
    return { valid: false, errors: ['sessionId must be a string if provided'] };
  }

  return { valid: true, errors: [], data: event };
}

/**
 * Anonymize IP address for privacy compliance
 */
function anonymizeIP(ip: string): string {
  if (!ip || ip === 'unknown') return ip;
  
  // For IPv4, zero out the last octet
  if (ip.includes('.')) {
    const parts = ip.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.0`;
    }
  }
  
  // For IPv6, zero out the last 64 bits
  if (ip.includes(':')) {
    const parts = ip.split(':');
    if (parts.length >= 4) {
      return `${parts.slice(0, 4).join(':')}::`;
    }
  }
  
  return ip;
}

/**
 * Create error response
 */
function createErrorResponse(message: string, status: number): Response {
  const errorResponse: ErrorResponse = {
    error: status === 400 ? 'Bad Request' : status === 405 ? 'Method Not Allowed' : 'Internal Server Error',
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

/**
 * Hash client IP for anonymization
 */
async function hashClientId(clientIP: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(clientIP + 'salt_for_privacy');
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('').substring(0, 16);
} 