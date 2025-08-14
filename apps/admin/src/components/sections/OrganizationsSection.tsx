import React, { useState, useEffect } from 'react';
import { Building, Users, Bot, Clock, DollarSign, RefreshCw, Search, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAdmin } from '../../contexts/AdminContext';

interface OrganizationData {
  id: string;
  name: string;
  slug: string;
  billing_email: string;
  subscription_tier: string;
  subscription_status: string;
  subscription_plan: string;
  minute_limit: number;
  max_members: number;
  max_agents: number;
  created_at: string;
  stripe_customer_id: string;
  members_count?: number;
  agents_count?: number;
  usage_minutes?: number;
  usage_percentage?: number;
}

export default function OrganizationsSection() {
  const { supabaseAdmin } = useAdmin();
  const navigate = useNavigate();
  const [organizations, setOrganizations] = useState<OrganizationData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const loadOrganizations = async () => {
    if (!supabaseAdmin) return;
    
    setLoading(true);
    setError(null);
    
    try {
      // Get all organizations
      const { data: orgs, error: orgsError } = await supabaseAdmin
        .from('organizations')
        .select('*')
        .order('created_at', { ascending: false });

      if (orgsError) throw orgsError;

      // Get member counts
      const { data: members } = await supabaseAdmin
        .from('organization_members')
        .select('organization_id');

      const memberCounts: { [key: string]: number } = {};
      members?.forEach(member => {
        memberCounts[member.organization_id] = (memberCounts[member.organization_id] || 0) + 1;
      });

      // Get agent counts
      const { data: agents } = await supabaseAdmin
        .from('voice_agents')
        .select('organization_id');

      const agentCounts: { [key: string]: number } = {};
      agents?.forEach(agent => {
        if (agent.organization_id) {
          agentCounts[agent.organization_id] = (agentCounts[agent.organization_id] || 0) + 1;
        }
      });

      // Get usage data
      const { data: usage } = await supabaseAdmin
        .from('agent_usage')
        .select('organization_id, total_minutes, month_year')
        .eq('month_year', '2025-08'); // Current month

      const usageMap: { [key: string]: number } = {};
      usage?.forEach(record => {
        usageMap[record.organization_id] = 
          (usageMap[record.organization_id] || 0) + (parseFloat(record.total_minutes as any) || 0);
      });

      // Combine all data
      const enrichedOrgs = orgs?.map(org => ({
        ...org,
        members_count: memberCounts[org.id] || 0,
        agents_count: agentCounts[org.id] || 0,
        usage_minutes: usageMap[org.id] || 0,
        usage_percentage: org.minute_limit > 0 
          ? ((usageMap[org.id] || 0) / org.minute_limit) * 100 
          : 0
      })) || [];

      setOrganizations(enrichedOrgs);
    } catch (err) {
      console.error('Error loading organizations:', err);
      setError('Failed to load organizations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrganizations();
  }, [supabaseAdmin]);

  const filteredOrganizations = organizations.filter(org =>
    searchTerm === '' ||
    org.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    org.billing_email?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading organizations...</div>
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
        <h2 className="text-2xl font-bold text-gray-900">Organizations</h2>
        <button
          onClick={loadOrganizations}
          className="flex items-center px-4 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <RefreshCw className="w-4 h-4 mr-2" />
          Refresh
        </button>
      </div>

      {/* Search Bar */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search organizations by name or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500 focus:border-transparent"
          />
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Total Organizations</p>
              <p className="text-2xl font-semibold text-gray-900 mt-1">{organizations.length}</p>
            </div>
            <Building className="w-8 h-8 text-gray-400" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Active</p>
              <p className="text-2xl font-semibold text-gray-900 mt-1">
                {organizations.filter(o => o.subscription_status === 'active').length}
              </p>
            </div>
            <Users className="w-8 h-8 text-gray-400" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Total Agents</p>
              <p className="text-2xl font-semibold text-gray-900 mt-1">
                {organizations.reduce((sum, o) => sum + (o.agents_count || 0), 0)}
              </p>
            </div>
            <Bot className="w-8 h-8 text-gray-400" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Total Minutes</p>
              <p className="text-2xl font-semibold text-gray-900 mt-1">
                {Math.round(organizations.reduce((sum, o) => sum + (o.usage_minutes || 0), 0)).toLocaleString()}
              </p>
            </div>
            <Clock className="w-8 h-8 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Organizations Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Organization</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Plan</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Members</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Agents</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Usage</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Created</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredOrganizations.map((org) => (
                <tr 
                  key={org.id} 
                  className="hover:bg-gray-50 cursor-pointer"
                  onClick={() => navigate(`/dashboard/organizations/${org.id}`)}
                >
                  <td className="px-4 py-3">
                    <div>
                      <p className="font-medium text-gray-900">{org.name}</p>
                      <p className="text-xs text-gray-500">{org.billing_email}</p>
                      <p className="text-xs text-gray-400">{org.slug}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex px-2 py-0.5 text-xs rounded ${
                      org.subscription_tier === 'enterprise' ? 'bg-purple-100 text-purple-800' :
                      org.subscription_tier === 'professional' ? 'bg-blue-100 text-blue-800' :
                      org.subscription_tier === 'business' ? 'bg-green-100 text-green-800' :
                      'bg-gray-100 text-gray-800'
                    }`}>
                      {org.subscription_tier}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex px-2 py-0.5 text-xs rounded ${
                      org.subscription_status === 'active' ? 'bg-green-100 text-green-800' :
                      org.subscription_status === 'trial' ? 'bg-yellow-100 text-yellow-800' :
                      org.subscription_status === 'past_due' ? 'bg-orange-100 text-orange-800' :
                      'bg-red-100 text-red-800'
                    }`}>
                      {org.subscription_status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-gray-600">
                      {org.members_count} / {org.max_members}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-gray-600">
                      {org.agents_count} / {org.max_agents}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div>
                      <div className="flex items-center space-x-2">
                        <div className="flex-1 bg-gray-200 rounded-full h-2">
                          <div 
                            className={`h-2 rounded-full ${
                              org.usage_percentage >= 90 ? 'bg-red-500' :
                              org.usage_percentage >= 75 ? 'bg-orange-500' :
                              org.usage_percentage >= 50 ? 'bg-yellow-500' :
                              'bg-green-500'
                            }`}
                            style={{ width: `${Math.min(org.usage_percentage, 100)}%` }}
                          />
                        </div>
                        <span className="text-xs text-gray-600 w-12 text-right">
                          {org.usage_percentage.toFixed(0)}%
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">
                        {Math.round(org.usage_minutes)} / {org.minute_limit} min
                      </p>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {new Date(org.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <ChevronRight className="w-4 h-4 text-gray-400" />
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
