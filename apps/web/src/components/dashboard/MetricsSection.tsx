import React, { useState } from 'react';
import { 
  BarChart3, 
  TrendingUp, 
  Calendar,
  Filter,
  Download,
  RefreshCw,
  Bot
} from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardContext';
import { useOverviewStats } from '../../hooks/useDashboardHooks';

export default function MetricsSection() {
  const { selectedAgent, agents, setSelectedAgent } = useDashboard();
  const { totalCalls, avgDuration, recentCalls, isLoading, refreshStats } = useOverviewStats();
  
  // Metrics-specific state
  const [dateRange, setDateRange] = useState('30d');
  const [metricType, setMetricType] = useState('conversations');

  // Show agent selector message if no agent is selected
  if (!selectedAgent) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-12 text-center">
        <BarChart3 className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
          Select an Agent to View Metrics
        </h3>
        <p className="text-gray-600 dark:text-gray-400 mb-6">
          Choose which agent's detailed analytics you want to explore.
        </p>
        
        {/* Agent Selection Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-w-4xl mx-auto">
          {agents.map((agent) => (
            <button
              key={agent.agentId}
              onClick={() => setSelectedAgent(agent)}
              className="p-4 bg-gray-50 dark:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-600 hover:border-purple-300 dark:hover:border-purple-500 hover:bg-purple-50 dark:hover:bg-purple-900/20 transition-all text-left"
            >
              <div className="flex items-center">
                <Bot className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-3" />
                <div>
                  <p className="font-medium text-gray-900 dark:text-gray-100">{agent.domain}</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400 capitalize">{agent.status}</p>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Metrics Header with Controls */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between space-y-4 lg:space-y-0">
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Agent Analytics</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              Detailed metrics for {selectedAgent.domain}
            </p>
          </div>
          
          <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-3">
            {/* Agent Selector */}
            <select
              value={selectedAgent.agentId}
              onChange={(e) => {
                const agent = agents.find(a => a.agentId === e.target.value);
                if (agent) setSelectedAgent(agent);
              }}
              className="px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent text-sm"
            >
              {agents.map((agent) => (
                <option key={agent.agentId} value={agent.agentId}>
                  {agent.domain}
                </option>
              ))}
            </select>
            
            {/* Date Range Selector */}
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent text-sm"
            >
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 3 months</option>
              <option value="12m">Last 12 months</option>
            </select>
            
            {/* Metric Type Selector */}
            <select
              value={metricType}
              onChange={(e) => setMetricType(e.target.value)}
              className="px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent text-sm"
            >
              <option value="conversations">Conversations</option>
              <option value="duration">Call Duration</option>
              <option value="contacts">Contacts</option>
              <option value="performance">Performance</option>
            </select>
            
            {/* Refresh Button */}
            <button
              onClick={refreshStats}
              disabled={isLoading}
              className="flex items-center px-3 py-2 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Agent-Specific Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center">
            <div className="p-3 rounded-lg bg-blue-100 dark:bg-blue-900/30">
              <BarChart3 className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Total Calls</p>
              <p className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                {totalCalls || 0}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center">
            <div className="p-3 rounded-lg bg-green-100 dark:bg-green-900/30">
              <TrendingUp className="w-6 h-6 text-green-600 dark:text-green-400" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Avg Duration</p>
              <p className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                {avgDuration ? `${Math.round(avgDuration)}s` : '0s'}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center">
            <div className="p-3 rounded-lg bg-purple-100 dark:bg-purple-900/30">
              <Calendar className="w-6 h-6 text-purple-600 dark:text-purple-400" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400">This Month</p>
              <p className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                {/* TODO: Add monthly stats */}
                --
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center">
            <div className="p-3 rounded-lg bg-orange-100 dark:bg-orange-900/30">
              <Download className="w-6 h-6 text-orange-600 dark:text-orange-400" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Success Rate</p>
              <p className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                {/* TODO: Add success rate calculation */}
                --
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Detailed Charts/Analytics */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <h4 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">
          {metricType.charAt(0).toUpperCase() + metricType.slice(1)} Analytics
        </h4>
        
        {/* Placeholder for charts */}
        <div className="h-64 bg-gray-50 dark:bg-gray-700 rounded-lg flex items-center justify-center">
          <div className="text-center">
            <BarChart3 className="w-12 h-12 text-gray-400 mx-auto mb-2" />
            <p className="text-gray-500 dark:text-gray-400">Chart visualization coming soon</p>
            <p className="text-sm text-gray-400 dark:text-gray-500">
              Showing {metricType} for {selectedAgent.domain} over {dateRange}
            </p>
          </div>
        </div>
      </div>

      {/* Recent Activity for Selected Agent */}
      {recentCalls && recentCalls.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <h4 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">
            Recent Activity
          </h4>
          <div className="space-y-3">
            {recentCalls.slice(0, 5).map((call, index) => (
              <div key={index} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                <div className="flex items-center">
                  <div className="w-2 h-2 bg-green-500 rounded-full mr-3"></div>
                  <div>
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                      Call completed
                    </p>
                    <p className="text-xs text-gray-600 dark:text-gray-400">
                      Duration: {call.duration}s
                    </p>
                  </div>
                </div>
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  {/* TODO: Format timestamp */}
                  Recently
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
