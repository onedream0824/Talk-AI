import { describe, it, expect, vi, beforeEach } from 'vitest';
import { handleStripeCheckout } from '../src/handlers/stripeCheckout';
import { handleStripeWebhook } from '../src/handlers/stripeWebhook';
import { createStripeClient, verifyPriceJWT } from '../src/utils/stripe';
import { Env } from '../src/types';

// Mock the utilities
vi.mock('../src/utils/rateLimit', () => ({
  isRateLimited: vi.fn().mockResolvedValue(false),
  getClientId: vi.fn().mockReturnValue('test-client-id'),
}));

vi.mock('../src/utils/stripe', async () => {
  const actual = await vi.importActual('../src/utils/stripe');
  return {
    ...actual,
    createStripeClient: vi.fn(),
    verifyPriceJWT: vi.fn(),
  };
});

describe('Stripe Integration Tests', () => {
  let mockEnv: Env;
  let mockCache: KVNamespace;
  let mockQueue: Queue;

  beforeEach(() => {
    vi.clearAllMocks();
    
    mockCache = {
      get: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
      list: vi.fn(),
    } as any;

    mockQueue = {
      send: vi.fn().mockResolvedValue(undefined),
    } as any;

    mockEnv = {
      CACHE: mockCache,
      STRIPE_SECRET_KEY: 'sk_test_123',
      STRIPE_WEBHOOK_SECRET: 'whsec_123',
      JWT_SECRET: 'test-jwt-secret',
      PROVISION_QUEUE: mockQueue,
    };
  });

  describe('Stripe Checkout Handler', () => {
    it('should create checkout session successfully', async () => {
      // Mock successful price JWT verification
      const mockPricePayload = {
        domain: 'example.com',
        amount: 2900, // $29.00 in cents
        currency: 'USD',
        vapiPlanId: 'plan_123',
        siteId: 'site_456',
        tier: 'starter',
        voicePreset: 'standard',
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      vi.mocked(verifyPriceJWT).mockResolvedValue(mockPricePayload);

      // Mock Stripe client
      const mockStripeClient = {
        createCheckoutSession: vi.fn().mockResolvedValue({
          id: 'cs_test_123',
          url: 'https://checkout.stripe.com/pay/cs_test_123',
        }),
      };
      vi.mocked(createStripeClient).mockReturnValue(mockStripeClient as any);

      const request = new Request('https://api.example.com/api/stripe/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({ priceToken: 'valid-jwt-token' }),
      });

      const response = await handleStripeCheckout(request, mockEnv);
      const result = await response.json();

      expect(response.status).toBe(200);
      expect(result).toEqual({
        sessionUrl: 'https://checkout.stripe.com/pay/cs_test_123',
        sessionId: 'cs_test_123',
      });

      expect(mockStripeClient.createCheckoutSession).toHaveBeenCalledWith({
        mode: 'payment',
        line_items: [{
          price_data: {
            currency: 'usd',
            product_data: {
              name: 'TalkAI Starter Plan',
              description: 'Voice AI chat widget for example.com (standard voice preset)',
            },
            unit_amount: 2900,
          },
          quantity: 1,
        }],
        success_url: expect.stringContaining('siteId=site_456'),
        cancel_url: expect.stringContaining('siteId=site_456'),
        metadata: {
          siteId: 'site_456',
          vapiPlanId: 'plan_123',
          domain: 'example.com',
          tier: 'starter',
          voicePreset: 'standard',
        },
      });
    });

    it('should return 303 redirect for non-JSON requests', async () => {
      const mockPricePayload = {
        domain: 'example.com',
        amount: 2900,
        currency: 'USD',
        vapiPlanId: 'plan_123',
        siteId: 'site_456',
        tier: 'starter',
        voicePreset: 'standard',
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      vi.mocked(verifyPriceJWT).mockResolvedValue(mockPricePayload);

      const mockStripeClient = {
        createCheckoutSession: vi.fn().mockResolvedValue({
          id: 'cs_test_123',
          url: 'https://checkout.stripe.com/pay/cs_test_123',
        }),
      };
      vi.mocked(createStripeClient).mockReturnValue(mockStripeClient as any);

      const request = new Request('https://api.example.com/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ priceToken: 'valid-jwt-token' }),
      });

      const response = await handleStripeCheckout(request, mockEnv);

      expect(response.status).toBe(303);
      expect(response.headers.get('Location')).toBe('https://checkout.stripe.com/pay/cs_test_123');
    });

    it('should handle invalid JWT token', async () => {
      vi.mocked(verifyPriceJWT).mockRejectedValue(new Error('Invalid token'));

      const request = new Request('https://api.example.com/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ priceToken: 'invalid-token' }),
      });

      const response = await handleStripeCheckout(request, mockEnv);
      const result = await response.json();

      expect(response.status).toBe(400);
      expect(result.error).toContain('Invalid price token');
    });

    it('should handle missing environment variables', async () => {
      const envWithoutStripe = { ...mockEnv, STRIPE_SECRET_KEY: undefined };

      // Mock successful JWT verification first
      const mockPricePayload = {
        domain: 'example.com',
        amount: 2900,
        currency: 'USD',
        vapiPlanId: 'plan_123',
        siteId: 'site_456',
        tier: 'starter',
        voicePreset: 'standard',
        exp: Math.floor(Date.now() / 1000) + 3600,
      };
      vi.mocked(verifyPriceJWT).mockResolvedValue(mockPricePayload);

      // Mock Stripe client creation to throw error
      vi.mocked(createStripeClient).mockImplementation(() => {
        throw new Error('STRIPE_SECRET_KEY environment variable is required');
      });

      const request = new Request('https://api.example.com/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ priceToken: 'valid-token' }),
      });

      const response = await handleStripeCheckout(request, envWithoutStripe);
      const result = await response.json();

      expect(response.status).toBe(500);
      expect(result.error).toBe('Payment service configuration error');
    });

    it('should handle rate limiting', async () => {
      const { isRateLimited } = await import('../src/utils/rateLimit');
      vi.mocked(isRateLimited).mockResolvedValue(true);

      const request = new Request('https://api.example.com/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ priceToken: 'valid-token' }),
      });

      const response = await handleStripeCheckout(request, mockEnv);
      const result = await response.json();

      expect(response.status).toBe(429);
      expect(result.error).toBe('Rate limit exceeded. Please try again later.');
    });
  });

  describe('Stripe Webhook Handler', () => {
    it('should process checkout.session.completed successfully', async () => {
      const webhookBody = JSON.stringify({
        id: 'evt_test_123',
        type: 'checkout.session.completed',
        data: {
          object: {
            id: 'cs_test_123',
            object: 'checkout.session',
            amount_total: 2900,
            currency: 'usd',
            customer_details: {
              email: 'test@example.com',
              name: 'Test User',
            },
            metadata: {
              siteId: 'site_456',
              vapiPlanId: 'plan_123',
              domain: 'example.com',
              tier: 'starter',
              voicePreset: 'standard',
            },
            payment_status: 'paid',
            status: 'complete',
          },
        },
        created: Math.floor(Date.now() / 1000),
        livemode: false,
        pending_webhooks: 1,
        request: { id: 'req_test_123' },
      });

      // Mock signature verification
      const originalVerifyWebhookSignature = (await import('../src/utils/stripe')).StripeClient.verifyWebhookSignature;
      vi.spyOn((await import('../src/utils/stripe')).StripeClient, 'verifyWebhookSignature')
        .mockResolvedValue(true);

      const request = new Request('https://api.example.com/api/stripe/webhook', {
        method: 'POST',
        headers: {
          'stripe-signature': 't=1234567890,v1=valid_signature',
          'Content-Type': 'application/json',
        },
        body: webhookBody,
      });

      const response = await handleStripeWebhook(request, mockEnv);
      const result = await response.json();

      expect(response.status).toBe(200);
      expect(result.received).toBe(true);

      // Wait a bit for async processing
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(mockQueue.send).toHaveBeenCalledWith({
        sessionId: 'cs_test_123',
        siteId: 'site_456',
        vapiPlanId: 'plan_123',
        domain: 'example.com',
        tier: 'starter',
        voicePreset: 'standard',
        customerEmail: 'test@example.com',
        customerName: 'Test User',
        amountPaid: 2900,
        currency: 'usd',
        timestamp: expect.any(String),
      });
    });

    it('should reject webhooks with invalid signatures', async () => {
      vi.spyOn((await import('../src/utils/stripe')).StripeClient, 'verifyWebhookSignature')
        .mockResolvedValue(false);

      const request = new Request('https://api.example.com/api/stripe/webhook', {
        method: 'POST',
        headers: {
          'stripe-signature': 't=1234567890,v1=invalid_signature',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ id: 'evt_test_123', type: 'test' }),
      });

      const response = await handleStripeWebhook(request, mockEnv);
      const result = await response.json();

      expect(response.status).toBe(400);
      expect(result.error).toBe('Invalid signature');
    });

    it('should handle duplicate webhook processing (idempotency)', async () => {
      // Mock that session was already processed
      vi.mocked(mockCache.get).mockResolvedValue('true');

      vi.spyOn((await import('../src/utils/stripe')).StripeClient, 'verifyWebhookSignature')
        .mockResolvedValue(true);

      const webhookBody = JSON.stringify({
        id: 'evt_test_123',
        type: 'checkout.session.completed',
        data: {
          object: {
            id: 'cs_test_123',
            metadata: {
              siteId: 'site_456',
              vapiPlanId: 'plan_123',
            },
          },
        },
        created: Math.floor(Date.now() / 1000),
      });

      const request = new Request('https://api.example.com/api/stripe/webhook', {
        method: 'POST',
        headers: {
          'stripe-signature': 't=1234567890,v1=valid_signature',
          'Content-Type': 'application/json',
        },
        body: webhookBody,
      });

      const response = await handleStripeWebhook(request, mockEnv);

      expect(response.status).toBe(200);

      // Wait for async processing
      await new Promise(resolve => setTimeout(resolve, 100));

      // Should not enqueue duplicate job
      expect(mockQueue.send).not.toHaveBeenCalled();
    });

    it('should handle missing stripe-signature header', async () => {
      const request = new Request('https://api.example.com/api/stripe/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 'evt_test_123' }),
      });

      const response = await handleStripeWebhook(request, mockEnv);
      const result = await response.json();

      expect(response.status).toBe(400);
      expect(result.error).toBe('Missing stripe-signature header');
    });

    it('should handle missing webhook secret', async () => {
      const envWithoutSecret = { ...mockEnv, STRIPE_WEBHOOK_SECRET: undefined };

      const request = new Request('https://api.example.com/api/stripe/webhook', {
        method: 'POST',
        headers: {
          'stripe-signature': 't=1234567890,v1=signature',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ id: 'evt_test_123' }),
      });

      const response = await handleStripeWebhook(request, envWithoutSecret);
      const result = await response.json();

      expect(response.status).toBe(500);
      expect(result.error).toBe('Webhook configuration error');
    });
  });
}); 