import { Env, GenerateAgentRequest, GenerateAgentResponse, ErrorResponse } from '../types';
import { validateContent, extractDomainFromSiteId } from '../utils/contentValidator';
import { hashContent, getAssistantCacheKey, getContentHashKey } from '../utils/hashUtils';
import { OpenAIService } from '../services/openaiService';

/**
 * Handle POST /api/generate-agent requests
 * Implements input validation and source HTML retrieval
 */
export async function handleGenerateAgent(request: Request, env: Env): Promise<Response> {
  try {
    // Parse request body
    const body = await request.json() as GenerateAgentRequest;
    
    if (!body.siteId) {
      return new Response(JSON.stringify({
        error: 'invalid_request',
        message: 'Missing required field: siteId'
      } as ErrorResponse), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Parse query parameters
    const url = new URL(request.url);
    const forceRefresh = url.searchParams.get('force') === 'true';

    // Retrieve HTML from KV storage using the scraper's cache key format
    const domain = extractDomainFromSiteId(body.siteId);
    const kvKey = `scrape:${domain}:v2`;
    const cachedData = await env.CACHE?.get(kvKey);
    
    let siteHtml: string | null = null;
    if (cachedData) {
      try {
        const parsedData = JSON.parse(cachedData);
        
        // Check if we have cleanedHtml (normal scraping)
        if (parsedData.cleanedHtml) {
          siteHtml = parsedData.cleanedHtml;
        } 
        // If no cleanedHtml but we have pages data (bot-protected sites)
        else if (parsedData.pages && Array.isArray(parsedData.pages)) {
          // Combine all page content as fallback
          siteHtml = parsedData.pages
            .map((page: any) => `${page.title || ''}\n${page.content || ''}`)
            .join('\n\n');
        }
      } catch (error) {
        console.error('Failed to parse cached scraper data:', error);
      }
    }
    
    if (!siteHtml) {
      return new Response(JSON.stringify({
        error: 'site_not_found',
        message: `No scraped content found for siteId: ${body.siteId}`
      } as ErrorResponse), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Validate content requirements
    const validation = validateContent(siteHtml);
    
    if (!validation.isValid) {
      // Check if this might be a bot-protected site
      const isBotProtected = siteHtml.includes('bot protection') || 
                            siteHtml.includes('sitemap.xml') ||
                            validation.tokenCount < 100;
      
      const message = validation.error === 'content_too_sparse' 
        ? isBotProtected 
          ? `Website appears to be bot-protected. Only ${validation.tokenCount} tokens available. Please try a different website or contact support.`
          : `Content does not meet minimum requirements. Token count: ${validation.tokenCount}, Title found: ${!!validation.title}`
        : 'Content validation failed';
        
      return new Response(JSON.stringify({
        error: validation.error,
        message
      } as ErrorResponse), {
        status: 422,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Generate content hash for deterministic caching
    const contentHash = await hashContent(siteHtml);
    const assistantCacheKey = getAssistantCacheKey(contentHash);
    const contentHashKey = getContentHashKey(body.siteId);

    // Check if we have a cached schema for this content
    if (!forceRefresh && env.CACHE) {
      try {
        const cachedSchema = await env.CACHE.get(assistantCacheKey, 'json');
        if (cachedSchema) {
          // Update the content hash mapping for this siteId
          await env.CACHE.put(contentHashKey, contentHash, { expirationTtl: 7 * 24 * 60 * 60 }); // 7 days
          
          return new Response(JSON.stringify({
            schema: cachedSchema,
            contentHash,
            cached: true
          } as GenerateAgentResponse), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        }
      } catch (error) {
        console.error('Cache lookup error:', error);
        // Continue to generation if cache fails
      }
    }

    // Store content hash for this siteId for future cache checks
    if (env.CACHE) {
      try {
        await env.CACHE.put(contentHashKey, contentHash, { expirationTtl: 7 * 24 * 60 * 60 }); // 7 days
      } catch (error) {
        console.error('Failed to store content hash:', error);
      }
    }

    // Domain already extracted above for cache key

    // Initialize OpenAI service
    if (!env.OPENAI_API_KEY) {
      return new Response(JSON.stringify({
        error: 'service_unavailable',
        message: 'OpenAI service not configured'
      } as ErrorResponse), {
        status: 503,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const openaiService = new OpenAIService(env.OPENAI_API_KEY);

    try {
      // Generate VAPI assistant schema using OpenAI
      const assistantSchema = await openaiService.analyzeContent(siteHtml);

      // Cache the generated schema
      if (env.CACHE) {
        try {
          await env.CACHE.put(assistantCacheKey, JSON.stringify(assistantSchema), { 
            expirationTtl: 7 * 24 * 60 * 60 // 7 days
          });
        } catch (error) {
          console.error('Failed to cache assistant schema:', error);
          // Continue even if caching fails
        }
      }

      return new Response(JSON.stringify({
        schema: assistantSchema,
        contentHash,
        cached: false
      } as GenerateAgentResponse), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });

    } catch (openaiError: any) {
      console.error('OpenAI analysis error:', openaiError);
      
      // Return mapped error from OpenAI service
      return new Response(JSON.stringify({
        error: openaiError.code || 'analysis_error',
        message: openaiError.message || 'Failed to analyze content'
      } as ErrorResponse), {
        status: openaiError.status || 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

  } catch (error) {
    console.error('Generate agent error:', error);
    
    return new Response(JSON.stringify({
      error: 'internal_error',
      message: 'Failed to process generate-agent request'
    } as ErrorResponse), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
} 