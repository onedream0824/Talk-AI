import { describe, it, expect } from 'vitest';
import { hashContent, getAssistantCacheKey, getContentHashKey } from '../src/utils/hashUtils';

describe('Hash Utils', () => {
  describe('hashContent', () => {
    it('should generate consistent hashes for same content', async () => {
      const content = '<html><head><title>Test</title></head><body>Hello World</body></html>';
      const hash1 = await hashContent(content);
      const hash2 = await hashContent(content);
      
      expect(hash1).toBe(hash2);
      expect(hash1).toHaveLength(64); // SHA-256 produces 64-char hex string
    });

    it('should generate different hashes for different content', async () => {
      const content1 = '<html><head><title>Test 1</title></head><body>Hello</body></html>';
      const content2 = '<html><head><title>Test 2</title></head><body>World</body></html>';
      
      const hash1 = await hashContent(content1);
      const hash2 = await hashContent(content2);
      
      expect(hash1).not.toBe(hash2);
    });

    it('should handle empty content', async () => {
      const hash = await hashContent('');
      expect(hash).toHaveLength(64);
      expect(hash).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'); // Known SHA-256 of empty string
    });
  });

  describe('getAssistantCacheKey', () => {
    it('should generate correct cache key format', () => {
      const contentHash = 'abc123def456';
      const key = getAssistantCacheKey(contentHash);
      expect(key).toBe('assistant_schema:abc123def456');
    });
  });

  describe('getContentHashKey', () => {
    it('should generate correct cache key format', () => {
      const siteId = 'example.com';
      const key = getContentHashKey(siteId);
      expect(key).toBe('content_hash:example.com');
    });

    it('should handle complex siteIds', () => {
      const siteId = 'subdomain.example-site.com/path';
      const key = getContentHashKey(siteId);
      expect(key).toBe('content_hash:subdomain.example-site.com/path');
    });
  });
}); 