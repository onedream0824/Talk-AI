import { AlertTriangle, Check, Clock, TrendingUp } from 'lucide-react';
import { useUsageTracking, getUsageColor, getUsageStatus, formatMinutes } from '../hooks/useUsageTracking';

interface UsageBarProps {
  showDetails?: boolean;
  compact?: boolean;
}

export default function UsageBar({ showDetails = false, compact = false }: UsageBarProps) {
  const { usageData, isLoading, error } = useUsageTracking();

  if (isLoading) {
    return (
      <div className={`${compact ? 'p-3' : 'p-4'} bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700`}>
        <div className="flex items-center space-x-3">
          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-purple-600"></div>
          <span className="text-sm text-gray-600 dark:text-gray-400">Loading usage...</span>
        </div>
      </div>
    );
  }

  if (error || !usageData) {
    return (
      <div className={`${compact ? 'p-3' : 'p-4'} bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700`}>
        <div className="flex items-center space-x-2 text-gray-500 dark:text-gray-400">
          <AlertTriangle className="w-4 h-4" />
          <span className="text-sm">Usage data unavailable</span>
        </div>
      </div>
    );
  }

  const { totalMinutes, minuteLimit, usagePercentage, subscriptionPlan } = usageData;
  const status = getUsageStatus(usagePercentage);
  const progressColor = getUsageColor(usagePercentage);

  return (
    <div className={`${compact ? 'p-3' : 'p-4'} bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700`}>
      <div className="space-y-2">
        {/* Header with percentage inline */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
              Voice Minutes
            </span>
            <span className={`text-xs px-2 py-1 rounded ${status.color} bg-opacity-10`}>
              {status.text}
            </span>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {subscriptionPlan}
            </span>
          </div>
          <span className={`text-sm font-medium ${status.color}`}>
            {Math.round(usagePercentage)}%
          </span>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-1.5">
          <div 
            className={`h-1.5 rounded-full transition-all duration-300 ${progressColor}`}
            style={{ width: `${Math.min(usagePercentage, 100)}%` }}
          />
        </div>

        {/* Inline stats */}
        <div className="flex items-center justify-between text-xs text-gray-600 dark:text-gray-400">
          <div className="flex items-center space-x-4">
            <span><span className="font-medium text-gray-900 dark:text-gray-100">{formatMinutes(totalMinutes)}</span> Used</span>
            <span><span className="font-medium text-gray-900 dark:text-gray-100">{formatMinutes(minuteLimit - totalMinutes)}</span> Remaining</span>
            <span><span className="font-medium text-gray-900 dark:text-gray-100">{usageData.agentUsage?.length || 0}</span> Agents</span>
          </div>
        </div>

        {/* Warning for high usage */}
        {usagePercentage >= 90 && (
          <div className="text-xs text-red-600 dark:text-red-400 font-medium">
            Critical: Agents will be disabled at 100%
          </div>
        )}
      </div>
    </div>
  );
}
