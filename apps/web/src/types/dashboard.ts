// Dashboard-related type definitions

// Define the types
type DashboardSection = 'overview' | 'profile' | 'agent' | 'content' | 'conversations' | 'widget' | 'settings' | 'team';

interface AgentSettings {
  agentId: string;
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
}

// Export the types
export type { DashboardSection, AgentSettings }; 