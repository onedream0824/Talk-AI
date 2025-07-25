import React from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Globe, 
  Volume2, 
  Palette 
} from 'lucide-react';
import { useAgentSettings } from '../../hooks/useDashboardHooks';

export default function AgentSection() {
  const navigate = useNavigate();
  const {
    settings,
    speechRate,
    setSpeechRate,
    language,
    setLanguage,
    isSaving,
    updateSetting,
    handleSave,
    currentUserRole,
    canEditSettings,
    canViewSettings
  } = useAgentSettings();

  if (!settings) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600 mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-400">Loading agent settings...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Basic Configuration */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Globe className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Basic Configuration</h3>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Domain
            </label>
            <input
              type="text"
              value={settings.domain}
              onChange={(e) => updateSetting('domain', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              placeholder="your-domain.com"
            />
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              The domain where your voice assistant will be active
            </p>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Voice
            </label>
            <select
              value={settings.voicePreference}
              onChange={(e) => updateSetting('voicePreference', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="female">Sarah (Female, Professional)</option>
              <option value="male">James (Male, Friendly)</option>
              <option value="emma">Emma (Female, Warm)</option>
            </select>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Choose the voice personality for your assistant
            </p>
          </div>
        </div>
        
        <div className="mt-4">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            First Message
          </label>
          <textarea
            value={settings.firstMessage}
            onChange={(e) => updateSetting('firstMessage', e.target.value)}
            rows={3}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            placeholder="Hi! How can I help you today?"
          />
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            This is the first message your visitors will hear when they start a voice chat.
          </p>
        </div>

        {/* Assistant ID Display */}
        <div className="mt-4">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Assistant ID
          </label>
          <div className="flex items-center space-x-2">
            <input
              type="text"
              value={settings.assistantId || 'Not available'}
              disabled
              className="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-600 text-gray-500 dark:text-gray-400 font-mono text-sm"
            />
            <button
              onClick={() => {
                if (settings.assistantId) {
                  navigator.clipboard.writeText(settings.assistantId);
                }
              }}
              className="px-3 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg transition-colors"
            >
              Copy
            </button>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            Your unique VAPI assistant identifier (read-only)
          </p>
        </div>
      </div>

      {/* Voice Settings */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Volume2 className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Voice Settings</h3>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Speech Rate
            </label>
            <select 
              value={speechRate}
              onChange={(e) => setSpeechRate(e.target.value)}
              disabled={!canEditSettings}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <option value="slow">Slow (0.8x)</option>
              <option value="normal">Normal (1.0x)</option>
              <option value="fast">Fast (1.2x)</option>
            </select>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Controls how fast the voice speaks
            </p>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Voice Tone
            </label>
            <select 
              value={settings.voiceTone || 'professional'}
              onChange={(e) => updateSetting('voiceTone', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="professional">Professional</option>
              <option value="friendly">Friendly</option>
              <option value="casual">Casual</option>
            </select>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Personality and tone of voice interactions
            </p>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Language
            </label>
            <select 
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="en-US">English (US)</option>
              <option value="en-GB" disabled className="text-gray-400">English (UK) - Coming Soon</option>
              <option value="es-ES" disabled className="text-gray-400">Spanish - Coming Soon</option>
              <option value="fr-FR" disabled className="text-gray-400">French - Coming Soon</option>
              <option value="de-DE" disabled className="text-gray-400">German - Coming Soon</option>
            </select>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              More languages coming soon
            </p>
          </div>
        </div>
      </div>

      {/* Save Button - Only show for users with edit permissions */}
      {canEditSettings ? (
        <div className="flex justify-end">
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium py-3 px-6 rounded-lg transition-colors flex items-center"
          >
            {isSaving ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                Saving...
              </>
            ) : (
              'Save Changes'
            )}
          </button>
        </div>
      ) : (
        <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
          <p className="text-yellow-800 dark:text-yellow-200 text-sm">
            <strong>View Only:</strong> You have {currentUserRole} permissions. 
            Contact an owner or admin to make changes to this voice agent.
          </p>
        </div>
      )}

      {/* Widget Playground Reference */}
      <div className="bg-purple-50 dark:bg-purple-900/20 rounded-xl p-6 border border-purple-200 dark:border-purple-800">
        <div className="flex items-start">
          <Palette className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-3 mt-0.5" />
          <div>
            <h4 className="font-medium text-purple-900 dark:text-purple-100 mb-2">Widget Customization Available</h4>
            <p className="text-sm text-purple-800 dark:text-purple-200 mb-3">
              Visit the <strong>Widget Playground</strong> section to customize your widget's appearance, behavior, and generate embed code.
            </p>
            <button
              onClick={() => navigate('/dashboard/widget')}
              className="bg-purple-600 hover:bg-purple-700 text-white font-medium py-2 px-4 rounded-lg transition-colors text-sm"
            >
              Go to Widget Playground →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
} 