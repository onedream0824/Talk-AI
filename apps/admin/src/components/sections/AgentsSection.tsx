import React, { useState, useEffect } from 'react';
import { Bot, Phone, DollarSign, Activity, RefreshCw, Search, Filter, Pause, Play, Trash2, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAdmin } from '../../contexts/AdminContext';

interface AgentData {
  id: string;
  agent_id: string;
  domain: string;
  company_name: string;
  status: string;
  plan: string;
  created_at: string;
  organization_id: string;
  user_id: string;
  owner?: {
    email: string;
    full_name: string;
  };
  organization?: {
    name: string;
    subscription_tier: string;
  };
  stats?: {
    total_calls: number;
    total_minutes: number;
    total_cost: number;
  };
}

export default function AgentsSection() {
  const { supabaseAdmin } = useAdmin();
  const navigate = useNavigate();
  const [agents, setAgents] = useState<AgentData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  const loadAgents = async () => {
    if (!supabaseAdmin) return;
    
    setLoading(true);
    setError(null);
    
    try {
      // Get all voice agents
      const { data: agentData, error: agentError } = await supabaseAdmin
        .from('voice_agents')
        .select(`
          *,
          organizations!voice_agents_organization_id_fkey(
            name,
            subscription_tier
          )
        `)
        .order('created_at', { ascending: false });

      if (agentError) throw agentError;

      // Get user profiles for owner info
      const { data: profiles } = await supabaseAdmin
        .from('user_profiles')
        .select('id, email, full_name');

      const profileMap: { [key: string]: any } = {};
      profiles?.forEach(profile => {
        profileMap[profile.id] = profile;
      });

      // Get call statistics for each agent
      const { data: callRecords } = await supabaseAdmin
        .from('call_records')
        .select('agent_id, duration_seconds, cost_usd');

      const statsMap: { [key: string]: any } = {};
      callRecords?.forEach(record => {
        if (!statsMap[record.agent_id]) {
          statsMap[record.agent_id] = {
            total_calls: 0,
            total_minutes: 0,
            total_cost: 0
          };
        }
        statsMap[record.agent_id].total_calls++;
        statsMap[record.agent_id].total_minutes += (record.duration_seconds || 0) / 60;
        statsMap[record.agent_id].total_cost += parseFloat(record.cost_usd) || 0;
      });

      // Combine all data
      const enrichedAgents = agentData?.map(agent => ({
        ...agent,
        owner: profileMap[agent.user_id],
        organization: agent.organizations,
        stats: statsMap[agent.agent_id] || { total_calls: 0, total_minutes: 0, total_cost: 0 }
      })) || [];

      setAgents(enrichedAgents);
    } catch (err) {
      console.error('Error loading agents:', err);
      setError('Failed to load agents');
    } finally {
      setLoading(false);
    }
  };

  const toggleAgentStatus = async (agentId: string, currentStatus: string) => {
    if (!supabaseAdmin) return;
    
    const newStatus = currentStatus === 'active' ? 'disabled' : 'active';
    
    try {
      const { error } = await supabaseAdmin
        .from('voice_agents')
        .update({ status: newStatus })
        .eq('id', agentId);

      if (error) throw error;

      alert(`Agent ${newStatus === 'active' ? 'activated' : 'disabled'} successfully!`);
      loadAgents();
    } catch (err) {
      console.error('Error toggling agent status:', err);
      alert('Failed to update agent status: ' + (err as any).message);
    }
  };

  const deleteAgent = async (agentId: string) => {
    if (!supabaseAdmin) return;
    
    if (!confirm('Are you sure you want to delete this agent? This action cannot be undone.')) {
      return;
    }
    
    try {
      const { error } = await supabaseAdmin
        .from('voice_agents')
        .delete()
        .eq('id', agentId);

      if (error) throw error;

      alert('Agent deleted successfully!');
      loadAgents();
    } catch (err) {
      console.error('Error deleting agent:', err);
      alert('Failed to delete agent: ' + (err as any).message);
    }
  };

  useEffect(() => {
    loadAgents();
  }, [supabaseAdmin]);

  // Filter agents based on search and status
  const filteredAgents = agents.filter(agent => {
    const matchesSearch = searchTerm === '' || 
      agent.domain.toLowerCase().includes(searchTerm.toLowerCase()) ||
      agent.company_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      agent.owner?.email.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesStatus = filterStatus === 'all' || agent.status === filterStatus;
    
    return matchesSearch && matchesStatus;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading agents...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="text-red-800">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-900">Voice Agents</h2>
        <button
          onClick={loadAgents}
          className="flex items-center px-4 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <RefreshCw className="w-4 h-4 mr-2" />
          Refresh
        </button>
      </div>

      {/* Search and Filter Bar */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <div className="flex items-center space-x-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search agents by domain, company, or owner..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500 focus:border-transparent"
            />
          </div>
          <div className="flex items-center space-x-2">
            <Filter className="w-4 h-4 text-gray-400" />
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
              <option value="error">Error</option>
            </select>
          </div>
        </div>
      </div>

      {/* Agent Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Total Agents</p>
              <p className="text-2xl font-semibold text-gray-900 mt-1">{agents.length}</p>
            </div>
            <Bot className="w-8 h-8 text-gray-400" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Active</p>
              <p className="text-2xl font-semibold text-gray-900 mt-1">
                {agents.filter(a => a.status === 'active').length}
              </p>
            </div>
            <Activity className="w-8 h-8 text-gray-400" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Total Calls</p>
              <p className="text-2xl font-semibold text-gray-900 mt-1">
                {agents.reduce((sum, a) => sum + (a.stats?.total_calls || 0), 0).toLocaleString()}
              </p>
            </div>
            <Phone className="w-8 h-8 text-gray-400" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Total Cost</p>
              <p className="text-2xl font-semibold text-gray-900 mt-1">
                ${agents.reduce((sum, a) => sum + (a.stats?.total_cost || 0), 0).toFixed(2)}
              </p>
            </div>
            <DollarSign className="w-8 h-8 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Agents Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Agent</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Owner</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Organization</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Stats</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Created</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredAgents.map((agent) => (
                <tr 
                  key={agent.id} 
                  className="hover:bg-gray-50 cursor-pointer"
                  onClick={(e) => {
                    // Don't navigate if clicking on action buttons
                    if (!(e.target as HTMLElement).closest('button')) {
                      navigate(`/dashboard/agents/${agent.id}`);
                    }
                  }}
                >
                  <td className="px-4 py-3">
                    <div>
                      <p className="font-medium text-gray-900">{agent.domain}</p>
                      <p className="text-xs text-gray-500">{agent.company_name || 'No company'}</p>
                      <p className="text-xs text-gray-400">{agent.agent_id}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {agent.owner ? (
                      <div>
                        <p className="text-gray-900">{agent.owner.full_name || 'No name'}</p>
                        <p className="text-xs text-gray-500">{agent.owner.email}</p>
                      </div>
                    ) : (
                      <span className="text-gray-400">Unknown</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {agent.organization ? (
                      <div>
                        <p className="text-gray-900">{agent.organization.name}</p>
                        <span className={`inline-flex px-2 py-0.5 text-xs rounded ${
                          agent.organization.subscription_tier === 'enterprise' ? 'bg-purple-100 text-purple-800' :
                          agent.organization.subscription_tier === 'professional' ? 'bg-blue-100 text-blue-800' :
                          agent.organization.subscription_tier === 'business' ? 'bg-green-100 text-green-800' :
                          'bg-gray-100 text-gray-800'
                        }`}>
                          {agent.organization.subscription_tier}
                        </span>
                      </div>
                    ) : (
                      <span className="text-gray-400">No organization</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex px-2 py-1 text-xs rounded ${
                      agent.status === 'active' ? 'bg-green-100 text-green-800' :
                      agent.status === 'disabled' ? 'bg-gray-100 text-gray-800' :
                      'bg-red-100 text-red-800'
                    }`}>
                      {agent.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-xs">
                      <p className="text-gray-900">{agent.stats?.total_calls || 0} calls</p>
                      <p className="text-gray-500">{Math.round(agent.stats?.total_minutes || 0)} min</p>
                      <p className="text-gray-500">${(agent.stats?.total_cost || 0).toFixed(2)}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-xs text-gray-600">
                      {new Date(agent.created_at).toLocaleDateString()}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end space-x-2">
                      <button
                        onClick={() => toggleAgentStatus(agent.id, agent.status)}
                        className={`p-1.5 rounded transition-colors ${
                          agent.status === 'active' 
                            ? 'text-gray-400 hover:text-orange-600 hover:bg-orange-50' 
                            : 'text-gray-400 hover:text-green-600 hover:bg-green-50'
                        }`}
                        title={agent.status === 'active' ? 'Disable Agent' : 'Enable Agent'}
                      >
                        {agent.status === 'active' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      </button>
                      <button
                        onClick={() => deleteAgent(agent.id)}
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                        title="Delete Agent"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <ChevronRight className="w-4 h-4 text-gray-400 ml-2" />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}