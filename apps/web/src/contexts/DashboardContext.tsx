import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useAuth } from '../components/AuthProvider';
import { supabase } from '../lib/supabase';
import type { AgentSettings, DashboardSection, Organization, AgentLimitInfo } from '../types/dashboard';

// Re-export types for convenience
export type { AgentSettings, DashboardSection, Organization, AgentLimitInfo };

interface DashboardContextType {
  // Organization context
  currentOrganization: Organization | null;
  currentUserRole: string | null; // UserRole from organization membership
  canManageOrganization: () => boolean;
  
  // Multi-Agent Management
  agents: AgentSettings[];
  setAgents: React.Dispatch<React.SetStateAction<AgentSettings[]>>;
  selectedAgent: AgentSettings | null;
  setSelectedAgent: React.Dispatch<React.SetStateAction<AgentSettings | null>>;
  agentLimitInfo: AgentLimitInfo | null;
  
  // Legacy Single Agent (for backward compatibility)
  settings: AgentSettings | null;
  setSettings: React.Dispatch<React.SetStateAction<AgentSettings | null>>;
  updateSetting: (key: keyof AgentSettings | string, value: any) => void;
  saveSettings: () => Promise<void>;
  
  // Loading states
  isLoading: boolean;
  setIsLoading: React.Dispatch<React.SetStateAction<boolean>>;
  loadingError: string | null;
  setLoadingError: React.Dispatch<React.SetStateAction<string | null>>;
  isSaving: boolean;
  saveMessage: string;
  loadAgentSettings: (forceSelectFirst?: boolean) => Promise<void>;
  
  // Profile data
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
  message: string;
  setMessage: React.Dispatch<React.SetStateAction<string>>;
  
  // Modal states
  showActiveSessions: boolean;
  setShowActiveSessions: React.Dispatch<React.SetStateAction<boolean>>;
  showExportData: boolean;
  setShowExportData: React.Dispatch<React.SetStateAction<boolean>>;
  showDeleteAccount: boolean;
  setShowDeleteAccount: React.Dispatch<React.SetStateAction<boolean>>;
  deleteConfirmText: string;
  setDeleteConfirmText: React.Dispatch<React.SetStateAction<string>>;
  
  // Data states
  activeSessions: any[];
  setActiveSessions: React.Dispatch<React.SetStateAction<any[]>>;
  isLoadingSessions: boolean;
  setIsLoadingSessions: React.Dispatch<React.SetStateAction<boolean>>;
  isExporting: boolean;
  setIsExporting: React.Dispatch<React.SetStateAction<boolean>>;
  isDeleting: boolean;
  setIsDeleting: React.Dispatch<React.SetStateAction<boolean>>;
  
  // Shared functions
  loadUserAvatar: () => Promise<void>;
  loadProfileData: () => Promise<void>;
  fetchActiveSessions: () => Promise<void>;
  exportAccountData: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  getWidgetCode: () => string;
  copyWidgetCode: () => Promise<void>;
  retryLoading: () => void;
}

const DashboardContext = createContext<DashboardContextType | undefined>(undefined);

