import React, { useState, useEffect } from 'react';
import { useAuth } from './AuthProvider';
import { supabase } from '../lib/supabase';
import { 
  Home, 
  Settings, 
  User, 
  Bot, 
  FileText, 
  LogOut, 
  Menu,
  X,
  ChevronRight,
  Globe,
  Palette,
  MessageCircle,
  Volume2,
  Code,
  BarChart3,
  RefreshCw,
  Shield,
  Clock,
  Phone,
  Star,
  TrendingUp,
  TrendingDown,
  Minus,
  Play
} from 'lucide-react';

interface AgentSettings {
  agentId: string;
  assistantId?: string;
  domain: string;
  voicePreference: string;
  firstMessage: string;
  voiceTone?: 'professional' | 'friendly' | 'casual';
  customization: {
    color: string;
    position: string;
    theme: string;
  };
  plan: string;
}

type DashboardSection = 'overview' | 'profile' | 'agent' | 'content' | 'conversations' | 'settings';

interface SidebarItem {
  id: DashboardSection;
  label: string;
  icon: React.ComponentType<any>;
  description: string;
}

const sidebarItems: SidebarItem[] = [
  { id: 'overview', label: 'Overview', icon: Home, description: 'Dashboard overview and analytics' },
  { id: 'profile', label: 'Profile', icon: User, description: 'Manage your account profile' },
  { id: 'agent', label: 'Voice Agent', icon: Bot, description: 'Configure your AI assistant' },
  { id: 'content', label: 'Content', icon: FileText, description: 'Manage scraped content and knowledge base' },
  { id: 'conversations', label: 'Conversations', icon: MessageCircle, description: 'View conversation history and analytics' },
  { id: 'settings', label: 'Settings', icon: Settings, description: 'Application and security settings' }
];

