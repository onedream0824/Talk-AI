/**
 * Ethical HTML fetching service with robots.txt compliance and rate limiting
 */

const FETCH_TIMEOUT = 30000; // 30 seconds for robust scraping
const MAX_CONTENT_SIZE = 2 * 1024 * 1024; // 2MB
const DEFAULT_CRAWL_DELAY = 1000; // 1 second default delay

// Honest, stable User-Agent with contact info
const USER_AGENT = 'TalkAIBot/1.0 (+https://talkai.web/scraper-info; contact@talkai.web)';

interface RobotsRules {
  allowed: boolean;
  crawlDelay: number;
  sitemaps: string[];
  lastChecked: number;
}

interface FetchStrategy {
  name: string;
  userAgent: string;
  headers: Record<string, string>;
  delay: number;
}

// Single honest strategy - no rotation
const ETHICAL_STRATEGY: FetchStrategy = {
  name: 'ethical-identified',
  userAgent: USER_AGENT,
  headers: {
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.5',
    'Accept-Encoding': 'gzip, deflate, br',
    'DNT': '1',
    'Connection': 'keep-alive',
    'Upgrade-Insecure-Requests': '1',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Cache-Control': 'no-cache'
  },
  delay: DEFAULT_CRAWL_DELAY
};

/**
 * Check and parse robots.txt for a domain
 */
async function checkRobotsTxt(domain: string, kv?: KVNamespace): Promise<RobotsRules> {
  const cacheKey = `robots:${domain}`;
  const now = Date.now();
  
  // Check cache first (24 hour TTL)
  if (kv) {
    try {
      const cached = await kv.get(cacheKey);
      if (cached) {
        const rules: RobotsRules = JSON.parse(cached);
        if (now - rules.lastChecked < 24 * 60 * 60 * 1000) { // 24 hours
          console.log(`📋 Using cached robots.txt for ${domain}`);
          return rules;
        }
      }
    } catch (error) {
      console.warn('Failed to read robots cache:', error);
    }
  }
  
  // Fetch fresh robots.txt
  console.log(`🤖 Fetching robots.txt for ${domain}`);
  
  const defaultRules: RobotsRules = {
    allowed: true,
    crawlDelay: DEFAULT_CRAWL_DELAY,
    sitemaps: [],
    lastChecked: now
  };
  
  try {
    const robotsUrl = `https://${domain}/robots.txt`;
    const response = await fetch(robotsUrl, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(10000)
    });
    
    if (!response.ok) {
      console.log(`No robots.txt found for ${domain} (${response.status}) - proceeding with defaults`);
      if (kv) {
        await kv.put(cacheKey, JSON.stringify(defaultRules), { expirationTtl: 24 * 60 * 60 });
      }
      return defaultRules;
    }
    
    const robotsText = await response.text();
    const rules = parseRobotsTxt(robotsText, USER_AGENT);
    
    // Cache the results
    if (kv) {
      await kv.put(cacheKey, JSON.stringify(rules), { expirationTtl: 24 * 60 * 60 });
    }
    
    console.log(`✅ Robots.txt parsed for ${domain}:`, {
      allowed: rules.allowed,
      crawlDelay: rules.crawlDelay,
      sitemapCount: rules.sitemaps.length
    });
    
    return rules;
    
  } catch (error) {
    console.warn(`Failed to fetch robots.txt for ${domain}:`, error);
    if (kv) {
      await kv.put(cacheKey, JSON.stringify(defaultRules), { expirationTtl: 24 * 60 * 60 });
    }
    return defaultRules;
  }
}

/**
 * Parse robots.txt content according to RFC 9309
 */
function parseRobotsTxt(robotsText: string, userAgent: string): RobotsRules {
  const lines = robotsText.split('\n').map(line => line.trim());
  const rules: RobotsRules = {
    allowed: true,
    crawlDelay: DEFAULT_CRAWL_DELAY,
    sitemaps: [],
    lastChecked: Date.now()
  };
  
  let currentUserAgent = '';
  let isRelevantSection = false;
  
  for (const line of lines) {
    if (line.startsWith('#') || !line) continue;
    
    const [key, ...valueParts] = line.split(':');
    const value = valueParts.join(':').trim();
    
    if (key.toLowerCase() === 'user-agent') {
      currentUserAgent = value.toLowerCase();
      isRelevantSection = currentUserAgent === '*' || 
                        currentUserAgent === userAgent.toLowerCase() ||
                        currentUserAgent.includes('talkaibot');
    } else if (isRelevantSection) {
      if (key.toLowerCase() === 'disallow') {
        if (value === '/' || value === '') {
          rules.allowed = false;
        }
        // For now, we only check root-level access
        // More sophisticated path matching could be added here
      } else if (key.toLowerCase() === 'crawl-delay') {
        const delay = parseFloat(value);
        if (!isNaN(delay)) {
          rules.crawlDelay = Math.max(delay * 1000, 500); // Min 500ms
        }
      }
    } else if (key.toLowerCase() === 'sitemap') {
      rules.sitemaps.push(value);
    }
  }
  
  return rules;
}

/**
 * Rate limiting per domain
 */
