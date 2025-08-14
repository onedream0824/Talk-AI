import React, { useState, useEffect } from 'react';
import { ArrowLeft, Save, RefreshCw, Phone, Bot, Mic, MessageSquare, Copy, Activity } from 'lucide-react';
import { useAdmin } from '../../contexts/AdminContext';

interface VoiceAgentDetailProps {
  agentId: string;
  onBack: () => void;
}

export default function VoiceAgentDetail({ agentId, onBack }: VoiceAgentDetailProps) {
  const { supabaseAdmin } = useAdmin();
  const [agent, setAgent] = useState<any>(null);
  const [callRecords, setCallRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editedAgent, setEditedAgent] = useState<any>(null);
  const [vapiConfig, setVapiConfig] = useState<any>(null);
  const [editedVapiConfig, setEditedVapiConfig] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'vapi' | 'content' | 'calls'>('vapi');

  const loadAgentDetails = async () => {
    if (!supabaseAdmin) return;
    
    setLoading(true);
    
    try {
      // Get agent details
      const { data: agentData, error: agentError } = await supabaseAdmin
        .from('voice_agents')
        .select('*')
        .eq('id', agentId)
        .single();

      if (agentError) throw agentError;

      // Get organization details
      let orgData = null;
      if (agentData.organization_id) {
        const { data: org } = await supabaseAdmin
          .from('organizations')
          .select('name, subscription_tier')
          .eq('id', agentData.organization_id)
          .single();
        orgData = org;
      }

      // Get user profile details
      let userProfile = null;
      if (agentData.user_id) {
        const { data: profile } = await supabaseAdmin
          .from('user_profiles')
          .select('email, full_name')
          .eq('id', agentData.user_id)
          .single();
        userProfile = profile;
      }

      // Combine data
      const enrichedAgent = {
        ...agentData,
        organizations: orgData,
        user_profiles: userProfile
      };
      
      setAgent(enrichedAgent);
      setEditedAgent(enrichedAgent);

      // Get call records
      const { data: callData } = await supabaseAdmin
        .from('call_records')
        .select('*')
        .eq('agent_id', agentData.agent_id)
        .order('created_at', { ascending: false })
        .limit(50);

      setCallRecords(callData || []);

      // Load VAPI configuration if assistant ID exists
      if (enrichedAgent.vapi_assistant_id) {
        await loadVapiConfig(enrichedAgent.vapi_assistant_id);
      }
    } catch (err) {
      console.error('Error loading agent details:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadVapiConfig = async (assistantId: string) => {
    try {
      // Fetch the actual assistant configuration from VAPI API
      const response = await fetch(`https://api.vapi.ai/assistant/${assistantId}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${import.meta.env.VITE_VAPI_API_KEY || ''}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const vapiAssistant = await response.json();
        
        // Remove read-only fields that shouldn't be included in PATCH requests
        const readOnlyFields = ['id', 'orgId', 'createdAt', 'updatedAt', 'isServerUrlSecretSet'];
        const editableConfig = { ...vapiAssistant };
        readOnlyFields.forEach(field => {
          delete editableConfig[field];
        });
        
        setVapiConfig(vapiAssistant); // Keep full config for display
        setEditedVapiConfig(JSON.stringify(editableConfig, null, 2)); // Only editable fields for editing
      } else {
        console.error('Failed to fetch VAPI assistant:', response.status);
        // Show empty config if fetch fails
        setVapiConfig({});
        setEditedVapiConfig('{}');
      }
    } catch (err) {
      console.error('Error loading VAPI config:', err);
      setVapiConfig({});
      setEditedVapiConfig('{}');
    }
  };

  const saveAgent = async () => {
    if (!supabaseAdmin || !editedAgent) return;
    
    setSaving(true);
    
    try {
      // Update the VAPI assistant configuration
      if (activeTab === 'vapi' && editedVapiConfig) {
        let vapiConfigToSave = null;
        try {
          vapiConfigToSave = JSON.parse(editedVapiConfig);
          
          // Remove any read-only fields that shouldn't be in PATCH request
          const readOnlyFields = ['id', 'orgId', 'createdAt', 'updatedAt', 'isServerUrlSecretSet'];
          readOnlyFields.forEach(field => {
            delete vapiConfigToSave[field];
          });
        } catch (e) {
          alert('Invalid JSON in VAPI configuration');
          setSaving(false);
          return;
        }

        // Patch the VAPI assistant
        const vapiResponse = await fetch(`https://api.vapi.ai/assistant/${editedAgent.vapi_assistant_id}`, {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${import.meta.env.VITE_VAPI_API_KEY || ''}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(vapiConfigToSave)
        });

        if (!vapiResponse.ok) {
          const error = await vapiResponse.json();
          throw new Error(`Failed to update VAPI assistant: ${error.message || vapiResponse.statusText}`);
        }

        const updatedAssistant = await vapiResponse.json();
        
        // Remove read-only fields from the editable config
        const readOnlyFields = ['id', 'orgId', 'createdAt', 'updatedAt', 'isServerUrlSecretSet'];
        const editableConfig = { ...updatedAssistant };
        readOnlyFields.forEach(field => {
          delete editableConfig[field];
        });
        
        setVapiConfig(updatedAssistant);
        setEditedVapiConfig(JSON.stringify(editableConfig, null, 2));
        
        alert('VAPI Assistant updated successfully!');
      }
      
      // Update content in database if on content tab
      if (activeTab === 'content') {
        const { error } = await supabaseAdmin
          .from('voice_agents')
          .update({
            scraped_content: editedAgent.scraped_content
          })
          .eq('id', agentId);

        if (error) throw error;
        
        alert('Content updated successfully!');
        setAgent(editedAgent);
      }
    } catch (err) {
      console.error('Error saving:', err);
      alert('Failed to save: ' + (err as any).message);
    } finally {
      setSaving(false);
    }
  };

  const regenerateWebhook = async () => {
    if (!supabaseAdmin) return;
    
    const newSecret = crypto.randomUUID();
    
    try {
      const { error } = await supabaseAdmin
        .from('voice_agents')
        .update({ 
          webhook_secret: newSecret,
          webhook_configured: false 
        })
        .eq('id', agentId);

      if (error) throw error;

      alert('Webhook secret regenerated!');
      loadAgentDetails();
    } catch (err) {
      console.error('Error regenerating webhook:', err);
      alert('Failed to regenerate webhook: ' + (err as any).message);
    }
  };

  useEffect(() => {
    loadAgentDetails();
  }, [agentId, supabaseAdmin]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading agent details...</div>
      </div>
    );
  }

  const totalCalls = callRecords.length;
  const totalMinutes = callRecords.reduce((sum, call) => sum + ((call.duration_seconds || 0) / 60), 0);
  const totalCost = callRecords.reduce((sum, call) => sum + (parseFloat(call.cost_usd) || 0), 0);
  const avgDuration = totalCalls > 0 ? totalMinutes / totalCalls : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <button
            onClick={onBack}
            className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-2xl font-bold text-gray-900">{agent?.domain}</h2>
            <p className="text-sm text-gray-500">Agent ID: {agent?.agent_id}</p>
          </div>
        </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={loadAgentDetails}
            className="flex items-center px-4 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </button>
          <button
            onClick={saveAgent}
            disabled={saving}
            className="flex items-center px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4 mr-2" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Total Calls</p>
              <p className="text-2xl font-semibold text-gray-900 mt-1">{totalCalls}</p>
              <p className="text-xs text-gray-500 mt-1">Last 50 shown</p>
            </div>
            <Phone className="w-8 h-8 text-gray-400" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Total Minutes</p>
              <p className="text-2xl font-semibold text-gray-900 mt-1">
                {Math.round(totalMinutes)}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Avg: {avgDuration.toFixed(1)} min
              </p>
            </div>
            <Mic className="w-8 h-8 text-gray-400" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Total Cost</p>
              <p className="text-2xl font-semibold text-gray-900 mt-1">
                ${totalCost.toFixed(2)}
              </p>
              <p className="text-xs text-gray-500 mt-1">From calls</p>
            </div>
            <Bot className="w-8 h-8 text-gray-400" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Status</p>
              <span className={`inline-flex px-2 py-1 text-xs rounded ${
                editedAgent?.status === 'active' ? 'bg-green-100 text-green-800' :
                editedAgent?.status === 'disabled' ? 'bg-gray-100 text-gray-800' :
                'bg-red-100 text-red-800'
              }`}>
                {editedAgent?.status}
              </span>
              <p className="text-xs text-gray-500 mt-1">
                Plan: {editedAgent?.plan}
              </p>
            </div>
            <Activity className="w-8 h-8 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="-mb-px flex space-x-8">
          {[
            { id: 'vapi', label: 'VAPI Config', icon: Bot },
            { id: 'content', label: 'Content', icon: MessageSquare },
            { id: 'calls', label: 'Recent Calls', icon: Phone }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`
                flex items-center py-2 px-1 border-b-2 font-medium text-sm
                ${activeTab === tab.id
                  ? 'border-gray-900 text-gray-900'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }
              `}
            >
              <tab.icon className="w-4 h-4 mr-2" />
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab Content */}
      {activeTab === 'vapi' && (
        <div className="space-y-6">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-medium text-gray-900">VAPI Assistant Configuration</h3>
              <div className="flex items-center space-x-2">
                <span className="text-xs text-gray-500">Assistant ID:</span>
                <code className="px-2 py-1 bg-gray-100 rounded text-xs">{editedAgent?.vapi_assistant_id}</code>
                <button
                  onClick={() => navigator.clipboard.writeText(editedAgent?.vapi_assistant_id || '')}
                  className="p-1 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors"
                  title="Copy Assistant ID"
                >
                  <Copy className="w-3 h-3" />
                </button>
              </div>
            </div>
            
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">
                    VAPI Assistant Schema (JSON)
                  </label>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => {
                        if (editedAgent?.vapi_assistant_id) {
                          loadVapiConfig(editedAgent.vapi_assistant_id);
                        }
                      }}
                      className="px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                    >
                      <RefreshCw className="w-3 h-3 inline mr-1" />
                      Reload from VAPI
                    </button>
                    <button
                      onClick={() => {
                        try {
                          const formatted = JSON.stringify(JSON.parse(editedVapiConfig), null, 2);
                          setEditedVapiConfig(formatted);
                        } catch (e) {
                          alert('Invalid JSON format');
                        }
                      }}
                      className="px-2 py-1 text-xs bg-gray-600 text-white rounded hover:bg-gray-700 transition-colors"
                    >
                      Format JSON
                    </button>
                    <button
                      onClick={() => navigator.clipboard.writeText(editedVapiConfig)}
                      className="px-2 py-1 text-xs bg-gray-600 text-white rounded hover:bg-gray-700 transition-colors"
                    >
                      Copy Schema
                    </button>
                  </div>
                </div>
                <textarea
                  value={editedVapiConfig}
                  onChange={(e) => setEditedVapiConfig(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500 font-mono text-xs"
                  rows={25}
                  placeholder="VAPI Assistant configuration JSON schema..."
                />
                <p className="text-xs text-gray-500 mt-2">
                  This is the complete VAPI assistant configuration. Edit the JSON directly to modify any assistant settings.
                  The schema will be validated when you save.
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Webhook Configuration</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Webhook URL</label>
                <input
                  type="text"
                  value={editedAgent?.webhook_url || ''}
                  onChange={(e) => setEditedAgent({ ...editedAgent, webhook_url: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Webhook Secret</label>
                <div className="flex items-center space-x-2">
                  <input
                    type="text"
                    value={editedAgent?.webhook_secret || ''}
                    disabled
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 font-mono text-xs"
                  />
                  <button
                    onClick={regenerateWebhook}
                    className="px-3 py-2 text-sm bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
                  >
                    Regenerate
                  </button>
                </div>
              </div>
              <div>
                <label className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    checked={editedAgent?.webhook_configured || false}
                    onChange={(e) => setEditedAgent({ ...editedAgent, webhook_configured: e.target.checked })}
                    className="rounded border-gray-300 text-gray-900 focus:ring-gray-500"
                  />
                  <span className="text-sm font-medium text-gray-700">Webhook Configured</span>
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'content' && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Scraped Content</h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Content Source</label>
              <input
                type="text"
                value={editedAgent?.content_source || ''}
                disabled
                className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Scraped Content (First 5000 chars)</label>
              <textarea
                value={(editedAgent?.scraped_content || '').substring(0, 5000)}
                onChange={(e) => setEditedAgent({ ...editedAgent, scraped_content: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500 font-mono text-xs"
                rows={20}
              />
            </div>
          </div>
        </div>
      )}

      {activeTab === 'calls' && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Call ID</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Duration</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Cost</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Customer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {callRecords.map((call) => (
                  <tr key={call.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-xs text-gray-600">
                      {call.call_id.substring(0, 8)}...
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {new Date(call.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {Math.round(call.duration_seconds / 60)} min
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      ${(parseFloat(call.cost_usd) || 0).toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex px-2 py-0.5 text-xs rounded ${
                        call.status === 'completed' ? 'bg-green-100 text-green-800' :
                        call.status === 'failed' ? 'bg-red-100 text-red-800' :
                        'bg-gray-100 text-gray-800'
                      }`}>
                        {call.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {call.customer_name || call.customer_email ? (
                        <div>
                          <p className="text-gray-900">{call.customer_name || 'Unknown'}</p>
                          <p className="text-xs text-gray-500">{call.customer_email}</p>
                        </div>
                      ) : (
                        <span className="text-gray-400">No contact</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
