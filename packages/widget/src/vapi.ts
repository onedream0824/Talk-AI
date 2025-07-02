import type { WidgetConfig, VapiSession, AnalyticsEvent } from './types.js';

// VAPI SDK types (HTML script tag approach)
interface VapiSDKButtonConfig {
  position?: string;
  offset?: string;
  width?: string;
  height?: string;
  zIndex?: number;
  idle?: {
    color?: string;
    type?: string;
    title?: string;
    subtitle?: string;
    icon?: string;
  };
  loading?: {
    color?: string;
    type?: string;
    title?: string;
    subtitle?: string;
    icon?: string;
  };
  active?: {
    color?: string;
    type?: string;
    title?: string;
    subtitle?: string;
    icon?: string;
  };
}

interface VapiSDKInstance {
  start(): void;
  stop(): void;
  on(event: string, callback: Function): void;
  off(event: string, callback: Function): void;
  isActive(): boolean;
}

interface VapiSDK {
  run(options: {
    apiKey: string;
    assistant: string;
    assistantOverrides?: any;
    config?: VapiSDKButtonConfig;
  }): VapiSDKInstance;
}

/**
 * VAPI Client wrapper for handling voice sessions
 */
export class VapiClient {
  private config: WidgetConfig;
  private currentSession: VapiSession | null = null;
  private eventListeners: Map<string, Function[]> = new Map();
  private vapiSDK: VapiSDK | null = null;
  private vapiInstance: VapiSDKInstance | null = null;

  constructor(config: WidgetConfig) {
    this.config = config;
  }

  /**
   * Initialize VAPI client
   */
  async initialize(): Promise<void> {
    try {
      // Load VAPI SDK dynamically
      await this.loadVapiSDK();
      
      // Create VAPI instance using the HTML script tag API
      this.vapiInstance = this.vapiSDK!.run({
        apiKey: this.config.vapiApiKey || 'your-public-key', // TODO: Get from config
        assistant: this.config.agentId,
        assistantOverrides: {
          // Optional overrides
        },
        config: {
          // Hide the default button since we have our own
          position: 'bottom-right',
          zIndex: -1, // Hide behind our widget
          idle: {
            color: 'transparent',
            type: 'round'
          }
        }
      });
      
      // Set up event listeners
      this.setupVapiEventListeners();
      
      console.log('VAPI client initialized successfully');
    } catch (error) {
      console.error('Failed to initialize VAPI client:', error);
      throw error;
    }
  }

  /**
   * Load VAPI SDK from CDN (HTML script tag version)
   */
  private async loadVapiSDK(): Promise<void> {
    return new Promise((resolve, reject) => {
      // Check if VAPI is already loaded
      if ((window as any).vapiSDK) {
        this.vapiSDK = (window as any).vapiSDK;
        resolve();
        return;
      }

      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/gh/VapiAI/html-script-tag@latest/dist/assets/index.js';
      script.async = true;
      script.defer = true;
      
      script.onload = () => {
        if ((window as any).vapiSDK) {
          this.vapiSDK = (window as any).vapiSDK;
          resolve();
        } else {
          reject(new Error('VAPI SDK failed to load'));
        }
      };
      
      script.onerror = () => reject(new Error('Failed to load VAPI SDK'));
      document.head.appendChild(script);
    });
  }

  /**
   * Set up VAPI SDK event listeners
   */
  private setupVapiEventListeners(): void {
    if (!this.vapiInstance) return;

    this.vapiInstance.on('call-start', () => {
      console.log('VAPI call started');
      this.currentSession = {
        id: 'vapi-session-' + Date.now(),
        status: 'connected',
        start: this.startCall.bind(this),
        stop: this.stopCall.bind(this),
        on: this.on.bind(this),
        off: this.off.bind(this)
      };
      this.emit('session-started');
      this.emit('session-connected', this.currentSession);
    });

    this.vapiInstance.on('call-end', () => {
      console.log('VAPI call ended');
      this.emit('session-ended');
      if (this.currentSession) {
        this.currentSession.status = 'disconnected';
      }
      this.currentSession = null;
    });

    this.vapiInstance.on('speech-start', () => {
      this.emit('speech-start');
    });

    this.vapiInstance.on('speech-end', () => {
      this.emit('speech-end');
    });

    this.vapiInstance.on('volume-level', (level: number) => {
      this.emit('volume-change', { level });
    });

    this.vapiInstance.on('message', (message: any) => {
      if (message.type === 'transcript') {
        this.emit('transcript', message);
      } else if (message.type === 'function-call') {
        this.emit('reply', message);
      }
    });

    this.vapiInstance.on('error', (error: any) => {
      console.error('VAPI error:', error);
      this.emit('error', error);
    });
  }

