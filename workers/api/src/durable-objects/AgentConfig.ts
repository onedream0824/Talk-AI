import { DurableObject } from 'cloudflare:workers';
import { Env } from '../types';

interface StoredKeyPair {
  privateKey: JsonWebKey;
  publicKey: JsonWebKey;
  created: number;
}

interface AgentJWTPayload {
  siteId: string;
  vapiAssistantId: string;
  iat: number;
  exp: number;
  aud: string; // audience - domain
  iss: string; // issuer - talkai.io
  rateLimits: {
    callsPerHour: number;
    callsPerDay: number;
  };
}

export class AgentConfig extends DurableObject<Env> {
  private keypair: CryptoKeyPair | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    
    if (request.method === 'POST' && url.pathname === '/sign-jwt') {
      return this.signJWT(request);
    }
    
    if (request.method === 'GET' && url.pathname === '/public-key') {
      return this.getPublicKey();
    }
    
    return new Response('Not found', { status: 404 });
  }

  private async ensureKeyPair(): Promise<CryptoKeyPair> {
    if (this.keypair) {
      return this.keypair;
    }

    // Try to load existing keypair from storage
    const stored = await this.ctx.storage.get<StoredKeyPair>('keypair');
    
    if (stored && this.isKeyPairValid(stored)) {
      // Reconstruct CryptoKeyPair from stored JSON
      const privateKey = await crypto.subtle.importKey(
        'jwk',
        stored.privateKey,
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['sign']
      );
      
      const publicKey = await crypto.subtle.importKey(
        'jwk',
        stored.publicKey,
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['verify']
      );
      
      this.keypair = { privateKey, publicKey };
      return this.keypair;
    }

    // Generate new keypair
    this.keypair = await crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign', 'verify']
    );

    // Export and store
    const privateJwk = await crypto.subtle.exportKey('jwk', this.keypair.privateKey);
    const publicJwk = await crypto.subtle.exportKey('jwk', this.keypair.publicKey);
    
    const toStore: StoredKeyPair = {
      privateKey: privateJwk,
      publicKey: publicJwk,
      created: Date.now()
    };
    
    await this.ctx.storage.put('keypair', toStore);
    
    return this.keypair;
  }

  private isKeyPairValid(stored: StoredKeyPair): boolean {
    // Rotate keys every 90 days
    const maxAge = 90 * 24 * 60 * 60 * 1000; // 90 days in ms
    return (Date.now() - stored.created) < maxAge;
  }

  private async signJWT(request: Request): Promise<Response> {
    try {
      const body = await request.json() as {
        siteId: string;
        vapiAssistantId: string;
        audience: string;
        rateLimits?: {
          callsPerHour?: number;
          callsPerDay?: number;
        };
      };

      if (!body.siteId || !body.vapiAssistantId || !body.audience) {
        return Response.json({ error: 'Missing required fields' }, { status: 400 });
      }

      const keypair = await this.ensureKeyPair();
      
      const now = Math.floor(Date.now() / 1000);
      const payload: AgentJWTPayload = {
        siteId: body.siteId,
        vapiAssistantId: body.vapiAssistantId,
        iat: now,
        exp: now + (30 * 24 * 60 * 60), // 30 days
        aud: body.audience,
        iss: 'talkai.io',
        rateLimits: {
          callsPerHour: body.rateLimits?.callsPerHour || 100,
          callsPerDay: body.rateLimits?.callsPerDay || 1000
        }
      };

      // Create JWT manually for ECDSA
      const header = {
        alg: 'ES256',
        typ: 'JWT'
      };

      const encodedHeader = base64UrlEncode(JSON.stringify(header));
      const encodedPayload = base64UrlEncode(JSON.stringify(payload));
      const message = `${encodedHeader}.${encodedPayload}`;
      
      const signature = await crypto.subtle.sign(
        { name: 'ECDSA', hash: 'SHA-256' },
        keypair.privateKey,
        new TextEncoder().encode(message)
      );
      
      const encodedSignature = base64UrlEncode(signature);
      const jwt = `${message}.${encodedSignature}`;

      return Response.json({ jwt, expiresAt: payload.exp });

    } catch (error) {
      console.error('JWT signing error:', error);
      return Response.json({ error: 'JWT signing failed' }, { status: 500 });
    }
  }

  private async getPublicKey(): Promise<Response> {
    try {
      const keypair = await this.ensureKeyPair();
      const publicJwk = await crypto.subtle.exportKey('jwk', keypair.publicKey);
      
      return Response.json({ publicKey: publicJwk });
    } catch (error) {
      console.error('Public key export error:', error);
      return Response.json({ error: 'Failed to export public key' }, { status: 500 });
    }
  }
}

function base64UrlEncode(data: string | ArrayBuffer): string {
  let base64: string;
  
  if (typeof data === 'string') {
    base64 = btoa(data);
  } else {
    const bytes = new Uint8Array(data);
    base64 = btoa(String.fromCharCode(...bytes));
  }
  
  return base64
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
} 