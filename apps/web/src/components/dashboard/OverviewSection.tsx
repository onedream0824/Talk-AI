import React from 'react';
import { 
  Bot, 
  MessageCircle, 
  Globe, 
  Clock, 
  ChevronRight,
  RefreshCw
} from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardContext';
import { useOverviewStats } from '../../hooks/useDashboardHooks';

export default function OverviewSection() {
  const { settings } = useDashboard();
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

  if (!settings) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600 mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-400">Loading agent settings...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center">
            <div className="p-3 rounded-lg bg-purple-100 dark:bg-purple-900/30">
              <Bot className="w-6 h-6 text-purple-600 dark:text-purple-400" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Status</p>
              <p className="text-lg font-semibold text-green-600 dark:text-green-400">
                {settings.assistantId ? 'Active' : 'Inactive'}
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
              <p className="text-lg font-semibold text-gray-900 dark:text-gray-100">{settings.domain || 'Not Set'}</p>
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
              onClick={() => window.open(settings.domain ? `https://${settings.domain}` : '#', '_blank')}
              className="w-full flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 rounded-lg transition-colors"
              disabled={!settings.domain}
            >
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                {settings.domain ? 'Visit Your Website' : 'No Domain Set'}
              </span>
              <ChevronRight className="w-4 h-4 text-gray-400" />
            </button>
            <button 
              onClick={() => {
                const element = document.createElement('a');
                element.href = `data:text/plain;charset=utf-8,${encodeURIComponent(settings.assistantId || 'No Assistant ID')}`;
                element.download = 'assistant-id.txt';
                element.click();
              }}
              className="w-full flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 rounded-lg transition-colors"
              disabled={!settings.assistantId}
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