/**
 * Configuration options for the VAPI widget
 */
export interface WidgetConfig {
  /** VAPI agent ID - required */
  agentId: string;
  /** VAPI public key - required for API calls */
  vapiPublicKey: string;
  /** Widget primary color */
  color: string;
  /** Widget position on screen */
  position: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
  /** Widget theme */
  theme: 'light' | 'dark' | 'auto';
  /** Widget size */
  size: 'small' | 'medium' | 'large';
  /** Show widget by default */
  autoShow: boolean;
  /** Custom CSS for styling */
  customCSS?: string;
  logoUrl?: string;
  locale?: string;
  borderRadius?: number;
  zIndex?: number;
}

/**
 * Widget state information
 */
export interface WidgetState {
  /** Whether widget UI is open/visible */
  isOpen: boolean;
  /** Whether voice call is active */
  isConnected: boolean;
  /** Whether widget is in loading state */
  isLoading: boolean;
  /** Current error message, if any */
  error: string | null;
  /** Current call duration in seconds */
  callDuration: number;
}

/**
 * Widget API for external control
 */
export interface WidgetAPI {
  /** Open/show the widget */
  open(): void;
  /** Close/hide the widget */
  close(): void;
  /** Toggle widget visibility */
  toggle(): void;
  /** Update widget configuration */
  updateConfig(config: Partial<WidgetConfig>): void;
  /** Get current widget state */
  getState(): WidgetState;
  /** Destroy the widget and clean up */
  destroy(): void;
}

/**
 * VAPI session information
 */
export interface VapiSession {
  /** Session ID */
  id: string;
  /** Session status */
  status: 'connecting' | 'connected' | 'disconnected' | 'error';
  /** Session start time */
  startTime?: Date;
  /** Session end time */
  endTime?: Date;
  /** Session duration in seconds */
  duration?: number;
}

/**
 * Configuration source types
 */
export type ConfigSource = {
  type: 'script' | 'iframe' | 'window';
  config: Partial<WidgetConfig>;
  priority: number;
};

/**
 * Default configuration values
 */
export const DEFAULT_CONFIG: Omit<WidgetConfig, 'agentId' | 'vapiPublicKey'> = {
  color: '#007bff',
  position: 'bottom-right',
  theme: 'auto',
  size: 'medium',
  autoShow: true,
};

// Global window interface extensions
declare global {
  interface Window {
    VAPI_WIDGET_CONFIG?: Partial<WidgetConfig>;
    VapiWidget?: any;
  }
} 