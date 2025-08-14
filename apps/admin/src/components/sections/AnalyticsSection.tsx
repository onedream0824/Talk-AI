import React, { useState, useEffect } from 'react';
import { BarChart3, Phone, Clock, DollarSign, RefreshCw, TrendingUp, TrendingDown } from 'lucide-react';
import { useAdmin } from '../../contexts/AdminContext';

interface AnalyticsData {
  totalCalls: number;
  avgMinutesPerCall: number;
  totalMinutes: number;
  totalCost: number;
  avgCostPerCall: number;
  callsByDay: { date: string; count: number; duration: number; cost: number }[];
  callsByHour: { hour: number; count: number }[];
  topAgents: { agent_id: string; domain: string; calls: number; minutes: number; cost: number }[];
  callTrend: number; // percentage change from last period
  costTrend: number;
  minutesTrend: number;
}

export default function AnalyticsSection() {
  const { supabaseAdmin } = useAdmin();
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState(30); // days

  const loadAnalytics = async () => {
    if (!supabaseAdmin) return;
    
    setLoading(true);
    setError(null);
    
    try {
      // Get all call records
      const { data: callData, error: callError } = await supabaseAdmin
        .from('call_records')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (callError) throw callError;

      // Get voice agents for mapping
      const { data: agents } = await supabaseAdmin
        .from('voice_agents')
        .select('agent_id, domain');

      const agentMap: { [key: string]: string } = {};
      agents?.forEach(agent => {
        agentMap[agent.agent_id] = agent.domain;
      });
      
      // Get usage data from agent_usage table for accurate minutes
      const { data: usageData } = await supabaseAdmin
        .from('agent_usage')
        .select('total_minutes, organization_id, month_year');

      // Calculate metrics
      const totalCalls = callData?.length || 0;
      const totalSeconds = callData?.reduce((sum, call) => sum + (call.duration_seconds || 0), 0) || 0;
      
      // Use agent_usage for total minutes (more accurate as it's the tracked usage)
      const totalMinutes = usageData?.reduce((sum, record) => sum + (parseFloat(record.total_minutes) || 0), 0) || 0;
      
      // Calculate average from actual call durations
      const avgMinutesPerCall = totalCalls > 0 ? Math.round(totalSeconds / 60 / totalCalls * 10) / 10 : 0;
      const totalCost = callData?.reduce((sum, call) => sum + (parseFloat(call.cost_usd) || 0), 0) || 0;
      const avgCostPerCall = totalCalls > 0 ? totalCost / totalCalls : 0;
      
      // Calculate date range
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - dateRange);
      
      // Filter calls within date range
      const recentCalls = callData?.filter(call => 
        new Date(call.created_at) >= startDate
      ) || [];
      
      // Group calls by day
      const callsByDay: { [key: string]: { count: number; duration: number; cost: number } } = {};
      recentCalls.forEach(call => {
        if (call.created_at) {
          const date = new Date(call.created_at);
          const dayKey = date.toISOString().split('T')[0];
          if (!callsByDay[dayKey]) {
            callsByDay[dayKey] = { count: 0, duration: 0, cost: 0 };
          }
          callsByDay[dayKey].count++;
          callsByDay[dayKey].duration += (call.duration_seconds || 0) / 60;
          callsByDay[dayKey].cost += parseFloat(call.cost_usd) || 0;
        }
      });
      
      // Group calls by hour
      const callsByHour: { [key: number]: number } = {};
      for (let i = 0; i < 24; i++) {
        callsByHour[i] = 0;
      }
      recentCalls.forEach(call => {
        if (call.created_at) {
          const hour = new Date(call.created_at).getHours();
          callsByHour[hour]++;
        }
      });
      
      // Calculate trends (compare last half of period with previous half)
      const midDate = new Date();
      midDate.setDate(midDate.getDate() - Math.floor(dateRange / 2));
      
      const recentHalfCalls = recentCalls.filter(call => 
        new Date(call.created_at) >= midDate
      );
      const olderHalfCalls = recentCalls.filter(call => 
        new Date(call.created_at) < midDate
      );
      
      const recentCallCount = recentHalfCalls.length;
      const olderCallCount = olderHalfCalls.length;
      const callTrend = olderCallCount > 0 ? 
        ((recentCallCount - olderCallCount) / olderCallCount) * 100 : 0;
      
      const recentCost = recentHalfCalls.reduce((sum, call) => 
        sum + (parseFloat(call.cost_usd) || 0), 0);
      const olderCost = olderHalfCalls.reduce((sum, call) => 
        sum + (parseFloat(call.cost_usd) || 0), 0);
      const costTrend = olderCost > 0 ? 
        ((recentCost - olderCost) / olderCost) * 100 : 0;
      
      const recentMinutes = recentHalfCalls.reduce((sum, call) => 
        sum + ((call.duration_seconds || 0) / 60), 0);
      const olderMinutes = olderHalfCalls.reduce((sum, call) => 
        sum + ((call.duration_seconds || 0) / 60), 0);
      const minutesTrend = olderMinutes > 0 ? 
        ((recentMinutes - olderMinutes) / olderMinutes) * 100 : 0;
      
      // Group by agent
      const agentStats: { [key: string]: { calls: number; minutes: number; cost: number } } = {};
      callData?.forEach(call => {
        if (!agentStats[call.agent_id]) {
          agentStats[call.agent_id] = { calls: 0, minutes: 0, cost: 0 };
        }
        agentStats[call.agent_id].calls++;
        agentStats[call.agent_id].minutes += (call.duration_seconds || 0) / 60;
        agentStats[call.agent_id].cost += parseFloat(call.cost_usd) || 0;
      });
      
      // Get top 5 agents
      const topAgents = Object.entries(agentStats)
        .map(([agent_id, stats]) => ({
          agent_id,
          domain: agentMap[agent_id] || agent_id,
          ...stats
        }))
        .sort((a, b) => b.calls - a.calls)
        .slice(0, 5);
      
      // Convert to arrays for display
      const callsByDayArray = Object.entries(callsByDay)
        .map(([date, data]) => ({ date, ...data }))
        .sort((a, b) => a.date.localeCompare(b.date));
      
      const callsByHourArray = Object.entries(callsByHour)
        .map(([hour, count]) => ({ hour: parseInt(hour), count }))
        .sort((a, b) => a.hour - b.hour);
      
      setAnalytics({
        totalCalls,
        avgMinutesPerCall,
        totalMinutes,
        totalCost,
        avgCostPerCall,
        callsByDay: callsByDayArray,
        callsByHour: callsByHourArray,
        topAgents,
        callTrend,
        costTrend,
        minutesTrend
      });
    } catch (err) {
      console.error('Error loading analytics:', err);
      setError('Failed to load analytics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [supabaseAdmin, dateRange]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading analytics...</div>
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

  const formatTrend = (trend: number) => {
    const isPositive = trend > 0;
    return (
      <span className={`flex items-center text-xs ${isPositive ? 'text-green-600' : 'text-red-600'}`}>
        {isPositive ? <TrendingUp className="w-3 h-3 mr-1" /> : <TrendingDown className="w-3 h-3 mr-1" />}
        {Math.abs(trend).toFixed(1)}%
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-900">Platform Analytics</h2>
        <div className="flex items-center space-x-3">
          <select
            value={dateRange}
            onChange={(e) => setDateRange(parseInt(e.target.value))}
            className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
          <button
            onClick={loadAnalytics}
            className="flex items-center px-4 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </button>
        </div>
      </div>

      {/* Key Metrics with Trends */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <Phone className="w-5 h-5 text-gray-400" />
            {formatTrend(analytics?.callTrend || 0)}
          </div>
          <p className="text-xs font-medium text-gray-500 uppercase">Total Calls</p>
          <p className="text-2xl font-semibold text-gray-900 mt-1">
            {analytics?.totalCalls.toLocaleString() || 0}
          </p>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <Clock className="w-5 h-5 text-gray-400" />
            {formatTrend(analytics?.minutesTrend || 0)}
          </div>
          <p className="text-xs font-medium text-gray-500 uppercase">Total Minutes</p>
          <p className="text-2xl font-semibold text-gray-900 mt-1">
            {analytics?.totalMinutes.toLocaleString() || 0}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            Avg: {analytics?.avgMinutesPerCall || 0} min/call
          </p>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <DollarSign className="w-5 h-5 text-gray-400" />
            {formatTrend(analytics?.costTrend || 0)}
          </div>
          <p className="text-xs font-medium text-gray-500 uppercase">Total Cost</p>
          <p className="text-2xl font-semibold text-gray-900 mt-1">
            ${(analytics?.totalCost || 0).toFixed(2)}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            Avg: ${(analytics?.avgCostPerCall || 0).toFixed(2)}/call
          </p>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <BarChart3 className="w-5 h-5 text-gray-400" />
          </div>
          <p className="text-xs font-medium text-gray-500 uppercase">Performance</p>
          <p className="text-2xl font-semibold text-gray-900 mt-1">
            {analytics?.topAgents.length || 0}
          </p>
          <p className="text-xs text-gray-500 mt-1">Active agents</p>
        </div>
      </div>

      {/* Daily Activity */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="px-4 py-3 border-b border-gray-200">
          <h3 className="text-sm font-medium text-gray-900">Daily Activity</h3>
        </div>
        <div className="p-4">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-2 text-xs font-medium text-gray-500 uppercase">Date</th>
                  <th className="text-right py-2 text-xs font-medium text-gray-500 uppercase">Calls</th>
                  <th className="text-right py-2 text-xs font-medium text-gray-500 uppercase">Minutes</th>
                  <th className="text-right py-2 text-xs font-medium text-gray-500 uppercase">Cost</th>
                </tr>
              </thead>
              <tbody>
                {analytics?.callsByDay.slice(-10).reverse().map((day) => (
                  <tr key={day.date} className="border-b border-gray-100">
                    <td className="py-2 text-gray-900">
                      {new Date(day.date).toLocaleDateString('en-US', { 
                        month: 'short', 
                        day: 'numeric',
                        year: 'numeric'
                      })}
                    </td>
                    <td className="py-2 text-right text-gray-600">{day.count}</td>
                    <td className="py-2 text-right text-gray-600">{Math.round(day.duration)}</td>
                    <td className="py-2 text-right text-gray-600">${day.cost.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Agents */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="px-4 py-3 border-b border-gray-200">
            <h3 className="text-sm font-medium text-gray-900">Top Agents by Activity</h3>
          </div>
          <div className="p-4">
            <div className="space-y-3">
              {analytics?.topAgents.map((agent, index) => (
                <div key={agent.agent_id} className="flex items-center justify-between">
                  <div className="flex items-center">
                    <span className="text-xs font-medium text-gray-500 w-6">{index + 1}.</span>
                    <span className="text-sm text-gray-900 truncate max-w-[200px]">
                      {agent.domain}
                    </span>
                  </div>
                  <div className="flex items-center space-x-4 text-xs text-gray-500">
                    <span>{agent.calls} calls</span>
                    <span>{Math.round(agent.minutes)} min</span>
                    <span>${agent.cost.toFixed(2)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Hourly Distribution */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="px-4 py-3 border-b border-gray-200">
            <h3 className="text-sm font-medium text-gray-900">Hourly Distribution</h3>
          </div>
          <div className="p-4">
            <div className="space-y-2">
              {[0, 6, 12, 18].map(startHour => {
                const hourRange = analytics?.callsByHour.slice(startHour, startHour + 6) || [];
                const totalInRange = hourRange.reduce((sum, h) => sum + h.count, 0);
                const maxInRange = Math.max(...hourRange.map(h => h.count), 1);
                
                return (
                  <div key={startHour} className="flex items-center">
                    <span className="text-xs text-gray-500 w-20">
                      {startHour}:00-{startHour + 6}:00
                    </span>
                    <div className="flex-1 ml-2">
                      <div className="bg-gray-200 rounded h-4 relative">
                        <div 
                          className="bg-gray-600 rounded h-4 flex items-center justify-end pr-2"
                          style={{ 
                            width: `${Math.min((totalInRange / Math.max(...(analytics?.callsByHour.map(h => h.count) || [1])) / 6) * 100, 100)}%`,
                            minWidth: totalInRange > 0 ? '30px' : '0'
                          }}
                        >
                          {totalInRange > 0 && (
                            <span className="text-xs text-white font-medium">{totalInRange}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}