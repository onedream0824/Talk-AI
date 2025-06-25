import { DomainTrafficResponse } from '../types';

/**
 * Domain Traffic API service
 */
const API_BASE_URL = 'https://domaintraffic.org/api/traffic';
const REQUEST_TIMEOUT = 10000; // 10 seconds
const MAX_RETRIES = 3;
const RETRY_DELAY = 1000; // 1 second

/**
 * Fetch domain traffic data from external API
 */
export async function fetchDomainTraffic(domain: string): Promise<DomainTrafficResponse | null> {
  const cleanDomain = domain.replace(/^https?:\/\//, '').split('/')[0];
  const url = `${API_BASE_URL}?domain=${encodeURIComponent(cleanDomain)}`;
  
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'TalkAI-DomainLookup/1.0',
        },
        signal: controller.signal,
      });
      
      clearTimeout(timeoutId);
      
      if (!response.ok) {
        throw new Error(`API request failed with status ${response.status}`);
      }
      
      const data: DomainTrafficResponse = await response.json();
      
      // Validate response structure
      if (!data.domain || !data.overview) {
        throw new Error('Invalid API response structure');
      }
      
      return data;
      
    } catch (error) {
      console.error(`Domain traffic API attempt ${attempt} failed:`, error);
      
      if (attempt === MAX_RETRIES) {
        console.error(`All ${MAX_RETRIES} attempts failed for domain: ${domain}`);
        return null;
      }
      
      // Exponential backoff
      const delay = RETRY_DELAY * Math.pow(2, attempt - 1);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  
  return null;
}

/**
 * Process the API response to extract required data
 */
export function processDomainTrafficData(data: DomainTrafficResponse): {
  monthlyVisits: number;
  visitDuration: number;
  locale: string;
} {
  // Calculate average monthly visits from trends
  let avgMonthlyVisits = data.overview.monthlyVisits;
  
  if (data.monthlyTrends && data.monthlyTrends.length > 0) {
    const totalVisits = data.monthlyTrends.reduce((sum, trend) => sum + trend.visits, 0);
    avgMonthlyVisits = Math.round(totalVisits / data.monthlyTrends.length);
  }
  
  // Get visit duration from overview
  const visitDuration = Math.round(data.overview.visitDuration * 100) / 100; // Round to 2 decimal places
  
  // Determine primary locale from country distribution
  let locale = 'unknown';
  if (data.countryDistribution && data.countryDistribution.length > 0) {
    // Get country with highest percentage
    const primaryCountry = data.countryDistribution.reduce((prev, current) => 
      (prev.percentage > current.percentage) ? prev : current
    );
    locale = primaryCountry.code.toLowerCase();
  }
  
  return {
    monthlyVisits: avgMonthlyVisits,
    visitDuration,
    locale,
  };
} 