/**
 * HTML cleaning service using regex-based tag stripping
 */

/**
 * HTML cleaning result interface
 */
export interface HtmlCleaningResult {
  cleanedHtml: string;
  originalSize: number;
  cleanedSize: number;
  reductionPercentage: number;
}

/**
 * Clean HTML by extracting only text content using regex
 */
export async function cleanHtml(rawHtml: string): Promise<HtmlCleaningResult> {
  const originalSize = rawHtml.length;
  
  let cleanedText = rawHtml
    // Remove script and style elements with their content
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<nav\b[^<]*(?:(?!<\/nav>)<[^<]*)*<\/nav>/gi, '')
    .replace(/<footer\b[^<]*(?:(?!<\/footer>)<[^<]*)*<\/footer>/gi, '')
    .replace(/<header\b[^<]*(?:(?!<\/header>)<[^<]*)*<\/header>/gi, '')
    .replace(/<aside\b[^<]*(?:(?!<\/aside>)<[^<]*)*<\/aside>/gi, '')
    .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, '')
    
    // Add line breaks before block elements
    .replace(/<(div|p|h[1-6]|li|br|section|article|main)\b[^>]*>/gi, '\n')
    
    // Remove all remaining HTML tags
    .replace(/<[^>]*>/g, '')
    
    // Decode HTML entities
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    
    // Clean up whitespace
    .replace(/\n\s*\n/g, '\n') // Remove multiple newlines
    .replace(/[ \t]+/g, ' ') // Normalize spaces and tabs
    .replace(/^\s+|\s+$/gm, '') // Trim lines
    .trim();
  
  const cleanedSize = cleanedText.length;
  const reductionPercentage = ((originalSize - cleanedSize) / originalSize) * 100;
  
  return {
    cleanedHtml: cleanedText,
    originalSize,
    cleanedSize,
    reductionPercentage: Math.round(reductionPercentage * 100) / 100
  };
} 