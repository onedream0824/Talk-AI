import type { WidgetConfig } from './types.js';

/**
 * DOM manipulation utilities for the widget
 */
export class WidgetDOM {
  private config: WidgetConfig;
  private shadowRoot: ShadowRoot | null = null;
  private container: HTMLElement | null = null;
  private button: HTMLButtonElement | null = null;

  constructor(config: WidgetConfig) {
    this.config = config;
  }

  /**
   * Render the widget
   */
  public render(): void {
    if (!this.isShadowDOMSupported()) {
      console.error('VapiWidget: Shadow DOM not supported');
      return;
    }

    this.createContainer();
    this.createShadowRoot();
    this.injectCSS();
    this.createButton();
    this.attachToDOM();
  }

  /**
   * Get the button element
   */
  public getButton(): HTMLButtonElement | null {
    return this.button;
  }

  /**
   * Show the widget
   */
  public show(): void {
    if (this.container) {
      this.container.style.display = 'block';
    }
  }

  /**
   * Hide the widget
   */
  public hide(): void {
    if (this.container) {
      this.container.style.display = 'none';
    }
  }

  /**
   * Update configuration
   */
  public updateConfig(config: WidgetConfig): void {
    this.config = config;
    this.updateButtonStyles();
  }

  /**
   * Clean up DOM elements
   */
  public destroy(): void {
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    this.shadowRoot = null;
    this.container = null;
    this.button = null;
  }

  private isShadowDOMSupported(): boolean {
    return typeof document.createElement('div').attachShadow === 'function';
  }

  private createContainer(): void {
    this.container = document.createElement('div');
    this.container.id = 'vapi-widget-container';
    this.container.style.cssText = `
      position: fixed;
      z-index: 999999;
      pointer-events: none;
      ${this.getPositionStyles()}
    `;
  }

  private createShadowRoot(): void {
    if (!this.container) return;
    
    this.shadowRoot = this.container.attachShadow({ mode: 'closed' });
  }

  private injectCSS(): void {
    if (!this.shadowRoot) return;

    const style = document.createElement('style');
    style.textContent = `
      :host {
        all: initial;
        display: block;
      }
      
      .widget-button {
        width: 60px;
        height: 60px;
        border-radius: 50%;
        border: none;
        background: ${this.config.color};
        color: white;
        font-size: 24px;
        cursor: pointer;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        transition: all 0.3s ease;
        pointer-events: auto;
        display: flex;
        align-items: center;
        justify-content: center;
        outline: none;
      }
      
      .widget-button:hover {
        transform: scale(1.1);
        box-shadow: 0 6px 16px rgba(0, 0, 0, 0.2);
      }
      
      .widget-button:active {
        transform: scale(0.95);
      }
      
      .widget-button:focus {
        box-shadow: 0 0 0 3px rgba(0, 123, 255, 0.3);
      }
      
      @media (max-width: 768px) {
        .widget-button {
          width: 50px;
          height: 50px;
          font-size: 20px;
        }
      }
    `;
    
    this.shadowRoot.appendChild(style);
  }

  private createButton(): void {
    if (!this.shadowRoot) return;

    this.button = document.createElement('button');
    this.button.className = 'widget-button';
    this.button.setAttribute('aria-label', 'Start voice chat');
    this.button.innerHTML = '🎤';
    
    this.shadowRoot.appendChild(this.button);
  }

  private attachToDOM(): void {
    if (!this.container) return;
    
    document.body.appendChild(this.container);
    
    // Widget starts hidden by default
    this.hide();
  }

  private updateButtonStyles(): void {
    if (!this.button) return;
    
    this.button.style.backgroundColor = this.config.color;
    
    if (this.container) {
      this.container.style.cssText = `
        position: fixed;
        z-index: 999999;
        pointer-events: none;
        ${this.getPositionStyles()}
      `;
    }
  }

