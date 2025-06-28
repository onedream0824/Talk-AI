import { describe, it, expect, beforeEach } from 'vitest';
import { detectConfigSources, mergeConfigs, validateConfig, DEFAULT_CONFIG } from '../config.js';

describe('Configuration Detection and Parsing', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    delete window.WIDGET_CONFIG;
  });

  describe('detectConfigSources', () => {
    it('should detect script tag with data-agent attribute', () => {
      const script = document.createElement('script');
      script.src = 'https://cdn.example.com/widget.js';
      script.dataset.agent = 'test-agent-123';
      script.dataset.color = '#ff0000';
      document.body.appendChild(script);

      const sources = detectConfigSources();
      
      expect(sources).toHaveLength(1);
      expect(sources[0].type).toBe('script');
      expect(sources[0].config.agentId).toBe('test-agent-123');
      expect(sources[0].config.color).toBe('#ff0000');
    });

    it('should detect agentId from script query parameter', () => {
      const script = document.createElement('script');
      script.src = 'https://cdn.example.com/widget.js?agent=query-agent-456';
      document.body.appendChild(script);

      const sources = detectConfigSources();
      
      expect(sources).toHaveLength(1);
      expect(sources[0].config.agentId).toBe('query-agent-456');
    });

    it('should parse JSON config from data-config attribute', () => {
      const script = document.createElement('script');
      script.src = 'https://cdn.example.com/widget.js';
      script.dataset.agent = 'json-agent';
      script.dataset.config = JSON.stringify({
        position: 'top-left',
        borderRadius: 20,
        theme: 'dark'
      });
      document.body.appendChild(script);

      const sources = detectConfigSources();
      
      expect(sources[0].config.position).toBe('top-left');
      expect(sources[0].config.borderRadius).toBe(20);
      expect(sources[0].config.theme).toBe('dark');
    });

    it('should detect iframe with data-widget attribute', () => {
      const iframe = document.createElement('iframe');
      iframe.dataset.widget = 'true';
      iframe.dataset.agent = 'iframe-agent-789';
      iframe.dataset.position = 'bottom-left';
      document.body.appendChild(iframe);

      const sources = detectConfigSources();
      
      expect(sources).toHaveLength(1);
      expect(sources[0].type).toBe('iframe');
      expect(sources[0].config.agentId).toBe('iframe-agent-789');
      expect(sources[0].config.position).toBe('bottom-left');
    });

    it('should detect iframe agentId from src query parameter', () => {
      const iframe = document.createElement('iframe');
      iframe.dataset.widget = 'true';
      iframe.src = 'https://example.com/embed?agent=iframe-query-agent';
      document.body.appendChild(iframe);

      const sources = detectConfigSources();
      
      expect(sources[0].config.agentId).toBe('iframe-query-agent');
    });

    it('should detect window.WIDGET_CONFIG', () => {
      window.WIDGET_CONFIG = {
        agentId: 'window-agent-abc',
        color: '#00ff00',
        zIndex: 123456
      };

      const sources = detectConfigSources();
      
      expect(sources).toHaveLength(1);
      expect(sources[0].type).toBe('window');
      expect(sources[0].config.agentId).toBe('window-agent-abc');
      expect(sources[0].config.color).toBe('#00ff00');
      expect(sources[0].config.zIndex).toBe(123456);
    });

    it('should detect multiple sources', () => {
      // Add script
      const script = document.createElement('script');
      script.src = 'https://cdn.example.com/widget.js';
      script.dataset.agent = 'script-agent';
      document.body.appendChild(script);

      // Add iframe
      const iframe = document.createElement('iframe');
      iframe.dataset.widget = 'true';
      iframe.dataset.agent = 'iframe-agent';
      document.body.appendChild(iframe);

      // Add window config
      window.WIDGET_CONFIG = { agentId: 'window-agent' };

      const sources = detectConfigSources();
      
      expect(sources).toHaveLength(3);
      expect(sources.map(s => s.type)).toEqual(expect.arrayContaining(['script', 'iframe', 'window']));
    });

    it('should ignore script tags without agentId', () => {
      const script = document.createElement('script');
      script.src = 'https://cdn.example.com/widget.js';
      script.dataset.color = '#ff0000'; // No agentId
      document.body.appendChild(script);

      const sources = detectConfigSources();
      
      expect(sources).toHaveLength(0);
    });

    it('should handle malformed JSON in data-config gracefully', () => {
      const script = document.createElement('script');
      script.src = 'https://cdn.example.com/widget.js';
      script.dataset.agent = 'test-agent';
      script.dataset.config = '{ invalid json }';
      document.body.appendChild(script);

      const sources = detectConfigSources();
      
      expect(sources).toHaveLength(1);
      expect(sources[0].config.agentId).toBe('test-agent');
      // Should not have any config from malformed JSON
      expect(sources[0].config.position).toBeUndefined();
    });
  });

  describe('mergeConfigs', () => {
    it('should merge configurations with correct priority (script > iframe > window)', () => {
      const sources = [
        { type: 'window' as const, config: { agentId: 'window-agent', color: '#00ff00' } },
        { type: 'script' as const, config: { agentId: 'script-agent', position: 'top-left' as const } },
        { type: 'iframe' as const, config: { agentId: 'iframe-agent', color: '#ff0000' } }
      ];

      const merged = mergeConfigs(sources);
      
      // Script should win for agentId
      expect(merged.agentId).toBe('script-agent');
      // Script should provide position
      expect(merged.position).toBe('top-left');
      // Script doesn't have color, so iframe should win over window
      expect(merged.color).toBe('#ff0000');
      // Default values should be included
      expect(merged.borderRadius).toBe(DEFAULT_CONFIG.borderRadius);
    });

    it('should include default values', () => {
      const sources = [
        { type: 'script' as const, config: { agentId: 'test-agent' } }
      ];

      const merged = mergeConfigs(sources);
      
      expect(merged.agentId).toBe('test-agent');
      expect(merged.color).toBe(DEFAULT_CONFIG.color);
      expect(merged.position).toBe(DEFAULT_CONFIG.position);
      expect(merged.zIndex).toBe(DEFAULT_CONFIG.zIndex);
    });
  });

  describe('validateConfig', () => {
    it('should validate valid configuration', () => {
      const config = {
        agentId: 'valid-agent-123',
        color: '#007bff',
        position: 'bottom-right' as const
      };

      expect(validateConfig(config as any)).toBe(true);
    });

    it('should reject configuration without agentId', () => {
      const config = {
        color: '#007bff',
        position: 'bottom-right' as const
      };

      expect(validateConfig(config as any)).toBe(false);
    });

    it('should reject configuration with empty agentId', () => {
      const config = {
        agentId: '',
        color: '#007bff'
      };

      expect(validateConfig(config as any)).toBe(false);
    });

    it('should reject configuration with non-string agentId', () => {
      const config = {
        agentId: 123,
        color: '#007bff'
      };

      expect(validateConfig(config as any)).toBe(false);
    });
  });
}); 