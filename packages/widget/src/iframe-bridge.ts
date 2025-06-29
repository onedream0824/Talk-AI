/**
 * Secure postMessage bridge for iframe communication
 * Handles bi-directional communication with origin whitelisting and CORS enforcement
 */

export interface MessageData {
  type: string;
  payload: any;
  id?: string;
  timestamp?: number;
}

export interface BridgeConfig {
  allowedOrigins: string[];
  targetOrigin?: string;
  timeout: number;
  enableLogging: boolean;
}

export interface PendingMessage {
  resolve: (value: any) => void;
  reject: (error: Error) => void;
  timeout: NodeJS.Timeout;
}

export class IframeBridge {
  private config: BridgeConfig;
  private eventListeners: Map<string, Function[]> = new Map();
  private pendingMessages: Map<string, PendingMessage> = new Map();
  private messageId: number = 0;
  private isInitialized: boolean = false;

  constructor(config: Partial<BridgeConfig> = {}) {
    this.config = {
      allowedOrigins: ['*'], // Default to allow all - should be restricted in production
      timeout: 5000, // 5 seconds
      enableLogging: false,
      ...config
    };
  }

  /**
   * Initialize the bridge
   */
  initialize(): void {
    if (this.isInitialized) {
      return;
    }

    // Set up message listener
    window.addEventListener('message', this.handleMessage.bind(this));
    this.isInitialized = true;

    if (this.config.enableLogging) {
      console.log('IframeBridge initialized with config:', this.config);
    }
  }

  /**
   * Send a message to the target window/iframe
   */
  async sendMessage(type: string, payload: any, targetWindow?: Window): Promise<any> {
    if (!this.isInitialized) {
      throw new Error('Bridge not initialized');
    }

    const messageId = this.generateMessageId();
    const message: MessageData = {
      type,
      payload,
      id: messageId,
      timestamp: Date.now()
    };

    const target = targetWindow || window.parent;
    const targetOrigin = this.config.targetOrigin || '*';

    return new Promise((resolve, reject) => {
      // Set up timeout
      const timeout = setTimeout(() => {
        this.pendingMessages.delete(messageId);
        reject(new Error(`Message timeout: ${type}`));
      }, this.config.timeout);

      // Store pending message
      this.pendingMessages.set(messageId, {
        resolve,
        reject,
        timeout
      });

      // Send message
      try {
        target.postMessage(message, targetOrigin);
        
        if (this.config.enableLogging) {
          console.log('Sent message:', message);
        }
      } catch (error) {
        this.pendingMessages.delete(messageId);
        clearTimeout(timeout);
        reject(error);
      }
    });
  }

  /**
   * Send a message without expecting a response
   */
  postMessage(type: string, payload: any, targetWindow?: Window): void {
    if (!this.isInitialized) {
      throw new Error('Bridge not initialized');
    }

    const message: MessageData = {
      type,
      payload,
      timestamp: Date.now()
    };

    const target = targetWindow || window.parent;
    const targetOrigin = this.config.targetOrigin || '*';

    try {
      target.postMessage(message, targetOrigin);
      
      if (this.config.enableLogging) {
        console.log('Posted message:', message);
      }
    } catch (error) {
      console.error('Failed to post message:', error);
    }
  }

  /**
   * Handle incoming messages
   */
  private handleMessage(event: MessageEvent): void {
    // Validate origin
    if (!this.isOriginAllowed(event.origin)) {
      if (this.config.enableLogging) {
        console.warn('Message from disallowed origin:', event.origin);
      }
      return;
    }

    // Validate message structure
    if (!this.isValidMessage(event.data)) {
      if (this.config.enableLogging) {
        console.warn('Invalid message structure:', event.data);
      }
      return;
    }

    const message = event.data as MessageData;

    if (this.config.enableLogging) {
      console.log('Received message:', message);
    }

    // Handle response messages
    if (message.id && this.pendingMessages.has(message.id)) {
      const pending = this.pendingMessages.get(message.id)!;
      this.pendingMessages.delete(message.id);
      clearTimeout(pending.timeout);

      if (message.type.endsWith('-error')) {
        pending.reject(new Error(message.payload.error || 'Unknown error'));
      } else {
        pending.resolve(message.payload);
      }
      return;
    }

    // Emit event for non-response messages
    this.emit(message.type, message.payload, event.source);
  }

  /**
   * Check if origin is allowed
   */
  private isOriginAllowed(origin: string): boolean {
    if (this.config.allowedOrigins.includes('*')) {
      return true;
    }

    return this.config.allowedOrigins.some(allowed => {
      // Support wildcard subdomains
      if (allowed.startsWith('*.')) {
        const domain = allowed.substring(2);
        return origin.endsWith(domain);
      }
      return origin === allowed;
    });
  }

  /**
   * Validate message structure
   */
  private isValidMessage(data: any): boolean {
    return (
      data &&
      typeof data === 'object' &&
      typeof data.type === 'string' &&
      data.payload !== undefined
    );
  }

  /**
   * Generate unique message ID
   */
  private generateMessageId(): string {
    return `msg_${++this.messageId}_${Date.now()}`;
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
          console.error('Error in bridge event listener:', error);
        }
      });
    }
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<BridgeConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }

  /**
   * Check if running in iframe
   */
  static isInIframe(): boolean {
    try {
      return window.self !== window.top;
    } catch (e) {
      // If we can't access window.top due to CORS, we're likely in an iframe
      return true;
    }
  }

  /**
   * Get parent origin (if accessible)
   */
  static getParentOrigin(): string | null {
    try {
      return window.parent.location.origin;
    } catch (e) {
      // Can't access parent origin due to CORS
      return null;
    }
  }

  /**
   * Cleanup and destroy
   */
  destroy(): void {
    if (this.isInitialized) {
      window.removeEventListener('message', this.handleMessage.bind(this));
      this.isInitialized = false;
    }

    // Clear pending messages
    this.pendingMessages.forEach(pending => {
      clearTimeout(pending.timeout);
      pending.reject(new Error('Bridge destroyed'));
    });
    this.pendingMessages.clear();

    // Clear event listeners
    this.eventListeners.clear();
  }
}

/**
 * Widget-specific message types for VAPI integration
 */
export const WIDGET_MESSAGES = {
  // Widget lifecycle
  WIDGET_READY: 'widget-ready',
  WIDGET_ERROR: 'widget-error',
  WIDGET_OPENED: 'widget-opened',
  WIDGET_CLOSED: 'widget-closed',

  // Session management
  SESSION_START: 'session-start',
  SESSION_END: 'session-end',
  SESSION_ERROR: 'session-error',

  // Voice events
  TRANSCRIPT: 'transcript',
  REPLY: 'reply',
  SPEECH_START: 'speech-start',
  SPEECH_END: 'speech-end',
  VOLUME_CHANGE: 'volume-change',

  // Configuration
  UPDATE_CONFIG: 'update-config',
  GET_CONFIG: 'get-config',

  // Analytics
  ANALYTICS_EVENT: 'analytics-event',

  // Responses (automatically generated)
  RESPONSE_SUFFIX: '-response',
  ERROR_SUFFIX: '-error'
} as const;

/**
 * Create an iframe bridge instance
 */
export function createIframeBridge(config?: Partial<BridgeConfig>): IframeBridge {
  return new IframeBridge(config);
}

/**
 * Helper to send widget events to parent
 */
export function sendWidgetEvent(
  bridge: IframeBridge,
  eventType: string,
  payload: any
): void {
  if (IframeBridge.isInIframe()) {
    bridge.postMessage(eventType, payload);
  }
} 