async function checkRateLimit(domain: string, kv?: KVNamespace): Promise<boolean> {
  if (!kv) return true; // No rate limiting without KV
  
  const key = `rate:${domain}`;
  const now = Date.now();
  const windowMs = 60 * 1000; // 1 minute window
  const maxRequests = 10; // Max 10 requests per minute per domain
  
  try {
    const rateData = await kv.get(key);
    if (!rateData) {
      await kv.put(key, JSON.stringify({ count: 1, windowStart: now }), { expirationTtl: 60 });
      return true;
    }
    
    const { count, windowStart } = JSON.parse(rateData);
    
    if (now - windowStart > windowMs) {
      // New window
      await kv.put(key, JSON.stringify({ count: 1, windowStart: now }), { expirationTtl: 60 });
      return true;
    }
    
    if (count >= maxRequests) {
      console.warn(`⏰ Rate limit exceeded for ${domain}: ${count}/${maxRequests} requests`);
      return false;
    }
    
    await kv.put(key, JSON.stringify({ count: count + 1, windowStart }), { expirationTtl: 60 });
    return true;
    
  } catch (error) {
    console.warn('Rate limit check failed:', error);
    return true; // Allow on error
  }
}

/**
 * Fetch homepage HTML with ethical scraping practices
 */
export async function fetchHomepageHtml(
  domain: string, 
  kv?: KVNamespace
): Promise<{ html: string; strategy: string; cached?: boolean } | null> {
  
  console.log(`🌐 Starting ethical fetch for ${domain}`);
  
  try {
    // Step 1: Check robots.txt compliance
    const robotsRules = await checkRobotsTxt(domain, kv);
    if (!robotsRules.allowed) {
      console.warn(`🚫 Robots.txt disallows crawling for ${domain}`);
      throw new Error(`blocked: robots.txt disallows crawling`);
    }
    
    // Step 2: Check rate limits
    const rateLimitOk = await checkRateLimit(domain, kv);
    if (!rateLimitOk) {
      throw new Error(`blocked: rate limit exceeded`);
    }
    
    // Step 3: Check for cached content with ETag/Last-Modified
    const cacheKey = `html:${domain}`;
    let etag: string | null = null;
    let lastModified: string | null = null;
    
    if (kv) {
      try {
        const cached = await kv.get(cacheKey);
        if (cached) {
          const cachedData = JSON.parse(cached);
          if (cachedData.etag || cachedData.lastModified) {
            etag = cachedData.etag;
            lastModified = cachedData.lastModified;
            console.log(`📦 Found cached content for ${domain} with validation headers`);
          }
        }
      } catch (error) {
        console.warn('Cache check failed:', error);
      }
    }
    
    // Step 4: Respect crawl delay
    if (robotsRules.crawlDelay > DEFAULT_CRAWL_DELAY) {
      console.log(`⏱️  Respecting crawl delay: ${robotsRules.crawlDelay}ms for ${domain}`);
      await new Promise(resolve => setTimeout(resolve, robotsRules.crawlDelay));
    }
    
    // Step 5: Prepare headers with conditional requests
    const headers: Record<string, string> = {
      ...ETHICAL_STRATEGY.headers,
      'User-Agent': ETHICAL_STRATEGY.userAgent
    };
    
    if (etag) {
      headers['If-None-Match'] = etag;
    }
    if (lastModified) {
      headers['If-Modified-Since'] = lastModified;
    }
    
    // Step 6: Make the request
    const url = `https://${domain}`;
    console.log(`📡 Fetching ${url} with ethical headers`);
    
    const response = await fetch(url, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(FETCH_TIMEOUT),
      cf: {
        cacheEverything: false,
        scrapeShield: false
      }
    });
    
    // Handle 304 Not Modified
    if (response.status === 304 && kv) {
      console.log(`✅ Content not modified for ${domain} - using cached version`);
      const cached = await kv.get(cacheKey);
      if (cached) {
        const cachedData = JSON.parse(cached);
        return {
          html: cachedData.html,
          strategy: 'conditional-request-cached',
          cached: true
        };
      }
    }
    
    // Handle blocking responses
    if (response.status === 403 || response.status === 429) {
      const retryAfter = response.headers.get('retry-after');
      console.warn(`🚫 Blocked by ${domain} (${response.status})${retryAfter ? ` - retry after ${retryAfter}s` : ''}`);
      throw new Error(`blocked: HTTP ${response.status}${retryAfter ? ` retry-after-${retryAfter}` : ''}`);
    }
    
    if (!response.ok) {
      console.warn(`❌ Failed to fetch ${domain}: ${response.status} ${response.statusText}`);
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    // Check content type
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('text/html')) {
      console.warn(`⚠️  Non-HTML content type for ${domain}: ${contentType}`);
      throw new Error(`Non-HTML content: ${contentType}`);
    }
    
    // Read response with size limit
    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('No response body');
    }
    
    let html = '';
    let totalSize = 0;
    
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      totalSize += value.length;
      if (totalSize > MAX_CONTENT_SIZE) {
        reader.releaseLock();
        throw new Error(`Content too large: ${totalSize} bytes`);
      }
      
      html += new TextDecoder().decode(value);
    }
    
    console.log(`✅ Successfully fetched ${domain}: ${html.length} characters`);
    
    // Cache the result with validation headers
    if (kv) {
      const cacheData = {
        html,
        etag: response.headers.get('etag'),
        lastModified: response.headers.get('last-modified'),
        timestamp: Date.now()
      };
      
      // Cache for 1 hour by default, or use Cache-Control if present
      let ttl = 3600; // 1 hour
      const cacheControl = response.headers.get('cache-control');
      if (cacheControl) {
        const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
        if (maxAgeMatch) {
          const parsedTtl = parseInt(maxAgeMatch[1]);
          // Ensure TTL is at least 60 seconds (KV requirement)
          ttl = Math.max(parsedTtl, 60);
        }
      }
      
      await kv.put(cacheKey, JSON.stringify(cacheData), { expirationTtl: ttl });
    }
    
    return {
      html,
      strategy: 'ethical-identified'
    };
    
  } catch (error: any) {
    console.error(`❌ Ethical fetch failed for ${domain}:`, error.message);
    throw error;
  }
} 