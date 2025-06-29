import { describe, it, expect, vi, beforeEach } from 'vitest';
import { handlePricing } from '../src/handlers/pricing';
import type { Env } from '../src/types';

// Mock the utilities
vi.mock('../src/utils/rateLimit', () => ({
  getClientId: vi.fn(() => 'test-client'),
  isRateLimited: vi.fn(() => Promise.resolve(false)),
  createRateLimitResponse: vi.fn(() => new Response('Rate limited', { status: 429 })),
}));

vi.mock('../src/utils/jwt', () => ({
  signJWT: vi.fn(() => Promise.resolve('mock-jwt-token')),
}));

describe('Pricing Engine', () => {
  let mockEnv: Env;
  let mockCache: any;

  beforeEach(() => {
    mockCache = {
      get: vi.fn(),
      put: vi.fn(),
    };

    mockEnv = {
      CACHE: mockCache,
      JWT_SECRET: 'test-secret',
    };
  });

  it('should return pricing for starter tier', async () => {
    // Mock traffic data for starter tier (5000 visits)
    const trafficData = {
      valid: true,
      monthlyVisits: 5000,
      locale: 'en-US',
    };

    mockCache.get.mockResolvedValue(JSON.stringify(trafficData));

    const request = new Request('http://localhost/api/price', {
      method: 'POST',
      body: JSON.stringify({
        domain: 'example.com',
        voicePreset: 'standard',
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    });

    const response = await handlePricing(request, mockEnv);
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result.tier).toBe('starter');
    expect(result.basePrice).toBe(2900); // $29.00
    expect(result.finalPrice).toBe(2900); // No multiplier for standard
    expect(result.multiplier).toBe(1.0);
    expect(result.voicePreset).toBe('standard');
    expect(result.monthlyVisits).toBe(5000);
  });

  it('should return pricing for growth tier with neural voice', async () => {
    // Mock traffic data for growth tier (50000 visits)
    const trafficData = {
      valid: true,
      monthlyVisits: 50000,
      locale: 'en-US',
    };

    mockCache.get.mockResolvedValue(JSON.stringify(trafficData));

    const request = new Request('http://localhost/api/price', {
      method: 'POST',
      body: JSON.stringify({
        domain: 'example.com',
        voicePreset: 'neural',
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    });

    const response = await handlePricing(request, mockEnv);
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result.tier).toBe('growth');
    expect(result.basePrice).toBe(9900); // $99.00
    expect(result.finalPrice).toBe(12870); // $99.00 * 1.3
    expect(result.multiplier).toBe(1.3);
    expect(result.voicePreset).toBe('neural');
  });

  it('should return pricing for scale tier with premium voice', async () => {
    // Mock traffic data for scale tier (500000 visits)
    const trafficData = {
      valid: true,
      monthlyVisits: 500000,
      locale: 'en-US',
    };

    mockCache.get.mockResolvedValue(JSON.stringify(trafficData));

    const request = new Request('http://localhost/api/price', {
      method: 'POST',
      body: JSON.stringify({
        domain: 'example.com',
        voicePreset: 'premium',
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    });

    const response = await handlePricing(request, mockEnv);
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result.tier).toBe('scale');
    expect(result.basePrice).toBe(29900); // $299.00
    expect(result.finalPrice).toBe(47840); // $299.00 * 1.6
    expect(result.multiplier).toBe(1.6);
    expect(result.voicePreset).toBe('premium');
  });

  it('should return 404 when domain not found in cache', async () => {
    mockCache.get.mockResolvedValue(null);

    const request = new Request('http://localhost/api/price', {
      method: 'POST',
      body: JSON.stringify({
        domain: 'nonexistent.com',
        voicePreset: 'standard',
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    });

    const response = await handlePricing(request, mockEnv);
    const result = await response.json();

    expect(response.status).toBe(404);
    expect(result.error).toBe('Not Found');
    expect(result.message).toBe('Domain not found. Please run domain lookup first.');
  });

  it('should return 400 for invalid voice preset', async () => {
    const request = new Request('http://localhost/api/price', {
      method: 'POST',
      body: JSON.stringify({
        domain: 'example.com',
        voicePreset: 'invalid',
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    });

    const response = await handlePricing(request, mockEnv);
    const result = await response.json();

    expect(response.status).toBe(400);
    expect(result.error).toBe('Bad Request');
    expect(result.message).toBe('Invalid voice preset. Must be: standard, neural, or premium');
  });

  it('should return 400 for missing required fields', async () => {
    const request = new Request('http://localhost/api/price', {
      method: 'POST',
      body: JSON.stringify({
        domain: 'example.com',
        // Missing voicePreset
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    });

    const response = await handlePricing(request, mockEnv);
    const result = await response.json();

    expect(response.status).toBe(400);
    expect(result.error).toBe('Bad Request');
    expect(result.message).toBe('Domain and voicePreset are required');
  });
}); 