import { TalkAIWidget, createWidget } from './widget.js';
import type { WidgetOptions } from './types.js';
import { parseConfig } from './config.js';

// Export main classes and types
export { TalkAIWidget, createWidget };
export type { WidgetOptions, WidgetAPI, WidgetConfig, VapiSession, AnalyticsEvent } from './types.js';

/**
 * Auto-initialize widget from detected configuration
 */
function autoInitialize(): TalkAIWidget | null {
  try {
    // Parse configuration from all available sources
    const parsed = parseConfig();
    
    console.log('TalkAI Widget: Parsed configuration:', parsed);
    
    // Only auto-initialize if we have a valid agentId
    if (!parsed.config.agentId) {
      console.log('TalkAI Widget: No agentId detected, skipping auto-initialization');
      return null;
    }
    
    console.log('TalkAI Widget: Auto-initializing with detected configuration');
    
    // Create and initialize widget
    const widget = new TalkAIWidget(parsed.config);
    
    // Expose globally for external control
    (window as any).TalkAIWidget = widget;
    (window as any).VAPI_WIDGET = widget; // Legacy compatibility
    
    console.log('TalkAI Widget: Successfully exposed globally as window.TalkAIWidget');
    console.log('TalkAI Widget: Available methods:', Object.getOwnPropertyNames(Object.getPrototypeOf(widget)));
    
    return widget;
  } catch (error) {
    console.error('TalkAI Widget: Auto-initialization failed:', error);
    return null;
  }
}

/**
 * Manual initialization function for programmatic use
 */
function init(options?: WidgetOptions): TalkAIWidget {
  const widget = createWidget(options);
  
  // Expose globally
  (window as any).TalkAIWidget = widget;
  (window as any).VAPI_WIDGET = widget; // Legacy compatibility
  
  return widget;
}

/**
 * Global API for external control
 */
const TalkAIWidgetAPI = {
  /**
   * Create a new widget instance
   */
  create: createWidget,
  
  /**
   * Initialize widget with options
   */
  init,
  
  /**
   * Get the current global widget instance
   */
  getInstance(): TalkAIWidget | null {
    return (window as any).TalkAIWidget || null;
  },
  
  /**
   * Check if widget is available
   */
  isAvailable(): boolean {
    return !!(window as any).TalkAIWidget;
  },
  
  /**
   * Destroy the current global widget
   */
  destroy(): void {
    const widget = (window as any).TalkAIWidget;
    if (widget) {
      widget.destroy();
      delete (window as any).TalkAIWidget;
      delete (window as any).VAPI_WIDGET;
    }
  }
};

// Expose API globally
(window as any).TalkAIWidgetAPI = TalkAIWidgetAPI;

// Auto-initialize when DOM is ready
if (typeof window !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      console.log('TalkAI Widget: DOM loaded, starting auto-initialization');
      autoInitialize();
    });
  } else {
    // DOM already loaded, initialize immediately
    console.log('TalkAI Widget: DOM already loaded, starting auto-initialization');
    autoInitialize();
  }
}

// Export for module usage
export default TalkAIWidgetAPI; 