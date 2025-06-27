/**
 * Content validation utilities for the generate-agent endpoint
 */

/**
 * Rough token estimation for HTML content
 * Uses a simple heuristic: ~4 characters per token
 */
export function estimateTokenCount(text: string): number {
  return Math.ceil(text.length / 4);
}

/**
 * Extract title from HTML content
 */
export function extractTitle(html: string): string | null {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return titleMatch ? titleMatch[1].trim() : null;
}

/**
 * Validate HTML content meets minimum requirements
 */
export interface ContentValidation {
  isValid: boolean;
  tokenCount: number;
  title: string | null;
  error?: string;
}

export function validateContent(html: string): ContentValidation {
  const tokenCount = estimateTokenCount(html);
  const title = extractTitle(html);
  
  // Check minimum token count
  if (tokenCount < 400) {
    return {
      isValid: false,
      tokenCount,
      title,
      error: 'content_too_sparse'
    };
  }
  
  // Check for title
  if (!title) {
    return {
      isValid: false,
      tokenCount,
      title,
      error: 'content_too_sparse'
    };
  }
  
  return {
    isValid: true,
    tokenCount,
    title
  };
}

/**
 * Extract domain from site ID (assuming format like "example.com" or similar)
 */
export function extractDomainFromSiteId(siteId: string): string {
  // Remove protocol if present
  const domain = siteId.replace(/^https?:\/\//, '');
  // Remove www if present
  return domain.replace(/^www\./, '');
} 