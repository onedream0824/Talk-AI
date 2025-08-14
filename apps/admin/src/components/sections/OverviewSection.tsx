import React, { useState, useEffect } from 'react';
import { Users, Bot, Phone, TrendingUp, RefreshCw, Building, Clock, DollarSign, Activity } from 'lucide-react';
import { useAdmin } from '../../contexts/AdminContext';

interface AdminStats {
  totalUsers: number;
  totalOrganizations: number;
  totalAgents: number;
  totalCalls: number;
  totalUsageMinutes: number;
  currentMonthUsage: number;
  activeUsers: number;
  avgCallDuration: number;
  totalCost: number;
  callsToday: number;
  callsThisWeek: number;
  callsThisMonth: number;
  newUsersToday: number;
  newUsersThisWeek: number;
  newUsersThisMonth: number;
}

interface DetailedOrgData {
  id: string;
  name: string;
  subscription_tier: string;
  agent_count: number;
  call_count: number;
  usage_minutes: number;
  created_at: string;
}

export default function OverviewSection() {
  const { adminKey, supabaseAdmin } = useAdmin();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [topOrgs, setTopOrgs] = useState<DetailedOrgData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = async () => {
    if (!supabaseAdmin) return;
    
    setLoading(true);
    setError(null);
    
    try {
      // Get total users
      const { count: userCount } = await supabaseAdmin
        .from('user_profiles')
        .select('*', { count: 'exact', head: true });

      // Get total organizations
      const { data: orgs, count: orgCount } = await supabaseAdmin
        .from('organizations')
        .select('*', { count: 'exact' });

      // Get total agents
      const { data: agents, count: agentCount } = await supabaseAdmin
        .from('voice_agents')
        .select('*', { count: 'exact' });

      // Get all calls for comprehensive stats
      const { data: allCalls } = await supabaseAdmin
        .from('call_records')
        .select('*');

      const totalCalls = allCalls?.length || 0;
      
      // Calculate call duration and cost
      const totalSeconds = allCalls?.reduce((sum, call) => sum + (call.duration_seconds || 0), 0) || 0;
      const avgCallDuration = totalCalls > 0 ? Math.round(totalSeconds / totalCalls) : 0;
      const totalCost = allCalls?.reduce((sum, call) => sum + (parseFloat(call.cost_usd) || 0), 0) || 0;

      // Get usage stats - sum all minutes from agent_usage
      const { data: usageData } = await supabaseAdmin
        .from('agent_usage')
        .select('total_minutes, organization_id, month_year');

      // Sum all minutes across all records (total_minutes is stored as numeric/decimal)
      const totalMinutes = usageData?.reduce((sum, record) => sum + (parseFloat(record.total_minutes) || 0), 0) || 0;

      // Calculate time-based call stats
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

      const callsToday = allCalls?.filter(call => 
        new Date(call.created_at) >= todayStart
      ).length || 0;

      const callsThisWeek = allCalls?.filter(call => 
        new Date(call.created_at) >= weekStart
      ).length || 0;

      const callsThisMonth = allCalls?.filter(call => 
        new Date(call.created_at) >= monthStart
      ).length || 0;

      // Get new users stats
      const { data: allUsers } = await supabaseAdmin
        .from('user_profiles')
        .select('created_at');

      const newUsersToday = allUsers?.filter(user => 
        new Date(user.created_at) >= todayStart
      ).length || 0;

      const newUsersThisWeek = allUsers?.filter(user => 
        new Date(user.created_at) >= weekStart
      ).length || 0;

      const newUsersThisMonth = allUsers?.filter(user => 
        new Date(user.created_at) >= monthStart
      ).length || 0;

      // Get active users (unique users with calls in last 30 days)
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      
      const { data: activeUserData } = await supabaseAdmin
        .from('call_records')
        .select('user_id')
        .gte('created_at', thirtyDaysAgo.toISOString())
        .not('user_id', 'is', null);
      
      const uniqueActiveUsers = new Set(activeUserData?.map(record => record.user_id) || []);
      const activeCount = uniqueActiveUsers.size;

      // Get top organizations by usage
      const orgStats: { [key: string]: DetailedOrgData } = {};
      
      orgs?.forEach(org => {
        orgStats[org.id] = {
          id: org.id,
          name: org.name,
          subscription_tier: org.subscription_tier,
          agent_count: 0,
          call_count: 0,
          usage_minutes: 0,
          created_at: org.created_at
        };
      });

      // Add agent counts
      agents?.forEach(agent => {
        if (orgStats[agent.organization_id]) {
          orgStats[agent.organization_id].agent_count++;
        }
      });

      // Add call counts
      const agentOrgMap: { [key: string]: string } = {};
      agents?.forEach(agent => {
        agentOrgMap[agent.agent_id] = agent.organization_id;
      });

      allCalls?.forEach(call => {
        const orgId = agentOrgMap[call.agent_id];
        if (orgId && orgStats[orgId]) {
          orgStats[orgId].call_count++;
        }
      });

      // Add usage minutes (sum across all months)
      usageData?.forEach(usage => {
        if (orgStats[usage.organization_id]) {
          orgStats[usage.organization_id].usage_minutes += parseFloat(usage.total_minutes) || 0;
        }
      });

      // Get current month usage for display (month_year format is "YYYY-MM")
      const currentMonth = '2025-08'; // Current month is August 2025
      const currentMonthUsage = usageData
        ?.filter(u => u.month_year === currentMonth)
        ?.reduce((sum, record) => sum + (parseFloat(record.total_minutes) || 0), 0) || 0;

      // Sort and get top 5 organizations by usage
      const topOrgsList = Object.values(orgStats)
        .sort((a, b) => b.usage_minutes - a.usage_minutes)
        .slice(0, 5);

      setTopOrgs(topOrgsList);

      setStats({
        totalUsers: userCount || 0,
        totalOrganizations: orgCount || 0,
        totalAgents: agentCount || 0,
        totalCalls,
        totalUsageMinutes: totalMinutes,
        currentMonthUsage,
        activeUsers: activeCount,
        avgCallDuration,
        totalCost,
        callsToday,
        callsThisWeek,
        callsThisMonth,
        newUsersToday,
        newUsersThisWeek,
        newUsersThisMonth
      });
    } catch (err) {
      console.error('Error loading stats:', err);
      setError('Failed to load statistics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, [supabaseAdmin]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading statistics...</div>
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
        <h2 className="text-2xl font-bold text-gray-900">Platform Overview</h2>
        <button
          onClick={loadStats}
          className="flex items-center px-4 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <RefreshCw className="w-4 h-4 mr-2" />
          Refresh
        </button>
      </div>

      {/* Primary Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Total Users</p>
              <p className="text-2xl font-semibold text-gray-900 mt-1">{stats?.totalUsers || 0}</p>
              <p className="text-xs text-gray-500 mt-1">
                +{stats?.newUsersToday || 0} today
              </p>
            </div>
            <Users className="w-8 h-8 text-gray-400" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Organizations</p>
              <p className="text-2xl font-semibold text-gray-900 mt-1">{stats?.totalOrganizations || 0}</p>
              <p className="text-xs text-gray-500 mt-1">
                Active: {stats?.activeUsers || 0}
              </p>
            </div>
            <Building className="w-8 h-8 text-gray-400" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Voice Agents</p>
              <p className="text-2xl font-semibold text-gray-900 mt-1">{stats?.totalAgents || 0}</p>
              <p className="text-xs text-gray-500 mt-1">
                All active
              </p>
            </div>
            <Bot className="w-8 h-8 text-gray-400" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Total Calls</p>
              <p className="text-2xl font-semibold text-gray-900 mt-1">{stats?.totalCalls || 0}</p>
              <p className="text-xs text-gray-500 mt-1">
                +{stats?.callsToday || 0} today
              </p>
            </div>
            <Phone className="w-8 h-8 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Secondary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Total Minutes</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {Math.round(stats?.totalUsageMinutes || 0).toLocaleString()}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                This month: {Math.round(stats?.currentMonthUsage || 0).toLocaleString()}
              </p>
            </div>
            <Clock className="w-8 h-8 text-gray-400" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Total Cost</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                ${(stats?.totalCost || 0).toFixed(2)}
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
              <p className="text-xs font-medium text-gray-500 uppercase">Activity</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {stats?.callsThisMonth || 0}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Calls this month
              </p>
            </div>
            <Activity className="w-8 h-8 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Detailed Activity Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="px-4 py-3 border-b border-gray-200">
          <h3 className="text-sm font-medium text-gray-900">Activity Breakdown</h3>
        </div>
        <div className="p-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-gray-500">Today</p>
              <p className="font-medium">
                {stats?.callsToday || 0} calls | {stats?.newUsersToday || 0} users
              </p>
            </div>
            <div>
              <p className="text-gray-500">This Week</p>
              <p className="font-medium">
                {stats?.callsThisWeek || 0} calls | {stats?.newUsersThisWeek || 0} users
              </p>
            </div>
            <div>
              <p className="text-gray-500">This Month</p>
              <p className="font-medium">
                {stats?.callsThisMonth || 0} calls | {stats?.newUsersThisMonth || 0} users
              </p>
            </div>
            <div>
              <p className="text-gray-500">Active (30d)</p>
              <p className="font-medium">
                {stats?.activeUsers || 0} users
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Top Organizations */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="px-4 py-3 border-b border-gray-200">
          <h3 className="text-sm font-medium text-gray-900">Top Organizations by Usage</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Organization</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Plan</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Agents</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Calls</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Total Minutes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {topOrgs.map((org) => (
                <tr key={org.id} className="hover:bg-gray-50">
                  <td className="px-4 py-2 text-gray-900">{org.name}</td>
                  <td className="px-4 py-2">
                    <span className={`inline-flex px-2 py-0.5 text-xs rounded ${
                      org.subscription_tier === 'enterprise' ? 'bg-purple-100 text-purple-800' :
                      org.subscription_tier === 'pro' ? 'bg-blue-100 text-blue-800' :
                      'bg-gray-100 text-gray-800'
                    }`}>
                      {org.subscription_tier}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-gray-600">{org.agent_count}</td>
                  <td className="px-4 py-2 text-gray-600">{org.call_count}</td>
                  <td className="px-4 py-2 text-gray-600 font-medium">{Math.round(org.usage_minutes).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Usage Details */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="px-4 py-3 border-b border-gray-200">
          <h3 className="text-sm font-medium text-gray-900">Platform Usage Summary</h3>
        </div>
        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-gray-500">Total Usage (All Time)</p>
              <p className="font-semibold text-lg">{Math.round(stats?.totalUsageMinutes || 0).toLocaleString()} min</p>
            </div>
            <div>
              <p className="text-gray-500">Current Month</p>
              <p className="font-semibold text-lg">{Math.round(stats?.currentMonthUsage || 0).toLocaleString()} min</p>
            </div>
            <div>
              <p className="text-gray-500">Average per Org</p>
              <p className="font-semibold text-lg">
                {stats?.totalOrganizations ? Math.round((stats?.totalUsageMinutes || 0) / stats.totalOrganizations).toLocaleString() : 0} min
              </p>
            </div>
            <div>
              <p className="text-gray-500">Average per Call</p>
              <p className="font-semibold text-lg">
                {stats?.avgCallDuration ? `${Math.round(stats.avgCallDuration / 60 * 10) / 10} min` : '0 min'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}