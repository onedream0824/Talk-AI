// Domain Traffic API Response Types
export interface DomainTrafficResponse {
  date: string;
  registrationTime: string | null;
  overview: {
    globalRank: number;
    visitDuration: number;
    pagesPerVisit: number;
    monthlyVisits: number;
    bounceRate: number;
    countryRank: number;
  };
  monthlyTrends: Array<{
    visits: number;
    month: string;
  }>;
  expirationTime: string | null;
  domain: string;
  countryDistribution: Array<{
    country: string;
    code: string;
    percentage: number;
  }>;
  topKeywords: Array<{
    Volume: number;
    Cpc: number | null;
    EstimatedValue: number;
    Name: string;
  }>;
  trafficSources: Array<{
    percentage: number;
    source: string;
  }>;
}

// Our simplified response format
export interface DomainLookupResponse {
  valid: boolean;
  monthlyVisits: number;
  locale: string;
  visitDuration?: number;
}

// Error response format
export interface ErrorResponse {
  error: string;
  message: string;
  code?: number;
}

// Rate limiting types
export interface RateLimitInfo {
  count: number;
  windowStart: number;
  lastRequest: number;
}

// Cloudflare Worker environment bindings
export interface Env {
  CACHE?: KVNamespace;
  VAPI_PROD_KEY?: string;
  STRIPE_KEY?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_KEY?: string;
} 