import React, { useState, useEffect } from 'react';
import { ArrowLeft, Save, RefreshCw, DollarSign, Clock, Users, CreditCard, AlertCircle, TrendingUp } from 'lucide-react';
import { useAdmin } from '../../contexts/AdminContext';

interface OrganizationDetailProps {
  organizationId: string;
  onBack: () => void;
}

interface UsageRecord {
  month_year: string;
  total_minutes: number;
  calls: number;
  cost_usd: number;
}

interface OrganizationData {
  id: string;
  name: string;
  billing_email: string;
  subscription_tier: string;
  subscription_plan: string;
  subscription_status: string;
  minute_limit: number;
  max_members: number;
  max_agents: number;
  usage_credit: number;
  last_credit_at: string;
  credit_history: any[];
  last_usage_notification: string;
}

export default function OrganizationDetail({ organizationId, onBack }: OrganizationDetailProps) {
  const { supabaseAdmin } = useAdmin();
  const [organization, setOrganization] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [agents, setAgents] = useState<any[]>([]);
  const [usage, setUsage] = useState<UsageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editedOrg, setEditedOrg] = useState<any>(null);

  const loadOrganizationDetails = async () => {
    if (!supabaseAdmin) return;
    
    setLoading(true);
    
    try {
      // Get organization details
      const { data: orgData, error: orgError } = await supabaseAdmin
        .from('organizations')
        .select('*')
        .eq('id', organizationId)
        .single();

      if (orgError) throw orgError;
      
      setOrganization(orgData);
      setEditedOrg(orgData);

      // Get organization members
      const { data: membersData } = await supabaseAdmin
        .from('organization_members')
        .select('*')
        .eq('organization_id', organizationId);

      // Get user profiles for members
      const memberIds = membersData?.map(m => m.user_id) || [];
      let profiles: any = {};
      
      if (memberIds.length > 0) {
        const { data: profilesData } = await supabaseAdmin
          .from('user_profiles')
          .select('id, email, full_name, company')
          .in('id', memberIds);
        
        profilesData?.forEach(profile => {
          profiles[profile.id] = profile;
        });
      }

      // Combine member data with profiles
      const enrichedMembers = membersData?.map(member => ({
        ...member,
        user_profiles: profiles[member.user_id] || null
      })) || [];

      setMembers(enrichedMembers);

      // Get voice agents
      const { data: agentsData } = await supabaseAdmin
        .from('voice_agents')
        .select('*')
        .eq('organization_id', organizationId);

      setAgents(agentsData || []);

      // Get usage records
      const { data: usageData } = await supabaseAdmin
        .from('agent_usage')
        .select('*')
        .eq('organization_id', organizationId)
        .order('month_year', { ascending: false });

      setUsage(usageData || []);
    } catch (err) {
      console.error('Error loading organization details:', err);
    } finally {
      setLoading(false);
    }
  };

  const saveOrganization = async () => {
    if (!supabaseAdmin || !editedOrg) return;
    
    setSaving(true);
    
    try {
      const { error } = await supabaseAdmin
        .from('organizations')
        .update({
          name: editedOrg.name,
          billing_email: editedOrg.billing_email,
          subscription_tier: editedOrg.subscription_tier,
          subscription_plan: editedOrg.subscription_plan,
          subscription_status: editedOrg.subscription_status,
          minute_limit: editedOrg.minute_limit,
          max_members: editedOrg.max_members,
          max_agents: editedOrg.max_agents
        })
        .eq('id', organizationId);

      if (error) throw error;

      alert('Organization updated successfully!');
      setOrganization(editedOrg);
    } catch (err) {
      console.error('Error saving organization:', err);
      alert('Failed to save organization: ' + (err as any).message);
    } finally {
      setSaving(false);
    }
  };

  const addUsageCredit = async () => {
    if (!supabaseAdmin) return;
    
    const creditAmountStr = prompt('How many minutes to credit? (Enter positive number to add credit, negative to remove)');
    if (!creditAmountStr) return;
    
    const creditAmount = parseInt(creditAmountStr);
    if (isNaN(creditAmount)) {
      alert('Invalid number');
      return;
    }
    
    const reason = prompt('Reason for credit adjustment:') || 'Admin adjustment';
    
    try {
      // Get the current admin user (you might want to get this from context)
      const adminId = 'admin-user'; // This should come from your admin context
      
      const { data, error } = await supabaseAdmin
        .rpc('add_usage_credit', {
          p_organization_id: organizationId,
          p_credit_amount: creditAmount,
          p_reason: reason,
          p_admin_id: adminId
        });

      if (error) throw error;

      alert(`Credit applied successfully! New total credit: ${data.new_credit_total} minutes`);
      loadOrganizationDetails();
    } catch (err) {
      console.error('Error adding credit:', err);
      alert('Failed to add credit: ' + (err as any).message);
    }
  };

  const resetNotificationStatus = async () => {
    if (!supabaseAdmin) return;
    
    if (!confirm('Reset usage notification status? This will allow notifications to be sent again.')) return;
    
    try {
      const { error } = await supabaseAdmin
        .from('organizations')
        .update({ last_usage_notification: null })
        .eq('id', organizationId);

      if (error) throw error;

      alert('Notification status reset successfully!');
      loadOrganizationDetails();
    } catch (err) {
      console.error('Error resetting notification status:', err);
      alert('Failed to reset notification status: ' + (err as any).message);
    }
  };

  useEffect(() => {
    loadOrganizationDetails();
  }, [organizationId, supabaseAdmin]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading organization details...</div>
      </div>
    );
  }

  const totalMinutes = usage.reduce((sum, u) => sum + (parseFloat(u.total_minutes as any) || 0), 0);
  const totalCost = usage.reduce((sum, u) => sum + (parseFloat(u.cost_usd as any) || 0), 0);
  const currentMonth = new Date().toISOString().slice(0, 7);
  const currentMonthUsage = usage.find(u => u.month_year === currentMonth);
  const usageCredit = organization?.usage_credit || 0;
  const netMinutes = Math.max(0, totalMinutes - usageCredit);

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
            <h2 className="text-2xl font-bold text-gray-900">{organization?.name}</h2>
            <p className="text-sm text-gray-500">Organization ID: {organizationId}</p>
          </div>
        </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={loadOrganizationDetails}
            className="flex items-center px-4 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </button>
          <button
            onClick={saveOrganization}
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
              <p className="text-xs font-medium text-gray-500 uppercase">Net Usage</p>
              <p className="text-2xl font-semibold text-gray-900 mt-1">
                {Math.round(netMinutes).toLocaleString()}
              </p>
              <div className="text-xs text-gray-500 mt-1">
                <div>Actual: {Math.round(totalMinutes).toLocaleString()}</div>
                <div>Credit: -{usageCredit.toLocaleString()}</div>
                <div>Limit: {editedOrg?.minute_limit || 0}</div>
              </div>
            </div>
            <Clock className="w-8 h-8 text-gray-400" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Total Cost</p>
              <p className="text-2xl font-semibold text-gray-900 mt-1">
                ${totalCost.toFixed(2)}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                All time
              </p>
            </div>
            <DollarSign className="w-8 h-8 text-gray-400" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Members</p>
              <p className="text-2xl font-semibold text-gray-900 mt-1">
                {members.length}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Limit: {editedOrg?.max_members || 0}
              </p>
            </div>
            <Users className="w-8 h-8 text-gray-400" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Voice Agents</p>
              <p className="text-2xl font-semibold text-gray-900 mt-1">
                {agents.length}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Limit: {editedOrg?.max_agents || 0}
              </p>
            </div>
            <TrendingUp className="w-8 h-8 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Organization Settings */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Organization Settings</h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Organization Name</label>
              <input
                type="text"
                value={editedOrg?.name || ''}
                onChange={(e) => setEditedOrg({ ...editedOrg, name: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Billing Email</label>
              <input
                type="email"
                value={editedOrg?.billing_email || ''}
                onChange={(e) => setEditedOrg({ ...editedOrg, billing_email: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Subscription Tier</label>
              <select
                value={editedOrg?.subscription_tier || 'starter'}
                onChange={(e) => setEditedOrg({ ...editedOrg, subscription_tier: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500"
              >
                <option value="starter">Starter</option>
                <option value="professional">Professional</option>
                <option value="business">Business</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Subscription Status</label>
              <select
                value={editedOrg?.subscription_status || 'trial'}
                onChange={(e) => setEditedOrg({ ...editedOrg, subscription_status: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500"
              >
                <option value="trial">Trial</option>
                <option value="active">Active</option>
                <option value="past_due">Past Due</option>
                <option value="canceled">Canceled</option>
                <option value="unpaid">Unpaid</option>
              </select>
            </div>
          </div>
        </div>

        {/* Limits & Quotas */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Limits & Quotas</h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Minute Limit (Monthly)</label>
              <input
                type="number"
                value={editedOrg?.minute_limit || 0}
                onChange={(e) => setEditedOrg({ ...editedOrg, minute_limit: parseInt(e.target.value) })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Max Members</label>
              <input
                type="number"
                value={editedOrg?.max_members || 0}
                onChange={(e) => setEditedOrg({ ...editedOrg, max_members: parseInt(e.target.value) })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Max Agents</label>
              <input
                type="number"
                value={editedOrg?.max_agents || 0}
                onChange={(e) => setEditedOrg({ ...editedOrg, max_agents: parseInt(e.target.value) })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Last Usage Notification</label>
              <div className="flex items-center space-x-2">
                <input
                  type="text"
                  value={editedOrg?.last_usage_notification || 'Never'}
                  disabled
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg bg-gray-50"
                />
                <button
                  onClick={resetNotificationStatus}
                  className="px-3 py-2 text-sm bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
                >
                  Reset
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Usage History */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-lg font-medium text-gray-900">Usage History</h3>
          <div className="flex items-center space-x-2">
            <div className="text-sm text-gray-600">
              Current Credit: <span className="font-semibold">{usageCredit.toLocaleString()} min</span>
            </div>
            <button
              onClick={addUsageCredit}
              className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              Add/Remove Credit
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Month</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Minutes</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Calls</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Cost</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Usage %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {usage.map((record) => {
                const minutes = parseFloat(record.total_minutes as any) || 0;
                // Apply credits only to current month for display
                const isCurrentMonth = record.month_year === currentMonth;
                const displayMinutes = isCurrentMonth ? Math.max(0, minutes - usageCredit) : minutes;
                const usagePercent = editedOrg?.minute_limit 
                  ? (displayMinutes / editedOrg.minute_limit) * 100 
                  : 0;
                
                return (
                  <tr key={record.month_year} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">
                      {record.month_year}
                      {isCurrentMonth && usageCredit > 0 && (
                        <span className="ml-2 text-xs text-blue-600">(credited)</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {Math.round(displayMinutes).toLocaleString()}
                      {isCurrentMonth && usageCredit > 0 && (
                        <span className="text-xs text-gray-400 ml-1">
                          (actual: {Math.round(minutes).toLocaleString()})
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{record.calls || 0}</td>
                    <td className="px-4 py-3 text-gray-600">${(parseFloat(record.cost_usd as any) || 0).toFixed(2)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center space-x-2">
                        <div className="flex-1 bg-gray-200 rounded-full h-2">
                          <div 
                            className={`h-2 rounded-full ${
                              usagePercent >= 90 ? 'bg-red-500' :
                              usagePercent >= 75 ? 'bg-orange-500' :
                              usagePercent >= 50 ? 'bg-yellow-500' :
                              'bg-green-500'
                            }`}
                            style={{ width: `${Math.min(usagePercent, 100)}%` }}
                          />
                        </div>
                        <span className="text-xs text-gray-600 w-12 text-right">
                          {usagePercent.toFixed(0)}%
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Credit History */}
      {organization?.credit_history && organization.credit_history.length > 0 && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="px-4 py-3 border-b border-gray-200">
            <h3 className="text-lg font-medium text-gray-900">Credit History</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Amount</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Reason</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {organization.credit_history.slice().reverse().map((credit: any, index: number) => (
                  <tr key={index} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-gray-600">
                      {new Date(credit.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`font-medium ${credit.amount > 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {credit.amount > 0 ? '+' : ''}{credit.amount} min
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{credit.reason}</td>
                    <td className="px-4 py-3 text-gray-600">{credit.admin_id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Members */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="px-4 py-3 border-b border-gray-200">
          <h3 className="text-lg font-medium text-gray-900">Organization Members</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Member</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Role</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {members.map((member) => (
                <tr key={member.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div>
                      <p className="font-medium text-gray-900">{member.user_profiles?.full_name || 'No name'}</p>
                      <p className="text-xs text-gray-500">{member.user_profiles?.email}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex px-2 py-0.5 text-xs rounded ${
                      member.role === 'owner' ? 'bg-purple-100 text-purple-800' :
                      member.role === 'admin' ? 'bg-blue-100 text-blue-800' :
                      'bg-gray-100 text-gray-800'
                    }`}>
                      {member.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {new Date(member.joined_at).toLocaleDateString()}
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
