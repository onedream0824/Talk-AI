import { Env } from '../types';
import { validateDomain } from '../utils/domainValidator';
import { getClientId, isRateLimited } from '../utils/rateLimit';
import { fetchDomainTraffic, processDomainTrafficData } from '../services/domainTrafficService';

/**
 * OPTIMIZED Site Scraper - Designed for <10s performance
 * Key optimizations:
 * 1. Aggressive multi-level caching (KV store)
 * 2. Parallel processing with intelligent batching
 * 3. Fast content extraction without heavy processing
 * 4. Smart URL prioritization to fetch only high-value pages
 */

export interface OptimizedSiteScraperResponse {
  domain: string;
  monthlyVisits: number | null;
  avgSession: number | null;
  cleanedHtml: string;
  tokenCount: number;
  originalSize: number;
  cleanedSize: number;
  reductionPercentage: number;
  pagesScraped: number;
  cached: boolean;
  performanceMetrics: {
    totalTime: number;
    cacheHits: number;
    parallelFetches: number;
    urlsDiscovered: number;
    strategy: string;
  };
}

/**
 * Optimized main handler with performance monitoring
 */
export async function handleOptimizedSiteScraper(request: Request, env: Env): Promise<Response> {
  const startTime = Date.now();
  const performanceMetrics = {
    totalTime: 0,
    cacheHits: 0,
    parallelFetches: 0,
    urlsDiscovered: 0,
    strategy: 'optimized'
  };

  // CORS headers
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  if (request.method !== 'GET') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  try {
    const url = new URL(request.url);
    const domain = url.searchParams.get('domain');
    const bustCache = url.searchParams.get('bust') === 'true';

    if (!domain) {
      return new Response(
        JSON.stringify({ error: 'Domain parameter is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Validate domain
    const domainValidation = await validateDomain(domain);
    if (!domainValidation.isValid) {
      return new Response(
        JSON.stringify({ error: domainValidation.error }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Rate limit check
    const clientId = getClientId(request);
    const rateLimited = env.CACHE ? await isRateLimited(env.CACHE, clientId) : false;
    
    if (rateLimited) {
      return new Response(
        JSON.stringify({ 
          error: 'Rate limit exceeded',
          message: 'Too many requests. Please try again later.'
        }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Multi-level cache strategy
    const mainCacheKey = `scrape_v3:${domain}`;
    let cachedResult = null;
    
    if (!bustCache && env.CACHE) {
      cachedResult = await env.CACHE.get(mainCacheKey);
      if (cachedResult) {
        performanceMetrics.cacheHits = 1;
        performanceMetrics.totalTime = Date.now() - startTime;
        
        const cachedData = JSON.parse(cachedResult);
        return new Response(
          JSON.stringify({ ...cachedData, cached: true, performanceMetrics }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    console.log(`🚀 OPTIMIZED scraping for ${domain} (cache busted: ${bustCache})`);

    // Parallel data fetching
    const [trafficData, scrapingResult] = await Promise.all([
      fetchDomainTrafficWithCache(domain, env.CACHE),
      performOptimizedScraping(domain, env.CACHE, performanceMetrics)
    ]);

    const processedTrafficData = trafficData ? processDomainTrafficData(trafficData) : {
      monthlyVisits: null,
      avgSession: null
    };

    const response: OptimizedSiteScraperResponse = {
      domain,
      monthlyVisits: processedTrafficData.monthlyVisits,
      avgSession: 'visitDuration' in processedTrafficData ? processedTrafficData.visitDuration : processedTrafficData.avgSession,
      cleanedHtml: scrapingResult.cleanedContent,
      tokenCount: scrapingResult.tokenCount,
      originalSize: scrapingResult.originalSize,
      cleanedSize: scrapingResult.cleanedContent.length,
      reductionPercentage: Math.round(((scrapingResult.originalSize - scrapingResult.cleanedContent.length) / scrapingResult.originalSize) * 100 * 100) / 100,
      pagesScraped: scrapingResult.pagesScraped,
      cached: false,
      performanceMetrics: {
        ...performanceMetrics,
        totalTime: Date.now() - startTime
      }
    };

    // Cache the result for 6 hours
    if (env.CACHE) {
      await env.CACHE.put(
        mainCacheKey,
        JSON.stringify(response),
        { expirationTtl: 6 * 60 * 60 } // 6 hours
      );
    }

    console.log(`✅ Optimized scraping completed in ${response.performanceMetrics.totalTime}ms`);

    return new Response(
      JSON.stringify(response),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error: any) {
    console.error('❌ Optimized scraper error:', error);
    
    performanceMetrics.totalTime = Date.now() - startTime;
    
    return new Response(
      JSON.stringify({
        error: 'Scraping failed',
        message: error.message || 'Unknown error occurred',
        performanceMetrics
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
}

/**
 * Optimized scraping with intelligent parallelization
 */
async function performOptimizedScraping(
  domain: string, 
  cache: KVNamespace | undefined,
  performanceMetrics: any
): Promise<{
  cleanedContent: string;
  tokenCount: number;
  originalSize: number;
  pagesScraped: number;
}> {
  // Step 1: Fast homepage fetch with cache
  const homepageCacheKey = `homepage:${domain}`;
  let homepageHtml = '';
  
  if (cache) {
    const cachedHomepage = await cache.get(homepageCacheKey);
    if (cachedHomepage) {
      homepageHtml = cachedHomepage;
      performanceMetrics.cacheHits++;
      console.log(`📦 Homepage cache hit for ${domain}`);
    }
  }
  
  if (!homepageHtml) {
    homepageHtml = await fetchPageOptimized(`https://${domain}`) || '';
    if (homepageHtml && cache) {
      await cache.put(homepageCacheKey, homepageHtml, { expirationTtl: 3600 }); // 1 hour
    }
  }

  // Step 2: Fast URL discovery (limited strategies)
  const urls = await discoverUrlsFast(domain, homepageHtml);
  performanceMetrics.urlsDiscovered = urls.length;
  
  // Step 3: Prioritize and limit URLs for speed
  const prioritizedUrls = prioritizeUrlsForSpeed(urls, domain).slice(0, 15); // Max 15 pages for speed
  
  // Step 4: Parallel fetch with caching
  const allHtmlContent = [homepageHtml];
  
  if (prioritizedUrls.length > 0) {
    const additionalContent = await fetchMultiplePagesOptimized(prioritizedUrls, cache, performanceMetrics);
    allHtmlContent.push(...additionalContent);
  }
  
  // Step 5: Fast content extraction (no heavy deduplication)
  const combinedHtml = allHtmlContent.join('\n\n');
  const cleanedContent = extractContentFast(combinedHtml);
  
  // Step 6: Token limit enforcement
  const MAX_TOKENS = 50000;
  const tokenCount = Math.ceil(cleanedContent.length / 4);
  
  let finalContent = cleanedContent;
  if (tokenCount > MAX_TOKENS) {
    const maxChars = MAX_TOKENS * 4;
    finalContent = cleanedContent.substring(0, maxChars);
    
    // Try to end at sentence boundary
    const lastSentence = Math.max(
      finalContent.lastIndexOf('.'),
      finalContent.lastIndexOf('!'),
      finalContent.lastIndexOf('?')
    );
    
    if (lastSentence > maxChars * 0.9) {
      finalContent = finalContent.substring(0, lastSentence + 1);
    }
  }
  
  return {
    cleanedContent: finalContent,
    tokenCount: Math.ceil(finalContent.length / 4),
    originalSize: combinedHtml.length,
    pagesScraped: allHtmlContent.length
  };
}

/**
 * Ultra-fast page fetching with timeout and minimal retries
 */
async function fetchPageOptimized(url: string): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000); // 8s timeout

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: controller.signal,
      cf: { cacheTtl: 3600 }
    });

    clearTimeout(timeoutId);

    if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) {
      return null;
    }

    const html = await response.text();
    return html.length > 100 ? html : null;
    
  } catch (error) {
    console.log(`❌ Failed to fetch ${url}:`, error);
    return null;
  }
}

/**
 * Fast URL discovery with limited strategies
 */
async function discoverUrlsFast(domain: string, homepageHtml: string): Promise<string[]> {
  const urls = new Set<string>();
  const baseUrl = `https://${domain}`;
  
  // Strategy 1: Extract only obvious href links (fastest)
  const hrefRegex = /href\s*=\s*["']([^"']+)["']/gi;
  let match;
  while ((match = hrefRegex.exec(homepageHtml)) !== null) {
    const href = match[1].trim();
    if (href.startsWith('/') && !href.includes('.') && href.length > 1) {
      urls.add(`${baseUrl}${href}`);
    }
  }
  
  // Strategy 2: Add essential pages
  const essentialPages = [
    '/about', '/services', '/products', '/contact', '/pricing',
    '/solutions', '/team', '/blog', '/news'
  ];
  
  essentialPages.forEach(page => urls.add(`${baseUrl}${page}`));
  
  // Strategy 3: Quick sitemap check (with timeout)
  try {
    const sitemapResponse = await fetch(`${baseUrl}/sitemap.xml`, {
      signal: AbortSignal.timeout(3000), // 3s timeout
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SiteBot/1.0)' }
    });
    
    if (sitemapResponse.ok) {
      const sitemap = await sitemapResponse.text();
      const sitemapUrls = sitemap.match(/<loc>(.*?)<\/loc>/gi) || [];
      sitemapUrls.slice(0, 20).forEach(urlMatch => { // Max 20 from sitemap
        const url = urlMatch.replace(/<\/?loc>/gi, '');
        if (url.includes(domain)) {
          urls.add(url);
        }
      });
    }
  } catch (error) {
    // Ignore sitemap errors to maintain speed
  }
  
  return Array.from(urls).slice(0, 50); // Hard limit for speed
}

/**
 * Speed-optimized URL prioritization
 */
function prioritizeUrlsForSpeed(urls: string[], domain: string): string[] {
  return urls
    .map(url => {
      let score = 0;
      const path = url.replace(`https://${domain}`, '').toLowerCase();
      
      // High priority pages for content value
      if (path.includes('/about')) score += 10;
      if (path.includes('/service')) score += 9;
      if (path.includes('/product')) score += 8;
      if (path.includes('/pricing')) score += 7;
      if (path.includes('/contact')) score += 6;
      
      // Prefer shorter URLs (faster to load)
      const segments = path.split('/').filter(s => s.length > 0);
      score -= segments.length * 0.5;
      
      return { url, score };
    })
    .sort((a, b) => b.score - a.score)
    .map(item => item.url);
}

/**
 * Optimized parallel fetching with caching
 */
async function fetchMultiplePagesOptimized(
  urls: string[], 
  cache: KVNamespace | undefined,
  performanceMetrics: any
): Promise<string[]> {
  const results: string[] = [];
  const BATCH_SIZE = 8; // Increased batch size for speed
  
  // Process all URLs in parallel batches
  for (let i = 0; i < urls.length; i += BATCH_SIZE) {
    const batch = urls.slice(i, i + BATCH_SIZE);
    
    const batchPromises = batch.map(async (url) => {
      // Check cache first
      if (cache) {
        const cacheKey = `page:${url}`;
        const cached = await cache.get(cacheKey);
        if (cached) {
          performanceMetrics.cacheHits++;
          return cached;
        }
      }
      
      // Fetch with minimal delay
      const html = await fetchPageOptimized(url);
      
      // Cache successful fetches
      if (html && cache) {
        const cacheKey = `page:${url}`;
        await cache.put(cacheKey, html, { expirationTtl: 1800 }); // 30 min cache
      }
      
      return html;
    });
    
    const batchResults = await Promise.all(batchPromises);
    performanceMetrics.parallelFetches += batch.length;
    
    // Add successful results
    batchResults.forEach(html => {
      if (html) results.push(html);
    });
  }
  
  return results;
}

/**
 * Fast content extraction without heavy processing
 */
function extractContentFast(html: string): string {
  return html
    // Remove scripts, styles, nav, footer quickly
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<nav\b[^<]*(?:(?!<\/nav>)<[^<]*)*<\/nav>/gi, '')
    .replace(/<footer\b[^<]*(?:(?!<\/footer>)<[^<]*)*<\/footer>/gi, '')
    .replace(/<header\b[^<]*(?:(?!<\/header>)<[^<]*)*<\/header>/gi, '')
    
    // Add line breaks and remove tags
    .replace(/<(div|p|h[1-6]|li|br|section|article|main)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    
    // Basic entity decoding
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    
    // Fast whitespace cleanup
    .replace(/\n\s*\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/^\s+|\s+$/gm, '')
    .trim();
}

/**
 * Cached domain traffic fetching
 */
async function fetchDomainTrafficWithCache(domain: string, cache: KVNamespace | undefined): Promise<any> {
  if (!cache) {
    return await fetchDomainTraffic(domain);
  }
  
  const cacheKey = `traffic:${domain}`;
  const cached = await cache.get(cacheKey);
  
  if (cached) {
    return JSON.parse(cached);
  }
  
  const trafficData = await fetchDomainTraffic(domain);
  if (trafficData) {
    await cache.put(cacheKey, JSON.stringify(trafficData), { expirationTtl: 86400 }); // 24 hours
  }
  
  return trafficData;
}