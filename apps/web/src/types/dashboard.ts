// Dashboard-related type definitions

// Define the types
type DashboardSection = 'overview' | 'profile' | 'agent' | 'content' | 'conversations' | 'contacts' | 'widget' | 'settings' | 'team' | 'metrics';

interface AgentSettings {
  id: string; // UUID voice_agent_id for new APIs
  agentId: string; // Legacy string agent_id
  assistantId?: string;
  domain: string;
  voicePreference: string;
  firstMessage: string;
  voiceTone?: 'professional' | 'friendly' | 'casual';
  customization?: {
    color: string;
    position: string;
    theme: string;
  };
  plan: string;
  widgetCode?: string;
  scraped_content?: string;
  customer_name?: string;
  customer_email?: string;
  speechRate?: string;
  language?: string;
  status?: 'active' | 'error' | 'disabled';
  created_at?: string;
  updated_at?: string;
}

// Multi-agent management types
interface Organization {
  id: string;
  name: string;
  subscription_tier: 'starter' | 'professional' | 'business' | 'enterprise';
  max_agents: number;
  subscription_status: string;
}

interface AgentLimitInfo {
  currentCount: number;
  maxAllowed: number;
  canCreateMore: boolean;
  subscriptionTier: string;
}

// Content Management Types
interface ContentPage {
  id: string;
  organization_id: string;
  user_id: string;
  title: string;
  slug: string;
  path: string;
  content: string;
  content_type: 'text' | 'markdown' | 'html';
  excerpt?: string;
  source_type: 'scraped' | 'manual' | 'uploaded' | 'generated';
  source_url?: string;
  source_file_name?: string;
  status: 'active' | 'draft' | 'archived';
  is_primary: boolean;
  priority: number;
  include_in_training: boolean;
  training_weight: number;
  created_at: string;
  updated_at: string;
  last_accessed_at: string;
  latest_version?: number;
}

interface ContentFile {
  id: string;
  organization_id: string;
  user_id: string;
  voice_agent_id?: string; // Added for agent relationship
  content_page_id?: string;
  file_name: string;
  original_name: string;
  file_type: string;
  file_size: number;
  file_extension: string;
  storage_path: string;
  storage_bucket: string;
  extracted_text?: string;
  processing_status: 'pending' | 'processing' | 'completed' | 'failed';
  processing_error?: string;
  content_type: 'document' | 'image' | 'video' | 'audio' | 'other';
  include_in_training: boolean;
  created_at: string;
  updated_at: string;
}

// Unified content item for UI display (can be either page or file)
interface ContentItem {
  id: string;
  type: 'page' | 'file';
  title: string;
  status: 'active' | 'draft' | 'archived';
  source_type: string;
  content?: string;
  file_name?: string;
  file_size?: number;
  include_in_training: boolean;
  created_at: string;
  updated_at: string;
}

interface ContentVersion {
  id: string;
  content_page_id: string;
  user_id: string;
  version_number: number;
  title: string;
  content: string;
  content_type: string;
  change_summary?: string;
  change_type: 'create' | 'edit' | 'restore' | 'import';
  created_at: string;
}

// Contact Management Types
interface Contact {
  id: string;
  call_id: string;
  agent_id: string;
  voice_agent_id: string;
  customer_name?: string;
  customer_email?: string;
  inquiry_type?: string;
  first_contact_date: string;
  last_contact_date: string;
  total_calls: number;
  total_duration: number;
  sentiment: 'positive' | 'negative' | 'neutral' | 'unknown';
  status: 'new' | 'contacted' | 'in-progress' | 'resolved' | 'escalated';
  notes?: string;
  domain: string;
  voice_preference: string;
}

interface ContactSummary {
  totalContacts: number;
  newContacts: number;
  inProgressQueries: number;
  resolvedQueries: number;
  inquiryTypes: { [key: string]: number };
  sentimentBreakdown: { [key: string]: number };
}

// Export the types
export type { 
  DashboardSection, 
  AgentSettings, 
  Organization,
  AgentLimitInfo,
  ContentPage, 
  ContentFile, 
  ContentVersion,
  ContentItem,
  Contact,
  ContactSummary
}; 