import React, { useState, useEffect } from 'react';
import { useAuth } from './AuthProvider';
import { supabase } from '../lib/supabase'; // Use same instance as AuthProvider
import VapiWidgetPreview from './VapiWidgetPreview';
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
  Play,
  Download,
  Trash2,
  Monitor,
  Smartphone,
  MapPin,
  AlertTriangle
} from 'lucide-react';

interface AgentSettings {
  agentId: string;
  assistantId?: string;
  domain: string;
  voicePreference: string;
  firstMessage: string;
  voiceTone?: 'professional' | 'friendly' | 'casual';
  customization?: {
    color: string;
    position: string;
    theme: string;
  };
  plan: string;
  widgetCode?: string;
  scraped_content?: string;
  customer_name?: string;
  customer_email?: string;
  speechRate?: string;
  language?: string;
}

type DashboardSection = 'overview' | 'profile' | 'agent' | 'content' | 'conversations' | 'widget' | 'settings';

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
  { id: 'widget', label: 'Widget Playground', icon: Palette, description: 'Customize your widget appearance and behavior' },
  { id: 'content', label: 'Content', icon: FileText, description: 'Manage scraped content and knowledge base' },
  { id: 'conversations', label: 'Conversations', icon: MessageCircle, description: 'View conversation history and analytics' },
  { id: 'settings', label: 'Settings', icon: Settings, description: 'Application and security settings' }
];