  /**
   * Start a voice session
   */
  async startSession(): Promise<VapiSession> {
    if (!this.vapiInstance) {
      throw new Error('VAPI client not initialized');
    }

    if (this.currentSession) {
      throw new Error('Session already active');
    }

    try {
      // Start the VAPI call
      this.vapiInstance.start();

      // Create our wrapper session object
      const session: VapiSession = {
        id: 'vapi-session-' + Date.now(),
        status: 'connecting',
        start: this.startCall.bind(this),
        stop: this.stopCall.bind(this),
        on: this.on.bind(this),
        off: this.off.bind(this)
      };

      this.currentSession = session;
      this.trackAnalytics('session_started');
      return session;
    } catch (error) {
      console.error('Failed to start session:', error);
      this.currentSession = null;
      throw error;
    }
  }

  /**
   * Stop the current voice session
   */
  async stopSession(): Promise<void> {
    if (!this.currentSession || !this.vapiInstance) {
      return;
    }

    try {
      this.vapiInstance.stop();
      this.currentSession.status = 'disconnected';
      this.emit('session-disconnected');
      this.currentSession = null;
    } catch (error) {
      console.error('Failed to stop session:', error);
      throw error;
    }
  }

  /**
   * Get current session
   */
  getCurrentSession(): VapiSession | null {
    return this.currentSession;
  }

  /**
   * Check if session is active
   */
  isSessionActive(): boolean {
    return this.vapiInstance?.isActive() || this.currentSession?.status === 'connected';
  }

  /**
   * Internal start call method
   */
  private async startCall(): Promise<void> {
    // This is called by the session wrapper
  }

  /**
   * Internal stop call method
   */
  private async stopCall(): Promise<void> {
    await this.stopSession();
  }

  /**
   * Add event listener
   */
  on(event: string, callback: Function): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event)!.push(callback);
  }

  /**
   * Remove event listener
   */
  off(event: string, callback: Function): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      const index = listeners.indexOf(callback);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    }
  }

  /**
   * Emit event to all listeners
   */
  private emit(event: string, ...args: any[]): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.forEach(callback => {
        try {
          callback(...args);
        } catch (error) {
          console.error(`Error in event listener for ${event}:`, error);
        }
      });
    }
  }

  /**
   * Track analytics event
   */
  private trackAnalytics(type: AnalyticsEvent['type'], metadata?: Record<string, any>): void {
    const event: AnalyticsEvent = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      type,
      agentId: this.config.agentId,
      sessionId: this.currentSession?.id || null,
      metadata: {
        userAgent: navigator.userAgent,
        url: window.location.href,
        ...metadata
      }
    };

    // Send analytics in background
    this.sendAnalytics(event).catch(error => {
      console.warn('Failed to send analytics:', error);
    });
  }

  /**
   * Send analytics event to server
   */
  private async sendAnalytics(event: AnalyticsEvent): Promise<void> {
    try {
      const response = await fetch(this.config.analyticsUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(event)
      });

      if (!response.ok) {
        throw new Error(`Analytics request failed: ${response.status}`);
      }
    } catch (error) {
      // Silently fail analytics to not interrupt user experience
      console.debug('Analytics error:', error);
    }
  }

  /**
   * Destroy the client and clean up resources
   */
  destroy(): void {
    if (this.vapiInstance) {
      this.vapiInstance.stop();
    }
    this.eventListeners.clear();
    this.currentSession = null;
    this.vapiInstance = null;
    this.vapiSDK = null;
  }
}

/**
 * Create a new VAPI client instance
 */
export function createVapiClient(config: WidgetConfig): VapiClient {
  return new VapiClient(config);
} 