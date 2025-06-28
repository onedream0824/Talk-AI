import type { WidgetConfig, ConfigSource } from './types';
import { DEFAULT_CONFIG } from './types';

/**
 * Detect configuration sources from various methods
 */
export function detectConfigSources(): ConfigSource[] {
  const sources: ConfigSource[] = [];

  // 1. Script tag configuration (highest priority)
  const scriptElements = document.querySelectorAll('script[data-agent]');
  scriptElements.forEach((script) => {
    const config = parseScriptConfig(script as HTMLScriptElement);
    if (config.agentId) {
      sources.push({
        type: 'script',
        config,
        priority: 1
      });
    }
  });

  // 2. Iframe configuration (medium priority)
  if (window.self !== window.top) {
    const config = parseIframeConfig();
    if (config.agentId) {
      sources.push({
        type: 'iframe',
        config,
        priority: 2
      });
    }
  }

  // 3. Window configuration (lowest priority)
  if (window.VAPI_WIDGET_CONFIG) {
    sources.push({
      type: 'window',
      config: window.VAPI_WIDGET_CONFIG,
      priority: 3
    });
  }

  return sources.sort((a, b) => a.priority - b.priority);
}

/**
 * Parse configuration from script tag data attributes
 */
function parseScriptConfig(script: HTMLScriptElement): Partial<WidgetConfig> {
  const config: Partial<WidgetConfig> = {};

  // Required attributes
  const agentId = script.getAttribute('data-agent');
  if (agentId) config.agentId = agentId;

  const vapiKey = script.getAttribute('data-vapi-key') || script.getAttribute('data-key');
  if (vapiKey) config.vapiPublicKey = vapiKey;

  // Optional attributes
  const color = script.getAttribute('data-color');
  if (color) config.color = color;

  const position = script.getAttribute('data-position') as WidgetConfig['position'];
  if (position) config.position = position;

  const theme = script.getAttribute('data-theme') as WidgetConfig['theme'];
  if (theme) config.theme = theme;

  const size = script.getAttribute('data-size') as WidgetConfig['size'];
  if (size) config.size = size;

  const autoShow = script.getAttribute('data-auto-show');
  if (autoShow !== null) config.autoShow = autoShow !== 'false';

  // JSON configuration
  const jsonConfig = script.getAttribute('data-config');
  if (jsonConfig) {
    try {
      const parsed = JSON.parse(jsonConfig);
      Object.assign(config, parsed);
    } catch (error) {
      console.warn('VapiWidget: Invalid JSON in data-config attribute:', error);
    }
  }

  return config;
}

/**
 * Parse configuration from iframe URL parameters
 */
function parseIframeConfig(): Partial<WidgetConfig> {
  const config: Partial<WidgetConfig> = {};
  const urlParams = new URLSearchParams(window.location.search);

  const agentId = urlParams.get('agent') || urlParams.get('agentId');
  if (agentId) config.agentId = agentId;

  const vapiKey = urlParams.get('key') || urlParams.get('vapiKey');
  if (vapiKey) config.vapiPublicKey = vapiKey;

  const color = urlParams.get('color');
  if (color) config.color = color;

  const position = urlParams.get('position') as WidgetConfig['position'];
  if (position) config.position = position;

  const theme = urlParams.get('theme') as WidgetConfig['theme'];
  if (theme) config.theme = theme;

  return config;
}

/**
 * Merge multiple configuration sources with priority
 */
export function mergeConfigs(sources: ConfigSource[]): WidgetConfig {
  let merged = { ...DEFAULT_CONFIG };

  // Apply configurations in priority order (lower priority first)
  sources
    .sort((a, b) => b.priority - a.priority)
    .forEach(source => {
      merged = { ...merged, ...source.config };
    });

  return merged as WidgetConfig;
}

/**
 * Validate widget configuration
 */
export function validateConfig(config: Partial<WidgetConfig>): WidgetConfig {
  const errors: string[] = [];

  // Required fields
  if (!config.agentId) {
    errors.push('agentId is required');
  }

  if (!config.vapiPublicKey) {
    errors.push('vapiPublicKey is required');
  }

  // Validate enum values
  if (config.position && !['bottom-right', 'bottom-left', 'top-right', 'top-left'].includes(config.position)) {
    errors.push('position must be one of: bottom-right, bottom-left, top-right, top-left');
  }

  if (config.theme && !['light', 'dark', 'auto'].includes(config.theme)) {
    errors.push('theme must be one of: light, dark, auto');
  }

  if (config.size && !['small', 'medium', 'large'].includes(config.size)) {
    errors.push('size must be one of: small, medium, large');
  }

  if (errors.length > 0) {
    throw new Error(`VapiWidget configuration validation failed: ${errors.join(', ')}`);
  }

  // Return complete config with defaults
  return {
    ...DEFAULT_CONFIG,
    ...config,
    agentId: config.agentId!,
    vapiPublicKey: config.vapiPublicKey!
  };
} 