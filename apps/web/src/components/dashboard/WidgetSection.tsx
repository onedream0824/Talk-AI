import React, { useState, useEffect } from 'react';
import {
  Play,
  Bot,
  Volume2,
  MessageCircle,
  Code,
  Palette,
  Globe,
  FileText,
  Shield
} from 'lucide-react';
import { useWidgetCustomization } from '../../hooks/useDashboardHooks';
import VapiWidgetPreview from '../VapiWidgetPreview';

export default function WidgetSection() {
  const { settings, widgetPreview, updateWidgetSetting, copyWidgetCode } = useWidgetCustomization();

  // Widget settings state (local to this component for customization)
  const [widgetSettings, setWidgetSettings] = useState({
    mode: 'voice',
    theme: 'light',
    baseColor: '#ffffff',
    accentColor: '#7e04ad',
    buttonBaseColor: '#000000',
    buttonAccentColor: '#ffffff',
    position: 'bottom-right',
    radius: 'large',
    size: 'compact',
    mainLabel: '',
    startButtonText: 'Start',
    endButtonText: 'End Call',
    termsContent: ''
  });

  // Initialize widget settings from existing settings
  useEffect(() => {
    if (settings) {
      const companyName = settings.domain ? 
        settings.domain.replace(/^www\./, '').replace(/\.(com|org|net|io|co|ai)$/, '') : 
        'AI Assistant';
      
      setWidgetSettings(prev => ({
        ...prev,
        mainLabel: `Talk with ${companyName}`,
        theme: settings.customization?.theme || 'light',
        position: settings.customization?.position || 'bottom-right'
      }));
    }
  }, [settings]);

  const updateLocalWidgetSetting = (key: string, value: any) => {
    setWidgetSettings(prev => ({
      ...prev,
      [key]: value
    }));
    // Also update the global context
    updateWidgetSetting(key, value);
  };

  // Generate widget code
  const generateWidgetCode = () => {
    const publicKey = import.meta.env.VITE_VAPI_PUBLIC_KEY || '17d89902-07c5-4a12-bb43-3ab0e95c525f';
    
    return `<vapi-widget 
  mode="${widgetSettings.mode}" 
  theme="${widgetSettings.theme}" 
  base-color="${widgetSettings.baseColor}" 
  accent-color="${widgetSettings.accentColor}" 
  button-base-color="${widgetSettings.buttonBaseColor}" 
  button-accent-color="${widgetSettings.buttonAccentColor}" 
  radius="${widgetSettings.radius}" 
  size="${widgetSettings.size}" 
  position="${widgetSettings.position}" 
  main-label="${widgetSettings.mainLabel}" 
  start-button-text="${widgetSettings.startButtonText}" 
  end-button-text="${widgetSettings.endButtonText}" 
  require-consent="true" 
  local-storage-key="talkai_widget_consent" 
  show-transcript="true" 
  public-key="${publicKey}" 
  assistant-id="${settings?.assistantId || ''}">
</vapi-widget>
<script src="https://unpkg.com/@vapi-ai/client-sdk-react/dist/embed/widget.umd.js" async type="text/javascript"></script>`;
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(generateWidgetCode());
      console.log('Widget code copied to clipboard!');
    } catch (error) {
      console.error('Failed to copy:', error);
    }
  };

  if (!settings) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600 mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-400">Loading widget settings...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Live Widget Preview & Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Widget Info */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center mb-4">
            <Play className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Live Widget Preview</h3>
          </div>
          
          {settings?.assistantId ? (
            <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
              <div className="flex items-start">
                <div className="w-4 h-4 bg-blue-600 rounded-full mr-3 mt-0.5"></div>
                <div>
                  <h4 className="font-medium text-blue-800 dark:text-blue-200 mb-1">Widget Active</h4>
                  <p className="text-sm text-blue-700 dark:text-blue-300">
                    Your widget is now live on this page in the <strong>{widgetSettings.position}</strong> position. 
                    Customize the settings below to see real-time changes!
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-gray-50 dark:bg-gray-900/50 rounded-lg p-6 text-center">
              <Bot className="w-12 h-12 mx-auto mb-3 text-gray-400" />
              <h4 className="font-medium text-gray-700 dark:text-gray-300 mb-2">No Assistant Configured</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Configure your Voice Agent first to see the live widget
              </p>
            </div>
          )}

          {/* Render the actual widget */}
          {settings?.assistantId && (
            <VapiWidgetPreview 
              settings={{
                ...widgetSettings,
                publicKey: import.meta.env.VITE_VAPI_PUBLIC_KEY || '17d89902-07c5-4a12-bb43-3ab0e95c525f',
                assistantId: settings.assistantId,
                requireConsent: true,
                localStorageKey: 'talkai_widget_consent',
                showTranscript: true
              }}
            />
          )}
        </div>

        {/* Mode Selection */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center mb-6">
            <Volume2 className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Mode</h3>
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={() => updateLocalWidgetSetting('mode', 'voice')}
              className={`p-4 rounded-lg border-2 transition-colors ${
                widgetSettings.mode === 'voice'
                  ? 'border-purple-500 bg-purple-50 dark:bg-purple-900/20'
                  : 'border-gray-200 dark:border-gray-600 hover:border-gray-300 dark:hover:border-gray-500'
              }`}
            >
              <div className="text-center">
                <Volume2 className="w-8 h-8 mx-auto mb-2 text-purple-600 dark:text-purple-400" />
                <div className="font-medium text-gray-900 dark:text-gray-100">Voice</div>
                <div className="text-sm text-gray-500 dark:text-gray-400">Audio conversations</div>
              </div>
            </button>
            
            <button
              onClick={() => updateLocalWidgetSetting('mode', 'text')}
              className={`p-4 rounded-lg border-2 transition-colors ${
                widgetSettings.mode === 'text'
                  ? 'border-purple-500 bg-purple-50 dark:bg-purple-900/20'
                  : 'border-gray-200 dark:border-gray-600 hover:border-gray-300 dark:hover:border-gray-500'
              }`}
            >
              <div className="text-center">
                <MessageCircle className="w-8 h-8 mx-auto mb-2 text-purple-600 dark:text-purple-400" />
                <div className="font-medium text-gray-900 dark:text-gray-100">Text</div>
                <div className="text-sm text-gray-500 dark:text-gray-400">Text-based chat</div>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Widget Embed Code */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Code className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Widget Embed Code</h3>
        </div>
        
        <div className="bg-gray-900 rounded-lg p-4 h-32 overflow-y-auto mb-4">
          <code className="text-green-400 text-xs font-mono whitespace-pre-wrap break-all">
            {generateWidgetCode()}
          </code>
        </div>
        
        <div className="flex space-x-2">
          <button
            onClick={copyCode}
            className="flex-1 bg-gray-600 hover:bg-gray-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
          >
            Copy Code
          </button>
          <button
            onClick={() => {
              const blob = new Blob([generateWidgetCode()], { type: 'text/html' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'talkai-widget.html';
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="bg-purple-600 hover:bg-purple-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
          >
            ⬇ Download
          </button>
        </div>
      </div>

      {/* Appearance */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Palette className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Appearance</h3>
        </div>
        
        <div className="space-y-4">
          {/* Theme */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Theme
            </label>
            <select
              value={widgetSettings.theme}
              onChange={(e) => updateLocalWidgetSetting('theme', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
              <option value="modern">Modern</option>
            </select>
          </div>

          {/* Colors */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Base Color
              </label>
              <input
                type="color"
                value={widgetSettings.baseColor}
                onChange={(e) => updateLocalWidgetSetting('baseColor', e.target.value)}
                className="w-full h-10 border border-gray-300 dark:border-gray-600 rounded-lg"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Accent Color
              </label>
              <input
                type="color"
                value={widgetSettings.accentColor}
                onChange={(e) => updateLocalWidgetSetting('accentColor', e.target.value)}
                className="w-full h-10 border border-gray-300 dark:border-gray-600 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Button Base Color
              </label>
              <input
                type="color"
                value={widgetSettings.buttonBaseColor}
                onChange={(e) => updateLocalWidgetSetting('buttonBaseColor', e.target.value)}
                className="w-full h-10 border border-gray-300 dark:border-gray-600 rounded-lg"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Button Accent Color
              </label>
              <input
                type="color"
                value={widgetSettings.buttonAccentColor}
                onChange={(e) => updateLocalWidgetSetting('buttonAccentColor', e.target.value)}
                className="w-full h-10 border border-gray-300 dark:border-gray-600 rounded-lg"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Layout */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Globe className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Layout</h3>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Position
            </label>
            <select
              value={widgetSettings.position}
              onChange={(e) => updateLocalWidgetSetting('position', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="bottom-right">Bottom Right</option>
              <option value="bottom-left">Bottom Left</option>
              <option value="top-right">Top Right</option>
              <option value="top-left">Top Left</option>
            </select>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Radius
            </label>
            <select
              value={widgetSettings.radius}
              onChange={(e) => updateLocalWidgetSetting('radius', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="none">None</option>
              <option value="small">Small</option>
              <option value="medium">Medium</option>
              <option value="large">Large</option>
            </select>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Size
            </label>
            <select
              value={widgetSettings.size}
              onChange={(e) => updateLocalWidgetSetting('size', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="tiny">Tiny</option>
              <option value="compact">Compact</option>
              <option value="full">Full</option>
            </select>
          </div>
        </div>
      </div>

      {/* Text and Labels */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <FileText className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Text and Labels</h3>
        </div>
        
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Main Label
            </label>
            <input
              type="text"
              value={widgetSettings.mainLabel}
              onChange={(e) => updateLocalWidgetSetting('mainLabel', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              placeholder="Talk with AI Assistant"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Start Button Text
              </label>
              <input
                type="text"
                value={widgetSettings.startButtonText}
                onChange={(e) => updateLocalWidgetSetting('startButtonText', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                placeholder="Start"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                End Button Text <span className="text-gray-400 text-xs">(optional)</span>
              </label>
              <input
                type="text"
                value={widgetSettings.endButtonText}
                onChange={(e) => updateLocalWidgetSetting('endButtonText', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                placeholder="End Call"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Legal and Consent */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Shield className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Legal and Consent</h3>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Terms Content
          </label>
          <textarea
            value={widgetSettings.termsContent}
            onChange={(e) => updateLocalWidgetSetting('termsContent', e.target.value)}
            rows={4}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            placeholder='By clicking "Agree", each time I interact with this AI agent, I consent to the recording, storage, and sharing of my communications with third-party service providers, and as otherwise described in our Terms of Service.'
          />
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            This text will be shown to users when consent is required
          </p>
        </div>
      </div>
    </div>
  );
} 