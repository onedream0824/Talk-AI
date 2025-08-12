import React from 'react';
import { 
  Bot, 
  MessageCircle, 
  Globe, 
  Clock, 
  ChevronRight,
  RefreshCw,
  Activity
} from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardContext';
import { useOverviewStats } from '../../hooks/useDashboardHooks';
import UsageBar from '../UsageBar';

export default function OverviewSection() {
  const { selectedAgent, agents } = useDashboard();
  const { totalCalls, avgDuration, recentCalls, isLoading, refreshStats } = useOverviewStats();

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
        return { icon: 'bg-blue-500', text: 'Web call completed' };
      case 'inboundPhoneCall':
        return { icon: 'bg-green-500', text: 'Inbound call received' };
      case 'outboundPhoneCall':
        return { icon: 'bg-purple-500', text: 'Outbound call made' };
      default:
        return { icon: 'bg-gray-500', text: 'Call completed' };
    }
  };

  // Show message if no agent is selected
  if (!selectedAgent) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-12 text-center">
        <Bot className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
          Select an Agent to View Overview
        </h3>
        <p className="text-gray-600 dark:text-gray-400">
          Use the agent selector in the header above to choose which agent's performance you want to view.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Agent Context Header */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Agent Overview</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              Performance metrics and recent activity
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
        
        <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
          <p className="text-sm text-blue-800 dark:text-blue-200">
            <strong>Viewing overview for:</strong> {selectedAgent.domain}
            <br />
            <span className="text-blue-600 dark:text-blue-300">
              Voice: {selectedAgent.voicePreference} • 
              Status: <span className="capitalize">{selectedAgent.status}</span> • 
              Plan: <span className="capitalize">{selectedAgent.plan}</span>
            </span>
          </p>
        </div>
      </div>

      {/* Usage Bar */}
      <UsageBar showDetails={true} />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center">
            <div className="p-3 rounded-lg bg-purple-100 dark:bg-purple-900/30">
              <Bot className="w-6 h-6 text-purple-600 dark:text-purple-400" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Status</p>
              <p className="text-lg font-semibold text-green-600 dark:text-green-400 capitalize">
                {selectedAgent.status || 'Unknown'}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center">
            <div className="p-3 rounded-lg bg-blue-100 dark:bg-blue-900/30">
              <MessageCircle className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Conversations</p>
              <p className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                {isLoading ? (
                  <span className="animate-pulse">...</span>
                ) : (
                  totalCalls.toLocaleString()
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center">
            <div className="p-3 rounded-lg bg-green-100 dark:bg-green-900/30">
              <Globe className="w-6 h-6 text-green-600 dark:text-green-400" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Domain</p>
              <p className="text-lg font-semibold text-gray-900 dark:text-gray-100">{selectedAgent.domain || 'Not Set'}</p>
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
                {isLoading ? (
                  <span className="animate-pulse">...</span>
                ) : (
                  avgDuration > 0 ? formatDuration(avgDuration) : 'No data'
                )}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Recent Activity</h3>
          <div className="space-y-4">
            {isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map(i => (
                  <div key={i} className="flex items-center space-x-3">
                    <div className="w-2 h-2 bg-gray-300 rounded-full animate-pulse"></div>
                    <div className="h-4 bg-gray-300 rounded animate-pulse flex-1"></div>
                    <div className="h-3 bg-gray-300 rounded animate-pulse w-16"></div>
                  </div>
                ))}
              </div>
            ) : recentCalls.length > 0 ? (
              recentCalls.slice(0, 3).map((conversation, index) => {
                const activity = getActivityDisplay(conversation);
                return (
                  <div key={conversation.id || index} className="flex items-center space-x-3">
                    <div className={`w-2 h-2 ${activity.icon} rounded-full`}></div>
                    <span className="text-sm text-gray-600 dark:text-gray-400 flex-1">
                      {activity.text} • {formatDuration(conversation.duration || 0)}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-gray-500">
                      {formatTimeAgo(conversation.startedAt || conversation.createdAt)}
                    </span>
                  </div>
                );
              })
            ) : (
              <div className="text-center py-4">
                <p className="text-sm text-gray-500 dark:text-gray-400">No recent activity</p>
                <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                  Conversations will appear here once your assistant starts receiving calls
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Quick Actions</h3>
          <div className="space-y-3">
            <button 
              onClick={() => window.open(selectedAgent.domain ? `https://${selectedAgent.domain}` : '#', '_blank')}
              className="w-full flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 rounded-lg transition-colors"
              disabled={!selectedAgent.domain}
            >
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                {selectedAgent.domain ? 'Visit Your Website' : 'No Domain Set'}
              </span>
              <ChevronRight className="w-4 h-4 text-gray-400" />
            </button>
            <button 
              onClick={() => {
                const element = document.createElement('a');
                element.href = `data:text/plain;charset=utf-8,${encodeURIComponent(selectedAgent.assistantId || 'No Assistant ID')}`;
                element.download = 'assistant-id.txt';
                element.click();
              }}
              className="w-full flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 rounded-lg transition-colors"
              disabled={!selectedAgent.assistantId}
            >
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Download Assistant ID</span>
              <ChevronRight className="w-4 h-4 text-gray-400" />
            </button>
            <button 
              onClick={() => refreshStats()}
              className="w-full flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 rounded-lg transition-colors"
            >
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Refresh Statistics</span>
              <RefreshCw className="w-4 h-4 text-gray-400" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
} 