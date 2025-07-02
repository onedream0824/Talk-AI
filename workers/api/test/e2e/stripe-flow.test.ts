import { describe, it, expect } from 'vitest';

// Test configuration
const WORKER_BASE_URL = 'http://localhost:53789';

describe('Stripe Integration E2E Tests', () => {
  describe('Pricing Endpoint', () => {
    it('should calculate correct pricing for starter tier', async () => {
      const response = await fetch(`${WORKER_BASE_URL}/api/price`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: 'test-domain.com',
          voicePreset: 'standard',
        }),
      });

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data).toEqual(expect.objectContaining({
        tier: 'starter',
        basePrice: 29,
        finalPrice: 29,
        voicePreset: 'standard',
        priceToken: expect.any(String),
      }));
    });

    it('should apply voice preset multipliers correctly', async () => {
      // Test neural voice (1.3x multiplier)
      const response = await fetch(`${WORKER_BASE_URL}/api/price`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: 'test-domain.com',
          voicePreset: 'neural',
        }),
      });

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.finalPrice).toBe(38); // 29 * 1.3 = 37.7, rounded to 38
    });

    it('should handle missing domain', async () => {
      const response = await fetch(`${WORKER_BASE_URL}/api/price`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          voicePreset: 'standard',
        }),
      });

      expect(response.status).toBe(400);
      const data = await response.json();
      expect(data.error).toContain('domain');
    });
  });

  describe('Error Handling & Logging', () => {
    it('should handle network errors gracefully', async () => {
      // Test with invalid endpoint
      const response = await fetch(`${WORKER_BASE_URL}/api/nonexistent`, {
        method: 'POST',
      });

      expect(response.status).toBe(404);
      const data = await response.json();
      expect(data.error).toBe('Not Found');
      expect(data.availableEndpoints).toContain('/api/stripe/checkout');
    });

    it('should validate CORS headers', async () => {
      const response = await fetch(`${WORKER_BASE_URL}/api/price`, {
        method: 'OPTIONS',
        headers: {
          'Origin': 'https://example.com',
          'Access-Control-Request-Method': 'POST',
        },
      });

      expect(response.status).toBe(200);
      expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
      expect(response.headers.get('Access-Control-Allow-Methods')).toContain('POST');
    });
  });
});