export default function Dashboard() {
  const { user, session, signOut } = useAuth();
  const [settings, setSettings] = useState<AgentSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadingError, setLoadingError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [activeSection, setActiveSection] = useState<DashboardSection>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [avatarUrl, setAvatarUrl] = useState('');

  // Profile-specific states
  const [fullName, setFullName] = useState(user?.user_metadata?.full_name || '');
  const [company, setCompany] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [timezone, setTimezone] = useState('UTC');
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [message, setMessage] = useState('');

  // Modal states
  const [showActiveSessions, setShowActiveSessions] = useState(false);
  const [showExportData, setShowExportData] = useState(false);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  // Data states
  const [activeSessions, setActiveSessions] = useState<any[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (user && session) {
      loadAgentSettings();
      loadUserAvatar();
      loadProfileData();
    } else {
      setIsLoading(false);
    }
  }, [user, session]);

  const retryLoading = () => {
    console.log('Dashboard: Retrying to load agent settings...');
    setRetryCount(prev => prev + 1);
    setLoadingError(null);
    setIsLoading(true);
    loadAgentSettings();
  };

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
    if (!user || !session) return;

    try {
      setIsLoading(true);
      console.log('🔍 Dashboard: Starting agent lookup for user:', {
        userId: user.id,
        userEmail: user.email,
        sessionValid: !!session?.access_token,
        timestamp: new Date().toISOString()
      });
      
      if (session.user.id !== user.id) {
        console.error('🚨 Dashboard: Session user mismatch:', {
          sessionUserId: session.user.id,
          authUserId: user.id
        });
        throw new Error('Session user mismatch - please log in again');
      }
      
      // BYPASS the hanging supabase.auth.getSession() call
      // Create a fresh authenticated request with explicit headers
      console.log('🔍 Dashboard: Creating direct authenticated request...');
      
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      
      // Direct REST API call to Supabase with proper auth headers
      const queryUrl = `${supabaseUrl}/rest/v1/voice_agents?user_id=eq.${user.id}&select=*&order=created_at.desc&limit=5`;
      
      console.log('🔍 Dashboard: Making direct REST API call...');
      console.log('🔍 Dashboard: URL:', queryUrl);
      console.log('🔍 Dashboard: Auth token length:', session.access_token.length);
      
      const requestPromise = fetch(queryUrl, {
        method: 'GET',
        headers: {
          'apikey': anonKey,
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      });
      
      // Add timeout
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('REST API query timeout after 15 seconds')), 15000)
      );
      
      console.log('🔍 Dashboard: Executing REST API call with timeout...');
      const response = await Promise.race([requestPromise, timeoutPromise]) as Response;
      
      console.log('🔍 Dashboard: REST API response:', {
        status: response.status,
        statusText: response.statusText,
        headers: Object.fromEntries(response.headers.entries())
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('🚨 Dashboard: REST API error:', errorText);
        throw new Error(`API Error ${response.status}: ${errorText}`);
      }
      
      const data = await response.json();
      console.log('🔍 Dashboard: Query completed successfully:', { 
        dataCount: data?.length || 0,
        data: data
      });

      if (data && data.length > 0) {
        console.log('✅ Dashboard: Found agents:', data.length);
        const agent = data[0];
        
        setSettings({
          agentId: agent.agent_id,
          assistantId: agent.vapi_assistant_id,
          domain: agent.domain,
          voicePreference: agent.voice_preference,
          firstMessage: agent.first_message,
          voiceTone: agent.voice_tone,
          speechRate: agent.speech_rate,
          language: agent.language,
          plan: agent.plan || 'basic',
          widgetCode: agent.widget_code,
          scraped_content: agent.scraped_content,
          customer_name: agent.customer_name,
          customer_email: agent.customer_email,
          customization: agent.customization ? 
            (typeof agent.customization === 'string' ? JSON.parse(agent.customization) : agent.customization) : 
            { color: '#667eea', position: 'bottom-right', theme: 'modern' }
        });
        
        console.log('✅ Dashboard: Agent settings loaded successfully');
        
        // Clear onboarding data now that we have agent data
        try {
          const { useOnboardingStore } = await import('../store/onboardingStore');
          const { clearAfterDashboardNavigation } = useOnboardingStore.getState();
          clearAfterDashboardNavigation();
          console.log('✅ Dashboard: Onboarding data cleared successfully');
        } catch (clearError) {
          console.warn('⚠️ Dashboard: Failed to clear onboarding data:', clearError);
        }
        
      } else {
        console.log('⚠️ Dashboard: No agents found for user');
        setSettings(null);
      }
      
    } catch (error: any) {
      console.error('🚨 Dashboard: Error loading agents:', error);
      setLoadingError(`Failed to load agent: ${error.message}`);
      setSettings(null);
    } finally {
      setIsLoading(false);
      console.log('🔍 Dashboard: Loading complete');
    }
  };

  const loadUserAvatar = async () => {
    if (!user?.id || !session?.access_token) return;

    try {
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/user_profiles?id=eq.${user.id}&select=avatar_url`, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const data = await response.json();
        if (data && data.length > 0 && data[0].avatar_url) {
          setAvatarUrl(data[0].avatar_url);
        }
      }
    } catch (error) {
      console.error('Error loading avatar:', error);
    }
  };

  const loadProfileData = async () => {
    if (!user?.id || !session?.access_token) {
      setIsLoading(false);
      return;
    }

    try {
      console.log('Loading profile data for user:', user.id);
      
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/user_profiles?id=eq.${user.id}&select=*`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const data = await response.json();
        if (data && data.length > 0) {
          const profile = data[0];
          console.log('Loaded profile data:', profile);
          
          // Update state with loaded data
          setFullName(profile.full_name || user?.user_metadata?.full_name || '');
          setCompany(profile.company || '');
          setPhoneNumber(profile.phone_number || '');
          setTimezone(profile.timezone || 'UTC');
          setAvatarUrl(profile.avatar_url || '');
        } else {
          console.log('No profile data found, using defaults');
          // No profile exists yet, use defaults/metadata
          setFullName(user?.user_metadata?.full_name || '');
        }
      } else {
        console.warn('Failed to load profile data:', response.status);
      }
    } catch (error) {
      console.error('Error loading profile data:', error);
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
          domain: settings.domain,
          speechRate: settings.speechRate,
          language: settings.language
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
  theme="${settings.customization?.theme || 'light'}" 
  base-color="#ffffff" 
  accent-color="#7e04ad" 
  button-base-color="#000000" 
  button-accent-color="#ffffff" 
  radius="large" 
  size="compact" 
  position="${settings.customization?.position || 'bottom-right'}" 
  main-label="Talk with ${companyName}" 
  start-button-text="Start" 
  end-button-text="End Call" 
  voice-empty-message="Powered by Talk AI"
  require-consent="true" 
  local-storage-key="talkai_widget_consent" 
  show-transcript="true" 
  public-key="${import.meta.env.VITE_VAPI_PUBLIC_KEY || '17d89902-07c5-4a12-bb43-3ab0e95c525f'}" 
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

  // New Profile Functions
  const fetchActiveSessions = async () => {
    if (!user?.id || !session?.access_token) return;
    
    setIsLoadingSessions(true);
    try {
      // Mock active sessions since Supabase doesn't expose this directly
      const mockSessions = [
        {
          id: session.access_token.substring(0, 8),
          device_type: 'Desktop',
          browser: 'Chrome',
          os: navigator.platform,
          location: 'Sydney, Australia',
          last_active: new Date().toISOString(),
          current: true
        }
      ];
      setActiveSessions(mockSessions);
    } catch (error) {
      console.error('Error fetching active sessions:', error);
    } finally {
      setIsLoadingSessions(false);
    }
  };

  const exportAccountData = async () => {
    if (!user?.id || !session?.access_token) return;
    
    setIsExporting(true);
    try {
      // Fetch user data
      const profileResponse = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/user_profiles?id=eq.${user.id}&select=*`, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
          'Content-Type': 'application/json'
        }
      });

      const agentsResponse = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/voice_agents?user_id=eq.${user.id}&select=*`, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
          'Content-Type': 'application/json'
        }
      });

      const profileData = profileResponse.ok ? await profileResponse.json() : [];
      const agentsData = agentsResponse.ok ? await agentsResponse.json() : [];

      const exportData = {
        user: {
          id: user.id,
          email: user.email,
          created_at: user.created_at,
          last_sign_in_at: user.last_sign_in_at
        },
        profile: profileData[0] || {},
        voice_agents: agentsData,
        exported_at: new Date().toISOString()
      };

      // Create and download JSON file
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `talkai-account-data-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setMessage('✅ Account data exported successfully!');
      setTimeout(() => setMessage(''), 3000);
    } catch (error) {
      console.error('Error exporting data:', error);
      setMessage('❌ Failed to export data');
      setTimeout(() => setMessage(''), 3000);
    } finally {
      setIsExporting(false);
      setShowExportData(false);
    }
  };

  const deleteAccount = async () => {
    if (!user?.id || !session?.access_token || deleteConfirmText !== 'DELETE') return;
    
    setIsDeleting(true);
    try {
      console.log('Starting account deletion for user:', user.id);
      
      // Use the secure database function to delete all related data
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/rpc/delete_user_account`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          user_id_to_delete: user.id
        })
      });

      if (!response.ok) {
        const errorData = await response.text();
        console.error('Account deletion failed:', response.status, errorData);
        throw new Error(`Account deletion failed: ${response.status} - ${errorData}`);
      }

      const result = await response.json();
      console.log('Account deletion successful:', result);

      // Account deletion successful - show message and redirect immediately
      console.log('All user data deleted successfully, redirecting to homepage...');
      setMessage('✅ Account deleted successfully. Redirecting to homepage...');
      
      // Clear any local storage and force complete page reload to homepage
      // This ensures a clean slate without auth complications
      setTimeout(() => {
        try {
          localStorage.clear();
          sessionStorage.clear();
        } catch (e) {
          console.log('Storage clear error (non-critical):', e);
        }
        // Force complete page reload to homepage (bypasses any React Router/auth issues)
        window.location.replace('/');
      }, 1500);
      
    } catch (error) {
      console.error('Error deleting account:', error);
      setMessage(`❌ Failed to delete account: ${error instanceof Error ? error.message : 'Unknown error'}`);
      setTimeout(() => setMessage(''), 5000);
      setIsDeleting(false);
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
        return <ProfileSection 
          user={user} 
          avatarUrl={avatarUrl} 
          setAvatarUrl={setAvatarUrl}
          // Profile state
          fullName={fullName}
          setFullName={setFullName}
          company={company}
          setCompany={setCompany}
          phoneNumber={phoneNumber}
          setPhoneNumber={setPhoneNumber}
          timezone={timezone}
          setTimezone={setTimezone}
          isUploadingAvatar={isUploadingAvatar}
          setIsUploadingAvatar={setIsUploadingAvatar}
          isSaving={isSaving}
          setIsSaving={setIsSaving}
          isLoading={isLoading}
          setIsLoading={setIsLoading}
          message={message}
          setMessage={setMessage}
          // Modal states
          showActiveSessions={showActiveSessions}
          setShowActiveSessions={setShowActiveSessions}
          showExportData={showExportData}
          setShowExportData={setShowExportData}
          showDeleteAccount={showDeleteAccount}
          setShowDeleteAccount={setShowDeleteAccount}
          deleteConfirmText={deleteConfirmText}
          setDeleteConfirmText={setDeleteConfirmText}
          // Data states
          activeSessions={activeSessions}
          setActiveSessions={setActiveSessions}
          isLoadingSessions={isLoadingSessions}
          setIsLoadingSessions={setIsLoadingSessions}
          isExporting={isExporting}
          setIsExporting={setIsExporting}
          isDeleting={isDeleting}
          setIsDeleting={setIsDeleting}
          // Functions
          fetchActiveSessions={fetchActiveSessions}
          exportAccountData={exportAccountData}
          deleteAccount={deleteAccount}
          session={session}
        />;
      case 'agent':
        return <AgentSection settings={settings} updateSetting={updateSetting} saveSettings={saveSettings} isSaving={isSaving} setActiveSection={setActiveSection} />;
      case 'content':
        return <ContentSection />;
      case 'conversations':
        return <ConversationsSection settings={settings} />;
      case 'widget':
        return <WidgetSection settings={settings} />;
      case 'settings':
        return <SettingsSection signOut={signOut} />;
      default:
        return <OverviewSection settings={settings} />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 z-40 lg:hidden bg-black bg-opacity-50"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div className={`
        fixed inset-y-0 left-0 w-72 bg-white dark:bg-gray-800 shadow-lg transform transition-transform duration-300 ease-in-out z-50
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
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
              <div className="w-10 h-10 rounded-full overflow-hidden bg-white dark:bg-gray-700 border-2 border-gray-200 dark:border-gray-600 flex items-center justify-center text-gray-600 dark:text-gray-300 font-semibold">
                {avatarUrl ? (
                  <img 
                    src={avatarUrl} 
                    alt="Profile" 
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>
                    {user?.user_metadata?.full_name?.[0] || user?.email?.[0]?.toUpperCase() || 'U'}
                  </span>
                )}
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
                    setSidebarOpen(false); // Close mobile sidebar when navigating
                  }}
                  className={`w-full flex items-center px-4 py-3 rounded-lg transition-colors text-left ${
                    isActive
                      ? 'bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 font-medium'
                      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                  }`}
                >
                  <Icon className="w-5 h-5 mr-3 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <span className="block font-medium">{item.label}</span>
                    <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">
                      {item.description}
                    </span>
                  </div>
                  {isActive && <ChevronRight className="w-4 h-4 flex-shrink-0" />}
                </button>
              );
            })}
          </nav>

          {/* Sign Out */}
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
      <div className="lg:ml-72">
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
                {activeSection === 'agent' ? 'Voice Agent' : 
                 activeSection === 'widget' ? 'Widget Playground' : 
                 activeSection}
              </h2>
            </div>
            
            {/* Save Message */}
            {saveMessage && (
              <div className="bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300 px-4 py-2 rounded-lg text-sm">
                {saveMessage}
              </div>
            )}
          </div>
        </header>

        {/* Page Content */}
        <main className="overflow-y-auto">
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

