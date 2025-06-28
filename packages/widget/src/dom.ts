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
    
    if (!this.config.autoShow) {
      this.hide();
    }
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