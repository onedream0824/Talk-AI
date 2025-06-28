import { beforeEach, afterEach } from 'vitest';

// Clean up DOM between tests
beforeEach(() => {
  // Clear document body
  document.body.innerHTML = '';
  
  // Clear any widget instances from window
  if (window.VAPI_WIDGET) {
    delete window.VAPI_WIDGET;
  }
  
  if (window.WIDGET_CONFIG) {
    delete window.WIDGET_CONFIG;
  }
});

afterEach(() => {
  // Clean up any remaining widget elements
  const widgetRoot = document.getElementById('vapi-widget-root');
  if (widgetRoot) {
    widgetRoot.remove();
  }
});

// Mock console methods to reduce test noise
global.console = {
  ...console,
  log: () => {},
  warn: () => {},
  error: () => {},
}; 