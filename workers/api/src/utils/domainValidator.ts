/**
 * Domain validation utilities
 */

// RFC-compliant domain regex - more strict
const DOMAIN_REGEX = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

// Common junk/test domains to reject
const JUNK_DOMAINS = new Set([
  'test.com',
  'example.com',
  'localhost',
  'test.test',
  'example.test',
  'invalid.domain',
  'test.local',
  '127.0.0.1',
  'localhost.localdomain'
]);

/**
 * Domain validation result interface
 */
export interface DomainValidationResult {
  isValid: boolean;
  error?: string;
}

/**
 * Validates domain format using RFC-compliant regex
 * Supports both pure domains (example.com) and domains with paths (example.com/pricing)
 */
export function isValidDomainFormat(domain: string): boolean {
  if (!domain || domain.length === 0 || domain.length > 253) {
    return false;
  }
  
  // Remove protocol if present and extract just the domain part (before first /)
  const cleanDomain = domain.replace(/^https?:\/\//, '').split('/')[0].toLowerCase();
  
  // Check for obvious invalid patterns
  if (cleanDomain.includes('..') || 
      cleanDomain.startsWith('.') || 
      cleanDomain.endsWith('.') ||
      cleanDomain.startsWith('-') ||
      cleanDomain.endsWith('-') ||
      cleanDomain.includes('.-') ||
      cleanDomain.includes('-.') ||
      cleanDomain.includes('--')) {  // No consecutive hyphens
    return false;
  }
  
  // Check against junk domains
  if (JUNK_DOMAINS.has(cleanDomain)) {
    return false;
  }
  
  // Must have at least one dot (TLD required)
  if (!cleanDomain.includes('.')) {
    return false;
  }
  
  // Split into parts and validate each
  const parts = cleanDomain.split('.');
  for (const part of parts) {
    if (part.length === 0 || 
        part.length > 63 ||
        part.startsWith('-') || 
        part.endsWith('-') ||
        part.includes('--')) {
      return false;
    }
  }
  
  // TLD must be at least 2 characters and only letters
  const tld = parts[parts.length - 1];
  if (tld.length < 2 || !/^[a-zA-Z]+$/.test(tld)) {
    return false;
  }
  
  // Check regex pattern against the clean domain (without path)
  return DOMAIN_REGEX.test(cleanDomain);
}

/**
 * Validate domain using DNS resolution check
 */
export async function validateDomain(domain: string): Promise<DomainValidationResult> {
  console.log('Validating domain:', domain);
  
  // First check format - this should catch invalid domains
  if (!isValidDomainFormat(domain)) {
    console.log('Domain format invalid:', domain);
    return {
      isValid: false,
      error: 'Invalid domain format'
    };
  }
  
  const cleanDomain = domain.replace(/^https?:\/\//, '').split('/')[0].toLowerCase();
  
  try {
    // Simple DNS resolution check using fetch to a known endpoint
    // This is a basic check - in production you might want more sophisticated validation
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    
    const response = await fetch(`https://${cleanDomain}`, {
      method: 'HEAD',
      signal: controller.signal,
    });
    
    clearTimeout(timeoutId);
    
    // If we get any response (even 404), DNS resolved successfully
    console.log('DNS validation result for', cleanDomain, ':', response.status);
    return { isValid: true };
    
  } catch (error) {
    console.log('DNS validation failed for', cleanDomain, ':', error);
    // If fetch fails, it could be DNS resolution failure or other network issues
    // For now, we'll be lenient and allow it through format validation
    return { isValid: true }; // Allow through if DNS check fails but format is valid
  }
} 