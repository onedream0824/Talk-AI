import type { WidgetConfig, WidgetOptions, WidgetAPI, VapiSession } from './types.js';
import { parseConfig, logConfigSources } from './config.js';
import { 
  createWidgetButton, 
  createWidgetModal, 
  showModal, 
  hideModal, 
  updateStatus, 
  toggleButtons 
} from './dom.js';
import { createVapiClient, VapiClient } from './vapi.js';
import { createSpeechDetector, SpeechDetector } from './speech.js';
import { createIframeBridge, IframeBridge, WIDGET_MESSAGES, sendWidgetEvent } from './iframe-bridge.js';

/**
 * Main TalkAI Widget class
 */
export class TalkAIWidget implements WidgetAPI {
  private config: WidgetConfig;
  private button: HTMLButtonElement | null = null;
  private modal: HTMLDivElement | null = null;
  private vapiClient: VapiClient | null = null;
  private speechDetector: SpeechDetector | null = null;
  private iframeBridge: IframeBridge | null = null;
  private isOpen: boolean = false;

  private eventListeners: Map<string, Function[]> = new Map();

  constructor(options?: WidgetOptions) {
    console.log('TalkAI Widget: Constructor called with options:', options);
    
    // Parse configuration from all sources
    const parsed = parseConfig(options);
    
    if (parsed.errors.length > 0) {
      console.warn('TalkAI Widget configuration warnings:', parsed.errors);
    }
    
    this.config = parsed.config;
    console.log('TalkAI Widget: Final config:', this.config);
    
    // Log configuration sources in development
    logConfigSources(parsed);
    
    // Initialize the widget asynchronously but don't wait for it
    this.init().catch(error => {
      console.error('TalkAI Widget: Initialization failed:', error);
    });
    
    console.log('TalkAI Widget: Constructor completed, async init started');
  }

  /**
   * Initialize the widget
   */
  private async init(): Promise<void> {
    try {
      console.log('TalkAI Widget: Starting initialization...');
      
      // Validate required configuration
      if (!this.config.agentId) {
        throw new Error('agentId is required to initialize TalkAI Widget');
      }
      console.log('TalkAI Widget: Config validation passed');

      // Wait for DOM to be ready
      if (document.readyState === 'loading') {
        console.log('TalkAI Widget: Waiting for DOM to load...');
        await new Promise(resolve => {
          document.addEventListener('DOMContentLoaded', resolve);
        });
      }
      console.log('TalkAI Widget: DOM ready');

      // Create DOM elements
      console.log('TalkAI Widget: Creating DOM elements...');
      this.createElements();
      console.log('TalkAI Widget: DOM elements created');
      
      // Initialize VAPI client
      console.log('TalkAI Widget: Initializing VAPI client...');
      this.vapiClient = createVapiClient(this.config);
      await this.vapiClient.initialize();
      console.log('TalkAI Widget: VAPI client initialized');
      
      // Initialize speech detection if supported
      console.log('TalkAI Widget: Initializing speech detection...');
      this.initializeSpeechDetection();
      console.log('TalkAI Widget: Speech detection initialized');
      
      // Initialize iframe bridge if in iframe
      console.log('TalkAI Widget: Initializing iframe bridge...');
      this.initializeIframeBridge();
      console.log('TalkAI Widget: Iframe bridge initialized');
      
      // Set up event listeners
      console.log('TalkAI Widget: Setting up event listeners...');
      this.setupEventListeners();
      console.log('TalkAI Widget: Event listeners set up');
      
      this.emit('initialized');
      
      console.log('TalkAI Widget initialized successfully');
    } catch (error) {
      console.error('Failed to initialize TalkAI Widget:', error);
      this.emit('error', error);
      throw error;
    }
  }

  /**
   * Create DOM elements
   */
  private createElements(): void {
    // Create button
    this.button = createWidgetButton(this.config);
    document.body.appendChild(this.button);

    // Create modal
    this.modal = createWidgetModal(this.config);
    document.body.appendChild(this.modal);

    // Set up button click handler
    this.button.addEventListener('click', () => {
      this.toggle();
    });

    // Set up modal event handlers
    this.setupModalEventHandlers();
  }

