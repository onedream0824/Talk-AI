export interface WidgetConfig {
  agentId: string;
  vapiApiKey?: string;
  color: string;
  position: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
  logoUrl?: string;
  locale: string;
  theme: 'light' | 'dark' | 'auto';
  radius: number;
  zIndex: number;
  apiUrl: string;
  analyticsUrl: string;
  siteId?: string;
}

export interface WidgetOptions extends Partial<WidgetConfig> {
  agentId: string; // Required
}

export interface VapiSession {
  id: string;
  status: 'idle' | 'connecting' | 'connected' | 'disconnected';
  start: () => Promise<void>;
  stop: () => Promise<void>;
  on: (event: string, callback: Function) => void;
  off: (event: string, callback: Function) => void;
}

export interface AnalyticsEvent {
  id: string;
  type: 'session_started' | 'min_spoken' | 'user_feedback' | 'widget_opened' | 'widget_closed';
  timestamp: string;
  agentId: string;
  sessionId: string | null;
  metadata?: Record<string, any>;
}

export interface ConfigSource {
  type: 'script' | 'iframe' | 'query' | 'window' | 'options';
  data: Partial<WidgetConfig>;
  priority: number;
}

export interface ParsedConfig {
  config: WidgetConfig;
  sources: ConfigSource[];
  errors: string[];
}

export interface WidgetAPI {
  open(): void;
  close(): void;
  toggle(): void;
  isWidgetOpen(): boolean;
  updateConfig(newConfig: Partial<WidgetConfig>): void;
  getConfig(): WidgetConfig;
  getCurrentSession(): VapiSession | null;
  isSessionActive(): boolean;
  setCallState(state: string): void;
  on(event: string, callback: Function): void;
  off(event: string, callback: Function): void;
  destroy(): void;
}

// Global window interface extensions
declare global {
  interface Window {
    WIDGET_CONFIG?: Partial<WidgetConfig>;
    TalkAIWidget?: WidgetAPI;
    VAPI_WIDGET?: WidgetAPI;
    TalkAIWidgetAPI?: any;
  }
}

export {}; 