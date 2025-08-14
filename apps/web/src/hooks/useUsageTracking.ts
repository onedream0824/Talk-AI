import { useState, useEffect } from 'react';
import { useAuth } from '../components/AuthProvider';

interface UsageData {
  totalMinutes: number;
  minuteLimit: number;
  usagePercentage: number;
  subscriptionPlan: 'starter' | 'growth' | 'pro';
  // Credit system fields
  actualMinutes?: number;
  usageCredit?: number;
  netMinutes?: number;
  agentUsage?: Array<{
    agentId: string;
    agentName: string;
    minutesUsed: number;
  }>;
}

export function useUsageTracking() {
  const { session } = useAuth();
  const [usageData, setUsageData] = useState<UsageData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchUsageData = async () => {
    if (!session?.access_token) {
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      const isDevelopment = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      const apiUrl = isDevelopment 
        ? '/api/usage'
        : `${import.meta.env.VITE_API_BASE_URL || 'https://api.talkai.au'}/api/usage`;

      const response = await fetch(apiUrl, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch usage data: ${response.status}`);
      }

      const data = await response.json();
      setUsageData(data);
    } catch (err) {
      console.error('Failed to fetch usage data:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch usage data');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchUsageData();
  }, [session?.access_token]);

  return {
    usageData,
    isLoading,
    error,
    refetch: fetchUsageData
  };
}

export function getUsageColor(percentage: number): string {
  if (percentage >= 90) return 'bg-red-500';
  if (percentage >= 75) return 'bg-orange-500';
  if (percentage >= 50) return 'bg-yellow-500';
  return 'bg-green-500';
}

export function getUsageStatus(percentage: number): { text: string; color: string } {
  if (percentage >= 100) return { text: 'Over Limit', color: 'text-red-600' };
  if (percentage >= 90) return { text: 'Critical', color: 'text-red-600' };
  if (percentage >= 75) return { text: 'High Usage', color: 'text-orange-600' };
  if (percentage >= 50) return { text: 'Moderate', color: 'text-yellow-600' };
  return { text: 'Good', color: 'text-green-600' };
}

export function formatMinutes(minutes: number): string {
  if (minutes < 60) {
    return `${Math.round(minutes)}m`;
  }
  
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = Math.round(minutes % 60);
  
  if (remainingMinutes === 0) {
    return `${hours}h`;
  }
  
  return `${hours}h ${remainingMinutes}m`;
}
