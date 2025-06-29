import type { WidgetConfig, VapiSession, AnalyticsEvent } from './types.js';

// VAPI SDK types (will be available after dynamic import)
interface VapiSDK {
  createAssistant(options: { assistantId: string; apiKey?: string }): Promise<VapiAssistant>;
}

interface VapiAssistant {
  id: string;
  start(options?: { mic?: boolean; autoEndSilence?: number }): Promise<VapiSDKSession>;
  stop(): void;
  on(event: string, callback: Function): void;
}

interface VapiSDKSession {
  id: string;
  connectionState: 'connecting' | 'connected' | 'reconnecting' | 'ended';
  isConnected: boolean;
  send(text: string): void;
  update(options: any): void;
  stop(reason?: string): void;
  on(event: string, callback: Function): void;
  off(event: string, callback: Function): void;
}

/**
 * VAPI Client wrapper for handling voice sessions
 */
export class VapiClient {
  private config: WidgetConfig;
  private currentSession: VapiSession | null = null;
  private eventListeners: Map<string, Function[]> = new Map();
  private vapiSDK: VapiSDK | null = null;
  private vapiAssistant: VapiAssistant | null = null;
  private vapiSDKSession: VapiSDKSession | null = null;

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
      
      // Create VAPI assistant
      this.vapiAssistant = await this.vapiSDK!.createAssistant({
        assistantId: this.config.agentId
      });
      
      console.log('VAPI client initialized successfully');
    } catch (error) {
      console.error('Failed to initialize VAPI client:', error);
      throw error;
    }
  }

  /**
   * Load VAPI SDK from CDN
   */
  private async loadVapiSDK(): Promise<void> {
    return new Promise((resolve, reject) => {
      // Check if VAPI is already loaded
      if ((window as any).Vapi) {
        this.vapiSDK = (window as any).Vapi;
        resolve();
        return;
      }

      const script = document.createElement('script');
      script.src = 'https://cdn.vapi.ai/web-0.15.3.js';
      script.async = true;
      script.crossOrigin = 'anonymous';
      
      script.onload = () => {
        if ((window as any).Vapi) {
          this.vapiSDK = (window as any).Vapi;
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
  private setupVapiSDKEventListeners(): void {
    if (!this.vapiSDKSession) return;

    this.vapiSDKSession.on('open', () => {
      if (this.currentSession) {
        this.currentSession.status = 'connected';
      }
      this.emit('session-started');
    });

    this.vapiSDKSession.on('end', (_data: any) => {
      this.emit('session-ended');
      if (this.currentSession) {
        this.currentSession.status = 'disconnected';
      }
      this.currentSession = null;
      this.vapiSDKSession = null;
    });

    this.vapiSDKSession.on('transcript', (transcript: any) => {
      this.emit('transcript', transcript);
    });

    this.vapiSDKSession.on('reply', (reply: any) => {
      this.emit('reply', reply);
    });

    this.vapiSDKSession.on('audio-level', (levels: any) => {
      this.emit('volume-change', levels);
    });

    this.vapiSDKSession.on('speech-start', () => {
      this.emit('speech-start');
    });

    this.vapiSDKSession.on('speech-end', () => {
      this.emit('speech-end');
    });

    this.vapiSDKSession.on('error', (error: any) => {
      console.error('VAPI error:', error);
      this.emit('error', error);
    });

    this.vapiSDKSession.on('state', () => {
      this.updateSessionStatus();
    });
  }

  /**
   * Update session status based on VAPI SDK connection state
   */
  private updateSessionStatus(): void {
    if (!this.vapiSDKSession || !this.currentSession) return;

    const connectionState = this.vapiSDKSession.connectionState;
    switch (connectionState) {
      case 'connecting':
        this.currentSession.status = 'connecting';
        break;
      case 'connected':
        this.currentSession.status = 'connected';
        break;
      case 'reconnecting':
        this.currentSession.status = 'connecting';
        break;
      case 'ended':
        this.currentSession.status = 'disconnected';
        break;
    }
  }

  /**
   * Start a voice session
   */
  async startSession(): Promise<VapiSession> {
    if (!this.vapiAssistant) {
      throw new Error('VAPI client not initialized');
    }

    if (this.currentSession) {
      throw new Error('Session already active');
    }

    try {
      // Start the VAPI session
      this.vapiSDKSession = await this.vapiAssistant.start({
        mic: true,
        autoEndSilence: 3000 // 3 seconds of silence before auto-hangup
      });

      // Create our wrapper session object
      const session: VapiSession = {
        id: this.vapiSDKSession.id,
        status: 'connecting',
        start: this.startCall.bind(this),
        stop: this.stopCall.bind(this),
        on: this.on.bind(this),
        off: this.off.bind(this)
      };

      this.currentSession = session;

      // Set up VAPI SDK event listeners
      this.setupVapiSDKEventListeners();

      // Update status based on connection state
      this.updateSessionStatus();

      this.emit('session-connected', session);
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
    if (!this.currentSession || !this.vapiSDKSession) {
      return;
    }

    try {
      this.vapiSDKSession.stop('user_hangup');
      this.currentSession.status = 'disconnected';
      this.emit('session-disconnected');
      this.currentSession = null;
      this.vapiSDKSession = null;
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
    return this.vapiSDKSession?.isConnected || this.currentSession?.status === 'connected';
  }

  /**
   * Internal start call method
   */
  private async startCall(): Promise<void> {
    // This is called by the session object
    // Implementation handled in startSession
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
   * Emit event to listeners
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
   * Track analytics events
   */
  private trackAnalytics(type: AnalyticsEvent['type'], metadata?: Record<string, any>): void {
    const event: AnalyticsEvent = {
      type,
      timestamp: new Date(),
      sessionId: this.currentSession?.id,
      data: { 
        agentId: this.config.agentId,
        siteId: this.config.siteId,
        ...metadata
      }
    };

    // Send to analytics endpoint if configured
    if (this.config.analyticsUrl) {
      this.sendAnalytics(event);
    }

    // Emit analytics event for external tracking
    this.emit('analytics', event);
  }

  /**
   * Send analytics to server
   */
  private async sendAnalytics(event: AnalyticsEvent): Promise<void> {
    try {
      await fetch(this.config.analyticsUrl!, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(event)
      });
    } catch (error) {
      console.warn('Failed to send analytics:', error);
    }
  }

  /**
   * Destroy the client and cleanup
   */
  destroy(): void {
    if (this.currentSession) {
      this.stopSession();
    }

    this.eventListeners.clear();
    this.vapiSDK = null;
    this.vapiAssistant = null;
    this.vapiSDKSession = null;
    this.currentSession = null;
  }
}

/**
 * Create and configure VAPI client
 */
export function createVapiClient(config: WidgetConfig): VapiClient {
  return new VapiClient(config);
} 