import { ASSISTANT_INSTRUCTIONS } from './assistantInstructions';

export interface OpenAIMessage {
  role: 'system' | 'user';
  content: string;
}

export interface OpenAIResponse {
  choices: Array<{
    message: {
      content: string;
    };
  }>;
}

export interface OpenAIError {
  error: {
    message: string;
    type: string;
    code?: string;
  };
}

export class OpenAIService {
  private apiKey: string;
  private baseUrl = 'https://api.openai.com/v1';
  private maxTokensPerChunk = 16000; // Conservative limit for GPT-4
  private maxRetries = 3;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  /**
   * Analyze website content and generate VAPI assistant schema
   */
  async analyzeContent(htmlContent: string): Promise<any> {
    const messages = this.buildMessages(htmlContent);
    
    try {
      const response = await this.callOpenAIWithRetries(messages);
      return this.parseResponse(response);
    } catch (error) {
      throw this.mapError(error);
    }
  }

  /**
   * Build messages array with system prompt and chunked HTML content
   */
  private buildMessages(htmlContent: string): OpenAIMessage[] {
    const messages: OpenAIMessage[] = [
      {
        role: 'system',
        content: ASSISTANT_INSTRUCTIONS
      }
    ];

    // Chunk HTML content if it's too large
    const chunks = this.chunkContent(htmlContent);
    
    if (chunks.length === 1) {
      messages.push({
        role: 'user',
        content: `Analyze this website content and generate a VAPI assistant schema:\n\n${chunks[0]}`
      });
    } else {
      // For multiple chunks, combine them in a single user message
      const combinedContent = chunks.map((chunk, index) => 
        `--- Content Chunk ${index + 1} ---\n${chunk}`
      ).join('\n\n');
      
      messages.push({
        role: 'user',
        content: `Analyze this website content (split into chunks) and generate a VAPI assistant schema:\n\n${combinedContent}`
      });
    }

    return messages;
  }

  /**
   * Split content into chunks that fit within token limits
   */
  private chunkContent(content: string): string[] {
    // Rough estimation: 1 token ≈ 4 characters
    const maxCharsPerChunk = this.maxTokensPerChunk * 4;
    
    if (content.length <= maxCharsPerChunk) {
      return [content];
    }

    const chunks: string[] = [];
    let currentPos = 0;

    while (currentPos < content.length) {
      let endPos = currentPos + maxCharsPerChunk;
      
      // Try to break at a reasonable boundary (paragraph, sentence, or word)
      if (endPos < content.length) {
        const boundaries = ['\n\n', '. ', ' '];
        let bestBreak = endPos;
        
        for (const boundary of boundaries) {
          const lastBoundary = content.lastIndexOf(boundary, endPos);
          if (lastBoundary > currentPos + maxCharsPerChunk * 0.8) {
            bestBreak = lastBoundary + boundary.length;
            break;
          }
        }
        endPos = bestBreak;
      }

      chunks.push(content.slice(currentPos, endPos));
      currentPos = endPos;
    }

    return chunks;
  }

  /**
   * Call OpenAI API with exponential backoff retry logic
   */
  private async callOpenAIWithRetries(messages: OpenAIMessage[]): Promise<OpenAIResponse> {
    let lastError: any;

    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        const response = await this.callOpenAI(messages);
        return response;
      } catch (error: any) {
        lastError = error;
        
        // Only retry on 5xx server errors
        if (error.status >= 500 && error.status < 600 && attempt < this.maxRetries) {
          const delay = Math.pow(2, attempt - 1) * 1000; // Exponential backoff: 1s, 2s, 4s
          await this.sleep(delay);
          continue;
        }
        
        // Don't retry on 4xx client errors or final attempt
        throw error;
      }
    }

    throw lastError;
  }

  /**
   * Make the actual OpenAI API call
   */
  private async callOpenAI(messages: OpenAIMessage[]): Promise<OpenAIResponse> {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages,
        temperature: 0.3,
        max_tokens: 2000,
        response_format: { type: 'json_object' }
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const error = new Error(`OpenAI API error: ${response.status} ${response.statusText}`);
      (error as any).status = response.status;
      (error as any).data = errorData;
      throw error;
    }

    return response.json();
  }

  /**
   * Parse and validate OpenAI response
   */
  private parseResponse(response: OpenAIResponse): any {
    const content = response.choices?.[0]?.message?.content;
    
    if (!content) {
      throw new Error('Invalid OpenAI response: missing content');
    }

    try {
      const parsed = JSON.parse(content);
      
      // Basic validation of required fields
      if (!parsed.name || !parsed.firstMessage || !parsed.systemMessage) {
        throw new Error('Invalid assistant schema: missing required fields');
      }

      return parsed;
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error('Invalid JSON response from OpenAI');
      }
      throw error;
    }
  }

  /**
   * Map errors to appropriate HTTP responses
   */
  private mapError(error: any): Error {
    // Don't re-map errors that already have specific messages
    if (error.message === 'Invalid OpenAI response: missing content' ||
        error.message === 'Invalid JSON response from OpenAI' ||
        error.message === 'Invalid assistant schema: missing required fields') {
      return error;
    }

    // Map client errors appropriately
    if (error.status === 401) {
      const mappedError = new Error('OpenAI API authentication failed');
      (mappedError as any).status = 500;
      (mappedError as any).code = 'openai_auth_error';
      return mappedError;
    }

    if (error.status === 429) {
      const mappedError = new Error('OpenAI API rate limit exceeded');
      (mappedError as any).status = 502;
      (mappedError as any).code = 'openai_rate_limit';
      return mappedError;
    }

    // Map 4xx errors to "Failed to analyze content"
    if (error.status >= 400 && error.status < 500) {
      return new Error('Failed to analyze content');
    }

    // Map unrecoverable errors to 502
    if (error.status >= 500 || error.message.includes('OpenAI API error')) {
      const mappedError = new Error('OpenAI service temporarily unavailable');
      (mappedError as any).status = 502;
      (mappedError as any).code = 'openai_error';
      return mappedError;
    }

    // Default mapping for other errors
    const mappedError = new Error('Failed to analyze content');
    (mappedError as any).status = 500;
    (mappedError as any).code = 'analysis_error';
    return mappedError;
  }

  /**
   * Sleep utility for retry delays
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
} 