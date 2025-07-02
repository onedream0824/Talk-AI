/**
 * HMAC Utility for nonce validation
 * Provides secure HMAC generation and timing-safe comparison
 */

/**
 * Generate HMAC-SHA256 for a given message
 * @param secret - Secret key for HMAC
 * @param message - Message to sign
 * @returns Promise<string> - Base64 encoded HMAC
 */
export async function generateHMAC(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret);
  const messageData = encoder.encode(message);
  
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyData,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, messageData);
  return btoa(String.fromCharCode(...new Uint8Array(signature)));
}

/**
 * Verify HMAC with timing-safe comparison
 * @param secret - Secret key for HMAC
 * @param message - Original message
 * @param providedHMAC - HMAC to verify
 * @returns Promise<boolean> - True if HMAC is valid
 */
export async function verifyHMAC(secret: string, message: string, providedHMAC: string): Promise<boolean> {
  try {
    const expectedHMAC = await generateHMAC(secret, message);
    return timingSafeEqual(expectedHMAC, providedHMAC);
  } catch (error) {
    console.error('HMAC verification error:', error);
    return false;
  }
}

/**
 * Timing-safe string comparison
 * @param a - First string
 * @param b - Second string
 * @returns boolean - True if strings are equal
 */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  
  return result === 0;
}

/**
 * Create a nonce with timestamp and HMAC
 * @param secret - Secret key for HMAC
 * @param data - Additional data to include (optional)
 * @param ttlSeconds - Time-to-live in seconds (default: 300 = 5 minutes)
 * @returns Promise<string> - Base64 encoded nonce
 */
export async function createNonce(secret: string, data: string = '', ttlSeconds: number = 300): Promise<string> {
  const timestamp = Math.floor(Date.now() / 1000);
  const expiresAt = timestamp + ttlSeconds;
  const message = `${timestamp}:${expiresAt}:${data}`;
  const hmac = await generateHMAC(secret, message);
  
  const nonce = {
    timestamp,
    expiresAt,
    data,
    hmac
  };
  
  return btoa(JSON.stringify(nonce));
}

/**
 * Validate a nonce
 * @param secret - Secret key for HMAC
 * @param nonceString - Base64 encoded nonce
 * @returns Promise<{valid: boolean, expired: boolean, data?: string}> - Validation result
 */
export async function validateNonce(secret: string, nonceString: string): Promise<{
  valid: boolean;
  expired: boolean;
  data?: string;
}> {
  try {
    const nonce = JSON.parse(atob(nonceString));
    const { timestamp, expiresAt, data, hmac } = nonce;
    
    // Check if nonce is expired
    const now = Math.floor(Date.now() / 1000);
    if (now > expiresAt) {
      return { valid: false, expired: true };
    }
    
    // Verify HMAC
    const message = `${timestamp}:${expiresAt}:${data}`;
    const isValid = await verifyHMAC(secret, message, hmac);
    
    return {
      valid: isValid,
      expired: false,
      data: isValid ? data : undefined
    };
  } catch (error) {
    console.error('Nonce validation error:', error);
    return { valid: false, expired: false };
  }
} 