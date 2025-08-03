import { useState, useEffect } from 'react';
import { useDashboard } from '../contexts/DashboardContext';
import { useAuth } from '../components/AuthProvider';
import type { AgentSettings } from '../types/dashboard';

/**
 * Hook for managing profile-related operations
 */
export function useProfile() {
  const { user, session } = useAuth();
  const {
    fullName,
    setFullName,
    company,
    setCompany,
    phoneNumber,
    setPhoneNumber,
    timezone,
    setTimezone,
    avatarUrl,
    setAvatarUrl,
    isUploadingAvatar,
    setIsUploadingAvatar,
    message,
    setMessage,
    loadProfileData
  } = useDashboard();

  const [isSaving, setIsSaving] = useState(false);

  const saveProfile = async (newAvatarUrl?: string) => {
    if (!user?.id || !session?.access_token) return;

    setIsSaving(true);
    try {
      // Prepare profile data
      const profileData = {
        id: user.id,
        email: user.email,
        full_name: fullName,
        company: company,
        phone_number: phoneNumber,
        timezone: timezone,
        avatar_url: newAvatarUrl || avatarUrl,
        updated_at: new Date().toISOString()
      };

      // Update profile via REST API
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/user_profiles`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
          'Prefer': 'resolution=merge-duplicates'
        },
        body: JSON.stringify(profileData)
      });

      if (!response.ok) {
        const errorData = await response.text();
        throw new Error(`Failed to save profile: ${response.status} - ${errorData}`);
      }

      // Update avatar URL if provided
      if (newAvatarUrl) {
        setAvatarUrl(newAvatarUrl);
      }

      setMessage('✅ Profile saved successfully!');
      setTimeout(() => setMessage(''), 3000);
      
      console.log('Profile saved successfully');
    } catch (error) {
      console.error('Error saving profile:', error);
      setMessage(`❌ Failed to save profile: ${error instanceof Error ? error.message : 'Unknown error'}`);
      setTimeout(() => setMessage(''), 5000);
    } finally {
      setIsSaving(false);
    }
  };

  const uploadAvatar = async (file: File) => {
    if (!user?.id || !session?.access_token) return;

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
      // Generate unique filename
      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}.${fileExt}`;

      // Upload directly to Supabase Storage using HTTP PUT (same as original)
      const uploadUrl = `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/avatars/${fileName}`;
      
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

      // Set up 15-second timeout
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Upload timeout after 15 seconds')), 15000);
      });

      const response = await Promise.race([uploadPromise, timeoutPromise]) as Response;

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Upload failed: ${response.status} ${response.statusText}: ${errorText}`);
      }

      // Get public URL using Supabase client
      const { supabase } = await import('../lib/supabase');
      const { data: urlData } = supabase.storage
        .from('avatars')
        .getPublicUrl(fileName);

      // Add cache-busting timestamp to force browser refresh
      const timestamp = Date.now();
      const publicUrl = `${urlData.publicUrl}?t=${timestamp}`;

      // Update avatar URL in state and save to database
      setAvatarUrl(publicUrl);
      setMessage('✅ Photo uploaded successfully!');
      setTimeout(() => setMessage(''), 3000);

      // Auto-save the profile with new avatar URL
      await saveProfileWithAvatar(publicUrl);

    } catch (error) {
      console.error('Error uploading avatar:', error);
      
      // More specific error messages
      let userMessage = `❌ Upload failed: ${error instanceof Error ? error.message : 'Unknown error'}`;
      if (error instanceof Error) {
        if (error.message.includes('timeout')) {
          userMessage = '❌ Upload timed out. Please check your connection and try again.';
        } else if (error.message.includes('permission') || error.message.includes('policy') || error.message.includes('403')) {
          userMessage = '❌ Permission denied. Please contact support.';
        } else if (error.message.includes('413')) {
          userMessage = '❌ File too large. Please select a file under 2MB.';
        }
      }
      
      setMessage(userMessage);
      setTimeout(() => setMessage(''), 5000);
    } finally {
      setIsUploadingAvatar(false);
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

  return {
    // State
    fullName,
    setFullName,
    company,
    setCompany,
    phoneNumber,
    setPhoneNumber,
    timezone,
    setTimezone,
    avatarUrl,
    message,
    isSaving,
    isUploadingAvatar,
    
    // Actions
    saveProfile,
    uploadAvatar,
    loadProfileData
  };
}

/**
 * Hook for managing agent settings
 */
export function useAgentSettings() {
  const {
    settings,
    updateSetting,
    saveSettings,
    isSaving,
    getWidgetCode,
    copyWidgetCode,
    currentUserRole,
    canManageOrganization
  } = useDashboard();

  const [speechRate, setSpeechRate] = useState(settings?.speechRate || 'normal');
  const [language, setLanguage] = useState(settings?.language || 'en-US');

  // Update local state when settings change
  useEffect(() => {
    setSpeechRate(settings?.speechRate || 'normal');
    setLanguage(settings?.language || 'en-US');
  }, [settings]);

  const handleSave = async () => {
    // Update settings with current state before saving
    updateSetting('speechRate', speechRate);
    updateSetting('language', language);
    
    // Call the original save function
    await saveSettings();
  };

  const updateVoiceSetting = (key: string, value: any) => {
    updateSetting(key, value);
    
    // Update local state for voice-specific settings
    if (key === 'speechRate') setSpeechRate(value);
    if (key === 'language') setLanguage(value);
  };

  return {
    // State
    settings,
    speechRate,
    setSpeechRate,
    language,
    setLanguage,
    isSaving,
    
    // Permissions
    currentUserRole,
    canEditSettings: canManageOrganization(),
    canViewSettings: true, // All organization members can view
    
    // Actions
    updateSetting: updateVoiceSetting,
    handleSave,
    getWidgetCode,
    copyWidgetCode
  };
}

/**
 * Hook for managing conversations data
 */
export function useConversations() {
  const { selectedAgent } = useDashboard();
  const { user, session } = useAuth();
  const [conversations, setConversations] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [cursor, setCursor] = useState<string | null>(null);

  const fetchConversations = async (loadMore = false) => {
    if (!selectedAgent?.id || !session?.access_token) {
      console.warn('⚠️ Conversations: Missing requirements:', {
        hasAgentId: !!selectedAgent?.id,
        hasAccessToken: !!session?.access_token
      });
      return;
    }

    setIsLoading(true);
    try {
      const isDevelopment = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      const apiUrl = isDevelopment 
        ? '/api/conversations'
        : `${import.meta.env.VITE_API_BASE_URL || 'https://api.talkai.au'}/api/conversations`;

      // Use our enhanced conversations API with agent filtering
      const conversationsUrl = `${apiUrl}?voiceAgentId=${selectedAgent.id}${cursor ? `&cursor=${cursor}` : ''}`;
      
      const response = await fetch(conversationsUrl, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`
        }
      });

      if (!response.ok) {
        // Fallback to VAPI calls if new endpoint fails
        console.warn(`⚠️ Conversations API failed (${response.status}), using VAPI fallback`);
        const fallbackUrl = isDevelopment 
          ? '/api/vapi/calls'
          : `${import.meta.env.VITE_API_BASE_URL || 'https://api.talkai.au'}/api/vapi/calls`;
          
        const fallbackResponse = await fetch(`${fallbackUrl}?assistantId=${selectedAgent.assistantId}${cursor ? `&cursor=${cursor}` : ''}`, {
          headers: {
            'Authorization': `Bearer ${session.access_token}`
          }
        });
        
        if (!fallbackResponse.ok) {
          throw new Error('Failed to fetch conversations');
        }
        
        const fallbackData = await fallbackResponse.json();
        
        console.log(`✅ VAPI fallback: ${fallbackData.calls?.length || 0} conversations loaded`);
        
        if (loadMore) {
          setConversations(prev => [...prev, ...fallbackData.calls]);
        } else {
          setConversations(fallbackData.calls);
        }
        
        setCursor(fallbackData.nextCursor);
        setHasMore(fallbackData.hasNextPage);
        return;
      }

      const data = await response.json();
      
      console.log(`✅ Conversations API: ${data.calls?.length || 0} conversations loaded`);
      
      if (loadMore) {
        setConversations(prev => [...prev, ...data.calls]);
      } else {
        setConversations(data.calls);
      }
      
      setCursor(data.nextCursor);
      setHasMore(!!data.nextCursor);
      
    } catch (error) {
      console.error('❌ Failed to fetch conversations:', error);
      setConversations([]);
    } finally {
      setIsLoading(false);
    }
  };

  const loadMore = () => {
    if (!isLoading && hasMore) {
      fetchConversations(true);
    }
  };

  // Load conversations when component mounts or selectedAgent changes
  useEffect(() => {
    if (selectedAgent?.id && session?.access_token) {
      setConversations([]); // Clear previous conversations when switching agents
      setCursor(null); // Reset cursor
      setHasMore(true); // Reset hasMore
      fetchConversations();
    }
  }, [selectedAgent?.id, session?.access_token]);

  return {
    conversations,
    isLoading,
    hasMore,
    fetchConversations,
    loadMore
  };
}

