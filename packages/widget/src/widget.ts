import Vapi from '@vapi-ai/web';
import { WidgetConfig, WidgetState, WidgetAPI } from './types';
import { detectConfigSources, mergeConfigs, validateConfig } from './config';
import { WidgetDOM } from './dom';

/**
 * Main VapiWidget class - Core bootstrapping and configuration
 */
export class VapiWidget implements WidgetAPI {
  private config: WidgetConfig;
  private state: WidgetState;
  private dom: WidgetDOM;
  private vapi: Vapi | null = null;

  constructor(config: WidgetConfig) {
    this.config = validateConfig(config);
    this.state = {
      isOpen: false,
      isConnected: false,
      isLoading: false,
      error: null,
      callDuration: 0
    };
    
    this.dom = new WidgetDOM(this.config);
    this.initializeVapi();
    this.setupEventListeners();
    this.render();
  }

  private initializeVapi(): void {
    if (!this.config.vapiPublicKey) {
      console.warn('VapiWidget: No VAPI public key provided. Widget will not function.');
      return;
    }

    try {
      this.vapi = new Vapi(this.config.vapiPublicKey);
      this.setupVapiEventListeners();
    } catch (error) {
      console.error('VapiWidget: Failed to initialize VAPI:', error);
      this.state.error = 'Failed to initialize voice service';
    }
  }

  private setupVapiEventListeners(): void {
    if (!this.vapi) return;

    this.vapi.on('call-start', () => {
      console.log('VapiWidget: Call started');
      this.state.isConnected = true;
      this.state.isLoading = false;
      this.updateUI();
    });

    this.vapi.on('call-end', () => {
      console.log('VapiWidget: Call ended');
      this.state.isConnected = false;
      this.state.isLoading = false;
      this.state.callDuration = 0;
      this.updateUI();
    });

    this.vapi.on('error', (error) => {
      console.error('VapiWidget: VAPI error:', error);
      this.state.error = error.message || 'Voice service error';
      this.state.isLoading = false;
      this.updateUI();
    });

    this.vapi.on('speech-start', () => {
      console.log('VapiWidget: Speech started');
    });

    this.vapi.on('speech-end', () => {
      console.log('VapiWidget: Speech ended');
    });

    this.vapi.on('volume-level', (_volume) => {
      // Could add visual feedback for volume levels
    });
  }

  private setupEventListeners(): void {
    const button = this.dom.getButton();
    if (button) {
      button.addEventListener('click', () => this.handleButtonClick());
    }
  }

  private async handleButtonClick(): Promise<void> {
    if (this.state.isLoading) return;

    if (this.state.isConnected) {
      await this.endCall();
    } else {
      await this.startCall();
    }
  }

  private async startCall(): Promise<void> {
    if (!this.vapi || !this.config.agentId) {
      console.error('VapiWidget: Cannot start call - missing VAPI instance or agent ID');
      this.state.error = 'Voice service not available';
      this.updateUI();
      return;
    }

    try {
      this.state.isLoading = true;
      this.state.error = null;
      this.updateUI();

      console.log('VapiWidget: Starting call with agent:', this.config.agentId);
      
      // Start call with the agent ID
      await this.vapi.start(this.config.agentId);
      
    } catch (error) {
      console.error('VapiWidget: Failed to start call:', error);
      this.state.error = 'Failed to start voice call';
      this.state.isLoading = false;
      this.updateUI();
    }
  }

  private async endCall(): Promise<void> {
    if (!this.vapi) return;

    try {
      console.log('VapiWidget: Ending call');
      await this.vapi.stop();
    } catch (error) {
      console.error('VapiWidget: Failed to end call:', error);
    }
  }

  private updateUI(): void {
    const button = this.dom.getButton();
    if (!button) return;

    // Update button appearance based on state
    if (this.state.isLoading) {
      button.innerHTML = '⏳';
      button.style.backgroundColor = '#ffa500';
    } else if (this.state.isConnected) {
      button.innerHTML = '📞';
      button.style.backgroundColor = '#ff4444';
    } else if (this.state.error) {
      button.innerHTML = '❌';
      button.style.backgroundColor = '#ff6666';
      setTimeout(() => {
        this.state.error = null;
        this.updateUI();
      }, 3000);
    } else {
      button.innerHTML = '🎤';
      button.style.backgroundColor = this.config.color;
    }
  }

  private render(): void {
    this.dom.render();
    this.updateUI();
  }

  /**
   * Open the widget
   */
  public open(): void {
    this.state.isOpen = true;
    this.dom.show();
  }

  /**
   * Close the widget
   */
  public close(): void {
    this.state.isOpen = false;
    this.dom.hide();
  }

  /**
   * Toggle widget open/close state
   */
  public toggle(): void {
    if (this.state.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  /**
   * Update widget configuration
   */
  public updateConfig(newConfig: Partial<WidgetConfig>): void {
    this.config = { ...this.config, ...newConfig };
    this.dom.updateConfig(this.config);
    this.updateUI();
  }

  /**
   * Get current widget state
   */
  public getState(): WidgetState {
    return { ...this.state };
  }

  /**
   * Get current widget configuration
   */
  public getConfig(): WidgetConfig {
    return { ...this.config };
  }

  /**
   * Destroy the widget and clean up
   */
  public destroy(): void {
    if (this.vapi && this.state.isConnected) {
      this.vapi.stop();
    }
    this.dom.destroy();
  }
}

// Auto-initialize if configuration is detected
export function initializeWidget(): VapiWidget | null {
  try {
    const sources = detectConfigSources();
    console.log('VapiWidget: Detected config sources:', sources);

    if (sources.length === 0) {
      console.log('VapiWidget: No configuration detected, skipping auto-initialization');
      return null;
    }

    const config = mergeConfigs(sources);
    console.log('VapiWidget: Merged configuration:', config);

    const widget = new VapiWidget(config);
    
    // Expose widget globally for external control
    (window as any).VapiWidget = widget;
    
    return widget;
  } catch (error) {
    console.error('VapiWidget: Auto-initialization failed:', error);
    return null;
  }
}

// Auto-initialize when script loads
if (typeof window !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeWidget);
  } else {
    initializeWidget();
  }
} 