import type { WidgetConfig, WidgetOptions, ParsedConfig, ConfigSource } from './types.js';

/**
 * Default widget configuration
 */
export const DEFAULT_CONFIG: WidgetConfig = {
  agentId: '',
  vapiApiKey: '',
  color: '#007bff',
  position: 'bottom-right',
  locale: 'en',
  theme: 'auto',
  radius: 12,
  zIndex: 999999,
  apiUrl: 'https://api.vapi.ai',
  analyticsUrl: '/api/widget-analytics'
};

/**
 * Parse JSON safely with error handling
 */
function parseJSON(value: string): any {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

/**
 * Get configuration from script tag data attributes
 */
function getScriptConfig(): Partial<WidgetConfig> | null {
  try {
    console.log('🔍 TalkAI Widget Config: Starting getScriptConfig...');
    
    // Look for widget scripts more specifically
    const selectors = [
      'script[src*="widget"]',
      'script[data-agent]',
      'script[data-agent-id]'
    ];
    
    console.log('🔍 TalkAI Widget Config: Trying selectors:', selectors);
    
    for (const selector of selectors) {
      console.log(`🔍 TalkAI Widget Config: Checking selector: ${selector}`);
      const scripts = document.querySelectorAll(selector);
      console.log(`🔍 TalkAI Widget Config: Found ${scripts.length} scripts for selector "${selector}":`, scripts);
      
      for (let i = 0; i < scripts.length; i++) {
        const script = scripts[i];
        
        // More robust element validation
        if (!script || 
            !script.nodeType || 
            script.nodeType !== Node.ELEMENT_NODE ||
            typeof script.getAttribute !== 'function') {
          console.warn('TalkAI Widget Config: Invalid script element found at index', i, script);
          continue;
        }
        
        try {
          console.log('🔍 TalkAI Widget Config: Processing script element:', script);
          console.log('🔍 TalkAI Widget Config: Script src:', script.getAttribute('src'));
          console.log('🔍 TalkAI Widget Config: Script data-agent:', script.getAttribute('data-agent'));
          console.log('🔍 TalkAI Widget Config: Script data-agent-id:', script.getAttribute('data-agent-id'));
          
          const config: Partial<WidgetConfig> = {};
          
          // Check for agentId
          const agentId = script.getAttribute('data-agent') || script.getAttribute('data-agent-id');
          console.log('🔍 TalkAI Widget Config: Extracted agentId:', agentId);
          if (agentId) config.agentId = agentId;
        
        // Check for other data attributes
        const color = script.getAttribute('data-color') || script.getAttribute('data-primary');
        if (color) config.color = color;
        
        const position = script.getAttribute('data-position');
        if (position) config.position = position as any;
        
        const logoUrl = script.getAttribute('data-logo') || script.getAttribute('data-logo-url');
        if (logoUrl) config.logoUrl = logoUrl;
        
        const locale = script.getAttribute('data-locale') || script.getAttribute('data-language');
        if (locale) config.locale = locale;
        
        const theme = script.getAttribute('data-theme');
        if (theme) config.theme = theme as any;
        
        const radius = script.getAttribute('data-radius');
        if (radius) config.radius = parseInt(radius, 10);
        
        const zIndex = script.getAttribute('data-z-index');
        if (zIndex) config.zIndex = parseInt(zIndex, 10);
        
        // Check for JSON-encoded config
        const jsonConfig = script.getAttribute('data-config');
        if (jsonConfig) {
          const parsed = parseJSON(jsonConfig);
          if (parsed) Object.assign(config, parsed);
        }
        
          if (config.agentId) {
            console.log('TalkAI Widget: Found script config:', config);
            return config;
          }
        } catch (scriptError) {
          console.error('TalkAI Widget Config: Error processing script element:', scriptError);
        }
      }
    }
    
    console.log('TalkAI Widget: No script config found');
    return null;
  } catch (error) {
    console.error('TalkAI Widget: Error parsing script config:', error);
    return null;
  }
}

/**
 * Get configuration from iframe data attributes
 */
function getIframeConfig(): Partial<WidgetConfig> | null {
  const iframes = document.querySelectorAll('iframe[data-widget]');
  
  for (const iframe of iframes) {
    const config: Partial<WidgetConfig> = {};
    
    // Similar parsing logic as script tags
    const agentId = iframe.getAttribute('data-agent') || iframe.getAttribute('data-agent-id');
    if (agentId) config.agentId = agentId;
    
    const color = iframe.getAttribute('data-color') || iframe.getAttribute('data-primary');
    if (color) config.color = color;
    
    const position = iframe.getAttribute('data-position');
    if (position) config.position = position as any;
    
    const jsonConfig = iframe.getAttribute('data-config');
    if (jsonConfig) {
      const parsed = parseJSON(jsonConfig);
      if (parsed) Object.assign(config, parsed);
    }
    
    if (config.agentId) {
      return config;
    }
  }
  
  return null;
}

/**
 * Get configuration from URL query string
 */
function getQueryConfig(): Partial<WidgetConfig> | null {
  const params = new URLSearchParams(window.location.search);
  const config: Partial<WidgetConfig> = {};
  
  const agentId = params.get('agent') || params.get('agentId');
  if (agentId) config.agentId = agentId;
  
  const color = params.get('color') || params.get('primary');
  if (color) config.color = color;
  
  const position = params.get('position');
  if (position) config.position = position as any;
  
  const locale = params.get('locale') || params.get('language');
  if (locale) config.locale = locale;
  
  return Object.keys(config).length > 0 ? config : null;
}

/**
 * Get configuration from window.WIDGET_CONFIG
 */
function getWindowConfig(): Partial<WidgetConfig> | null {
  return window.WIDGET_CONFIG || null;
}

/**
 * Merge configurations with precedence rules
 * Priority: 1. Script/iframe data attributes, 2. Query string, 3. Window config, 4. Defaults
 */
function mergeConfigs(configs: Array<{ source: string; config: Partial<WidgetConfig> | null }>): WidgetConfig {
  const merged = { ...DEFAULT_CONFIG };
  
  // Apply in reverse priority order (lowest to highest)
  for (const { config } of configs.reverse()) {
    if (config) {
      Object.assign(merged, config);
    }
  }
  
  return merged;
}

/**
 * Validate configuration
 */
function validateConfig(config: WidgetConfig): string[] {
  const errors: string[] = [];
  
  if (!config.agentId) {
    errors.push('agentId is required');
  }
  
  if (config.position && !['bottom-right', 'bottom-left', 'top-right', 'top-left'].includes(config.position)) {
    errors.push('Invalid position value');
  }
  
  if (config.theme && !['light', 'dark', 'auto'].includes(config.theme)) {
    errors.push('Invalid theme value');
  }
  
  if (config.radius && (config.radius < 0 || config.radius > 50)) {
    errors.push('Radius must be between 0 and 50');
  }
  
  if (config.zIndex && config.zIndex < 0) {
    errors.push('zIndex must be positive');
  }
  
  return errors;
}

/**
 * Parse configuration from all sources
 */
export function parseConfig(options?: WidgetOptions): ParsedConfig {
  console.log('🔍 TalkAI Widget Config: Starting parseConfig...');
  
  const configs = [
    { source: 'window', config: getWindowConfig() },
    { source: 'query', config: getQueryConfig() },
    { source: 'iframe', config: getIframeConfig() },
    { source: 'script', config: getScriptConfig() },
    { source: 'options', config: options || null }
  ];
  
  console.log('🔍 TalkAI Widget Config: All configs:', configs);
  
  const config = mergeConfigs(configs);
  const errors = validateConfig(config);
  
  // Create sources array for debugging
  const sources: ConfigSource[] = configs
    .filter(({ config }) => config !== null)
    .map(({ source, config }, index) => ({
      type: source as ConfigSource['type'],
      data: config!,
      priority: index
    }));
  
  return {
    config,
    sources,
    errors
  };
}

/**
 * Log configuration sources for debugging
 */
export function logConfigSources(parsed: ParsedConfig): void {
  if (process.env.NODE_ENV === 'development') {
    console.group('🔧 TalkAI Widget Configuration');
    console.log('Final config:', parsed.config);
    console.log('Sources:', parsed.sources);
    if (parsed.errors.length > 0) {
      console.warn('Errors:', parsed.errors);
    }
    console.groupEnd();
  }
} 