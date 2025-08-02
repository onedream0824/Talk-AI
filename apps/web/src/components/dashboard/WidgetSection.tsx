import { useState, useEffect } from 'react';
import {
  Play,
  Bot,
  Code,
  Palette,
  Globe,
  FileText,
  Shield
} from 'lucide-react';
import { useWidgetCustomization } from '../../hooks/useDashboardHooks';
import { useDashboard } from '../../contexts/DashboardContext';
import VapiWidgetPreview from '../VapiWidgetPreview';

export default function WidgetSection() {
  const { updateWidgetSetting } = useWidgetCustomization();
  const { agents, selectedAgent, agentLimitInfo } = useDashboard();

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

  // Initialize widget settings from selected agent
  useEffect(() => {
    if (selectedAgent) {
      const companyName = selectedAgent.domain ? 
        selectedAgent.domain.replace(/^www\./, '').replace(/\.(com|org|net|io|co|ai)$/, '') : 
        'AI Assistant';
      
      setWidgetSettings(prev => ({
        ...prev,
        mainLabel: `Talk with ${companyName}`,
        theme: selectedAgent.customization?.theme || 'light',
        position: selectedAgent.customization?.position || 'bottom-right'
      }));
    }
  }, [selectedAgent]);

  // Update widget settings and also global context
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
  assistant-id="${selectedAgent?.assistantId || ''}">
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

  // Show loading state if no agents loaded yet
  if (!agents || agents.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600 mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-400">Loading agents...</p>
        </div>
      </div>
    );
  }

  // Show message if no selected agent
  if (!selectedAgent) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-12 text-center">
        <Palette className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
          {agents.length > 1 
            ? 'Select an Agent to Customize Widget' 
            : 'No Agents Available'
          }
        </h3>
        <p className="text-gray-600 dark:text-gray-400 mb-6">
          {agents.length > 1 
            ? 'Use the agent selector in the header above to choose which agent\'s widget you want to customize.'
            : 'Create a voice agent first to customize its widget appearance.'
          }
        </p>
        {agents.length === 0 && (
          <button
            onClick={() => window.location.href = '/dashboard/voice-agent'}
            className="px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors flex items-center mx-auto"
          >
            <Bot className="w-5 h-5 mr-2" />
            Create Voice Agent
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header with Widget Info */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center">
            <Palette className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
            <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
              Widget Playground
            </h2>
          </div>
          <div className="text-sm text-gray-600 dark:text-gray-400">
            Customizing: <span className="font-medium">{selectedAgent.domain}</span>
          </div>
        </div>
        
        <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
          <p className="text-sm text-blue-800 dark:text-blue-200">
            <strong>Active Agent:</strong> {selectedAgent.domain}
            <br />
            <span className="text-blue-600 dark:text-blue-300">
              Voice: {selectedAgent.voicePreference} • 
              Status: <span className="capitalize">{selectedAgent.status}</span> • 
              Plan: <span className="capitalize">{selectedAgent.plan}</span>
            </span>
          </p>
        </div>
      </div>

      {/* Live Widget Preview */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-4">
          <Play className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Live Widget Preview</h3>
        </div>
        
        {selectedAgent?.assistantId ? (
          <VapiWidgetPreview 
            settings={{
              ...widgetSettings,
              publicKey: import.meta.env.VITE_VAPI_PUBLIC_KEY || '17d89902-07c5-4a12-bb43-3ab0e95c525f',
              assistantId: selectedAgent.assistantId,
              requireConsent: true,
              localStorageKey: 'talkai_widget_consent',
              showTranscript: true
            }}
          />
        ) : (
          <div className="relative w-full h-64 bg-gray-100 dark:bg-gray-900 rounded-lg flex items-center justify-center text-gray-500 dark:text-gray-400">
            No Assistant ID available for preview
          </div>
        )}
      </div>

      {/* Widget Embed Code */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-4">
          <Code className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Widget Embed Code</h3>
        </div>
        
        <div className="bg-gray-900 rounded-lg p-4 h-32 overflow-y-auto mb-4">
          <code className="text-green-400 text-xs font-mono whitespace-pre-wrap break-all">
            {generateWidgetCode()}
          </code>
        </div>
        <button
          onClick={copyCode}
          className="w-full px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors font-medium flex items-center justify-center"
        >
          <Code className="w-4 h-4 mr-2" /> Copy Code
        </button>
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