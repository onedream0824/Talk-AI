import { describe, it, expect } from 'vitest';
import { 
  estimateTokenCount, 
  extractTitle, 
  validateContent, 
  extractDomainFromSiteId 
} from '../src/utils/contentValidator';

describe('Content Validator', () => {
  describe('estimateTokenCount', () => {
    it('should estimate tokens correctly', () => {
      expect(estimateTokenCount('hello')).toBe(2); // 5 chars / 4 = 1.25 -> 2
      expect(estimateTokenCount('hello world')).toBe(3); // 11 chars / 4 = 2.75 -> 3
      expect(estimateTokenCount('')).toBe(0);
      expect(estimateTokenCount('a'.repeat(1600))).toBe(400); // 1600 / 4 = 400
    });
  });

  describe('extractTitle', () => {
    it('should extract title from HTML', () => {
      expect(extractTitle('<title>Test Page</title>')).toBe('Test Page');
      expect(extractTitle('<html><head><title>My Site</title></head></html>')).toBe('My Site');
      expect(extractTitle('<TITLE>Uppercase</TITLE>')).toBe('Uppercase');
      expect(extractTitle('<title class="test">With Attributes</title>')).toBe('With Attributes');
    });

    it('should handle missing titles', () => {
      expect(extractTitle('<html><body>No title</body></html>')).toBe(null);
      expect(extractTitle('')).toBe(null);
      expect(extractTitle('<div>Not a title</div>')).toBe(null);
    });

    it('should trim whitespace', () => {
      expect(extractTitle('<title>  Trimmed  </title>')).toBe('Trimmed');
      expect(extractTitle('<title>\n\tWhitespace\n\t</title>')).toBe('Whitespace');
    });
  });

  describe('validateContent', () => {
    const validHtml = `
      <html>
        <head><title>Valid Page</title></head>
        <body>
          ${'Content '.repeat(200)} <!-- Creates ~1600 chars = 400 tokens -->
        </body>
      </html>
    `;

    it('should validate good content', () => {
      const result = validateContent(validHtml);
      expect(result.isValid).toBe(true);
      expect(result.tokenCount).toBeGreaterThanOrEqual(400);
      expect(result.title).toBe('Valid Page');
      expect(result.error).toBeUndefined();
    });

    it('should reject content with too few tokens', () => {
      const shortHtml = '<html><head><title>Short</title></head><body>Short content</body></html>';
      const result = validateContent(shortHtml);
      expect(result.isValid).toBe(false);
      expect(result.tokenCount).toBeLessThan(400);
      expect(result.error).toBe('content_too_sparse');
    });

    it('should reject content without title', () => {
      const noTitleHtml = `
        <html>
          <body>
            ${'Content '.repeat(200)} <!-- Creates ~1600 chars = 400 tokens -->
          </body>
        </html>
      `;
      const result = validateContent(noTitleHtml);
      expect(result.isValid).toBe(false);
      expect(result.title).toBe(null);
      expect(result.error).toBe('content_too_sparse');
    });
  });

  describe('extractDomainFromSiteId', () => {
    it('should extract domain from various formats', () => {
      expect(extractDomainFromSiteId('example.com')).toBe('example.com');
      expect(extractDomainFromSiteId('www.example.com')).toBe('example.com');
      expect(extractDomainFromSiteId('https://example.com')).toBe('example.com');
      expect(extractDomainFromSiteId('https://www.example.com')).toBe('example.com');
      expect(extractDomainFromSiteId('http://subdomain.example.com')).toBe('subdomain.example.com');
    });
  });
}); 