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
 * Extract title from HTML content or cleaned text
 */
export function extractTitle(content: string): string | null {
  // Only try to extract from HTML title tag
  const titleMatch = content.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch) {
    return titleMatch[1].trim();
  }
  
  // Return null if no title tag found
  return null;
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
  
  console.log('Content validation debug:', {
    contentStart: html.substring(0, 200),
    tokenCount,
    title,
    titleLength: title?.length
  });
  
  // Check minimum token count
  if (tokenCount < 400) {
    return {
      isValid: false,
      tokenCount,
      title,
      error: 'content_too_sparse'
    };
  }
  
  // Check if title exists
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