export default function Dashboard() {
  const { user, signOut } = useAuth();
  const [settings, setSettings] = useState<AgentSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [activeSection, setActiveSection] = useState<DashboardSection>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    loadAgentSettings();
  }, [user]);

  // Listen for agent sync completion to refresh data
  useEffect(() => {
    const handleAgentSyncComplete = (event: CustomEvent) => {
      console.log('Dashboard: Agent sync complete, refreshing data...', event.detail);
      
      if (event.detail?.error) {
        console.log('Dashboard: Agent sync had errors:', event.detail.message);
        setSaveMessage(`⚠️ Agent setup had issues: ${event.detail.message || 'Unknown error'}. You can try creating a new agent or contact support.`);
        setTimeout(() => setSaveMessage(''), 8000);
      }
      
      // Always reload agent settings to check current state
      loadAgentSettings();
    };

    window.addEventListener('agentSyncComplete', handleAgentSyncComplete as EventListener);
    return () => window.removeEventListener('agentSyncComplete', handleAgentSyncComplete as EventListener);
  }, []);

  const loadAgentSettings = async () => {
    if (!user) return;

    try {
      // Debug logging
      console.log('Dashboard: Loading agents for user ID:', user.id);
      console.log('Dashboard: User email:', user.email);
      
      // First, let's check ALL agents in the database to see what user_ids exist
      const { data: allAgents } = await supabase
        .from('voice_agents')
        .select('agent_id, user_id, domain, status, customer_email, vapi_assistant_id, created_at')
        .order('updated_at', { ascending: false });
      
      if (allAgents && allAgents.length > 0) {
        console.log('Dashboard: All agents in database:', allAgents);
        console.log('Dashboard: Looking for agents matching user_id:', user.id);
      }

      // Load all agents for the user, ordered by most recent
      const { data, error } = await supabase
        .from('voice_agents')
        .select('*')
        .eq('user_id', user.id)
        .eq('status', 'active')
        .order('updated_at', { ascending: false });

      if (error && error.code !== 'PGRST116') {
        console.error('Error loading agent settings:', error);
        return;
      }

      if (data && data.length > 0) {
        console.log('Dashboard: Found agents:', data.length);
        console.log('Dashboard: Agent data:', data);
        
        // WARNING: User has multiple agents - this shouldn't happen!
        if (data.length > 1) {
          console.warn('🚨 MULTIPLE AGENTS FOUND FOR USER:', data.length);
          console.warn('🚨 This indicates a bug in agent creation process');
          data.forEach((agent: any, index: number) => {
            console.warn(`🚨 Agent ${index + 1}:`, {
              domain: agent.domain,
              assistantId: agent.vapi_assistant_id,
              createdAt: agent.created_at,
              agentId: agent.agent_id
            });
          });
          
          // IMPORTANT: If user has multiple agents, they've definitely completed onboarding
          // Clear the onboarding data to prevent confusion and use the most recent agent
          console.log('Dashboard: Multiple agents detected, clearing onboarding data to prevent confusion');
          try {
            const { useOnboardingStore } = await import('../store/onboardingStore');
            const { clearAfterDashboardNavigation } = useOnboardingStore.getState();
            clearAfterDashboardNavigation();
            console.log('Dashboard: Onboarding data cleared due to multiple agents');
          } catch (clearError) {
            console.warn('Dashboard: Failed to clear onboarding data:', clearError);
          }
        }
        
        // Smart agent selection: prioritize agent matching current onboarding domain
        let primaryAgent = data[0]; // Default to most recent
        
        // Check if we have onboarding data with a domain
        try {
          const { useOnboardingStore } = await import('../store/onboardingStore');
          const onboardingData = useOnboardingStore.getState().getUserData();
          
          if (onboardingData.domain && data.length > 1) {
            // Look for agent matching the onboarding domain
            const matchingAgent = data.find((agent: any) => agent.domain === onboardingData.domain);
            if (matchingAgent) {
              primaryAgent = matchingAgent;
              console.log('Dashboard: Selected agent matching onboarding domain:', primaryAgent.domain, 'Assistant ID:', primaryAgent.vapi_assistant_id);
            } else {
              console.log('Dashboard: No agent found matching onboarding domain:', onboardingData.domain, 'using most recent');
              console.log('Dashboard: Selected most recent agent:', primaryAgent.domain, 'Assistant ID:', primaryAgent.vapi_assistant_id);
            }
          } else {
            console.log('Dashboard: No onboarding domain found, selected most recent agent:', primaryAgent.domain, 'Assistant ID:', primaryAgent.vapi_assistant_id);
          }
        } catch (importError) {
          console.warn('Dashboard: Could not import onboarding store, using most recent agent:', primaryAgent.domain);
        }
        
        setSettings({
          agentId: primaryAgent.agent_id, // Use the correct agent_id field
          assistantId: primaryAgent.vapi_assistant_id, // Use the correct vapi_assistant_id field
          domain: primaryAgent.domain || '',
          voicePreference: primaryAgent.voice_preference || 'sarah',
          firstMessage: primaryAgent.first_message || 'Hi! How can I help you today?',
          voiceTone: primaryAgent.voice_tone || 'professional',
          customization: {
            color: primaryAgent.customization?.color || '#cf57ff',
            position: primaryAgent.customization?.position || 'bottom-right',
            theme: primaryAgent.customization?.theme || 'light'
          },
          plan: primaryAgent.plan || 'starter'
        });
        
        console.log('Dashboard: Loaded agent settings for:', primaryAgent.domain);
        
        // NOW it's safe to clear onboarding data - we successfully loaded an agent
        console.log('Dashboard: Successfully loaded agent, clearing onboarding data...');
        try {
          const { useOnboardingStore } = await import('../store/onboardingStore');
          const { clearAfterDashboardNavigation } = useOnboardingStore.getState();
          clearAfterDashboardNavigation();
          console.log('Dashboard: Onboarding data cleared successfully');
        } catch (clearError) {
          console.warn('Dashboard: Failed to clear onboarding data:', clearError);
        }
        
      } else {
        console.log('Dashboard: No active agents found for user');
        // Don't clear onboarding data if no agents found - user might need it for recovery
      }
    } catch (error) {
      console.error('Error loading agent settings:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const saveSettings = async () => {
    if (!user || !settings) return;

    setIsSaving(true);
    try {
      // Get the session token
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session?.access_token) {
        throw new Error('No authentication token available');
      }

      // Call the new PATCH API endpoint
      const response = await fetch('/api/update-voice-agent', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          agentId: settings.agentId,
          assistantId: settings.assistantId,
          firstMessage: settings.firstMessage,
          voiceTone: settings.voiceTone,
          voicePreference: settings.voicePreference,
          domain: settings.domain
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update voice agent');
      }

      const result = await response.json();
      console.log('Voice agent updated successfully:', result);

      // Also update the local database for UI-only fields
      const { error: dbError } = await supabase
        .from('voice_agents')
        .update({
          customization: settings.customization,
          updated_at: new Date().toISOString()
        })
        .eq('user_id', user.id)
        .eq('agent_id', settings.agentId);

      if (dbError) {
        console.warn('Failed to update customization settings:', dbError);
      }

      setSaveMessage('✅ Settings saved successfully!');
      setTimeout(() => setSaveMessage(''), 3000);
    } catch (error) {
      console.error('Error saving settings:', error);
      setSaveMessage(`❌ Failed to save settings: ${error instanceof Error ? error.message : 'Unknown error'}`);
      setTimeout(() => setSaveMessage(''), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  const updateSetting = (key: keyof AgentSettings | string, value: any) => {
    if (!settings) return;

    setSettings(prev => {
      if (!prev) return null;
      
      if (key.includes('.')) {
        const [parentKey, childKey] = key.split('.');
        return {
          ...prev,
          [parentKey]: {
            ...((prev as any)[parentKey]),
            [childKey]: value
          }
        };
      }
      
      return { ...prev, [key]: value };
    });
  };

  const getWidgetCode = () => {
    if (!settings) return '';
    
    // Generate the VAPI Web Widget code using the assistant ID
    const companyName = settings.domain ? 
      settings.domain.replace(/^www\./, '').replace(/\.(com|org|net|io|co|ai)$/, '') : 
      'AI Assistant';
    
    return `<vapi-widget 
  mode="voice" 
  theme="${settings.customization.theme}" 
  base-color="#ffffff" 
  accent-color="${settings.customization.color}" 
  button-base-color="${settings.customization.color}" 
  button-accent-color="#ffffff" 
  radius="large" 
  size="compact" 
  position="${settings.customization.position}" 
  main-label="Talk with ${companyName}" 
  start-button-text="Start" 
  end-button-text="End Call" 
  require-consent="true" 
  local-storage-key="talkai_widget_consent" 
  show-transcript="true" 
  public-key="17d89902-07c5-4a12-bb43-3ab0e95c525f" 
  assistant-id="${settings.assistantId}">
</vapi-widget>
<script src="https://unpkg.com/@vapi-ai/client-sdk-react/dist/embed/widget.umd.js" async type="text/javascript"></script>`;
  };

  const copyWidgetCode = async () => {
    try {
      await navigator.clipboard.writeText(getWidgetCode());
      setSaveMessage('📋 Widget code copied to clipboard!');
      setTimeout(() => setSaveMessage(''), 3000);
    } catch (error) {
      console.error('Failed to copy:', error);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600 mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-300">Loading your dashboard...</p>
        </div>
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-200 mb-4">No Voice Assistant Found</h2>
          <p className="text-gray-600 dark:text-gray-400 mb-6">It looks like you haven't created a voice assistant yet.</p>
          <a href="/" className="bg-purple-600 text-white px-6 py-3 rounded-lg hover:bg-purple-700 transition-colors">
            Create Your Assistant
          </a>
        </div>
      </div>
    );
  }

  const renderSectionContent = () => {
    switch (activeSection) {
      case 'overview':
        return <OverviewSection settings={settings} />;
      case 'profile':
        return <ProfileSection user={user} />;
              case 'agent':
          return <AgentSection settings={settings} updateSetting={updateSetting} saveSettings={saveSettings} isSaving={isSaving} />;
      case 'content':
        return <ContentSection />;
      case 'conversations':
        return <ConversationsSection settings={settings} />;
      case 'settings':
        return <SettingsSection signOut={signOut} copyWidgetCode={copyWidgetCode} getWidgetCode={getWidgetCode} />;
      default:
        return <OverviewSection settings={settings} />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex">
      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 z-40 lg:hidden bg-black bg-opacity-50"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div className={`
        fixed inset-y-0 left-0 z-50 w-72 bg-white dark:bg-gray-800 shadow-lg transform transition-transform duration-300 ease-in-out lg:relative lg:translate-x-0
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        <div className="flex flex-col h-full">
          {/* Sidebar Header */}
          <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
            <h1 className="text-xl font-bold bg-gradient-to-r from-purple-600 to-indigo-600 bg-clip-text text-transparent">
              Talk AI Dashboard
            </h1>
            <button
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* User Info */}
          <div className="p-6 border-b border-gray-200 dark:border-gray-700">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-r from-purple-500 to-indigo-500 flex items-center justify-center text-white font-semibold">
                {user?.user_metadata?.full_name?.[0] || user?.email?.[0]?.toUpperCase() || 'U'}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                  {user?.user_metadata?.full_name || 'User'}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                  {user?.email}
                </p>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveSection(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`
                    w-full flex items-center px-4 py-3 text-left rounded-lg transition-all duration-200 group
                    ${isActive 
                      ? 'bg-gradient-to-r from-purple-500 to-indigo-500 text-white shadow-lg' 
                      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                    }
                  `}
                >
                  <Icon className={`w-5 h-5 mr-3 ${isActive ? 'text-white' : 'text-gray-500 dark:text-gray-400'}`} />
                  <div className="flex-1">
                    <div className="font-medium">{item.label}</div>
                    <div className={`text-xs ${isActive ? 'text-purple-100' : 'text-gray-500 dark:text-gray-400'}`}>
                      {item.description}
                    </div>
                  </div>
                  {isActive && <ChevronRight className="w-4 h-4 text-white" />}
                </button>
              );
            })}
          </nav>

          {/* Sidebar Footer */}
          <div className="p-4 border-t border-gray-200 dark:border-gray-700">
            <button
              onClick={signOut}
              className="w-full flex items-center px-4 py-3 text-gray-700 dark:text-gray-300 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-600 dark:hover:text-red-400 rounded-lg transition-colors"
            >
              <LogOut className="w-5 h-5 mr-3" />
              <span className="font-medium">Sign Out</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="bg-white dark:bg-gray-800 shadow-sm border-b border-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between px-6 py-4">
            <div className="flex items-center">
              <button
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 mr-4"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 capitalize">
                {activeSection === 'agent' ? 'Voice Agent' : activeSection}
              </h2>
            </div>
            
            {/* Save Message */}
            {saveMessage && (
              <div className="px-4 py-2 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg">
                <p className="text-green-800 dark:text-green-300 text-sm font-medium">{saveMessage}</p>
              </div>
            )}
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto">
          <div className="p-6">
            {renderSectionContent()}
          </div>
        </main>
      </div>
    </div>
  );
}

