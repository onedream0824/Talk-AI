import React, { useState, useEffect } from 'react';
import { useAuth } from './AuthProvider';
import { useOnboardingStore } from '../store/onboardingStore';

interface AgentSettings {
  agentId: string;
  assistantId?: string;
  domain: string;
  voicePreference: string;
  firstMessage: string;
  customization: {
    color: string;
    position: string;
    theme: string;
  };
  plan: string;
}

export default function Dashboard() {
  const { user, signOut } = useAuth();
  const { userData } = useOnboardingStore();
  const [settings, setSettings] = useState<AgentSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    loadAgentSettings();
  }, [userData]);

  const loadAgentSettings = async () => {
    try {
      if (!user?.id) {
        console.log('No user logged in');
        setIsLoading(false);
        return;
      }

      // Load user's voice agents from Supabase
      const { supabase } = await import('../lib/supabase');
      const { data: agents, error } = await supabase
        .from('voice_agents')
        .select('*')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false })
        .limit(1);

      if (error) {
        console.error('Error loading agents:', error);
        throw error;
      }

      if (agents && agents.length > 0) {
        const agent = agents[0];
        setSettings({
          agentId: agent.agent_id,
          assistantId: agent.vapi_assistant_id,
          domain: agent.domain,
          voicePreference: agent.voice_preference,
          firstMessage: agent.first_message,
          customization: agent.customization || {
            color: '#667eea',
            position: 'bottom-right',
            theme: 'modern'
          },
          plan: agent.plan
        });
      } else {
        // No agents found for this user
        console.log('No agents found for user');
        setSettings(null);
      }
    } catch (error) {
      console.error('Failed to load agent settings:', error);
      setSettings(null);
    } finally {
      setIsLoading(false);
    }
  };

  const saveSettings = async () => {
    if (!settings || !user?.id) return;
    
    setIsSaving(true);
    try {
      // Save settings to Supabase
      const { supabase } = await import('../lib/supabase');
      const { error } = await supabase
        .from('voice_agents')
        .update({
          domain: settings.domain,
          voice_preference: settings.voicePreference,
          first_message: settings.firstMessage,
          customization: settings.customization,
          updated_at: new Date().toISOString()
        })
        .eq('user_id', user.id)
        .eq('agent_id', settings.agentId);

      if (error) {
        console.error('Error saving settings:', error);
        throw error;
      }

      // Also update the onboarding store for consistency
      const { updateUserData } = useOnboardingStore.getState();
      updateUserData({
        domain: settings.domain,
        voicePreference: settings.voicePreference,
        firstMessage: settings.firstMessage,
        agentId: settings.agentId,
        assistantId: settings.assistantId
      });
      
      setSaveMessage('✅ Settings saved successfully!');
      setTimeout(() => setSaveMessage(''), 3000);
    } catch (error) {
      setSaveMessage('❌ Failed to save settings');
      setTimeout(() => setSaveMessage(''), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  const updateSetting = (key: keyof AgentSettings | string, value: any) => {
    if (!settings) return;
    
    if (key.includes('.')) {
      const [parent, child] = key.split('.');
      setSettings({
        ...settings,
        [parent]: {
          ...(settings as any)[parent],
          [child]: value
        }
      });
    } else {
      setSettings({
        ...settings,
        [key]: value
      });
    }
  };

  const getWidgetCode = () => {
    if (!settings) return '';
    return `<script src="/widget.js" data-agent="${settings.agentId}"></script>`;
  };

  const copyWidgetCode = async () => {
    try {
      await navigator.clipboard.writeText(getWidgetCode());
      setSaveMessage('📋 Widget code copied to clipboard!');
      setTimeout(() => setSaveMessage(''), 3000);
    } catch (error) {
      console.error('Failed to copy:', error);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading your dashboard...</p>
        </div>
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-gray-800 mb-4">No Voice Assistant Found</h2>
          <p className="text-gray-600 mb-6">It looks like you haven't created a voice assistant yet.</p>
          <a href="/" className="bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 transition-colors">
            Create Your Assistant
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <h1 className="text-2xl font-bold text-gray-900">TalkAI Dashboard</h1>
            </div>
            <div className="flex items-center space-x-4">
              <span className="text-gray-600">Welcome, {user?.user_metadata?.full_name || user?.email}</span>
              <button
                onClick={signOut}
                className="text-gray-500 hover:text-gray-700 transition-colors"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Save Message */}
        {saveMessage && (
          <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-blue-800 text-center font-medium">{saveMessage}</p>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Settings */}
          <div className="lg:col-span-2 space-y-6">
            {/* Basic Information */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-4">Basic Information</h2>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Domain
                  </label>
                  <input
                    type="text"
                    value={settings.domain}
                    onChange={(e) => updateSetting('domain', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="your-domain.com"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Voice
                  </label>
                  <select
                    value={settings.voicePreference}
                    onChange={(e) => updateSetting('voicePreference', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="sarah">Sarah (Female, Professional)</option>
                    <option value="james">James (Male, Friendly)</option>
                    <option value="emma">Emma (Female, Warm)</option>
                  </select>
                </div>
              </div>
              
              <div className="mt-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  First Message
                </label>
                <textarea
                  value={settings.firstMessage}
                  onChange={(e) => updateSetting('firstMessage', e.target.value)}
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="Hi! How can I help you today?"
                />
                <p className="text-sm text-gray-500 mt-1">
                  This is the first message your visitors will hear when they start a voice chat.
                </p>
              </div>
            </div>

            {/* Customization */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-4">Widget Customization</h2>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Color Theme
                  </label>
                  <input
                    type="color"
                    value={settings.customization.color}
                    onChange={(e) => updateSetting('customization.color', e.target.value)}
                    className="w-full h-10 border border-gray-300 rounded-lg cursor-pointer"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Position
                  </label>
                  <select
                    value={settings.customization.position}
                    onChange={(e) => updateSetting('customization.position', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="bottom-right">Bottom Right</option>
                    <option value="bottom-left">Bottom Left</option>
                    <option value="top-right">Top Right</option>
                    <option value="top-left">Top Left</option>
                  </select>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Theme
                  </label>
                  <select
                    value={settings.customization.theme}
                    onChange={(e) => updateSetting('customization.theme', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="modern">Modern</option>
                    <option value="minimal">Minimal</option>
                    <option value="classic">Classic</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Save Button */}
            <div className="flex justify-end">
              <button
                onClick={saveSettings}
                disabled={isSaving}
                className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-6 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Widget Code */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Widget Code</h3>
              
              <div className="bg-gray-900 rounded-lg p-4 mb-4">
                <code className="text-green-400 text-sm font-mono break-all">
                  {getWidgetCode()}
                </code>
              </div>
              
              <button
                onClick={copyWidgetCode}
                className="w-full bg-gray-600 hover:bg-gray-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
              >
                📋 Copy Code
              </button>
              
              <p className="text-sm text-gray-500 mt-2">
                Add this code to your website to display the voice chat widget.
              </p>
            </div>

            {/* Account Info */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Account Info</h3>
              
              <div className="space-y-3">
                <div>
                  <span className="text-sm text-gray-500">Plan</span>
                  <p className="font-medium text-gray-900 capitalize">{settings.plan}</p>
                </div>
                
                <div>
                  <span className="text-sm text-gray-500">Agent ID</span>
                  <p className="font-mono text-sm text-gray-900 break-all">{settings.agentId}</p>
                </div>
                
                <div>
                  <span className="text-sm text-gray-500">Status</span>
                  <p className="font-medium text-green-600">Active</p>
                </div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h3>
              
              <div className="space-y-3">
                <button
                  onClick={() => window.open('/widget-test.html', '_blank')}
                  className="w-full bg-blue-50 hover:bg-blue-100 text-blue-700 font-medium py-2 px-4 rounded-lg transition-colors text-left"
                >
                  🧪 Test Widget
                </button>
                
                <button className="w-full bg-gray-50 hover:bg-gray-100 text-gray-700 font-medium py-2 px-4 rounded-lg transition-colors text-left">
                  📊 View Analytics
                </button>
                
                <button className="w-full bg-gray-50 hover:bg-gray-100 text-gray-700 font-medium py-2 px-4 rounded-lg transition-colors text-left">
                  💬 Conversation History
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
} 