function ProfileSection({ 
  user, 
  avatarUrl, 
  setAvatarUrl,
  // Profile state
  fullName,
  setFullName,
  company,
  setCompany,
  phoneNumber,
  setPhoneNumber,
  timezone,
  setTimezone,
  isUploadingAvatar,
  setIsUploadingAvatar,
  isSaving,
  setIsSaving,
  isLoading,
  setIsLoading,
  message,
  setMessage,
  // Modal states
  showActiveSessions,
  setShowActiveSessions,
  showExportData,
  setShowExportData,
  showDeleteAccount,
  setShowDeleteAccount,
  deleteConfirmText,
  setDeleteConfirmText,
  // Data states
  activeSessions,
  setActiveSessions,
  isLoadingSessions,
  setIsLoadingSessions,
  isExporting,
  setIsExporting,
  isDeleting,
  setIsDeleting,
  // Functions
  fetchActiveSessions,
  exportAccountData,
  deleteAccount,
  session
}: {
  user: any;
  avatarUrl: string;
  setAvatarUrl: React.Dispatch<React.SetStateAction<string>>;
  fullName: string;
  setFullName: React.Dispatch<React.SetStateAction<string>>;
  company: string;
  setCompany: React.Dispatch<React.SetStateAction<string>>;
  phoneNumber: string;
  setPhoneNumber: React.Dispatch<React.SetStateAction<string>>;
  timezone: string;
  setTimezone: React.Dispatch<React.SetStateAction<string>>;
  isUploadingAvatar: boolean;
  setIsUploadingAvatar: React.Dispatch<React.SetStateAction<boolean>>;
  isSaving: boolean;
  setIsSaving: React.Dispatch<React.SetStateAction<boolean>>;
  isLoading: boolean;
  setIsLoading: React.Dispatch<React.SetStateAction<boolean>>;
  message: string;
  setMessage: React.Dispatch<React.SetStateAction<string>>;
  showActiveSessions: boolean;
  setShowActiveSessions: React.Dispatch<React.SetStateAction<boolean>>;
  showExportData: boolean;
  setShowExportData: React.Dispatch<React.SetStateAction<boolean>>;
  showDeleteAccount: boolean;
  setShowDeleteAccount: React.Dispatch<React.SetStateAction<boolean>>;
  deleteConfirmText: string;
  setDeleteConfirmText: React.Dispatch<React.SetStateAction<string>>;
  activeSessions: any[];
  setActiveSessions: React.Dispatch<React.SetStateAction<any[]>>;
  isLoadingSessions: boolean;
  setIsLoadingSessions: React.Dispatch<React.SetStateAction<boolean>>;
  isExporting: boolean;
  setIsExporting: React.Dispatch<React.SetStateAction<boolean>>;
  isDeleting: boolean;
  setIsDeleting: React.Dispatch<React.SetStateAction<boolean>>;
  fetchActiveSessions: () => void;
  exportAccountData: () => void;
  deleteAccount: () => void;
  session: any;
}) {
  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png'];
    if (!allowedTypes.includes(file.type)) {
      setMessage('❌ Please select a JPG or PNG file');
      setTimeout(() => setMessage(''), 3000);
      return;
    }

    // Validate file size (2MB = 2 * 1024 * 1024 bytes)
    const maxSize = 2 * 1024 * 1024;
    if (file.size > maxSize) {
      setMessage('❌ File size must be less than 2MB');
      setTimeout(() => setMessage(''), 3000);
      return;
    }

    // Check for valid session
    if (!session?.access_token) {
      setMessage('❌ Not authenticated. Please sign in again.');
      setTimeout(() => setMessage(''), 3000);
      return;
    }

    setIsUploadingAvatar(true);
    setMessage('Uploading...');

    try {
      console.log('=== PHOTO UPLOAD DEBUG START ===');
      console.log('User ID:', user?.id);
      console.log('Session exists:', !!session);
      console.log('Access token exists:', !!session?.access_token);
      console.log('File details:', { 
        name: file.name, 
        size: file.size, 
        type: file.type 
      });

      // Generate unique filename
      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}.${fileExt}`;
      console.log('Generated filename:', fileName);

      console.log('Starting DIRECT HTTP upload to Supabase Storage...');
      
      console.log('Making direct HTTP request to storage API...');
      const uploadUrl = `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/avatars/${fileName}`;
      console.log('Upload URL:', uploadUrl);

      // Upload via direct HTTP request with timeout
      const uploadPromise = fetch(uploadUrl, {
        method: 'PUT', // Changed from POST to PUT to allow overwriting
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
          'Content-Type': file.type, // Set the actual file content type
          'x-upsert': 'true' // Supabase header to allow overwriting
        },
        body: file // Send file directly, not FormData for PUT
      });

      console.log('Setting up 15-second timeout...');
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Upload timeout after 15 seconds')), 15000);
      });

      console.log('Racing upload vs timeout...');
      const response = await Promise.race([
        uploadPromise,
        timeoutPromise
      ]) as Response;

      console.log('Upload HTTP response:', {
        status: response.status,
        statusText: response.statusText,
        ok: response.ok
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Upload failed with response:', errorText);
        throw new Error(`Upload failed: ${response.status} ${response.statusText}: ${errorText}`);
      }

      const uploadResult = await response.json();
      console.log('Upload successful:', uploadResult);

      console.log('Getting public URL...');
      // Get public URL using Supabase client (this should work fine)
      const { data: urlData } = supabase.storage
        .from('avatars')
        .getPublicUrl(fileName);

      // Add cache-busting timestamp to force browser refresh
      const timestamp = Date.now();
      const publicUrl = `${urlData.publicUrl}?t=${timestamp}`;
      console.log('Public URL generated:', publicUrl);

      // Update avatar URL in state and save to database
      setAvatarUrl(publicUrl);
      setMessage('✅ Photo uploaded successfully!');
      setTimeout(() => setMessage(''), 3000);

      console.log('Saving profile with new avatar URL...');
      // Auto-save the profile with new avatar URL
      await saveProfileWithAvatar(publicUrl);
      console.log('=== PHOTO UPLOAD DEBUG END ===');

    } catch (error: any) {
      console.error('=== PHOTO UPLOAD ERROR ===');
      console.error('Error details:', error);
      console.error('Error message:', error.message);
      console.error('Error stack:', error.stack);
      
      // More specific error messages
      let userMessage = `❌ Upload failed: ${error.message}`;
      if (error.message.includes('timeout')) {
        userMessage = '❌ Upload timed out. Please check your connection and try again.';
      } else if (error.message.includes('permission') || error.message.includes('policy') || error.message.includes('403')) {
        userMessage = '❌ Permission denied. Please contact support.';
      } else if (error.message.includes('413')) {
        userMessage = '❌ File too large. Please select a file under 2MB.';
      }
      
      setMessage(userMessage);
      setTimeout(() => setMessage(''), 5000);
    } finally {
      setIsUploadingAvatar(false);
      // Clear the input
      event.target.value = '';
    }
  };

  const saveProfileWithAvatar = async (newAvatarUrl: string) => {
    if (!user?.id || !session?.access_token) return;

    try {
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/user_profiles`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
          'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
          'Prefer': 'resolution=merge-duplicates'
        },
        body: JSON.stringify({
          id: user.id,
          email: user.email,
          full_name: fullName.trim() || null,
          company: company.trim() || null,
          phone_number: phoneNumber.trim() || null,
          timezone: timezone,
          avatar_url: newAvatarUrl,
          updated_at: new Date().toISOString()
        })
      });

      if (!response.ok) {
        const errorData = await response.text();
        throw new Error(`Database update failed: ${response.status}: ${errorData}`);
      }

      console.log('Profile updated with new avatar URL');
    } catch (error) {
      console.error('Error saving profile with avatar:', error);
    }
  };

  const handleSave = async () => {
    if (!user?.id || !session?.access_token) {
      console.error('No user ID or session token available');
      return;
    }
    
    console.log('Starting save...', { userId: user.id, fullName, company });
    setIsSaving(true);
    setMessage('');

    try {
      console.log('Making direct HTTP request to user_profiles...');
      
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/user_profiles`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
          'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
          'Prefer': 'resolution=merge-duplicates'
        },
        body: JSON.stringify({
          id: user.id,
          email: user.email,
          full_name: fullName.trim() || null,
          company: company.trim() || null,
          phone_number: phoneNumber.trim() || null,
          timezone: timezone,
          avatar_url: avatarUrl,
          updated_at: new Date().toISOString()
        })
      });

      console.log('HTTP response:', { status: response.status, statusText: response.statusText });

      if (!response.ok) {
        const errorData = await response.text();
        console.error('HTTP error:', errorData);
        throw new Error(`HTTP ${response.status}: ${errorData}`);
      }

      // Handle empty response (successful save often returns empty body)
      const responseText = await response.text();
      console.log('Response text:', responseText);
      
      let data = null;
      if (responseText) {
        try {
          data = JSON.parse(responseText);
        } catch (e) {
          console.log('Non-JSON response, but save likely succeeded');
        }
      }
      
      console.log('Save successful:', data);
      
      setMessage('✅ Profile updated!');
      setTimeout(() => setMessage(''), 3000);
    } catch (error: any) {
      console.error('Save error:', error);
      setMessage('❌ Save failed: ' + error.message);
      setTimeout(() => setMessage(''), 5000);
    } finally {
      console.log('Save complete, setting isSaving to false');
      setIsSaving(false);
    }
  };

  return (
    <div className="w-full space-y-6">
      {isLoading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
            <span className="ml-3 text-gray-600 dark:text-gray-400">Loading profile...</span>
          </div>
        </div>
      ) : (
        <>
          {/* Personal Information */}
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
            <div className="flex items-center mb-6">
              <User className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Personal Information</h3>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Full Name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                  placeholder="Enter your full name"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Company (Optional)
                </label>
                <input
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                  placeholder="Enter your company name"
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
                  Phone Number (Optional)
                </label>
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                  placeholder="+1 (555) 123-4567"
                />
              </div>
            </div>
            
            <div className="flex items-center justify-between mt-6">
              <button
                onClick={handleSave}
                disabled={isSaving}
                className={`font-medium py-2 px-4 rounded-lg transition-colors ${
                  !isSaving
                    ? 'bg-purple-600 hover:bg-purple-700 text-white'
                    : 'bg-gray-300 dark:bg-gray-600 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                }`}
              >
                {isSaving ? 'Saving...' : 'Save Changes'}
              </button>
              
              {message && (
                <span className={`text-sm ${message.includes('✅') ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                  {message}
                </span>
              )}
            </div>
          </div>

          {/* Profile Photo */}
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-6">Profile Photo</h3>
            
            <div className="flex items-center space-x-6">
              {avatarUrl ? (
                <img 
                  src={avatarUrl} 
                  alt="Profile photo"
                  className="w-20 h-20 rounded-full object-cover bg-white border-2 border-gray-200 dark:border-gray-600"
                />
              ) : (
                <div className="w-20 h-20 rounded-full bg-white dark:bg-gray-700 border-2 border-gray-200 dark:border-gray-600 flex items-center justify-center text-gray-600 dark:text-gray-300 font-semibold text-2xl">
                  {fullName?.[0] || user?.user_metadata?.full_name?.[0] || user?.email?.[0]?.toUpperCase() || 'U'}
                </div>
              )}
              <div>
                <input
                  type="file"
                  accept="image/jpeg,image/jpg,image/png"
                  onChange={handlePhotoUpload}
                  className="hidden"
                  id="avatar-upload"
                  disabled={isUploadingAvatar}
                />
                <label
                  htmlFor="avatar-upload"
                  className={`inline-block font-medium py-2 px-4 rounded-lg transition-colors cursor-pointer ${
                    !isUploadingAvatar
                      ? 'bg-purple-600 hover:bg-purple-700 text-white'
                      : 'bg-gray-300 dark:bg-gray-600 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                  }`}
                >
                  {isUploadingAvatar ? 'Uploading...' : 'Upload Photo'}
                </label>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">JPG, PNG up to 2MB</p>
                {avatarUrl && (
                  <button
                    onClick={() => {
                      setAvatarUrl('');
                      setMessage('✅ Photo removed!');
                      setTimeout(() => setMessage(''), 3000);
                    }}
                    className="text-sm text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 mt-1 block"
                  >
                    Remove Photo
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Preferences */}
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-6">Preferences</h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Timezone
                </label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                >
                  <option value="UTC">UTC</option>
                  <option value="America/New_York">Eastern Time</option>
                  <option value="America/Los_Angeles">Pacific Time</option>
                  <option value="Europe/London">London</option>
                  <option value="Europe/Paris">Paris</option>
                  <option value="Asia/Tokyo">Tokyo</option>
                  <option value="Australia/Sydney">Sydney</option>
                </select>
              </div>
              

            </div>
          </div>

          {/* Security */}
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
            <div className="flex items-center mb-6">
              <Shield className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Security</h3>
            </div>
            
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-medium text-gray-900 dark:text-gray-100">Active Sessions</h4>
                  <p className="text-sm text-gray-500 dark:text-gray-400">Manage devices and sessions</p>
                </div>
                <button 
                  onClick={() => {
                    fetchActiveSessions();
                    setShowActiveSessions(true);
                  }}
                  className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg transition-colors"
                >
                  Manage
                </button>
              </div>
            </div>
          </div>

          {/* Danger Zone */}
          <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-6">
            <h3 className="text-lg font-semibold text-red-800 dark:text-red-300 mb-4">Danger Zone</h3>
            
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-medium text-red-800 dark:text-red-300">Export Account Data</h4>
                  <p className="text-sm text-red-600 dark:text-red-400">Download all your data</p>
                </div>
                <button 
                  onClick={() => setShowExportData(true)}
                  disabled={isExporting}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isExporting ? 'Exporting...' : 'Export'}
                </button>
              </div>
              
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-medium text-red-800 dark:text-red-300">Delete Account</h4>
                  <p className="text-sm text-red-600 dark:text-red-400">Permanently delete your account and all data</p>
                </div>
                <button 
                  onClick={() => setShowDeleteAccount(true)}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>

          {/* Login History Modal */}
          {showActiveSessions && (
            <div className="fixed inset-0 bg-white bg-opacity-70 flex items-center justify-center z-[9999]">
              <div className="bg-white dark:bg-gray-800 rounded-xl p-6 max-w-2xl w-full mx-4 max-h-[80vh] overflow-y-auto">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Active Sessions</h3>
                  <button
                    onClick={() => setShowActiveSessions(false)}
                    className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                
                {isLoadingSessions ? (
                  <div className="flex items-center justify-center py-8">
                    <RefreshCw className="w-6 h-6 animate-spin text-purple-600" />
                    <span className="ml-2 text-gray-600 dark:text-gray-400">Loading...</span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {activeSessions.map((session) => (
                      <div key={session.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                        <div className="flex items-center space-x-3">
                          {session.device_type === 'Desktop' ? (
                            <Monitor className="w-5 h-5 text-gray-500" />
                          ) : (
                            <Smartphone className="w-5 h-5 text-gray-500" />
                          )}
                          <div>
                            <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                              {session.browser} on {session.os}
                              {session.current && (
                                <span className="ml-2 px-2 py-1 text-xs bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200 rounded">
                                  Current
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                              Last active: {new Date(session.last_active).toLocaleString()}
                            </p>
                          </div>
                        </div>
                        <div className="text-right text-xs text-gray-500 dark:text-gray-400">
                          <div className="flex items-center space-x-1">
                            <MapPin className="w-3 h-3" />
                            <span>{session.location}</span>
                          </div>
                          {!session.current && (
                            <button className="mt-1 text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300">
                              Revoke
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Export Data Confirmation Modal */}
          {showExportData && (
            <div className="fixed inset-0 bg-white bg-opacity-70 flex items-center justify-center z-[9999]">
              <div className="bg-white dark:bg-gray-800 rounded-xl p-6 max-w-md w-full mx-4">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Export Account Data</h3>
                  <button
                    onClick={() => setShowExportData(false)}
                    className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                
                <div className="mb-6">
                  <div className="flex items-center mb-3">
                    <Download className="w-5 h-5 text-blue-600 mr-2" />
                    <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                      Download your data
                    </span>
                  </div>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                    This will download a JSON file containing your profile information, voice agents, and account data.
                  </p>
                  
                  <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-3">
                    <p className="text-xs text-blue-800 dark:text-blue-200">
                      <strong>What's included:</strong><br />
                      • Profile information<br />
                      • Voice agent configurations<br />
                      • Account metadata<br />
                      • Creation and login dates
                    </p>
                  </div>
                </div>
                
                <div className="flex space-x-3">
                  <button
                    onClick={() => setShowExportData(false)}
                    className="flex-1 px-4 py-2 bg-gray-200 hover:bg-gray-300 dark:bg-gray-600 dark:hover:bg-gray-500 text-gray-800 dark:text-gray-200 rounded-lg transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={exportAccountData}
                    disabled={isExporting}
                    className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isExporting ? 'Exporting...' : 'Export'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Delete Account Confirmation Modal */}
          {showDeleteAccount && (
            <div className="fixed inset-0 bg-white bg-opacity-70 flex items-center justify-center z-[9999]">
              <div className="bg-white dark:bg-gray-800 rounded-xl p-6 max-w-md w-full mx-4">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-red-800 dark:text-red-300">Delete Account</h3>
                  <button
                    onClick={() => {
                      setShowDeleteAccount(false);
                      setDeleteConfirmText('');
                    }}
                    className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                
                <div className="mb-6">
                  <div className="flex items-center mb-3">
                    <AlertTriangle className="w-5 h-5 text-red-600 mr-2" />
                    <span className="text-sm font-medium text-red-800 dark:text-red-300">
                      Permanent Action
                    </span>
                  </div>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                    This action cannot be undone. This will permanently delete your account and remove all your data from our servers.
                  </p>
                  
                  <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3 mb-4">
                    <p className="text-xs text-red-800 dark:text-red-200">
                      <strong>This will delete:</strong><br />
                      • Your profile and account data<br />
                      • All voice agents and configurations<br />
                      • Widget integrations<br />
                      • Conversation history
                    </p>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Type <code className="bg-gray-100 dark:bg-gray-700 px-1 rounded">DELETE</code> to confirm:
                    </label>
                    <input
                      type="text"
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      className="w-full px-3 py-2 border border-red-300 dark:border-red-600 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                      placeholder="Type DELETE"
                    />
                  </div>
                </div>
                
                <div className="flex space-x-3">
                  <button
                    onClick={() => {
                      setShowDeleteAccount(false);
                      setDeleteConfirmText('');
                    }}
                    className="flex-1 px-4 py-2 bg-gray-200 hover:bg-gray-300 dark:bg-gray-600 dark:hover:bg-gray-500 text-gray-800 dark:text-gray-200 rounded-lg transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={deleteAccount}
                    disabled={isDeleting || deleteConfirmText !== 'DELETE'}
                    className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isDeleting ? 'Deleting...' : 'Delete Account'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function AgentSection({ settings, updateSetting, saveSettings, isSaving, setActiveSection }: {
  settings: AgentSettings;
  updateSetting: (key: string, value: any) => void;
  saveSettings: () => void;
  isSaving: boolean;
  setActiveSection: React.Dispatch<React.SetStateAction<DashboardSection>>;
}) {
  const [speechRate, setSpeechRate] = useState(settings.speechRate || 'normal');
  const [language, setLanguage] = useState(settings.language || 'en-US');
  const [widgetPreview, setWidgetPreview] = useState('');

  // Initialize state from settings when they change
  useEffect(() => {
    setSpeechRate(settings.speechRate || 'normal');
    setLanguage(settings.language || 'en-US');
  }, [settings]);

  // Generate widget code for preview
  const generateWidgetCode = () => {
    const companyName = settings.domain ? 
      settings.domain.replace(/^www\./, '').replace(/\.(com|org|net|io|co|ai)$/, '') : 
      'AI Assistant';
    
    return `<vapi-widget 
  mode="voice" 
  theme="${settings.customization?.theme || 'light'}" 
  base-color="#ffffff" 
  accent-color="#7e04ad" 
  button-base-color="#000000" 
  button-accent-color="#ffffff" 
  radius="large" 
  size="compact" 
  position="${settings.customization?.position || 'bottom-right'}" 
  main-label="Talk with ${companyName}" 
  start-button-text="Start" 
  end-button-text="End Call" 
  voice-empty-message="Powered by Talk AI"
  require-consent="true" 
  local-storage-key="talkai_widget_consent" 
  show-transcript="true" 
  public-key="${import.meta.env.VITE_VAPI_PUBLIC_KEY || '17d89902-07c5-4a12-bb43-3ab0e95c525f'}" 
  assistant-id="${settings.assistantId}">
</vapi-widget>
<script src="https://unpkg.com/@vapi-ai/client-sdk-react/dist/embed/widget.umd.js" async type="text/javascript"></script>`;
  };

  // Update widget preview when customization changes
  useEffect(() => {
    setWidgetPreview(generateWidgetCode());
  }, [settings.customization, settings.domain, settings.assistantId]);

  const copyWidgetCode = async () => {
    try {
      await navigator.clipboard.writeText(widgetPreview);
      // You could add a toast notification here
      console.log('Widget code copied to clipboard!');
    } catch (error) {
      console.error('Failed to copy:', error);
    }
  };

  // Enhanced save function that includes new voice settings
  const handleSave = async () => {
    // Update the settings with current state before saving
    updateSetting('speechRate', speechRate);
    updateSetting('language', language);
    
    // Call the original save function
    await saveSettings();
  };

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
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              The domain where your voice assistant will be active
            </p>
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
              <option value="female">Sarah (Female, Professional)</option>
              <option value="male">James (Male, Friendly)</option>
              <option value="emma">Emma (Female, Warm)</option>
            </select>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Choose the voice personality for your assistant
            </p>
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

        {/* Assistant ID Display */}
        <div className="mt-4">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Assistant ID
          </label>
          <div className="flex items-center space-x-2">
            <input
              type="text"
              value={settings.assistantId || 'Not available'}
              disabled
              className="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-600 text-gray-500 dark:text-gray-400 font-mono text-sm"
            />
            <button
              onClick={() => {
                if (settings.assistantId) {
                  navigator.clipboard.writeText(settings.assistantId);
                }
              }}
              className="px-3 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg transition-colors"
            >
              Copy
            </button>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            Your unique VAPI assistant identifier (read-only)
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
            <select 
              value={speechRate}
              onChange={(e) => setSpeechRate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="slow">Slow (0.8x)</option>
              <option value="normal">Normal (1.0x)</option>
              <option value="fast">Fast (1.2x)</option>
            </select>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Controls how fast the voice speaks
            </p>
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
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Personality and tone of voice interactions
            </p>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Language
            </label>
            <select 
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="en-US">English (US)</option>
              <option value="en-GB" disabled className="text-gray-400">English (UK) - Coming Soon</option>
              <option value="es-ES" disabled className="text-gray-400">Spanish - Coming Soon</option>
              <option value="fr-FR" disabled className="text-gray-400">French - Coming Soon</option>
              <option value="de-DE" disabled className="text-gray-400">German - Coming Soon</option>
            </select>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              More languages coming soon
            </p>
          </div>
        </div>
      </div>



      {/* Save Button */}
      <div className="flex justify-end">
        <button
          onClick={handleSave}
          disabled={isSaving}
          className="bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium py-3 px-6 rounded-lg transition-colors flex items-center"
        >
          {isSaving ? (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
              Saving...
            </>
          ) : (
            'Save Changes'
          )}
        </button>
      </div>

      {/* Widget Playground Reference */}
      <div className="bg-purple-50 dark:bg-purple-900/20 rounded-xl p-6 border border-purple-200 dark:border-purple-800">
        <div className="flex items-start">
          <Palette className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-3 mt-0.5" />
          <div>
            <h4 className="font-medium text-purple-900 dark:text-purple-100 mb-2">Widget Customization Available</h4>
            <p className="text-sm text-purple-800 dark:text-purple-200 mb-3">
              Visit the <strong>Widget Playground</strong> section to customize your widget's appearance, behavior, and generate embed code.
            </p>
            <button
              onClick={() => setActiveSection('widget')}
              className="bg-purple-600 hover:bg-purple-700 text-white font-medium py-2 px-4 rounded-lg transition-colors text-sm"
            >
              Go to Widget Playground →
            </button>
          </div>
        </div>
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
        <div className="fixed inset-0 bg-white bg-opacity-70 flex items-center justify-center p-4 z-[9999]">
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

function SettingsSection({ signOut }: {
  signOut: () => void;
}) {
  const [darkMode, setDarkMode] = useState(false);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [smsNotifications, setSmsNotifications] = useState(false);
  const [isLoadingPortal, setIsLoadingPortal] = useState(false);
  const { user, session } = useAuth();

  // Function to open Stripe Customer Portal
  const openCustomerPortal = async () => {
    setIsLoadingPortal(true);
    
    try {
      if (!session?.access_token) {
        throw new Error('Not authenticated');
      }

      // Use relative path in development (Vite proxy) or absolute URL in production
      const isDevelopment = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      const apiUrl = isDevelopment 
        ? '/api/stripe/customer-portal'  // Uses Vite proxy to localhost:8787
        : `${import.meta.env.VITE_API_BASE_URL || 'https://api.talkai.au'}/api/stripe/customer-portal`;
      
      console.log('Making customer portal request to:', apiUrl);
      
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          returnUrl: `${window.location.origin}/dashboard?section=settings`
        })
      });

      console.log('Customer portal response:', response.status, response.statusText);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to access billing portal');
      }

      const data = await response.json();
      
      // Open Stripe Customer Portal in new tab
      window.open(data.portalUrl, '_blank');
      
    } catch (error) {
      console.error('Error opening customer portal:', error);
      
      // More user-friendly error messages
      let errorMessage = 'Unknown error occurred';
      
      if (error instanceof Error) {
        if (error.message.includes('No active subscription found')) {
          errorMessage = 'No billing information found. This may be because your account was created before our billing integration. Please contact support for assistance.';
        } else if (error.message.includes('No Stripe customer found')) {
          errorMessage = 'Your account is not yet linked to our billing system. Please contact support or complete a new subscription flow.';
        } else if (error.message.includes('Not authenticated')) {
          errorMessage = 'Please sign in again to access billing features.';
        } else {
          errorMessage = error.message;
        }
      }
      
      alert(`Billing Portal Access: ${errorMessage}`);
    } finally {
      setIsLoadingPortal(false);
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* Plan & Billing */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Star className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Plan & Billing</h3>
        </div>
        
        <div className="space-y-4">
          <div className="bg-gradient-to-r from-purple-50 to-indigo-50 dark:from-purple-900/20 dark:to-indigo-900/20 rounded-lg p-6 border border-purple-200 dark:border-purple-800">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h4 className="font-medium text-purple-900 dark:text-purple-100 text-lg">Stripe Customer Portal</h4>
                <p className="text-sm text-purple-700 dark:text-purple-300 mt-1">
                  Securely manage your subscription, billing, and payment methods
                </p>
              </div>
              <div className="flex flex-col items-end space-y-2">
                <button
                  onClick={openCustomerPortal}
                  disabled={isLoadingPortal}
                  className="bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium py-3 px-6 rounded-lg transition-colors flex items-center"
                >
                  {isLoadingPortal ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      Opening...
                    </>
                  ) : (
                    <>
                      <span>Manage Billing</span>
                      <svg className="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-2M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                    </>
                  )}
                </button>
              </div>
            </div>  
            </div>         
          <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4 border border-blue-200 dark:border-blue-800">
            <div className="flex items-start">
              <div className="w-4 h-4 bg-blue-600 rounded-full mr-3 mt-0.5 flex-shrink-0"></div>
              <div>
                <h5 className="font-medium text-blue-800 dark:text-blue-200 mb-1">Secure Billing Portal</h5>
                <p className="text-sm text-blue-700 dark:text-blue-300">
                  Your billing is managed through Stripe's secure Customer Portal. This ensures your payment information
                  remains safe and gives you full control over your subscription.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Team & Access */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <User className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Team & Access</h3>
        </div>
        
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100">Team Members</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">1 of 5 seats used</p>
            </div>
            <button className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-colors">
              Invite Users
            </button>
          </div>
          
          <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-full bg-purple-500 flex items-center justify-center text-white text-sm font-medium">
                  J
                </div>
                <div>
                  <p className="font-medium text-gray-900 dark:text-gray-100">Jonas Massie</p>
                  <p className="text-sm text-gray-500 dark:text-gray-400">jonasmassie@esplanade.ai • Owner</p>
                </div>
              </div>
              <select className="px-3 py-1 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100">
                <option>Owner</option>
                <option>Admin</option>
                <option>Member</option>
              </select>
            </div>
          </div>
          
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100">Role Management</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">Configure permissions for team members</p>
            </div>
            <button className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg transition-colors">
              Configure
            </button>
          </div>
        </div>
      </div>

      {/* Security & API */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Shield className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Security & API</h3>
        </div>
        
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100">API Keys</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">Manage API access for integrations</p>
            </div>
            <button className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-colors">
              Manage Keys
            </button>
          </div>
          
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100">Webhooks</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">Configure webhook endpoints for events</p>
            </div>
            <button className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg transition-colors">
              Configure
            </button>
          </div>
        </div>
      </div>

      {/* App Preferences */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Settings className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">App Preferences</h3>
        </div>
        
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100">Dark Mode</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">Toggle dark/light theme</p>
            </div>
            <button
              onClick={() => setDarkMode(!darkMode)}
              className={`relative w-12 h-6 rounded-full transition-colors ${
                darkMode ? 'bg-purple-600' : 'bg-gray-300'
              }`}
            >
              <div
                className={`absolute w-5 h-5 bg-white rounded-full top-0.5 transition-transform ${
                  darkMode ? 'translate-x-6' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
          
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100">Email Notifications</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">Receive updates via email</p>
            </div>
            <button
              onClick={() => setEmailNotifications(!emailNotifications)}
              className={`relative w-12 h-6 rounded-full transition-colors ${
                emailNotifications ? 'bg-purple-600' : 'bg-gray-300'
              }`}
            >
              <div
                className={`absolute w-5 h-5 bg-white rounded-full top-0.5 transition-transform ${
                  emailNotifications ? 'translate-x-6' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
          
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100">SMS Notifications</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">Receive alerts via SMS</p>
            </div>
            <button
              onClick={() => setSmsNotifications(!smsNotifications)}
              className={`relative w-12 h-6 rounded-full transition-colors ${
                smsNotifications ? 'bg-purple-600' : 'bg-gray-300'
              }`}
            >
              <div
                className={`absolute w-5 h-5 bg-white rounded-full top-0.5 transition-transform ${
                  smsNotifications ? 'translate-x-6' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
          
          <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
            <h5 className="font-medium text-gray-900 dark:text-gray-100 mb-3">Email Preferences</h5>
            <div className="space-y-2">
              <label className="flex items-center">
                <input type="checkbox" defaultChecked className="rounded border-gray-300 text-purple-600 focus:ring-purple-500" />
                <span className="ml-2 text-sm text-gray-700 dark:text-gray-300">Account updates</span>
              </label>
              <label className="flex items-center">
                <input type="checkbox" defaultChecked className="rounded border-gray-300 text-purple-600 focus:ring-purple-500" />
                <span className="ml-2 text-sm text-gray-700 dark:text-gray-300">Usage alerts</span>
              </label>
              <label className="flex items-center">
                <input type="checkbox" className="rounded border-gray-300 text-purple-600 focus:ring-purple-500" />
                <span className="ml-2 text-sm text-gray-700 dark:text-gray-300">Marketing emails</span>
              </label>
              <label className="flex items-center">
                <input type="checkbox" defaultChecked className="rounded border-gray-300 text-purple-600 focus:ring-purple-500" />
                <span className="ml-2 text-sm text-gray-700 dark:text-gray-300">Security alerts</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Data & Privacy */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-6">Data & Privacy</h3>
        
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
          <h5 className="font-medium text-blue-800 dark:text-blue-300 mb-2">Privacy & Terms</h5>
          <div className="space-y-2">
            <a href="#" className="block text-sm text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300">
              Privacy Policy
            </a>
            <a href="#" className="block text-sm text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300">
              Terms of Service
            </a>
            <a href="#" className="block text-sm text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300">
              Data Processing Agreement
            </a>
          </div>
        </div>
      </div>

      {/* Account Actions */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-6">Account Actions</h3>
        
        <div className="space-y-4">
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

function WidgetSection({ settings }: { settings: AgentSettings }) {
  // Widget settings state
  const [widgetSettings, setWidgetSettings] = useState({
    mode: 'voice',
    theme: 'light',
    baseColor: '#ffffff',
    accentColor: '#7e04ad',
    buttonBaseColor: '#000000',
    buttonAccentColor: '#ffffff',
    position: 'bottom-right',
    radius: 'large',
    size: 'compact',
    mainLabel: '',
    startButtonText: 'Start',
    endButtonText: 'End Call',
    termsContent: ''
  });

  // Initialize widget settings from existing settings
  useEffect(() => {
    if (settings) {
      const companyName = settings.domain ? 
        settings.domain.replace(/^www\./, '').replace(/\.(com|org|net|io|co|ai)$/, '') : 
        'AI Assistant';
      
      setWidgetSettings(prev => ({
        ...prev,
        mainLabel: `Talk with ${companyName}`,
        theme: settings.customization?.theme || 'light',
        position: settings.customization?.position || 'bottom-right'
      }));
    }
  }, [settings]);

  const updateWidgetSetting = (key: string, value: any) => {
    setWidgetSettings(prev => ({
      ...prev,
      [key]: value
    }));
  };

  // Generate widget code
  const generateWidgetCode = () => {
    const publicKey = import.meta.env.VITE_VAPI_PUBLIC_KEY || '17d89902-07c5-4a12-bb43-3ab0e95c525f';
    
    return `<vapi-widget 
  mode="${widgetSettings.mode}" 
  theme="${widgetSettings.theme}" 
  base-color="${widgetSettings.baseColor}" 
  accent-color="${widgetSettings.accentColor}" 
  button-base-color="${widgetSettings.buttonBaseColor}" 
  button-accent-color="${widgetSettings.buttonAccentColor}" 
  radius="${widgetSettings.radius}" 
  size="${widgetSettings.size}" 
  position="${widgetSettings.position}" 
  main-label="${widgetSettings.mainLabel}" 
  start-button-text="${widgetSettings.startButtonText}" 
  end-button-text="${widgetSettings.endButtonText}" 
  voice-empty-message="Powered by Talk AI"
  require-consent="true" 
  local-storage-key="talkai_widget_consent" 
  show-transcript="true" 
  public-key="${publicKey}" 
  assistant-id="${settings?.assistantId || ''}">
</vapi-widget>
<script src="https://unpkg.com/@vapi-ai/client-sdk-react/dist/embed/widget.umd.js" async type="text/javascript"></script>`;
  };

  const copyWidgetCode = async () => {
    try {
      await navigator.clipboard.writeText(generateWidgetCode());
      console.log('Widget code copied to clipboard!');
    } catch (error) {
      console.error('Failed to copy:', error);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Widget Preview & Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Widget Info */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center mb-4">
            <Play className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Live Widget Preview</h3>
          </div>
          
          {settings?.assistantId ? (
            <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
              <div className="flex items-start">
                <div className="w-4 h-4 bg-blue-600 rounded-full mr-3 mt-0.5"></div>
                <div>
                  <h4 className="font-medium text-blue-800 dark:text-blue-200 mb-1">Widget Active</h4>
                  <p className="text-sm text-blue-700 dark:text-blue-300">
                    Your widget is now live on this page in the <strong>{widgetSettings.position}</strong> position. 
                    Customize the settings below to see real-time changes!
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-gray-50 dark:bg-gray-900/50 rounded-lg p-6 text-center">
              <Bot className="w-12 h-12 mx-auto mb-3 text-gray-400" />
              <h4 className="font-medium text-gray-700 dark:text-gray-300 mb-2">No Assistant Configured</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Configure your Voice Agent first to see the live widget
              </p>
            </div>
          )}

          {/* Render the actual widget */}
          {settings?.assistantId && (
            <VapiWidgetPreview 
              settings={{
                ...widgetSettings,
                publicKey: import.meta.env.VITE_VAPI_PUBLIC_KEY || '17d89902-07c5-4a12-bb43-3ab0e95c525f',
                assistantId: settings.assistantId,
                requireConsent: true,
                localStorageKey: 'talkai_widget_consent',
                showTranscript: true
              }}
            />
          )}
        </div>

        {/* Mode Selection */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center mb-6">
            <Volume2 className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Mode</h3>
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={() => updateWidgetSetting('mode', 'voice')}
              className={`p-4 rounded-lg border-2 transition-colors ${
                widgetSettings.mode === 'voice'
                  ? 'border-purple-500 bg-purple-50 dark:bg-purple-900/20'
                  : 'border-gray-200 dark:border-gray-600 hover:border-gray-300 dark:hover:border-gray-500'
              }`}
            >
              <div className="text-center">
                <Volume2 className="w-8 h-8 mx-auto mb-2 text-purple-600 dark:text-purple-400" />
                <div className="font-medium text-gray-900 dark:text-gray-100">Voice</div>
                <div className="text-sm text-gray-500 dark:text-gray-400">Audio conversations</div>
              </div>
            </button>
            
            <button
              onClick={() => updateWidgetSetting('mode', 'text')}
              className={`p-4 rounded-lg border-2 transition-colors ${
                widgetSettings.mode === 'text'
                  ? 'border-purple-500 bg-purple-50 dark:bg-purple-900/20'
                  : 'border-gray-200 dark:border-gray-600 hover:border-gray-300 dark:hover:border-gray-500'
              }`}
            >
              <div className="text-center">
                <MessageCircle className="w-8 h-8 mx-auto mb-2 text-purple-600 dark:text-purple-400" />
                <div className="font-medium text-gray-900 dark:text-gray-100">Text</div>
                <div className="text-sm text-gray-500 dark:text-gray-400">Text-based chat</div>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/*   bed Code */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Code className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Widget Embed Code</h3>
        </div>
        
        <div className="bg-gray-900 rounded-lg p-4 h-32 overflow-y-auto mb-4">
          <code className="text-green-400 text-xs font-mono whitespace-pre-wrap break-all">
            {generateWidgetCode()}
          </code>
        </div>
        
        <div className="flex space-x-2">
          <button
            onClick={copyWidgetCode}
            className="flex-1 bg-gray-600 hover:bg-gray-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
          >
            Copy Code
          </button>
          <button
            onClick={() => {
              const blob = new Blob([generateWidgetCode()], { type: 'text/html' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'talkai-widget.html';
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="bg-purple-600 hover:bg-purple-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
          >
            ⬇ Download
          </button>
        </div>
      </div>

      {/* Appearance */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Palette className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Appearance</h3>
        </div>
        
        <div className="space-y-4">
          {/* Theme */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Theme
            </label>
            <select
              value={widgetSettings.theme}
              onChange={(e) => updateWidgetSetting('theme', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
              <option value="modern">Modern</option>
            </select>
          </div>

          {/* Colors */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Base Color
              </label>
              <input
                type="color"
                value={widgetSettings.baseColor}
                onChange={(e) => updateWidgetSetting('baseColor', e.target.value)}
                className="w-full h-10 border border-gray-300 dark:border-gray-600 rounded-lg"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Accent Color
              </label>
              <input
                type="color"
                value={widgetSettings.accentColor}
                onChange={(e) => updateWidgetSetting('accentColor', e.target.value)}
                className="w-full h-10 border border-gray-300 dark:border-gray-600 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Button Base Color
              </label>
              <input
                type="color"
                value={widgetSettings.buttonBaseColor}
                onChange={(e) => updateWidgetSetting('buttonBaseColor', e.target.value)}
                className="w-full h-10 border border-gray-300 dark:border-gray-600 rounded-lg"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Button Accent Color
              </label>
              <input
                type="color"
                value={widgetSettings.buttonAccentColor}
                onChange={(e) => updateWidgetSetting('buttonAccentColor', e.target.value)}
                className="w-full h-10 border border-gray-300 dark:border-gray-600 rounded-lg"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Layout */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Globe className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Layout</h3>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Position
            </label>
            <select
              value={widgetSettings.position}
              onChange={(e) => updateWidgetSetting('position', e.target.value)}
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
              Radius
            </label>
            <select
              value={widgetSettings.radius}
              onChange={(e) => updateWidgetSetting('radius', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="none">None</option>
              <option value="small">Small</option>
              <option value="medium">Medium</option>
              <option value="large">Large</option>
            </select>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Size
            </label>
            <select
              value={widgetSettings.size}
              onChange={(e) => updateWidgetSetting('size', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="tiny">Tiny</option>
              <option value="compact">Compact</option>
              <option value="full">Full</option>
            </select>
          </div>
        </div>
      </div>

      {/* Text and Labels */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <FileText className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Text and Labels</h3>
        </div>
        
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Main Label
            </label>
            <input
              type="text"
              value={widgetSettings.mainLabel}
              onChange={(e) => updateWidgetSetting('mainLabel', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              placeholder="Talk with AI Assistant"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Start Button Text
              </label>
              <input
                type="text"
                value={widgetSettings.startButtonText}
                onChange={(e) => updateWidgetSetting('startButtonText', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                placeholder="Start"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                End Button Text <span className="text-gray-400 text-xs">(optional)</span>
              </label>
              <input
                type="text"
                value={widgetSettings.endButtonText}
                onChange={(e) => updateWidgetSetting('endButtonText', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                placeholder="End Call"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Legal and Consent */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Shield className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Legal and Consent</h3>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Terms Content
          </label>
          <textarea
            value={widgetSettings.termsContent}
            onChange={(e) => updateWidgetSetting('termsContent', e.target.value)}
            rows={4}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            placeholder='By clicking "Agree", each time I interact with this AI agent, I consent to the recording, storage, and sharing of my communications with third-party service providers, and as otherwise described in our Terms of Service.'
          />
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            This text will be shown to users when consent is required
          </p>
        </div>
      </div>
    </div>
  );
} 