// Section Components
function OverviewSection({ settings }: { settings: AgentSettings }) {
  const [overviewStats, setOverviewStats] = useState({
    conversationCount: 0,
    totalDuration: 0,
    avgDuration: 0,
    recentConversations: [] as any[],
    loading: true
  });

  // Fetch overview statistics
  const fetchOverviewStats = async () => {
    try {
      if (!settings.assistantId) {
        setOverviewStats(prev => ({ ...prev, loading: false }));
        return;
      }

      const response = await fetch(`/api/vapi/calls?assistantId=${settings.assistantId}&limit=10`, {
        headers: {
          'Accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch stats: ${response.statusText}`);
      }

      const data = await response.json();
      const conversations = data.calls || [];

      // Calculate statistics
      const totalDuration = conversations.reduce((sum: number, call: any) => sum + (call.duration || 0), 0);
      const avgDuration = conversations.length > 0 ? Math.round(totalDuration / conversations.length) : 0;

      // Get recent conversations (last 3)
      const recentConversations = conversations.slice(0, 3).map((call: any) => ({
        id: call.id,
        type: call.type,
        duration: call.duration,
        status: call.status,
        startedAt: call.startedAt || call.createdAt,
        endedReason: call.endedReason
      }));

      setOverviewStats({
        conversationCount: conversations.length,
        totalDuration,
        avgDuration,
        recentConversations,
        loading: false
      });
    } catch (error) {
      console.error('Error fetching overview stats:', error);
      setOverviewStats(prev => ({ ...prev, loading: false }));
    }
  };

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

  useEffect(() => {
    fetchOverviewStats();
  }, [settings.assistantId]);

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
                {overviewStats.loading ? (
                  <span className="animate-pulse">...</span>
                ) : (
                  overviewStats.conversationCount.toLocaleString()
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
                {overviewStats.loading ? (
                  <span className="animate-pulse">...</span>
                ) : (
                  overviewStats.avgDuration > 0 ? formatDuration(overviewStats.avgDuration) : 'No data'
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
            {overviewStats.loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map(i => (
                  <div key={i} className="flex items-center space-x-3">
                    <div className="w-2 h-2 bg-gray-300 rounded-full animate-pulse"></div>
                    <div className="h-4 bg-gray-300 rounded animate-pulse flex-1"></div>
                    <div className="h-3 bg-gray-300 rounded animate-pulse w-16"></div>
                  </div>
                ))}
              </div>
            ) : overviewStats.recentConversations.length > 0 ? (
              overviewStats.recentConversations.map((conversation, index) => {
                const activity = getActivityDisplay(conversation);
                return (
                  <div key={conversation.id || index} className="flex items-center space-x-3">
                    <div className={`w-2 h-2 ${activity.icon} rounded-full`}></div>
                    <span className="text-sm text-gray-600 dark:text-gray-400 flex-1">
                      {activity.text} • {formatDuration(conversation.duration || 0)}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-gray-500">
                      {formatTimeAgo(conversation.startedAt)}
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
              onClick={() => fetchOverviewStats()}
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

function ProfileSection({ user }: { user: any }) {
  return (
    <div className="max-w-2xl space-y-6">
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-6">Profile Information</h3>
        
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Full Name
            </label>
            <input
              type="text"
              defaultValue={user?.user_metadata?.full_name || ''}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              placeholder="Enter your full name"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Email Address
            </label>
            <input
              type="email"
              value={user?.email || ''}
              disabled
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-600 text-gray-500 dark:text-gray-400"
            />
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Email cannot be changed</p>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Company (Optional)
            </label>
            <input
              type="text"
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              placeholder="Enter your company name"
            />
          </div>
        </div>
        
        <div className="flex justify-end mt-6">
          <button className="bg-purple-600 hover:bg-purple-700 text-white font-medium py-2 px-4 rounded-lg transition-colors">
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}

function AgentSection({ settings, updateSetting, saveSettings, isSaving }: {
  settings: AgentSettings;
  updateSetting: (key: string, value: any) => void;
  saveSettings: () => void;
  isSaving: boolean;
}) {
  return (
    <div className="space-y-6">
      {/* Basic Configuration */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Globe className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Basic Configuration</h3>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Domain
            </label>
            <input
              type="text"
              value={settings.domain}
              onChange={(e) => updateSetting('domain', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              placeholder="your-domain.com"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Voice
            </label>
            <select
              value={settings.voicePreference}
              onChange={(e) => updateSetting('voicePreference', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="sarah">Sarah (Female, Professional)</option>
              <option value="james">James (Male, Friendly)</option>
              <option value="emma">Emma (Female, Warm)</option>
            </select>
          </div>
        </div>
        
        <div className="mt-4">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            First Message
          </label>
          <textarea
            value={settings.firstMessage}
            onChange={(e) => updateSetting('firstMessage', e.target.value)}
            rows={3}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            placeholder="Hi! How can I help you today?"
          />
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            This is the first message your visitors will hear when they start a voice chat.
          </p>
        </div>
      </div>

      {/* Voice Settings */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Volume2 className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Voice Settings</h3>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Speech Rate
            </label>
            <select className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100">
              <option value="slow">Slow</option>
              <option value="normal" selected>Normal</option>
              <option value="fast">Fast</option>
            </select>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Voice Tone
            </label>
            <select 
              value={settings.voiceTone || 'professional'}
              onChange={(e) => updateSetting('voiceTone', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="professional">Professional</option>
              <option value="friendly">Friendly</option>
              <option value="casual">Casual</option>
            </select>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Language
            </label>
            <select className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100">
              <option value="en-US" selected>English (US)</option>
              <option value="en-GB">English (UK)</option>
              <option value="es-ES">Spanish</option>
              <option value="fr-FR">French</option>
            </select>
          </div>
        </div>
      </div>

      {/* Widget Customization */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Palette className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Widget Customization</h3>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Color Theme
            </label>
            <input
              type="color"
              value={settings.customization.color}
              onChange={(e) => updateSetting('customization.color', e.target.value)}
              className="w-full h-10 border border-gray-300 dark:border-gray-600 rounded-lg cursor-pointer"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Position
            </label>
            <select
              value={settings.customization.position}
              onChange={(e) => updateSetting('customization.position', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="bottom-right">Bottom Right</option>
              <option value="bottom-left">Bottom Left</option>
              <option value="top-right">Top Right</option>
              <option value="top-left">Top Left</option>
            </select>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Theme
            </label>
            <select
              value={settings.customization.theme}
              onChange={(e) => updateSetting('customization.theme', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="modern">Modern</option>
              <option value="minimal">Minimal</option>
              <option value="classic">Classic</option>
            </select>
          </div>
        </div>
      </div>

      {/* Save Button */}
      <div className="flex justify-end">
        <button
          onClick={saveSettings}
          disabled={isSaving}
          className="bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium py-3 px-6 rounded-lg transition-colors"
        >
          {isSaving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>
    </div>
  );
}

function ContentSection() {
  return (
    <div className="space-y-6">
      {/* Content Management */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center">
            <FileText className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Scraped Content</h3>
          </div>
          <button className="flex items-center px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-colors">
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh Content
          </button>
        </div>
        
        <div className="space-y-4">
          <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-700 rounded-lg">
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100">Homepage Content</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">Last updated: 2 hours ago</p>
            </div>
            <div className="flex items-center space-x-2">
              <span className="px-2 py-1 bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300 text-xs rounded-full">
                Active
              </span>
              <button className="text-purple-600 dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-300">
                Edit
              </button>
            </div>
          </div>
          
          <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-700 rounded-lg">
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100">Product Pages</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">Last updated: 1 day ago</p>
            </div>
            <div className="flex items-center space-x-2">
              <span className="px-2 py-1 bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-300 text-xs rounded-full">
                Pending
              </span>
              <button className="text-purple-600 dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-300">
                Edit
              </button>
            </div>
          </div>
          
          <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-700 rounded-lg">
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100">FAQ Section</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">Last updated: 3 days ago</p>
            </div>
            <div className="flex items-center space-x-2">
              <span className="px-2 py-1 bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300 text-xs rounded-full">
                Active
              </span>
              <button className="text-purple-600 dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-300">
                Edit
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Knowledge Base */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-6">Knowledge Base</h3>
        
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Add Custom Content
            </label>
            <textarea
              rows={4}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              placeholder="Add additional information for your AI assistant to reference..."
            />
          </div>
          
          <div className="flex justify-end">
            <button className="bg-purple-600 hover:bg-purple-700 text-white font-medium py-2 px-4 rounded-lg transition-colors">
              Add Content
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ConversationsSection({ settings }: { settings: AgentSettings }) {
  const [conversations, setConversations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedConversation, setSelectedConversation] = useState<any | null>(null);

  // Fetch conversations from VAPI
  const fetchConversations = async (cursor?: string) => {
    try {
      if (!settings.assistantId) {
        throw new Error('No assistant ID available');
      }

      const response = await fetch(`/api/vapi/calls?assistantId=${settings.assistantId}${cursor ? `&cursor=${cursor}` : ''}`, {
        headers: {
          'Accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch conversations: ${response.statusText}`);
      }

      const data = await response.json();
      
      if (cursor) {
        // Append to existing conversations (pagination)
        setConversations(prev => [...prev, ...(data.calls || [])]);
      } else {
        // Replace conversations (initial load)
        setConversations(data.calls || []);
      }
      
      setNextCursor(data.nextCursor || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load conversations');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  // Load more conversations
  const loadMore = () => {
    if (nextCursor && !loadingMore) {
      setLoadingMore(true);
      fetchConversations(nextCursor);
    }
  };

  // Get sentiment badge
  const getSentimentBadge = (sentiment?: string) => {
    switch (sentiment?.toLowerCase()) {
      case 'positive':
        return (
          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
            <TrendingUp className="w-3 h-3 mr-1" />
            Positive
          </span>
        );
      case 'negative':
        return (
          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800">
            <TrendingDown className="w-3 h-3 mr-1" />
            Negative
          </span>
        );
      case 'neutral':
        return (
          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
            <Minus className="w-3 h-3 mr-1" />
            Neutral
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
            <Star className="w-3 h-3 mr-1" />
            Unknown
          </span>
        );
    }
  };

  // Format duration
  const formatDuration = (seconds?: number) => {
    if (!seconds) return '0s';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  };

  // Format date
  const formatDate = (dateString?: string) => {
    if (!dateString) return 'Unknown';
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // Format end reason
  const formatEndReason = (endReason?: string) => {
    if (!endReason) return 'Unknown';
    return endReason.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  };

  // Get end reason badge color
  const getEndReasonBadge = (endReason?: string) => {
    switch (endReason?.toLowerCase()) {
      case 'customer-ended-call':
        return 'bg-green-100 text-green-800';
      case 'assistant-ended-call':
        return 'bg-blue-100 text-blue-800';
      case 'customer-hung-up':
        return 'bg-yellow-100 text-yellow-800';
      case 'call-timeout':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  useEffect(() => {
    fetchConversations();
  }, [settings.assistantId]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-8">
          <div className="flex items-center justify-center">
            <RefreshCw className="w-6 h-6 animate-spin text-purple-600" />
            <span className="ml-2 text-gray-600 dark:text-gray-400">Loading conversations...</span>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-8">
          <div className="text-center">
            <div className="p-3 rounded-lg bg-red-100 dark:bg-red-900/30 inline-block mb-4">
              <MessageCircle className="w-6 h-6 text-red-600 dark:text-red-400" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">Error Loading Conversations</h3>
            <p className="text-gray-600 dark:text-gray-400 mb-4">{error}</p>
            <button 
              onClick={() => {
                setError(null);
                setLoading(true);
                fetchConversations();
              }}
              className="bg-purple-600 hover:bg-purple-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Conversation History</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              Click on any conversation to view the full transcript
            </p>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold text-purple-600">{conversations.length}</div>
            <div className="text-xs text-gray-500 dark:text-gray-400">Total conversations</div>
          </div>
        </div>
      </div>

      {/* Conversations List */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700">
        {conversations.length === 0 ? (
          <div className="p-8 text-center">
            <div className="p-3 rounded-lg bg-gray-100 dark:bg-gray-700 inline-block mb-4">
              <MessageCircle className="w-6 h-6 text-gray-400" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">No Conversations Yet</h3>
            <p className="text-gray-600 dark:text-gray-400">
              Once visitors start using your voice assistant, their conversations will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200 dark:divide-gray-700">
            {conversations.map((call, index) => (
              <div 
                key={call.id || index} 
                className="p-6 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors cursor-pointer"
                onClick={() => setSelectedConversation(call)}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center space-x-3 mb-2">
                      <Phone className="w-4 h-4 text-purple-600" />
                      <span className="font-medium text-gray-900 dark:text-gray-100">
                        Call #{call.id?.slice(-8) || 'Unknown'}
                      </span>
                      {getSentimentBadge(call.sentiment)}
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        call.status === 'completed' 
                          ? 'bg-green-100 text-green-800' 
                          : call.status === 'failed'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-yellow-100 text-yellow-800'
                      }`}>
                        {call.status || 'unknown'}
                      </span>
                    </div>
                    
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm text-gray-600 dark:text-gray-400">
                      <div>
                        <span className="font-medium">Duration:</span>
                        <div className="flex items-center mt-1">
                          <Clock className="w-3 h-3 mr-1" />
                          {formatDuration(call.duration)}
                        </div>
                      </div>
                      <div>
                        <span className="font-medium">Started:</span>
                        <div className="mt-1">{formatDate(call.createdAt || call.startedAt)}</div>
                      </div>
                      <div>
                        <span className="font-medium">End Reason:</span>
                        <div className="mt-1">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${getEndReasonBadge(call.endedReason)}`}>
                            {formatEndReason(call.endedReason)}
                          </span>
                        </div>
                      </div>
                      <div>
                        <span className="font-medium">Recording:</span>
                        <div className="mt-1">
                          {call.recordingUrl ? (
                            <a 
                              href={call.recordingUrl} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="text-purple-600 hover:text-purple-700 flex items-center"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Play className="w-3 h-3 mr-1" />
                              Play
                            </a>
                          ) : (
                            <span className="text-gray-400">None</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {call.transcript && (
                      <div className="mt-3 p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                        <span className="text-xs font-medium text-gray-700 dark:text-gray-300 uppercase tracking-wide">Transcript Preview</span>
                        <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 line-clamp-2">
                          {call.transcript.slice(0, 150)}...
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="ml-4 flex-shrink-0">
                    <ChevronRight className="w-5 h-5 text-gray-400" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Load More Button */}
        {nextCursor && (
          <div className="p-6 border-t border-gray-200 dark:border-gray-700">
            <button
              onClick={loadMore}
              disabled={loadingMore}
              className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-purple-400 text-white font-medium py-2 px-4 rounded-lg transition-colors flex items-center justify-center"
            >
              {loadingMore ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin mr-2" />
                  Loading...
                </>
              ) : (
                'Load More Conversations'
              )}
            </button>
          </div>
        )}
      </div>

      {/* Conversation Detail Modal */}
      {selectedConversation && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-4xl w-full max-h-[80vh] overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
              <div className="flex items-center space-x-3">
                <Phone className="w-5 h-5 text-purple-600" />
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                  Call #{selectedConversation.id?.slice(-8) || 'Unknown'}
                </h3>
                {getSentimentBadge(selectedConversation.sentiment)}
              </div>
              <button
                onClick={() => setSelectedConversation(null)}
                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto max-h-[calc(80vh-120px)]">
              {/* Call Details */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6 text-sm">
                <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-3">
                  <span className="font-medium text-gray-700 dark:text-gray-300">Duration</span>
                  <div className="flex items-center mt-1">
                    <Clock className="w-3 h-3 mr-1 text-gray-500" />
                    <span className="text-gray-900 dark:text-gray-100">{formatDuration(selectedConversation.duration)}</span>
                  </div>
                </div>
                <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-3">
                  <span className="font-medium text-gray-700 dark:text-gray-300">Started</span>
                  <div className="mt-1 text-gray-900 dark:text-gray-100">
                    {formatDate(selectedConversation.createdAt || selectedConversation.startedAt)}
                  </div>
                </div>
                <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-3">
                  <span className="font-medium text-gray-700 dark:text-gray-300">End Reason</span>
                  <div className="mt-1">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getEndReasonBadge(selectedConversation.endedReason)}`}>
                      {formatEndReason(selectedConversation.endedReason)}
                    </span>
                  </div>
                </div>
                <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-3">
                  <span className="font-medium text-gray-700 dark:text-gray-300">Recording</span>
                  <div className="mt-1">
                    {selectedConversation.recordingUrl ? (
                      <a 
                        href={selectedConversation.recordingUrl} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="text-purple-600 hover:text-purple-700 flex items-center"
                      >
                        <Play className="w-3 h-3 mr-1" />
                        Play Recording
                      </a>
                    ) : (
                      <span className="text-gray-400">No recording</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Full Transcript */}
              <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
                <h4 className="font-medium text-gray-900 dark:text-gray-100 mb-3 flex items-center">
                  <MessageCircle className="w-4 h-4 mr-2" />
                  Full Transcript
                </h4>
                {selectedConversation.transcript ? (
                  <div className="space-y-3">
                    {selectedConversation.transcript.split('\n').map((line: string, index: number) => {
                      const isUser = line.startsWith('User:');
                      const isAI = line.startsWith('AI:');
                      
                      if (!isUser && !isAI) return null;
                      
                      return (
                        <div key={index} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                          <div className={`max-w-[80%] rounded-lg px-4 py-2 ${
                            isUser 
                              ? 'bg-purple-600 text-white' 
                              : 'bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 border border-gray-200 dark:border-gray-600'
                          }`}>
                            <div className="text-xs font-medium mb-1 opacity-70">
                              {isUser ? 'User' : 'Assistant'}
                            </div>
                            <div className="text-sm">
                              {line.replace(/^(User:|AI:)\s*/, '')}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-gray-500 dark:text-gray-400 italic">No transcript available</p>
                )}
              </div>

              {/* Summary */}
              {selectedConversation.summary && (
                <div className="mt-6 bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4">
                  <h4 className="font-medium text-blue-900 dark:text-blue-100 mb-2 flex items-center">
                    <FileText className="w-4 h-4 mr-2" />
                    Call Summary
                  </h4>
                  <p className="text-blue-800 dark:text-blue-200 text-sm">
                    {selectedConversation.summary}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SettingsSection({ signOut, copyWidgetCode, getWidgetCode }: {
  signOut: () => void;
  copyWidgetCode: () => void;
  getWidgetCode: () => string;
}) {
  return (
    <div className="space-y-6">
      {/* Widget Integration */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Code className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Widget Integration</h3>
        </div>
        
        <div className="bg-gray-900 rounded-lg p-4 mb-4">
          <code className="text-green-400 text-sm font-mono break-all">
            {getWidgetCode()}
          </code>
        </div>
        
        <button
          onClick={copyWidgetCode}
          className="w-full bg-gray-600 hover:bg-gray-700 text-white font-medium py-3 px-4 rounded-lg transition-colors"
        >
          📋 Copy Widget Code
        </button>
        
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
          Add this code to your website to display the voice chat widget.
        </p>
      </div>

      {/* Security Settings */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Shield className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Security Settings</h3>
        </div>
        
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100">Two-Factor Authentication</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">Add an extra layer of security to your account</p>
            </div>
            <button className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-colors">
              Enable
            </button>
          </div>
          
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100">API Access</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">Manage API keys and access tokens</p>
            </div>
            <button className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg transition-colors">
              Manage
            </button>
          </div>
        </div>
      </div>

      {/* Account Actions */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-6">Account Actions</h3>
        
        <div className="space-y-4">
          <button className="w-full flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 rounded-lg transition-colors">
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Export Data</span>
            <ChevronRight className="w-4 h-4 text-gray-400" />
          </button>
          
          <button className="w-full flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 rounded-lg transition-colors">
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Download Reports</span>
            <ChevronRight className="w-4 h-4 text-gray-400" />
          </button>
          
          <button
            onClick={signOut}
            className="w-full flex items-center justify-center p-3 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4 mr-2" />
            <span className="font-medium">Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
} 