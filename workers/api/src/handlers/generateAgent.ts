import { Env, GenerateAgentRequest, ErrorResponse } from '../types';
import { validateContent, extractDomainFromSiteId } from '../utils/contentValidator';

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
    const refresh = url.searchParams.get('refresh') === 'true';

    // Retrieve HTML from KV storage
    const kvKey = `siteHtml:${body.siteId}`;
    const siteHtml = await env.CACHE?.get(kvKey);
    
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
      return new Response(JSON.stringify({
        error: validation.error,
        message: validation.error === 'content_too_sparse' 
          ? `Content does not meet minimum requirements. Token count: ${validation.tokenCount}, Title found: ${!!validation.title}`
          : 'Content validation failed'
      } as ErrorResponse), {
        status: 422,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Extract domain for later use
    const domain = extractDomainFromSiteId(body.siteId);

    // For now, return the validated data (will be extended in next subtasks)
    return new Response(JSON.stringify({
      message: 'Content validated successfully',
      siteId: body.siteId,
      domain,
      tokenCount: validation.tokenCount,
      title: validation.title,
      refresh
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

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