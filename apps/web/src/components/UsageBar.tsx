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
      <div className="space-y-3">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Clock className="w-4 h-4 text-purple-600" />
            <span className={`${compact ? 'text-sm' : 'text-base'} font-medium text-gray-900 dark:text-gray-100`}>
              Voice Minutes
            </span>
          </div>
          <div className="flex items-center space-x-2">
            <span className={`text-xs px-2 py-1 rounded-full ${status.color} bg-opacity-10`}>
              {status.text}
            </span>
            <span className="text-xs text-gray-500 dark:text-gray-400 capitalize">
              {subscriptionPlan}
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <span className={`${compact ? 'text-xs' : 'text-sm'} text-gray-600 dark:text-gray-400`}>
              {formatMinutes(totalMinutes)} of {formatMinutes(minuteLimit)}
            </span>
            <span className={`${compact ? 'text-xs' : 'text-sm'} font-medium ${status.color}`}>
              {Math.round(usagePercentage)}%
            </span>
          </div>
          
          <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
            <div 
              className={`h-2 rounded-full transition-all duration-300 ${progressColor}`}
              style={{ width: `${Math.min(usagePercentage, 100)}%` }}
            />
          </div>
        </div>

        {/* Details */}
        {showDetails && (
          <div className="grid grid-cols-3 gap-3 pt-2 border-t border-gray-200 dark:border-gray-700">
            <div className="text-center">
              <div className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                {formatMinutes(totalMinutes)}
              </div>
              <div className="text-xs text-gray-500 dark:text-gray-400">Used</div>
            </div>
            <div className="text-center">
              <div className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                {formatMinutes(minuteLimit - totalMinutes)}
              </div>
              <div className="text-xs text-gray-500 dark:text-gray-400">Remaining</div>
            </div>
            <div className="text-center">
              <div className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                {usageData.agentUsage?.length || 0}
              </div>
              <div className="text-xs text-gray-500 dark:text-gray-400">Agents</div>
            </div>
          </div>
        )}

        {/* Warning for high usage */}
        {usagePercentage >= 75 && (
          <div className={`p-2 rounded-lg ${
            usagePercentage >= 90 
              ? 'bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800' 
              : 'bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800'
          }`}>
            <div className="flex items-center space-x-2">
              <AlertTriangle className={`w-4 h-4 ${
                usagePercentage >= 90 ? 'text-red-600' : 'text-orange-600'
              }`} />
              <span className={`text-xs ${
                usagePercentage >= 90 
                  ? 'text-red-800 dark:text-red-200' 
                  : 'text-orange-800 dark:text-orange-200'
              }`}>
                {usagePercentage >= 90 
                  ? 'Critical: Agents will be disabled at 100%' 
                  : 'Approaching limit - consider upgrading'
                }
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