/**
 * Hook for managing overview/analytics data
 */
export function useOverviewStats() {
  const { selectedAgent } = useDashboard();
  const { session } = useAuth();
  
  const [overviewStats, setOverviewStats] = useState({
    totalCalls: 0,
    avgDuration: 0,
    recentCalls: [] as any[],
    isLoading: true
  });

  const fetchOverviewStats = async () => {
    if (!selectedAgent?.assistantId || !session?.access_token) {
      setOverviewStats(prev => ({ ...prev, isLoading: false }));
      return;
    }

    try {
      const isDevelopment = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      const apiUrl = isDevelopment 
        ? '/api/vapi/calls'
        : `${import.meta.env.VITE_API_BASE_URL || 'https://api.talkai.au'}/api/vapi/calls`;

      const response = await fetch(`${apiUrl}?assistantId=${selectedAgent.assistantId}&limit=5`, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`
        }
      });

      if (response.ok) {
        const data = await response.json();
        
        // Calculate stats
        const totalCalls = data.calls?.length || 0;
        const totalDuration = data.calls?.reduce((sum: number, call: any) => sum + (call.duration || 0), 0) || 0;
        const avgDuration = totalCalls > 0 ? totalDuration / totalCalls : 0;

        setOverviewStats({
          totalCalls,
          avgDuration,
          recentCalls: data.calls || [],
          isLoading: false
        });
      } else {
        throw new Error('Failed to fetch overview stats');
      }
    } catch (error) {
      console.error('Error fetching overview stats:', error);
      setOverviewStats(prev => ({ ...prev, isLoading: false }));
    }
  };

  // Load stats when component mounts or selectedAgent changes
  useEffect(() => {
    if (selectedAgent?.assistantId) {
      setOverviewStats(prev => ({ ...prev, isLoading: true })); // Set loading when switching agents
      fetchOverviewStats();
    }
  }, [selectedAgent?.assistantId, session?.access_token]);

  return {
    ...overviewStats,
    refreshStats: fetchOverviewStats
  };
}

/**
 * Hook for widget customization
 */
export function useWidgetCustomization() {
  const { settings, updateSetting, getWidgetCode, copyWidgetCode } = useDashboard();
  const [widgetPreview, setWidgetPreview] = useState('');

  const updateWidgetSetting = (key: string, value: any) => {
    updateSetting(`customization.${key}`, value);
  };

  // Update widget preview when settings change
  useEffect(() => {
    setWidgetPreview(getWidgetCode());
  }, [settings?.customization, settings?.domain, settings?.assistantId, getWidgetCode]);

  return {
    settings,
    widgetPreview,
    updateWidgetSetting,
    copyWidgetCode
  };
} 