  private getPositionStyles(): string {
    const margin = '20px';
    
    switch (this.config.position) {
      case 'bottom-right':
        return `bottom: ${margin}; right: ${margin};`;
      case 'bottom-left':
        return `bottom: ${margin}; left: ${margin};`;
      case 'top-right':
        return `top: ${margin}; right: ${margin};`;
      case 'top-left':
        return `top: ${margin}; left: ${margin};`;
      default:
        return `bottom: ${margin}; right: ${margin};`;
    }
  }
}

/**
 * Utility function to check if Shadow DOM is supported
 */
export function isShadowDOMSupported(): boolean {
  return 'attachShadow' in Element.prototype;
}

/**
 * Utility function to safely query elements within Shadow DOM
 */
export function querySelector(shadowRoot: ShadowRoot, selector: string): Element | null {
  return shadowRoot.querySelector(selector);
}

/**
 * Utility function to safely query all elements within Shadow DOM
 */
export function querySelectorAll(shadowRoot: ShadowRoot, selector: string): NodeListOf<Element> {
  return shadowRoot.querySelectorAll(selector);
}

/**
 * Create the widget button element
 */
export function createWidgetButton(config: WidgetConfig): HTMLButtonElement {
  const button = document.createElement('button');
  button.id = 'talkai-widget-button';
  button.className = 'talkai-widget-button';
  button.setAttribute('aria-label', 'Open voice chat');
  button.setAttribute('type', 'button');
  
  // Add microphone icon
  button.innerHTML = `
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"/>
      <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/>
    </svg>
  `;
  
  // Apply styles
  applyButtonStyles(button, config);
  
  return button;
}

/**
 * Create the widget modal/dialog element
 */
export function createWidgetModal(config: WidgetConfig): HTMLDivElement {
  const modal = document.createElement('div');
  modal.id = 'talkai-widget-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'Voice chat');
  
  modal.innerHTML = `
    <div class="talkai-widget-header">
      <div class="talkai-widget-title">
        ${config.logoUrl ? `<img src="${config.logoUrl}" alt="Logo" class="talkai-widget-logo">` : ''}
        <span>Voice Assistant</span>
      </div>
      <button class="talkai-widget-close" aria-label="Close chat">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
          <path d="M10 8.586L2.929 1.515 1.515 2.929 8.586 10l-7.071 7.071 1.414 1.414L10 11.414l7.071 7.071 1.414-1.414L11.414 10l7.071-7.071-1.414-1.414L10 8.586z"/>
        </svg>
      </button>
    </div>
    <div class="talkai-widget-content">
      <div class="talkai-widget-status">
        <div class="talkai-widget-status-indicator"></div>
        <span class="talkai-widget-status-text">Ready to chat</span>
      </div>
      <div class="talkai-widget-controls">
        <button class="talkai-widget-start-btn" aria-label="Start voice chat">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"/>
            <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/>
          </svg>
          <span>Start Conversation</span>
        </button>
        <button class="talkai-widget-stop-btn" aria-label="Stop voice chat" style="display: none;">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
            <rect x="6" y="6" width="12" height="12"/>
          </svg>
          <span>End Conversation</span>
        </button>
      </div>
    </div>
  `;
  
  // Apply styles
  applyModalStyles(modal, config);
  
  return modal;
}

/**
 * Apply styles to the widget button
 */