  /**
   * Set up modal event handlers
   */
  private setupModalEventHandlers(): void {
    if (!this.modal) return;

    // Close button
    const closeBtn = this.modal.querySelector('.talkai-widget-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        this.close();
      });
    }

    // Start conversation button
    const startBtn = this.modal.querySelector('.talkai-widget-start-btn');
    if (startBtn) {
      startBtn.addEventListener('click', () => {
        this.startConversation();
      });
    }

    // Stop conversation button
    const stopBtn = this.modal.querySelector('.talkai-widget-stop-btn');
    if (stopBtn) {
      stopBtn.addEventListener('click', () => {
        this.stopConversation();
      });
    }

    // Click outside to close
    this.modal.addEventListener('click', (e) => {
      if (e.target === this.modal) {
        this.close();
      }
    });
  }

  /**
   * Initialize speech detection
   */
  private initializeSpeechDetection(): void {
    if (!SpeechDetector.isSupported()) {
      console.log('Speech detection not supported in this browser');
      return;
    }

    this.speechDetector = createSpeechDetector({
      keywords: ['hey assistant', 'voice chat', 'start call', 'talk ai'],
      language: this.config.locale,
      confidenceThreshold: 0.7
    });

    if (this.speechDetector.initialize()) {
      // Set up speech event listeners
      this.speechDetector.on('keyword-detected', (data: any) => {
        console.log('Keyword detected:', data.keyword);
        this.emit('keyword-detected', data);
        
        // Auto-open widget and start conversation
        if (!this.isOpen) {
          this.open();
        }
        if (!this.isSessionActive()) {
          this.startConversation();
        }
      });

      this.speechDetector.on('error', (error: any) => {
        console.warn('Speech detection error:', error);
      });

      // Start listening (optional - could be controlled by user preference)
      // this.speechDetector.startListening();
    }
  }

  /**
   * Initialize iframe bridge
   */
  private initializeIframeBridge(): void {
    if (!IframeBridge.isInIframe()) {
      return;
    }

    this.iframeBridge = createIframeBridge({
      allowedOrigins: ['*'], // TODO: Restrict to specific domains in production
      enableLogging: process.env.NODE_ENV === 'development'
    });

    this.iframeBridge.initialize();

    // Set up iframe message handlers
    this.iframeBridge.on(WIDGET_MESSAGES.UPDATE_CONFIG, (payload: any) => {
      this.updateConfig(payload);
    });

    this.iframeBridge.on(WIDGET_MESSAGES.GET_CONFIG, () => {
      sendWidgetEvent(this.iframeBridge!, WIDGET_MESSAGES.GET_CONFIG + WIDGET_MESSAGES.RESPONSE_SUFFIX, this.config);
    });

    // Send ready message to parent
    sendWidgetEvent(this.iframeBridge, WIDGET_MESSAGES.WIDGET_READY, {
      agentId: this.config.agentId,
      version: '1.0.0'
    });
  }

  /**
   * Set up event listeners
   */
  private setupEventListeners(): void {
    if (!this.vapiClient) return;

    // VAPI event listeners
    this.vapiClient.on('session-started', () => {
      this.updateUIForSessionStart();
      this.emit('session-started');
      
      // Send iframe event
      if (this.iframeBridge) {
        sendWidgetEvent(this.iframeBridge, WIDGET_MESSAGES.SESSION_START, {
          sessionId: this.getCurrentSession()?.id
        });
      }
    });

    this.vapiClient.on('session-ended', () => {
      this.updateUIForSessionEnd();
      this.emit('session-ended');
      
      // Send iframe event
      if (this.iframeBridge) {
        sendWidgetEvent(this.iframeBridge, WIDGET_MESSAGES.SESSION_END, {});
      }
    });

    this.vapiClient.on('session-connected', (session: VapiSession) => {
      this.updateUIForSessionConnected();
      this.emit('session-connected', session);
    });

    this.vapiClient.on('session-disconnected', () => {
      this.updateUIForSessionEnd();
      this.emit('session-disconnected');
    });

    this.vapiClient.on('error', (error: any) => {
      this.updateUIForError(error);
      this.emit('error', error);
    });

    this.vapiClient.on('speech-start', () => {
      this.updateUIForSpeechStart();
      this.emit('speech-start');
    });

    this.vapiClient.on('speech-end', () => {
      this.updateUIForSpeechEnd();
      this.emit('speech-end');
    });

    this.vapiClient.on('volume-change', (volume: number) => {
      this.emit('volume-change', volume);
    });

    this.vapiClient.on('transcript', (transcript: any) => {
      this.emit('transcript', transcript);
      
      // Send iframe event
      if (this.iframeBridge) {
        sendWidgetEvent(this.iframeBridge, WIDGET_MESSAGES.TRANSCRIPT, transcript);
      }
    });

    this.vapiClient.on('reply', (reply: any) => {
      this.emit('reply', reply);
      
      // Send iframe event
      if (this.iframeBridge) {
        sendWidgetEvent(this.iframeBridge, WIDGET_MESSAGES.REPLY, reply);
      }
    });

    this.vapiClient.on('message', (message: any) => {
      this.emit('message', message);
    });

    // Keyboard event listeners
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) {
        this.close();
      }
    });
  }

  /**
   * Update UI for session start
   */
  private updateUIForSessionStart(): void {
    if (!this.modal) return;
    updateStatus(this.modal, 'Connecting...', '#f59e0b');
    toggleButtons(this.modal, false);
  }

  /**
   * Update UI for session connected
   */
  private updateUIForSessionConnected(): void {
    if (!this.modal) return;
    updateStatus(this.modal, 'Connected - Listening', '#10b981');
  }

  /**
   * Update UI for session end
   */
  private updateUIForSessionEnd(): void {
    if (!this.modal) return;
    updateStatus(this.modal, 'Ready to chat', '#10b981');
    toggleButtons(this.modal, true);
  }

  /**
   * Update UI for speech start
   */
  private updateUIForSpeechStart(): void {
    if (!this.modal) return;
    updateStatus(this.modal, 'Speaking...', '#3b82f6');
  }

  /**
   * Update UI for speech end
   */
  private updateUIForSpeechEnd(): void {
    if (!this.modal) return;
    updateStatus(this.modal, 'Listening...', '#10b981');
  }

  /**
   * Update UI for error
   */
  private updateUIForError(_error: any): void {
    if (!this.modal) return;
    updateStatus(this.modal, 'Connection error', '#ef4444');
    toggleButtons(this.modal, true);
  }

  /**
   * Start voice conversation
   */
  private async startConversation(): Promise<void> {
    if (!this.vapiClient) {
      console.error('VAPI client not initialized');
      return;
    }

    try {
      await this.vapiClient.startSession();
    } catch (error) {
      console.error('Failed to start conversation:', error);
      this.updateUIForError(error);
    }
  }

  /**
   * Stop voice conversation
   */
  private async stopConversation(): Promise<void> {
    if (!this.vapiClient) return;

    try {
      await this.vapiClient.stopSession();
    } catch (error) {
      console.error('Failed to stop conversation:', error);
    }
  }

  /**
   * Open the widget modal
   */
  open(): void {
    if (!this.modal || this.isOpen) return;
    
    showModal(this.modal);
    this.isOpen = true;
    this.emit('opened');
    
    // Send iframe event
    if (this.iframeBridge) {
      sendWidgetEvent(this.iframeBridge, WIDGET_MESSAGES.WIDGET_OPENED, {});
    }
  }

  /**
   * Close the widget modal
   */
  close(): void {
    if (!this.modal || !this.isOpen) return;
    
    hideModal(this.modal);
    this.isOpen = false;
    this.emit('closed');
    
    // Send iframe event
    if (this.iframeBridge) {
      sendWidgetEvent(this.iframeBridge, WIDGET_MESSAGES.WIDGET_CLOSED, {});
    }
  }

  /**
   * Toggle the widget modal
   */
  toggle(): void {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  /**
   * Check if widget is open
   */
  isWidgetOpen(): boolean {
    return this.isOpen;
  }

  /**
   * Update widget configuration
   */
  updateConfig(newConfig: Partial<WidgetConfig>): void {
    this.config = { ...this.config, ...newConfig };
    
    // Re-apply styles if elements exist
    if (this.button && this.modal) {
      // Remove existing elements
      this.button.remove();
      this.modal.remove();
      
      // Recreate with new config
      this.createElements();
    }
    
    this.emit('config-updated', this.config);
  }

  /**
   * Get current configuration
   */
  getConfig(): WidgetConfig {
    return { ...this.config };
  }

  /**
   * Get current session
   */
  getCurrentSession(): VapiSession | null {
    return this.vapiClient?.getCurrentSession() || null;
  }

  /**
   * Check if session is active
   */
  isSessionActive(): boolean {
    return this.vapiClient?.isSessionActive() || false;
  }

  /**
   * Start speech detection for keyword activation
   */
  startSpeechDetection(): boolean {
    if (!this.speechDetector) {
      console.warn('Speech detection not available');
      return false;
    }

    try {
      this.speechDetector.startListening();
      return true;
    } catch (error) {
      console.error('Failed to start speech detection:', error);
      return false;
    }
  }

  /**
   * Stop speech detection
   */
  stopSpeechDetection(): void {
    if (this.speechDetector) {
      this.speechDetector.stopListening();
    }
  }

  /**
   * Check if speech detection is active
   */
  isSpeechDetectionActive(): boolean {
    return this.speechDetector?.isCurrentlyListening() || false;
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
   * Set call state (called by VAPI SDK)
   */
  setCallState(state: string): void {
    console.log('🎙️ VAPI call state changed:', state);
    this.emit('call-state-changed', state);
    
    // Update UI based on call state
    switch (state) {
      case 'started':
      case 'connecting':
        this.updateUIForSessionStart();
        break;
      case 'connected':
        this.updateUIForSessionConnected();
        break;
      case 'ended':
      case 'disconnected':
        this.updateUIForSessionEnd();
        break;
      default:
        console.log('Unknown call state:', state);
    }
  }

  /**
   * Destroy the widget and cleanup
   */
  destroy(): void {
    // Stop any active session
    if (this.vapiClient) {
      this.vapiClient.destroy();
    }

    // Cleanup speech detection
    if (this.speechDetector) {
      this.speechDetector.destroy();
      this.speechDetector = null;
    }

    // Cleanup iframe bridge
    if (this.iframeBridge) {
      this.iframeBridge.destroy();
      this.iframeBridge = null;
    }

    // Remove DOM elements
    if (this.button) {
      this.button.remove();
      this.button = null;
    }

    if (this.modal) {
      this.modal.remove();
      this.modal = null;
    }

    // Clear event listeners
    this.eventListeners.clear();

    // Reset state
    this.isOpen = false;
    this.vapiClient = null;

    this.emit('destroyed');
  }
}

/**
 * Create and initialize a TalkAI Widget
 */
export function createWidget(options?: WidgetOptions): TalkAIWidget {
  return new TalkAIWidget(options);
} 