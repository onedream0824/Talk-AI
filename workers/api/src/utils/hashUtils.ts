/**
 * Hash utilities for deterministic caching
 */

/**
 * Simple hash function for HTML content
 * Creates a deterministic hash from HTML content for caching
 */
export async function hashContent(content: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(content);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Generate cache key for assistant schema
 */
export function getAssistantCacheKey(contentHash: string): string {
  return `assistant_schema:${contentHash}`;
}

/**
 * Generate cache key for content hash lookup
 */
export function getContentHashKey(siteId: string): string {
  return `content_hash:${siteId}`;
} 