function applyButtonStyles(button: HTMLButtonElement, config: WidgetConfig): void {
  const { position, color, radius, zIndex } = config;
  
  // Add position-based class for testing
  button.classList.add(`position-${position}`);
  
  // Base styles
  Object.assign(button.style, {
    position: 'fixed',
    width: '60px',
    height: '60px',
    borderRadius: `${radius}px`,
    border: 'none',
    backgroundColor: color,
    color: 'white',
    cursor: 'pointer',
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
    zIndex: zIndex.toString(),
    transition: 'all 0.3s ease',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
  });
  
  // Position-specific styles
  const positions = {
    'bottom-right': { bottom: '20px', right: '20px' },
    'bottom-left': { bottom: '20px', left: '20px' },
    'top-right': { top: '20px', right: '20px' },
    'top-left': { top: '20px', left: '20px' }
  };
  
  Object.assign(button.style, positions[position]);
  
  // Hover effects
  button.addEventListener('mouseenter', () => {
    button.style.transform = 'scale(1.1)';
    button.style.boxShadow = '0 6px 20px rgba(0, 0, 0, 0.25)';
  });
  
  button.addEventListener('mouseleave', () => {
    button.style.transform = 'scale(1)';
    button.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.15)';
  });
}

/**
 * Apply styles to the widget modal
 */
function applyModalStyles(modal: HTMLDivElement, config: WidgetConfig): void {
  const { position, radius, zIndex, theme } = config;
  
  // Base modal styles
  Object.assign(modal.style, {
    position: 'fixed',
    width: '360px',
    height: '480px',
    borderRadius: `${radius}px`,
    backgroundColor: theme === 'dark' ? '#1a1a1a' : '#ffffff',
    color: theme === 'dark' ? '#ffffff' : '#000000',
    boxShadow: '0 10px 40px rgba(0, 0, 0, 0.15)',
    zIndex: (zIndex + 1).toString(),
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    border: theme === 'dark' ? '1px solid #333' : '1px solid #e0e0e0',
    display: 'none',
    flexDirection: 'column',
    overflow: 'hidden'
  });
  
  // Position the modal near the button
  const positions = {
    'bottom-right': { bottom: '100px', right: '20px' },
    'bottom-left': { bottom: '100px', left: '20px' },
    'top-right': { top: '100px', right: '20px' },
    'top-left': { top: '100px', left: '20px' }
  };
  
  Object.assign(modal.style, positions[position]);
  
  // Style internal elements
  styleModalElements(modal, config);
}

/**
 * Style internal modal elements
 */
function styleModalElements(modal: HTMLDivElement, config: WidgetConfig): void {
  const { color, theme } = config;
  
  // Header styles
  const header = modal.querySelector('.talkai-widget-header') as HTMLElement;
  if (header) {
    Object.assign(header.style, {
      padding: '16px 20px',
      borderBottom: theme === 'dark' ? '1px solid #333' : '1px solid #e0e0e0',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme === 'dark' ? '#2a2a2a' : '#f8f9fa'
    });
  }
  
  // Title styles
  const title = modal.querySelector('.talkai-widget-title') as HTMLElement;
  if (title) {
    Object.assign(title.style, {
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      fontWeight: '600',
      fontSize: '16px'
    });
  }
  
  // Logo styles
  const logo = modal.querySelector('.talkai-widget-logo') as HTMLImageElement;
  if (logo) {
    Object.assign(logo.style, {
      width: '24px',
      height: '24px',
      borderRadius: '4px'
    });
  }
  
  // Close button styles
  const closeBtn = modal.querySelector('.talkai-widget-close') as HTMLButtonElement;
  if (closeBtn) {
    Object.assign(closeBtn.style, {
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      padding: '4px',
      borderRadius: '4px',
      color: theme === 'dark' ? '#ccc' : '#666',
      transition: 'background-color 0.2s'
    });
    
    closeBtn.addEventListener('mouseenter', () => {
      closeBtn.style.backgroundColor = theme === 'dark' ? '#333' : '#f0f0f0';
    });
    
    closeBtn.addEventListener('mouseleave', () => {
      closeBtn.style.backgroundColor = 'transparent';
    });
  }
  
  // Content styles
  const content = modal.querySelector('.talkai-widget-content') as HTMLElement;
  if (content) {
    Object.assign(content.style, {
      flex: '1',
      padding: '20px',
      display: 'flex',
      flexDirection: 'column',
      gap: '20px'
    });
  }
  
  // Status styles
  const status = modal.querySelector('.talkai-widget-status') as HTMLElement;
  if (status) {
    Object.assign(status.style, {
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      padding: '12px',
      borderRadius: '8px',
      backgroundColor: theme === 'dark' ? '#2a2a2a' : '#f8f9fa'
    });
  }
  
  // Status indicator styles
  const indicator = modal.querySelector('.talkai-widget-status-indicator') as HTMLElement;
  if (indicator) {
    Object.assign(indicator.style, {
      width: '8px',
      height: '8px',
      borderRadius: '50%',
      backgroundColor: '#10b981'
    });
  }
  
  // Control buttons styles
  const controls = modal.querySelector('.talkai-widget-controls') as HTMLElement;
  if (controls) {
    Object.assign(controls.style, {
      display: 'flex',
      flexDirection: 'column',
      gap: '12px'
    });
  }
  
  // Start/Stop button styles
  const buttons = modal.querySelectorAll('.talkai-widget-start-btn, .talkai-widget-stop-btn');
  buttons.forEach((btn) => {
    const button = btn as HTMLButtonElement;
    Object.assign(button.style, {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '8px',
      padding: '12px 16px',
      border: 'none',
      borderRadius: '8px',
      backgroundColor: color,
      color: 'white',
      fontSize: '14px',
      fontWeight: '500',
      cursor: 'pointer',
      transition: 'background-color 0.2s'
    });
    
    button.addEventListener('mouseenter', () => {
      button.style.backgroundColor = adjustColor(color, -20);
    });
    
    button.addEventListener('mouseleave', () => {
      button.style.backgroundColor = color;
    });
  });
}

