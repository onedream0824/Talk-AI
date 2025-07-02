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
    console.log('🔍 TalkAI Widget: Starting auto-initialization...');
    
    // Parse configuration from all available sources
    const parsed = parseConfig();
    
    console.log('🔍 TalkAI Widget: Parsed configuration:', parsed);
    console.log('🔍 TalkAI Widget: Config errors:', parsed.errors);
    console.log('🔍 TalkAI Widget: Final config:', parsed.config);
    console.log('🔍 TalkAI Widget: Agent ID found:', parsed.config.agentId);
    
    // Only auto-initialize if we have a valid agentId
    if (!parsed.config.agentId) {
      console.log('❌ TalkAI Widget: No agentId detected, skipping auto-initialization');
      console.log('🔍 TalkAI Widget: Available DOM script elements:', document.querySelectorAll('script'));
      console.log('🔍 TalkAI Widget: Scripts with data-agent-id:', document.querySelectorAll('script[data-agent-id]'));
      return null;
    }
    
    console.log('🚀 TalkAI Widget: Auto-initializing with detected configuration');
    
    // Create and initialize widget
    const widget = new TalkAIWidget(parsed.config);
    
    // Expose globally for external control
    (window as any).TalkAIWidget = TalkAIWidget; // Constructor class
    (window as any).talkaiWidget = widget; // Instance
    (window as any).VAPI_WIDGET = widget; // Legacy compatibility
    
    console.log('✅ TalkAI Widget initialized successfully!');
    console.log('🔍 TalkAI Widget: Exposed as window.talkaiWidget (instance) and window.TalkAIWidget (class)');
    console.log('🔍 TalkAI Widget: Available methods:', Object.getOwnPropertyNames(Object.getPrototypeOf(widget)));
    console.log('🔍 TalkAI Widget: Testing window.talkaiWidget access:', !!(window as any).talkaiWidget);
    
    return widget;
  } catch (error) {
    console.error('❌ TalkAI Widget: Auto-initialization failed with error:', error);
    console.error('❌ TalkAI Widget: Error stack:', error instanceof Error ? error.stack : 'No stack trace available');
    return null;
  }
}

/**
 * Manual initialization function for programmatic use
 */
function init(options?: WidgetOptions): TalkAIWidget {
  const widget = createWidget(options);
  
  // Expose globally
  (window as any).TalkAIWidget = TalkAIWidget; // Constructor class
  (window as any).talkaiWidget = widget; // Instance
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
    return (window as any).talkaiWidget || null;
  },
  
  /**
   * Check if widget is available
   */
  isAvailable(): boolean {
    return !!(window as any).talkaiWidget;
  },
  
  /**
   * Destroy the current global widget
   */
  destroy(): void {
    const widget = (window as any).talkaiWidget;
    if (widget) {
      widget.destroy();
      delete (window as any).TalkAIWidget;
      delete (window as any).talkaiWidget;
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
      // Add delay to ensure script tag attributes are fully processed
      setTimeout(() => autoInitialize(), 50);
    });
  } else {
    // DOM already loaded, initialize immediately but with delay for script processing
    console.log('TalkAI Widget: DOM already loaded, starting auto-initialization');
    setTimeout(() => autoInitialize(), 50);
  }
}

// Export for module usage
export default TalkAIWidgetAPI; 