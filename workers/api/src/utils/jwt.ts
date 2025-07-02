/**
 * JWT utility for signing pricing payloads
 * Uses Web Crypto API for HMAC-SHA256 signing
 */

interface JWTHeader {
  alg: string;
  typ: string;
}

interface JWTPayload {
  [key: string]: any;
}

/**
 * Base64 URL encode (without padding)
 */
function base64UrlEncode(data: string): string {
  return btoa(data)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

/**
 * Base64 URL decode to ArrayBuffer (for binary data like signatures)
 */
function base64UrlDecodeToArrayBuffer(data: string): ArrayBuffer {
  // Add padding if needed
  const padded = data + '='.repeat((4 - data.length % 4) % 4);
  // Convert base64url to regular base64
  const base64 = padded.replace(/-/g, '+').replace(/_/g, '/');
  // Decode to binary string
  const binaryString = atob(base64);
  // Convert to ArrayBuffer
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Base64 URL decode
 */
function base64UrlDecode(data: string): string {
  // Add padding if needed
  const padded = data + '='.repeat((4 - data.length % 4) % 4);
  return atob(padded.replace(/-/g, '+').replace(/_/g, '/'));
}

/**
 * Convert string to ArrayBuffer
 */
function stringToArrayBuffer(str: string): ArrayBuffer {
  return new TextEncoder().encode(str);
}

/**
 * Convert ArrayBuffer to hex string
 */
function arrayBufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const binary = String.fromCharCode(...bytes);
  return base64UrlEncode(binary);
}

/**
 * Sign a JWT using HMAC-SHA256
 */
export async function signJWT(payload: JWTPayload, secret: string): Promise<string> {
  const header: JWTHeader = {
    alg: 'HS256',
    typ: 'JWT'
  };

  // Encode header and payload
  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  
  // Create the message to sign
  const message = `${encodedHeader}.${encodedPayload}`;
  
  // Import the secret key
  const keyData = stringToArrayBuffer(secret);
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyData,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  
  // Sign the message
  const signature = await crypto.subtle.sign(
    'HMAC',
    cryptoKey,
    stringToArrayBuffer(message)
  );
  
  // Encode the signature
  const encodedSignature = arrayBufferToBase64Url(signature);
  
  // Return the complete JWT
  return `${message}.${encodedSignature}`;
}

/**
 * Verify a JWT signature
 */
export async function verifyJWT(token: string, secret: string): Promise<{ valid: boolean; payload?: JWTPayload; error?: string }> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return { valid: false, error: 'Invalid JWT format' };
    }

    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    
    // Decode header and payload
    const header = JSON.parse(base64UrlDecode(encodedHeader));
    const payload = JSON.parse(base64UrlDecode(encodedPayload));
    
    // Verify algorithm
    if (header.alg !== 'HS256') {
      return { valid: false, error: 'Unsupported algorithm' };
    }
    
    // Recreate the message
    const message = `${encodedHeader}.${encodedPayload}`;
    
    // Import the secret key
    const keyData = stringToArrayBuffer(secret);
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      keyData,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    
    // Convert signature back to ArrayBuffer
    const signatureBuffer = base64UrlDecodeToArrayBuffer(encodedSignature);
    
    // Verify the signature
    const isValid = await crypto.subtle.verify(
      'HMAC',
      cryptoKey,
      signatureBuffer,
      stringToArrayBuffer(message)
    );
    
    if (!isValid) {
      return { valid: false, error: 'Invalid signature' };
    }
    
    // Check expiration if present
    if (payload.exp && typeof payload.exp === 'number') {
      const now = Math.floor(Date.now() / 1000);
      if (now > payload.exp) {
        return { valid: false, error: 'Token expired' };
      }
    }
    
    return { valid: true, payload };
    
  } catch (error) {
    return { valid: false, error: `JWT verification failed: ${error}` };
  }
} 