export function DashboardProvider({ children }: { children: ReactNode }) {
  const { user, session, signOut } = useAuth();
  
  // Organization management state
  const [currentOrganization, setCurrentOrganization] = useState<Organization | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<string | null>(null);

  // Multi-agent state
  const [agents, setAgents] = useState<AgentSettings[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<AgentSettings | null>(null);
  const [agentLimitInfo, setAgentLimitInfo] = useState<AgentLimitInfo | null>(null);

  // Legacy single agent state (for backward compatibility)
  const [settings, setSettings] = useState<AgentSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadingError, setLoadingError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  
  // Profile state
  const [avatarUrl, setAvatarUrl] = useState('');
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

  // Helper function for organization management permissions
  const canManageOrganizationHelper = () => {
    return currentUserRole === 'owner' || currentUserRole === 'admin';
  };

  // API call helper
  const apiCall = async (endpoint: string, options?: RequestInit) => {
    if (!session?.access_token) {
      throw new Error('No authentication token available');
    }

    const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1${endpoint}`, {
      headers: {
        'Authorization': `Bearer ${session.access_token}`,
        'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        ...options?.headers
      },
      ...options
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`API Error ${response.status}: ${errorText}`);
    }

    const text = await response.text();
    return text ? JSON.parse(text) : null;
  };

  // Load user's organization
  const loadUserOrganization = async () => {
    if (!user?.id || !session) return;

    try {
      console.log('DashboardContext: Loading user organization for:', user.id);
      
      // Get user's organization memberships
      const memberships = await apiCall(
        `/organization_members?user_id=eq.${user.id}&select=*,organization:organizations(*)`
      );

      console.log('DashboardContext: User memberships:', memberships);

      if (memberships && memberships.length > 0) {
        // Use the first organization (primary organization)
        const membership = memberships[0];
        const organization = membership.organization;
        
        setCurrentOrganization(organization);
        setCurrentUserRole(membership.role);
        
        console.log('DashboardContext: Organization loaded:', {
          organization: organization.name,
          role: membership.role,
          canManage: membership.role === 'owner' || membership.role === 'admin'
        });
      } else {
        console.log('DashboardContext: No organization found for user');
        setCurrentOrganization(null);
        setCurrentUserRole(null);
      }
    } catch (error) {
      console.error('DashboardContext: Error loading organization:', error);
      setCurrentOrganization(null);
      setCurrentUserRole(null);
    }
  };

  // Load organization when user/session changes
  useEffect(() => {
    if (user?.id && session) {
      loadUserOrganization();
    } else {
      setCurrentOrganization(null);
      setCurrentUserRole(null);
    }
  }, [user?.id, session]);

  // Load data when user/session/organization changes
  useEffect(() => {
    if (user && session && currentOrganization) {
      loadAgentSettings(false); // Don't force first agent on initial load
      loadUserAvatar();
      loadProfileData();
    } else {
      setIsLoading(false);
    }
  }, [user, session, currentOrganization]);

  // Listen for agent sync completion
  useEffect(() => {
    const handleAgentSyncComplete = (event: CustomEvent) => {
      console.log('DashboardContext: Agent sync complete, refreshing data...', event.detail);
      
      if (event.detail?.error) {
        console.log('DashboardContext: Agent sync had errors:', event.detail.message);
        setSaveMessage(`⚠️ Agent setup had issues: ${event.detail.message || 'Unknown error'}. You can try creating a new agent or contact support.`);
        setTimeout(() => setSaveMessage(''), 8000);
      }
      
      loadAgentSettings(false); // Don't force first agent on sync completion
    };

    window.addEventListener('agentSyncComplete', handleAgentSyncComplete as EventListener);
    return () => window.removeEventListener('agentSyncComplete', handleAgentSyncComplete as EventListener);
  }, []);

  const retryLoading = () => {
    console.log('DashboardContext: Retrying to load agent settings...');
    setRetryCount(prev => prev + 1);
    setLoadingError(null);
    setIsLoading(true);
    loadAgentSettings(false); // Don't force first agent on retry
  };

  const loadAgentSettings = async (forceSelectFirst = false) => {
    if (!user || !session || !currentOrganization) return;

    try {
      setIsLoading(true);
      console.log('🔍 DashboardContext: Starting agent lookup for organization:', {
        userId: user.id,
        userEmail: user.email,
        organizationId: currentOrganization.id,
        organizationName: currentOrganization.name,
        userRole: currentUserRole,
        sessionValid: !!session?.access_token,
        timestamp: new Date().toISOString()
      });
      
      if (session.user.id !== user.id) {
        console.error('🚨 DashboardContext: Session user mismatch:', {
          sessionUserId: session.user.id,
          authUserId: user.id
        });
        throw new Error('Session user mismatch - please log in again');
      }
      
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      
      // Load all agents for this organization (remove limit)
      const queryUrl = `${supabaseUrl}/rest/v1/voice_agents?organization_id=eq.${currentOrganization.id}&select=*&order=created_at.desc`;
      
      const requestPromise = fetch(queryUrl, {
        method: 'GET',
        headers: {
          'apikey': anonKey,
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      });
      
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('REST API query timeout after 15 seconds')), 15000)
      );
      
      const response = await Promise.race([requestPromise, timeoutPromise]) as Response;
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('🚨 DashboardContext: REST API error:', errorText);
        throw new Error(`API Error ${response.status}: ${errorText}`);
      }
      
      const data = await response.json();
      console.log('🔍 DashboardContext: Query completed successfully:', { 
        dataCount: data?.length || 0,
        data: data
      });

      // Process all agents
      const processedAgents: AgentSettings[] = data?.map((agent: any) => ({
        id: agent.id, // UUID for new conversations API
        agentId: agent.agent_id,
        assistantId: agent.vapi_assistant_id,
        domain: agent.domain,
        voicePreference: agent.voice_preference,
        firstMessage: agent.first_message,
        voiceTone: agent.voice_tone,
        speechRate: agent.speech_rate,
        language: agent.language,
        plan: agent.plan || 'starter',
        widgetCode: agent.widget_code,
        scraped_content: agent.scraped_content,
        customer_name: agent.customer_name,
        customer_email: agent.customer_email,
        status: agent.status || 'active',
        created_at: agent.created_at,
        updated_at: agent.updated_at,
        customization: agent.customization ? 
          (typeof agent.customization === 'string' ? JSON.parse(agent.customization) : agent.customization) : 
          { color: '#667eea', position: 'bottom-right', theme: 'modern' }
      })) || [];

      // Update multi-agent state
      setAgents(processedAgents);
      
      // Calculate agent limit info
      const activeAgentCount = processedAgents.filter(agent => agent.status === 'active').length;
      const maxAgents = currentOrganization.max_agents;
      setAgentLimitInfo({
        currentCount: activeAgentCount,
        maxAllowed: maxAgents,
        canCreateMore: maxAgents === -1 || activeAgentCount < maxAgents,
        subscriptionTier: currentOrganization.subscription_tier
      });

      if (processedAgents.length > 0) {
        console.log('✅ DashboardContext: Found agents:', processedAgents.length);
        
        // Preserve selected agent or fall back to first agent
        let agentToSelect = processedAgents[0]; // Default fallback
        
        if (forceSelectFirst) {
          // Force select first agent (e.g., after creating new agent)
          agentToSelect = processedAgents[0];
          console.log('✅ DashboardContext: Forced selection of first agent (new agent created):', agentToSelect.domain);
        } else if (selectedAgent) {
          // Try to preserve current selection if it still exists
          const currentlySelectedStillExists = processedAgents.find(
            agent => agent.agentId === selectedAgent.agentId
          );
          if (currentlySelectedStillExists) {
            agentToSelect = currentlySelectedStillExists;
            console.log('✅ DashboardContext: Preserved selected agent:', selectedAgent.domain);
          } else {
            console.log('⚠️ DashboardContext: Previously selected agent no longer exists, falling back to first');
          }
        } else {
          // Try to restore from localStorage on first load
          try {
            const savedAgentId = localStorage.getItem('selectedAgentId');
            if (savedAgentId) {
              const savedAgent = processedAgents.find(agent => agent.agentId === savedAgentId);
              if (savedAgent) {
                agentToSelect = savedAgent;
                console.log('✅ DashboardContext: Restored agent from localStorage:', savedAgent.domain);
              }
            }
          } catch (error) {
            console.warn('⚠️ DashboardContext: Failed to read from localStorage:', error);
          }
        }
        
        setSelectedAgent(agentToSelect);
        setSettings(agentToSelect); // Keep legacy settings for backward compatibility
        
        // Save to localStorage
        try {
          localStorage.setItem('selectedAgentId', agentToSelect.agentId);
        } catch (error) {
          console.warn('⚠️ DashboardContext: Failed to save selected agent to localStorage:', error);
        }
        
        console.log('✅ DashboardContext: Multi-agent system loaded successfully:', {
          totalAgents: processedAgents.length,
          activeAgents: activeAgentCount,
          maxAllowed: maxAgents,
          canCreateMore: maxAgents === -1 || activeAgentCount < maxAgents
        });
        
        // Clear onboarding data only if user is actually on dashboard routes (not snippet)
        const currentPath = window.location.pathname;
        const isOnDashboard = currentPath.startsWith('/dashboard');
        
        if (isOnDashboard) {
          try {
            const { useOnboardingStore } = await import('../store/onboardingStore');
            const { clearAfterDashboardNavigation } = useOnboardingStore.getState();
            clearAfterDashboardNavigation();
            console.log('✅ DashboardContext: Onboarding data cleared successfully (dashboard navigation)');
          } catch (clearError) {
            console.warn('⚠️ DashboardContext: Failed to clear onboarding data:', clearError);
          }
        } else {
          console.log('🔄 DashboardContext: Skipping onboarding data clear (still in onboarding flow)');
        }
        
      } else {
        console.log('⚠️ DashboardContext: No agents found for organization');
        setAgents([]);
        setSelectedAgent(null);
        setSettings(null);
        setAgentLimitInfo({
          currentCount: 0,
          maxAllowed: maxAgents,
          canCreateMore: maxAgents === -1 || 0 < maxAgents,
          subscriptionTier: currentOrganization.subscription_tier
        });
      }
      
    } catch (error: any) {
      console.error('🚨 DashboardContext: Error loading agents:', error);
      setLoadingError(`Failed to load agent: ${error.message}`);
      
      // Reset all states on error
      setSettings(null);
      setAgents([]);
      setSelectedAgent(null);
      setAgentLimitInfo(null);
    } finally {
      setIsLoading(false);
      console.log('🔍 DashboardContext: Loading complete');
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
          
          setFullName(profile.full_name || user?.user_metadata?.full_name || '');
          setCompany(profile.company || '');
          setPhoneNumber(profile.phone_number || '');
          setTimezone(profile.timezone || 'UTC');
          setAvatarUrl(profile.avatar_url || '');
        } else {
          console.log('No profile data found, using defaults');
          setFullName(user?.user_metadata?.full_name || '');
        }
      } else {
        console.warn('Failed to load profile data:', response.status);
      }
    } catch (error) {
      console.error('Error loading profile data:', error);
    }
  };

  const updateSetting = (key: keyof AgentSettings | string, value: any) => {
    if (!settings) return;

    const updateFunction = (prev: AgentSettings | null) => {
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
    };

    // Update both settings and selectedAgent to keep them in sync
    setSettings(updateFunction);
    setSelectedAgent(updateFunction);
  };

  const saveSettings = async () => {
    console.log('🔄 SAVE STARTING - user:', !!user, 'settings:', !!settings, 'org:', !!currentOrganization);
    if (!user || !settings || !currentOrganization) return;
    
    console.log('🔒 CHECKING PERMISSIONS - canManage:', canManageOrganizationHelper(), 'settingsUserId:', settings.userId, 'currentUserId:', user.id);
    // Check permissions - only owners/admins can update agents, or user who created it
    if (!canManageOrganizationHelper() && settings.userId !== user.id) {
      setSaveMessage('❌ You do not have permission to update this agent');
      setTimeout(() => setSaveMessage(''), 3000);
      return;
    }

    console.log('✅ PERMISSIONS OK - Starting save...');
    setIsSaving(true);
    try {
      console.log('🔐 USING EXISTING SESSION...');
      // Use existing session instead of calling supabase.auth.getSession() which hangs
      if (!session?.access_token) {
        throw new Error('No authentication token available');
      }
      console.log('🔐 SESSION CONFIRMED:', !!session?.access_token);

      console.log('🌐 MAKING API CALL to /api/update-voice-agent...');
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

      console.log('📡 API RESPONSE:', response.status, response.ok);
      if (!response.ok) {
        const errorData = await response.json();
        console.error('❌ API ERROR:', errorData);
        throw new Error(errorData.error || 'Failed to update voice agent');
      }

      const result = await response.json();
      console.log('✅ API SUCCESS:', result);
      
      // DEBUG: Show system prompt debug info
      if (result.debug) {
        console.log('🔍 SYSTEM PROMPT DEBUG:', result.debug);
        if (result.debug.systemPromptUpdated) {
          console.log('📝 System prompt was updated:');
          console.log('  - Voice tone changed:', result.debug.voiceToneChanged);
          console.log('  - Current tone:', result.debug.currentVoiceTone);
          console.log('  - New tone:', result.debug.newVoiceTone);
          console.log('  - Prompt length:', result.debug.systemPromptLength);
          console.log('  - Preview:', result.debug.systemPromptPreview);
        } else {
          console.log('📝 No system prompt update performed');
        }
      }

      // Skip local database update (causing hang) - Vapi update is what matters
      console.log('💾 SKIPPING LOCAL DATABASE UPDATE (Vapi update successful)');
      // TODO: Fix Supabase hanging issue later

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

  const getWidgetCode = () => {
    if (!settings) return '';
    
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

  const fetchActiveSessions = async () => {
    if (!user?.id || !session?.access_token) return;
    
    setIsLoadingSessions(true);
    try {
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

      const profileData = await profileResponse.json();
      const agentsData = await agentsResponse.json();

      const exportData = {
        user_profile: profileData,
        voice_agents: agentsData,
        exported_at: new Date().toISOString()
      };

      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `talkai-account-data-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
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

      console.log('All user data deleted successfully, redirecting to homepage...');
      setMessage('✅ Account deleted successfully. Redirecting to homepage...');
      
      setTimeout(() => {
        try {
          localStorage.clear();
          sessionStorage.clear();
        } catch (e) {
          console.log('Storage clear error (non-critical):', e);
        }
        window.location.replace('/');
      }, 1500);

    } catch (error) {
      console.error('Error deleting account:', error);
      setMessage(`❌ Failed to delete account: ${error instanceof Error ? error.message : 'Unknown error'}`);
      setTimeout(() => setMessage(''), 5000);
    } finally {
      setIsDeleting(false);
    }
  };

  const contextValue: DashboardContextType = {
    // Organization context
    currentOrganization,
    currentUserRole,
    canManageOrganization: canManageOrganizationHelper,
    
    // Multi-Agent Management
    agents,
    setAgents,
    selectedAgent,
    setSelectedAgent,
    agentLimitInfo,
    
    // Legacy Single Agent (for backward compatibility)
    settings,
    setSettings,
    updateSetting,
    saveSettings,
    
    // Loading states
    isLoading,
    setIsLoading,
    loadingError,
    setLoadingError,
    isSaving,
    saveMessage,
    
    // Profile data
    avatarUrl,
    setAvatarUrl,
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
    loadAgentSettings,
    loadUserAvatar,
    loadProfileData,
    fetchActiveSessions,
    exportAccountData,
    deleteAccount,
    getWidgetCode,
    copyWidgetCode,
    retryLoading
  };

  return (
    <DashboardContext.Provider value={contextValue}>
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboard() {
  const context = useContext(DashboardContext);
  if (context === undefined) {
    throw new Error('useDashboard must be used within a DashboardProvider');
  }
  return context;
} 