/**
 * Adjust color brightness
 */
function adjustColor(color: string, amount: number): string {
  const usePound = color[0] === '#';
  const col = usePound ? color.slice(1) : color;
  
  const num = parseInt(col, 16);
  let r = (num >> 16) + amount;
  let g = (num >> 8 & 0x00FF) + amount;
  let b = (num & 0x0000FF) + amount;
  
  r = r > 255 ? 255 : r < 0 ? 0 : r;
  g = g > 255 ? 255 : g < 0 ? 0 : g;
  b = b > 255 ? 255 : b < 0 ? 0 : b;
  
  return (usePound ? '#' : '') + (r << 16 | g << 8 | b).toString(16).padStart(6, '0');
}

/**
 * Show the widget modal
 */
export function showModal(modal: HTMLElement): void {
  modal.style.display = 'flex';
  // Trigger animation
  requestAnimationFrame(() => {
    modal.style.opacity = '1';
    modal.style.transform = 'scale(1)';
  });
}

/**
 * Hide the widget modal
 */
export function hideModal(modal: HTMLElement): void {
  modal.style.opacity = '0';
  modal.style.transform = 'scale(0.95)';
  setTimeout(() => {
    modal.style.display = 'none';
  }, 200);
}

/**
 * Update status indicator
 */
export function updateStatus(modal: HTMLElement, status: string, color: string): void {
  const indicator = modal.querySelector('.talkai-widget-status-indicator') as HTMLElement;
  const text = modal.querySelector('.talkai-widget-status-text') as HTMLElement;
  
  if (indicator) {
    indicator.style.backgroundColor = color;
  }
  
  if (text) {
    text.textContent = status;
  }
}

/**
 * Toggle control buttons visibility
 */
export function toggleButtons(modal: HTMLElement, showStart: boolean): void {
  const startBtn = modal.querySelector('.talkai-widget-start-btn') as HTMLElement;
  const stopBtn = modal.querySelector('.talkai-widget-stop-btn') as HTMLElement;
  
  if (startBtn) {
    startBtn.style.display = showStart ? 'flex' : 'none';
  }
  
  if (stopBtn) {
    stopBtn.style.display = showStart ? 'none' : 'flex';
  }
} 