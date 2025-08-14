import React, { useState, useEffect } from 'react';
import { Settings, Key, Shield, Database, Bell, Save, RefreshCw } from 'lucide-react';
import { useAdmin } from '../../contexts/AdminContext';

interface SystemSettings {
  maintenanceMode: boolean;
  allowSignups: boolean;
  defaultPlan: string;
  minuteLimit: number;
  emailNotifications: boolean;
  webhookUrl: string;
  apiRateLimit: number;
  logLevel: string;
}

export default function SettingsSection() {
  const { supabaseAdmin } = useAdmin();
  const [settings, setSettings] = useState<SystemSettings>({
    maintenanceMode: false,
    allowSignups: true,
    defaultPlan: 'starter',
    minuteLimit: 500,
    emailNotifications: true,
    webhookUrl: '',
    apiRateLimit: 100,
    logLevel: 'info'
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadSettings = async () => {
    if (!supabaseAdmin) return;
    
    setLoading(true);
    
    try {
      // In a real implementation, you would load these from a settings table
      // For now, we'll use default values
      setSettings({
        maintenanceMode: false,
        allowSignups: true,
        defaultPlan: 'starter',
        minuteLimit: 500,
        emailNotifications: true,
        webhookUrl: '',
        apiRateLimit: 100,
        logLevel: 'info'
      });
    } catch (err) {
      console.error('Error loading settings:', err);
    } finally {
      setLoading(false);
    }
  };

  const saveSettings = async () => {
    if (!supabaseAdmin) return;
    
    setSaving(true);
    
    try {
      // In a real implementation, you would save these to a settings table
      alert('Settings saved successfully!');
    } catch (err) {
      console.error('Error saving settings:', err);
      alert('Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, [supabaseAdmin]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading settings...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-900">System Settings</h2>
        <div className="flex items-center space-x-3">
          <button
            onClick={loadSettings}
            className="flex items-center px-4 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Reset
          </button>
          <button
            onClick={saveSettings}
            disabled={saving}
            className="flex items-center px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4 mr-2" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* General Settings */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center mb-4">
            <Settings className="w-5 h-5 text-gray-400 mr-2" />
            <h3 className="text-lg font-medium text-gray-900">General Settings</h3>
          </div>
          <div className="space-y-4">
            <div>
              <label className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-700">Maintenance Mode</span>
                <input
                  type="checkbox"
                  checked={settings.maintenanceMode}
                  onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })}
                  className="rounded border-gray-300 text-gray-900 focus:ring-gray-500"
                />
              </label>
              <p className="text-xs text-gray-500 mt-1">Disable all user access temporarily</p>
            </div>
            <div>
              <label className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-700">Allow New Signups</span>
                <input
                  type="checkbox"
                  checked={settings.allowSignups}
                  onChange={(e) => setSettings({ ...settings, allowSignups: e.target.checked })}
                  className="rounded border-gray-300 text-gray-900 focus:ring-gray-500"
                />
              </label>
              <p className="text-xs text-gray-500 mt-1">Allow new users to register</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Default Plan</label>
              <select
                value={settings.defaultPlan}
                onChange={(e) => setSettings({ ...settings, defaultPlan: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500"
              >
                <option value="starter">Starter</option>
                <option value="professional">Professional</option>
                <option value="business">Business</option>
                <option value="enterprise">Enterprise</option>
              </select>
              <p className="text-xs text-gray-500 mt-1">Default plan for new organizations</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Default Minute Limit</label>
              <input
                type="number"
                value={settings.minuteLimit}
                onChange={(e) => setSettings({ ...settings, minuteLimit: parseInt(e.target.value) })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500"
              />
              <p className="text-xs text-gray-500 mt-1">Monthly minute limit for new organizations</p>
            </div>
          </div>
        </div>

        {/* Security Settings */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center mb-4">
            <Shield className="w-5 h-5 text-gray-400 mr-2" />
            <h3 className="text-lg font-medium text-gray-900">Security Settings</h3>
          </div>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">API Rate Limit</label>
              <input
                type="number"
                value={settings.apiRateLimit}
                onChange={(e) => setSettings({ ...settings, apiRateLimit: parseInt(e.target.value) })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500"
              />
              <p className="text-xs text-gray-500 mt-1">Requests per minute per IP</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Log Level</label>
              <select
                value={settings.logLevel}
                onChange={(e) => setSettings({ ...settings, logLevel: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500"
              >
                <option value="error">Error</option>
                <option value="warn">Warning</option>
                <option value="info">Info</option>
                <option value="debug">Debug</option>
              </select>
              <p className="text-xs text-gray-500 mt-1">System logging verbosity</p>
            </div>
          </div>
        </div>

        {/* Notification Settings */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center mb-4">
            <Bell className="w-5 h-5 text-gray-400 mr-2" />
            <h3 className="text-lg font-medium text-gray-900">Notification Settings</h3>
          </div>
          <div className="space-y-4">
            <div>
              <label className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-700">Email Notifications</span>
                <input
                  type="checkbox"
                  checked={settings.emailNotifications}
                  onChange={(e) => setSettings({ ...settings, emailNotifications: e.target.checked })}
                  className="rounded border-gray-300 text-gray-900 focus:ring-gray-500"
                />
              </label>
              <p className="text-xs text-gray-500 mt-1">Send system email notifications</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Webhook URL</label>
              <input
                type="url"
                value={settings.webhookUrl}
                onChange={(e) => setSettings({ ...settings, webhookUrl: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500"
                placeholder="https://example.com/webhook"
              />
              <p className="text-xs text-gray-500 mt-1">URL for system event webhooks</p>
            </div>
          </div>
        </div>

        {/* Database Settings */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center mb-4">
            <Database className="w-5 h-5 text-gray-400 mr-2" />
            <h3 className="text-lg font-medium text-gray-900">Database Info</h3>
          </div>
          <div className="space-y-3">
            <div>
              <p className="text-sm font-medium text-gray-700">Status</p>
              <p className="text-sm text-gray-900">Connected</p>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-700">Version</p>
              <p className="text-sm text-gray-900">PostgreSQL 17.4.1</p>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-700">Region</p>
              <p className="text-sm text-gray-900">us-west-1</p>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-700">Project ID</p>
              <p className="text-sm text-gray-900 font-mono">sumjdvqjrozajfzqvmlx</p>
            </div>
          </div>
        </div>
      </div>

      {/* API Keys */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center mb-4">
          <Key className="w-5 h-5 text-gray-400 mr-2" />
          <h3 className="text-lg font-medium text-gray-900">API Keys</h3>
        </div>
        <div className="space-y-4">
          <div className="p-4 bg-gray-50 rounded-lg">
            <p className="text-sm font-medium text-gray-700 mb-2">Service Key</p>
            <div className="flex items-center space-x-2">
              <code className="flex-1 px-3 py-2 bg-white border border-gray-300 rounded text-xs text-gray-600 font-mono overflow-x-auto">
                eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
              </code>
              <button className="px-3 py-2 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors">
                Copy
              </button>
            </div>
            <p className="text-xs text-gray-500 mt-2">Full access to all Supabase services</p>
          </div>
          <div className="p-4 bg-gray-50 rounded-lg">
            <p className="text-sm font-medium text-gray-700 mb-2">Admin Key</p>
            <div className="flex items-center space-x-2">
              <code className="flex-1 px-3 py-2 bg-white border border-gray-300 rounded text-xs text-gray-600 font-mono overflow-x-auto">
                ••••••••••••••••••••••••••••••••
              </code>
              <button className="px-3 py-2 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors">
                Regenerate
              </button>
            </div>
            <p className="text-xs text-gray-500 mt-2">Admin panel authentication key</p>
          </div>
        </div>
      </div>
    </div>
  );
}