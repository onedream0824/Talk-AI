import React from 'react';
import { 
  Bot, 
  MessageCircle, 
  Users, 
  Clock, 
  TrendingUp,
  RefreshCw,
  Activity,
  Building,
  Contact
} from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardContext';
import { useOrganizationStats } from '../../hooks/useOrganizationStats';
import UsageBar from '../UsageBar';

export default function OverviewSection() {
  const { agents, currentOrganization } = useDashboard();
  const { stats, isLoading, error, refreshStats } = useOrganizationStats();

  // Format duration for display
  const formatDuration = (seconds: number) => {
    if (seconds < 60) return `${seconds}s`;
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  };

  // Format time ago
  const formatTimeAgo = (dateString: string) => {
    const now = new Date();
    const date = new Date(dateString);
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${diffDays}d ago`;
  };

  // Get activity icon and color for conversation type
  const getActivityDisplay = (conversation: any) => {
    switch (conversation.type) {
      case 'webCall':
        return { icon: 'bg-blue-500', text: 'Web call completed', agentDomain: conversation.agentDomain };
      case 'inboundPhoneCall':
        return { icon: 'bg-green-500', text: 'Inbound call received', agentDomain: conversation.agentDomain };
      case 'outboundPhoneCall':
        return { icon: 'bg-purple-500', text: 'Outbound call made', agentDomain: conversation.agentDomain };
      default:
        return { icon: 'bg-gray-500', text: 'Call completed', agentDomain: conversation.agentDomain };
    }
  };

  // Format growth percentage
  const formatGrowth = (growth: number) => {
    const isPositive = growth > 0;
    const isNegative = growth < 0;
    const color = isPositive ? 'text-green-600' : isNegative ? 'text-red-600' : 'text-gray-600';
    const icon = isPositive ? '↗' : isNegative ? '↘' : '→';
    return { color, icon, text: `${icon} ${Math.abs(growth)}%` };
  };

  // Show loading state
  if (isLoading) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-12 text-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600 mx-auto mb-4"></div>
        <p className="text-gray-600 dark:text-gray-400">Loading organization overview...</p>
      </div>
    );
  }

  // Show error state
  if (error) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-12 text-center">
        <Activity className="w-12 h-12 text-red-400 mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
          Unable to Load Overview
        </h3>
        <p className="text-gray-600 dark:text-gray-400 mb-4">{error}</p>
        <button
          onClick={refreshStats}
          className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Organization Context Header */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Organization Overview</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              High-level performance metrics across all agents
            </p>
          </div>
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

      {/* Usage Bar */}
      <UsageBar showDetails={true} />

      {/* Organization-wide Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center">
            <div className="p-3 rounded-lg bg-blue-100 dark:bg-blue-900/30">
              <MessageCircle className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Total Conversations</p>
              <p className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                {stats ? stats.totalConversations.toLocaleString() : '...'}
              </p>
              {stats && stats.conversationGrowth !== undefined && (
                <p className={`text-xs mt-1 ${formatGrowth(stats.conversationGrowth).color}`}>
                  {formatGrowth(stats.conversationGrowth).text} vs last month
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center">
            <div className="p-3 rounded-lg bg-green-100 dark:bg-green-900/30">
              <Contact className="w-6 h-6 text-green-600 dark:text-green-400" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Total Contacts</p>
              <p className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                {stats ? stats.totalContacts.toLocaleString() : '...'}
              </p>
              {stats && stats.contactGrowth !== undefined && (
                <p className={`text-xs mt-1 ${formatGrowth(stats.contactGrowth).color}`}>
                  {formatGrowth(stats.contactGrowth).text} vs last month
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center">
            <div className="p-3 rounded-lg bg-orange-100 dark:bg-orange-900/30">
              <Clock className="w-6 h-6 text-orange-600 dark:text-orange-400" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Avg Duration</p>
              <p className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                {stats ? formatDuration(stats.avgDurationAcrossAllAgents) : '...'}
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Across all agents
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center">
            <div className="p-3 rounded-lg bg-purple-100 dark:bg-purple-900/30">
              <Bot className="w-6 h-6 text-purple-600 dark:text-purple-400" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Active Agents</p>
              <p className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                {stats ? `${stats.activeAgents}/${stats.totalAgents}` : '...'}
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Agents currently operational
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Activity - Organization Wide */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Recent Activity</h3>
          <div className="space-y-4">
            {stats?.recentConversations && stats.recentConversations.length > 0 ? (
              stats.recentConversations.slice(0, 5).map((conversation, index) => {
                const activity = getActivityDisplay(conversation);
                return (
                  <div key={conversation.id || index} className="flex items-center space-x-3">
                    <div className={`w-2 h-2 ${activity.icon} rounded-full`}></div>
                    <span className="text-sm text-gray-600 dark:text-gray-400 flex-1">
                      {activity.text} • {formatDuration(conversation.duration || 0)}
                      <br />
                      <span className="text-xs text-gray-500">on {activity.agentDomain}</span>
                    </span>
                    <span className="text-xs text-gray-500 dark:text-gray-500">
                      {formatTimeAgo(conversation.timestamp)}
                    </span>
                  </div>
                );
              })
            ) : (
              <div className="text-center py-4">
                <p className="text-sm text-gray-500 dark:text-gray-400">No recent activity</p>
                <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                  Conversations from all agents will appear here
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Agent Summary */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Agent Summary</h3>
          <div className="space-y-3">
            {agents && agents.length > 0 ? (
              agents.slice(0, 5).map((agent) => (
                <div key={agent.agentId} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                  <div className="flex items-center space-x-3">
                    <div className={`w-2 h-2 rounded-full ${
                      agent.status === 'active' ? 'bg-green-500' : 
                      agent.status === 'error' ? 'bg-red-500' : 'bg-gray-500'
                    }`}></div>
                    <div>
                      <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                        {agent.domain}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 capitalize">
                        {agent.status}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    {stats?.agentConversationCounts?.[agent.domain] || 0} conversations
                  </span>
                </div>
              ))
            ) : (
              <div className="text-center py-4">
                <p className="text-sm text-gray-500 dark:text-gray-400">No agents configured</p>
                <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                  Create your first agent to get started
                </p>
              </div>
            )}
            
            {agents && agents.length > 5 && (
              <div className="text-center pt-2">
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  +{agents.length - 5} more agents
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
} 