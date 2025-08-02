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

// Generate Agent API Types
export interface GenerateAgentRequest {
  siteId: string;
}

export interface GenerateAgentResponse {
  schema: VAPIAssistantSchema;
  contentHash: string;
  cached: boolean;
}

export interface VAPIAssistantSchema {
  name: string;
  model: string;
  system_prompt: string;
  knowledge: string;
  example_conversations: ConversationFlow[];
  voice: string;
}

export interface AssistantAnalysis {
  businessContext: string;
  brandVoice: string[];
  productsServices: string[];
  faqs: Array<{ q: string; a: string }>;
  systemPrompt: string;
  voiceRecommendations: string[];
  knowledgeBase: string;
  conversationFlows: ConversationFlow[];
}

export interface ConversationFlow {
  scenario: string;
  steps: Array<{
    user: string;
    assistant: string;
  }>;
}

// Pricing Engine Types
export interface PricingRequest {
  domain: string;
  selectedPlan: 'starter' | 'professional' | 'business' | 'enterprise';
}

export interface PricingResponse {
  domain: string;
  tier: 'starter' | 'professional' | 'business' | 'enterprise';
  conversationLimit: number; // -1 for unlimited (enterprise)
  dailyPrice: number; // in cents, -1 for contact us
  monthlyPrice: number; // in cents, -1 for contact us
  description: string;
  isEnterprise: boolean;
  contactRequired: boolean;
  priceJWT: string | null; // null for enterprise
  stripeProductId?: string; // Added for real Stripe integration
}

export interface PricingTier {
  name: 'starter' | 'professional' | 'business' | 'enterprise';
  conversationLimit: number; // -1 for unlimited
  agentLimit: number; // -1 for unlimited, max number of voice agents
  dailyPrice: number; // in cents, -1 for contact us
  monthlyPrice: number; // in cents, -1 for contact us
  description: string;
  stripeProductId?: string; // Added for real Stripe product integration
}



// Stripe-related types
export interface StripeCheckoutRequest {
  priceToken: string;
}

export interface StripeCheckoutResponse {
  sessionUrl: string;
  sessionId: string;
}

export interface PricePayload {
  domain: string;
  amount: number; // in cents
  currency: string;
  vapiPlanId: string;
  siteId: string;
  tier: string;
  voicePreset: string;
  exp: number; // expiration timestamp
  stripeProductId?: string; // Added for real Stripe product integration
}

// Cloudflare Worker environment bindings
export interface Env {
  CACHE?: KVNamespace;
  AGENT_CONFIG?: DurableObjectNamespace;
  VAPI_PROD_KEY?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  STRIPE_KEY?: string; // Keep for backward compatibility
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_KEY?: string;
  OPENAI_KEY?: string;
  OPENAI_API_KEY?: string;
  JWT_SECRET?: string;
  PROVISION_QUEUE?: Queue;
  DEMO_ASSISTANT_ID?: string;
  HMAC_SECRET?: string;
} 