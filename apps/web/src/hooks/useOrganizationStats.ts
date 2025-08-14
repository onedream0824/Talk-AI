import { useState, useEffect } from 'react';
import { useAuth } from '../components/AuthProvider';
import { useDashboard } from '../contexts/DashboardContext';

interface OrganizationStats {
  // Usage metrics (already aggregated)
  totalMinutes: number;
  minuteLimit: number;
  usagePercentage: number;
  subscriptionPlan: string;
  // Credit system fields
  actualMinutes?: number;
  usageCredit?: number;
  netMinutes?: number;
  
  // Aggregated conversation metrics
  totalConversations: number;
  totalContacts: number;
  avgDurationAcrossAllAgents: number;
  
  // Growth trends (compared to previous period)
  conversationGrowth: number; // percentage
  contactGrowth: number; // percentage
  minutesGrowth: number; // percentage
  
  // Agent summary
  totalAgents: number;
  activeAgents: number;
  
  // Recent activity (org-wide)
  recentConversations: Array<{
    id: string;
    agentDomain: string;
    duration: number;
    timestamp: string;
    type: 'webCall' | 'inboundPhoneCall' | 'outboundPhoneCall';
  }>;
  
  // Agent-specific conversation counts (for agent summary)
  agentConversationCounts?: { [agentDomain: string]: number };
}

export function useOrganizationStats() {
  const { session } = useAuth();
  const { currentOrganization, agents } = useDashboard();
  const [stats, setStats] = useState<OrganizationStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchOrganizationStats = async () => {
    if (!session?.access_token || !currentOrganization) return;

    setIsLoading(true);
    setError(null);

    try {
      console.log('🔍 Fetching organization stats...', {
        hasSession: !!session,
        hasAccessToken: !!session?.access_token,
        currentOrganization: currentOrganization?.name
      });

      // Fetch aggregated organization-wide stats
      const response = await fetch('/api/organization/stats', {
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
      });

      console.log('📡 API Response:', {
        status: response.status,
        statusText: response.statusText,
        ok: response.ok
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ API Error Response:', errorText);
        
        // Graceful degradation - if endpoint doesn't exist yet, show placeholder data
        if (response.status === 404) {
          setStats({
            totalMinutes: 0,
            minuteLimit: 0,
            usagePercentage: 0,
            subscriptionPlan: currentOrganization.subscription_tier,
            totalConversations: 0,
            totalContacts: 0,
            avgDurationAcrossAllAgents: 0,
            conversationGrowth: 0,
            contactGrowth: 0,
            minutesGrowth: 0,
            totalAgents: agents?.length || 0,
            activeAgents: agents?.filter(a => a.status === 'active').length || 0,
            recentConversations: [],
            agentConversationCounts: {}
          });
          return;
        }
        throw new Error(`Failed to fetch organization stats: ${response.status}`);
      }

      const data = await response.json();
      console.log('✅ Organization stats received:', data);
      setStats(data);
    } catch (err) {
      console.error('Error fetching organization stats:', err);
      setError(err instanceof Error ? err.message : 'Failed to load organization stats');
      
      // Fallback to basic local data if available
      if (agents) {
        setStats({
          totalMinutes: 0,
          minuteLimit: 0,
          usagePercentage: 0,
          subscriptionPlan: currentOrganization.subscription_tier,
          totalConversations: 0,
          totalContacts: 0,
          avgDurationAcrossAllAgents: 0,
          conversationGrowth: 0,
          contactGrowth: 0,
          minutesGrowth: 0,
          totalAgents: agents.length,
          activeAgents: agents.filter(a => a.status === 'active').length,
          recentConversations: [],
          agentConversationCounts: {}
        });
        setError(null); // Clear error since we have fallback data
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchOrganizationStats();
  }, [session, currentOrganization]);

  return {
    stats,
    isLoading,
    error,
    refreshStats: fetchOrganizationStats,
  };
}
