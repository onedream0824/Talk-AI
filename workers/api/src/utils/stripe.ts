import { Env, PricePayload } from '../types';
import { verifyJWT } from './jwt';

// Stripe client for Cloudflare Workers
export class StripeClient {
  private secretKey: string;
  private baseUrl = 'https://api.stripe.com/v1';

  constructor(secretKey: string) {
    this.secretKey = secretKey;
  }

  private async request(endpoint: string, options: RequestInit = {}): Promise<any> {
    const url = `${this.baseUrl}${endpoint}`;
    const headers = {
      'Authorization': `Bearer ${this.secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      ...options.headers,
    };

    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Stripe API error: ${response.status} ${error}`);
    }

    return response.json();
  }

  // Legacy method: Create checkout session with price_data (on-the-fly pricing)
  async createCheckoutSession(params: {
    line_items: Array<{
      price_data: {
        currency: string;
        product_data: {
          name: string;
          description?: string;
        };
        unit_amount: number;
      };
      quantity: number;
    }>;
    mode: 'payment';
    success_url: string;
    cancel_url: string;
    metadata?: Record<string, string>;
  }): Promise<{ id: string; url: string }> {
    const body = new URLSearchParams();
    
    // Add line items
    params.line_items.forEach((item, index) => {
      body.append(`line_items[${index}][price_data][currency]`, item.price_data.currency);
      body.append(`line_items[${index}][price_data][product_data][name]`, item.price_data.product_data.name);
      if (item.price_data.product_data.description) {
        body.append(`line_items[${index}][price_data][product_data][description]`, item.price_data.product_data.description);
      }
      body.append(`line_items[${index}][price_data][unit_amount]`, item.price_data.unit_amount.toString());
      body.append(`line_items[${index}][quantity]`, item.quantity.toString());
    });

    // Add other parameters
    body.append('mode', params.mode);
    body.append('success_url', params.success_url);
    body.append('cancel_url', params.cancel_url);

    // Add metadata
    if (params.metadata) {
      Object.entries(params.metadata).forEach(([key, value]) => {
        body.append(`metadata[${key}]`, value);
      });
    }

    return this.request('/checkout/sessions', {
      method: 'POST',
      body,
    });
  }

  // New method: Create checkout session with existing Stripe price IDs
  async createCheckoutSessionWithPriceId(params: {
    line_items: Array<{
      price: string; // Existing Stripe price ID
      quantity: number;
    }>;
    mode: 'payment' | 'subscription';
    success_url: string;
    cancel_url: string;
    metadata?: Record<string, string>;
  }): Promise<{ id: string; url: string }> {
    const body = new URLSearchParams();
    
    // Add line items with price IDs
    params.line_items.forEach((item, index) => {
      body.append(`line_items[${index}][price]`, item.price);
      body.append(`line_items[${index}][quantity]`, item.quantity.toString());
    });

    // Add other parameters
    body.append('mode', params.mode);
    body.append('success_url', params.success_url);
    body.append('cancel_url', params.cancel_url);

    // Add metadata
    if (params.metadata) {
      Object.entries(params.metadata).forEach(([key, value]) => {
        body.append(`metadata[${key}]`, value);
      });
    }

    return this.request('/checkout/sessions', {
      method: 'POST',
      body,
    });
  }

  // List prices for a specific product
  async listPricesForProduct(productId: string): Promise<any> {
    const body = new URLSearchParams();
    body.append('product', productId);
    body.append('active', 'true');
    
    return this.request('/prices?' + body.toString(), {
      method: 'GET',
    });
  }

  // Get product details
  async getProduct(productId: string): Promise<any> {
    return this.request(`/products/${productId}`, {
      method: 'GET',
    });
  }

  // Webhook signature verification
  static async verifyWebhookSignature(
    payload: string,
    signature: string,
    secret: string
  ): Promise<boolean> {
    try {
      const elements = signature.split(',');
      const timestamp = elements.find(el => el.startsWith('t='))?.substring(2);
      const v1Signature = elements.find(el => el.startsWith('v1='))?.substring(3);

      if (!timestamp || !v1Signature) {
        return false;
      }

      // Check timestamp (should be within 5 minutes)
      const now = Math.floor(Date.now() / 1000);
      const webhookTimestamp = parseInt(timestamp, 10);
      if (Math.abs(now - webhookTimestamp) > 300) {
        return false;
      }

      // Verify signature
      const signedPayload = `${timestamp}.${payload}`;
      const encoder = new TextEncoder();
      const key = await crypto.subtle.importKey(
        'raw',
        encoder.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );

      const signature_bytes = await crypto.subtle.sign('HMAC', key, encoder.encode(signedPayload));
      const expectedSignature = Array.from(new Uint8Array(signature_bytes))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');

      return expectedSignature === v1Signature;
    } catch (error) {
      console.error('Webhook signature verification failed:', error);
      return false;
    }
  }

  // Customer Portal session creation
  async createCustomerPortalSession(customerId: string, returnUrl: string): Promise<any> {
    const response = await fetch(`${this.baseUrl}/billing_portal/sessions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        customer: customerId,
        return_url: returnUrl,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Stripe Customer Portal API error: ${response.status} ${error}`);
    }

    return response.json();
  }

  // Search customers by email
  async searchCustomers(email: string): Promise<any> {
    const response = await fetch(`${this.baseUrl}/customers/search?query=email:'${encodeURIComponent(email)}'`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${this.secretKey}`,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Stripe Customer Search API error: ${response.status} ${error}`);
    }

    return response.json();
  }
}

// Initialize Stripe client
export function createStripeClient(env: Env): StripeClient {
  console.log('createStripeClient - Available env keys:', Object.keys(env));
  console.log('createStripeClient - STRIPE_SECRET_KEY available:', !!env.STRIPE_SECRET_KEY);
  console.log('createStripeClient - STRIPE_KEY available:', !!env.STRIPE_KEY);
  
  const secretKey = env.STRIPE_SECRET_KEY || env.STRIPE_KEY;
  if (!secretKey) {
    throw new Error('STRIPE_SECRET_KEY environment variable is required');
  }
  return new StripeClient(secretKey);
}

// Verify price JWT and extract payload
export async function verifyPriceJWT(token: string, env: Env): Promise<PricePayload> {
  console.log('verifyPriceJWT - JWT_SECRET available:', !!env.JWT_SECRET, 'Length:', env.JWT_SECRET?.length || 0);
  
  if (!env.JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable is required');
  }

  try {
    const result = await verifyJWT(token, env.JWT_SECRET);
    
    if (!result.valid || !result.payload) {
      throw new Error(result.error || 'Invalid token');
    }

    const payload = result.payload as PricePayload;

    // Validate required fields
    if (!payload.domain || !payload.tier || !payload.siteId) {
      throw new Error('Invalid price token: missing required fields');
    }

    return payload;
  } catch (error) {
    throw new Error(`Invalid price token: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

// Response helpers
export function jsonResponse(data: any, status: number = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  });
}

export function errorResponse(message: string, status: number = 400): Response {
  return jsonResponse({ error: message }, status);
} 