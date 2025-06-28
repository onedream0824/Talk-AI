import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { OpenAIService } from '../src/services/openaiService';

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('OpenAIService', () => {
  let openaiService: OpenAIService;
  const mockApiKey = 'test-api-key';

  beforeEach(() => {
    openaiService = new OpenAIService(mockApiKey);
    mockFetch.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('analyzeContent', () => {
    it('should successfully analyze content and return VAPI schema', async () => {
      const mockResponse = {
        choices: [{
          message: {
            content: JSON.stringify({
              name: "Test Business Voice Assistant",
              firstMessage: "Hello! I'm the voice assistant for Test Business. How can I help you today?",
              systemMessage: "You are a helpful voice assistant representing Test Business.",
              model: {
                provider: "openai",
                model: "gpt-4",
                temperature: 0.7,
                maxTokens: 150
              },
              voice: {
                provider: "11labs",
                voiceId: "sarah",
                stability: 0.5,
                similarityBoost: 0.8
              },
              transcriber: {
                provider: "deepgram",
                model: "nova-2",
                language: "en-US"
              }
            })
          }
        }]
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse)
      });

      const htmlContent = '<html><head><title>Test Business</title></head><body><h1>Welcome to Test Business</h1><p>We provide excellent services.</p></body></html>';
      const result = await openaiService.analyzeContent(htmlContent);

      expect(result).toMatchObject({
        name: "Test Business Voice Assistant",
        firstMessage: expect.stringContaining("Test Business"),
        systemMessage: expect.stringContaining("Test Business"),
        model: expect.objectContaining({
          provider: "openai",
          model: "gpt-4"
        })
      });

      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.openai.com/v1/chat/completions',
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${mockApiKey}`,
            'Content-Type': 'application/json'
          },
          body: expect.stringContaining('"model":"gpt-4o-mini"')
        })
      );
    });

    it('should handle large content by chunking', async () => {
      const mockResponse = {
        choices: [{
          message: {
            content: JSON.stringify({
              name: "Large Content Assistant",
              firstMessage: "Hello!",
              systemMessage: "You are helpful.",
              model: { provider: "openai", model: "gpt-4" },
              voice: { provider: "11labs", voiceId: "sarah" },
              transcriber: { provider: "deepgram", model: "nova-2" }
            })
          }
        }]
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse)
      });

      // Create large content (over 64k characters)
      const largeContent = 'a'.repeat(70000);
      const result = await openaiService.analyzeContent(largeContent);

      expect(result.name).toBe("Large Content Assistant");
      
      // Verify the request body contains chunked content
      const requestBody = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(requestBody.messages[1].content).toContain('Content Chunk');
    });

    it('should retry on 5xx errors with exponential backoff', async () => {
      const mockErrorResponse = {
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        json: () => Promise.resolve({ error: { message: 'Server error' } })
      };

      const mockSuccessResponse = {
        ok: true,
        json: () => Promise.resolve({
          choices: [{
            message: {
              content: JSON.stringify({
                name: "Retry Success Assistant",
                firstMessage: "Hello after retry!",
                systemMessage: "Success after retry.",
                model: { provider: "openai", model: "gpt-4" },
                voice: { provider: "11labs", voiceId: "sarah" },
                transcriber: { provider: "deepgram", model: "nova-2" }
              })
            }
          }]
        })
      };

      // First call fails, second succeeds
      mockFetch
        .mockResolvedValueOnce(mockErrorResponse)
        .mockResolvedValueOnce(mockSuccessResponse);

      const result = await openaiService.analyzeContent('<html>test</html>');

      expect(result.name).toBe("Retry Success Assistant");
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('should not retry on 4xx errors', async () => {
      const mockErrorResponse = {
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        json: () => Promise.resolve({ error: { message: 'Bad request' } })
      };

      mockFetch.mockResolvedValueOnce(mockErrorResponse);

      await expect(openaiService.analyzeContent('<html>test</html>'))
        .rejects
        .toThrow('Failed to analyze content');

      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('should map OpenAI errors correctly', async () => {
      const mockErrorResponse = {
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        json: () => Promise.resolve({ error: { message: 'Invalid API key' } })
      };

      mockFetch.mockResolvedValueOnce(mockErrorResponse);

      try {
        await openaiService.analyzeContent('<html>test</html>');
        expect.fail('Should have thrown an error');
      } catch (error: any) {
        expect(error.message).toBe('OpenAI API authentication failed');
        expect(error.status).toBe(500);
        expect(error.code).toBe('openai_auth_error');
      }
    });

    it('should handle rate limit errors', async () => {
      const mockErrorResponse = {
        ok: false,
        status: 429,
        statusText: 'Too Many Requests',
        json: () => Promise.resolve({ error: { message: 'Rate limit exceeded' } })
      };

      mockFetch.mockResolvedValueOnce(mockErrorResponse);

      try {
        await openaiService.analyzeContent('<html>test</html>');
        expect.fail('Should have thrown an error');
      } catch (error: any) {
        expect(error.message).toBe('OpenAI API rate limit exceeded');
        expect(error.status).toBe(502);
        expect(error.code).toBe('openai_rate_limit');
      }
    });

    it('should handle invalid JSON response', async () => {
      const mockResponse = {
        ok: true,
        json: () => Promise.resolve({
          choices: [{
            message: {
              content: 'Invalid JSON content'
            }
          }]
        })
      };

      mockFetch.mockResolvedValueOnce(mockResponse);

      await expect(openaiService.analyzeContent('<html>test</html>'))
        .rejects
        .toThrow('Invalid JSON response from OpenAI');
    });

    it('should validate required fields in response', async () => {
      const mockResponse = {
        ok: true,
        json: () => Promise.resolve({
          choices: [{
            message: {
              content: JSON.stringify({
                name: "Test Assistant",
                // Missing firstMessage and systemMessage
                model: { provider: "openai" }
              })
            }
          }]
        })
      };

      mockFetch.mockResolvedValueOnce(mockResponse);

      await expect(openaiService.analyzeContent('<html>test</html>'))
        .rejects
        .toThrow('Invalid assistant schema: missing required fields');
    });

    it('should handle missing response content', async () => {
      const mockResponse = {
        ok: true,
        json: () => Promise.resolve({
          choices: [{}] // Missing message.content
        })
      };

      mockFetch.mockResolvedValueOnce(mockResponse);

      await expect(openaiService.analyzeContent('<html>test</html>'))
        .rejects
        .toThrow('Invalid OpenAI response: missing content');
    });
  });

  describe('content chunking', () => {
    it('should not chunk small content', async () => {
      const mockResponse = {
        choices: [{
          message: {
            content: JSON.stringify({
              name: "Small Content Assistant",
              firstMessage: "Hello!",
              systemMessage: "You are helpful.",
              model: { provider: "openai", model: "gpt-4" },
              voice: { provider: "11labs", voiceId: "sarah" },
              transcriber: { provider: "deepgram", model: "nova-2" }
            })
          }
        }]
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse)
      });

      const smallContent = '<html><body>Small content</body></html>';
      await openaiService.analyzeContent(smallContent);

      const requestBody = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(requestBody.messages[1].content).not.toContain('--- Content Chunk');
      expect(requestBody.messages[1].content).toContain(smallContent);
    });

    it('should chunk at appropriate boundaries', async () => {
      const mockResponse = {
        choices: [{
          message: {
            content: JSON.stringify({
              name: "Chunked Assistant",
              firstMessage: "Hello!",
              systemMessage: "You are helpful.",
              model: { provider: "openai", model: "gpt-4" },
              voice: { provider: "11labs", voiceId: "sarah" },
              transcriber: { provider: "deepgram", model: "nova-2" }
            })
          }
        }]
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse)
      });

      // Create content large enough to trigger chunking (need > 64000 chars)
      // Each paragraph is ~80 chars, so we need ~800 paragraphs to exceed the limit
      const paragraphs = Array(1000).fill(0).map((_, i) => 
        `<p>This is paragraph ${i} with some content that should be chunked appropriately because we need to test the chunking functionality.</p>`
      ).join('\n\n');
      
      const largeContent = `<html><body>${paragraphs}</body></html>`;
      await openaiService.analyzeContent(largeContent);

      const requestBody = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(requestBody.messages[1].content).toContain('--- Content Chunk');
    });
  });
}); 