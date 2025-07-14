import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { createAgentSafely, isAgentCreationInProgress, releaseAgentCreationLock } from '../utils/agentCreationLock';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Check for OAuth callback immediately when module loads
const initialHash = window.location.hash;
const isInitialOAuthCallback = initialHash.includes('access_token');

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [syncInProgress, setSyncInProgress] = useState(false);

  // NEW: Production-ready agent creation for authenticated users with locking
  const createAgentForAuthUser = async (user: User, retryCount = 0) => {
    const { useOnboardingStore } = await import('../store/onboardingStore');
    const store = useOnboardingStore.getState();
    const domain = store.userData.domain;

    // Check if we're already processing or if lock is active
    if (syncInProgress || isAgentCreationInProgress(user.id, domain || 'talkai.au')) {
      console.log('AuthProvider: Agent creation already in progress (locked), skipping...');
      return;
    }

    try {
      setSyncInProgress(true);
      
      console.log('AuthProvider: Creating/linking agent for authenticated user...');
      console.log('AuthProvider: User ID:', user.id);
      console.log('AuthProvider: User email:', user.email);
      console.log('AuthProvider: Onboarding data:', store.userData);
      
      // First, check if user already has an agent for the domain
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('No valid session found');
      }

      // Check for existing agent for the domain (or talkai.au as default)
      const targetDomain = domain || 'talkai.au';
      const { data: existingAgents } = await supabase
        .from('voice_agents')
        .select('agent_id, domain, vapi_assistant_id')
        .eq('user_id', user.id)
        .eq('domain', targetDomain);

      if (existingAgents && existingAgents.length > 0) {
        console.log('AuthProvider: User already has an agent for', targetDomain, ':', existingAgents[0].agent_id);
        
        // Update store with existing agent data (don't clear it!)
        store.updateUserData({
          agentId: existingAgents[0].agent_id,
          assistantId: existingAgents[0].vapi_assistant_id,
          domain: targetDomain,
          authUserId: user.id,
          authUserEmail: user.email
        });
        
        // Trigger event to notify Dashboard that agent is ready
        window.dispatchEvent(new CustomEvent('agentSyncComplete', { 
          detail: { agentId: existingAgents[0].agent_id, success: true, existing: true } 
        }));
        
        return; // Exit early - no need to create agent
      }

      // NEW: Try to link existing anonymous agent first
      console.log('AuthProvider: No agent found for user, trying to link existing anonymous agent...');
      
      try {
        const linkResponse = await fetch('/api/link-existing-agent', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`
          },
          body: JSON.stringify({
            domain: targetDomain,
            tempUserId: store.userData.tempUserId // This was stored during onboarding
          })
        });

        if (linkResponse.ok) {
          const linkData = await linkResponse.json();
          console.log('AuthProvider: Successfully linked existing agent:', linkData);
          
          if (linkData.success && linkData.agent) {
            // Update store with linked agent data
            store.updateUserData({
              agentId: linkData.agent.agentId,
              assistantId: linkData.agent.assistantId,
              domain: linkData.agent.domain,
              widgetCode: linkData.agent.widgetCode,
              firstMessage: linkData.agent.firstMessage,
              authUserId: user.id,
              authUserEmail: user.email,
              paymentStatus: 'completed'
            });

            // Trigger success event
            window.dispatchEvent(new CustomEvent('agentSyncComplete', { 
              detail: { agentId: linkData.agent.agentId, success: true, linked: true } 
            }));
            
            console.log('AuthProvider: Agent linking successful, exiting early');
            return; // Exit early - agent was successfully linked
          }
        } else {
          const linkError = await linkResponse.text();
          console.log('AuthProvider: Agent linking failed:', linkResponse.status, linkError);
          // Continue to create new agent if linking fails
        }
      } catch (linkError) {
        console.log('AuthProvider: Agent linking error (continuing to create new):', linkError);
        // Continue to create new agent if linking fails
      }

      // If no existing agent and linking failed, create a new one
      console.log('AuthProvider: Creating new agent for authenticated user...');

      // Check if we have the essential data for agent creation
      // If missing, use sensible defaults instead of failing
      const agentData = {
        onboardingSessionId: store.userData.onboardingSessionId || `auth_${Date.now()}`,
        domain: targetDomain,
        voicePreference: store.userData.voicePreference || 'sarah',
        plan: store.userData.selectedPlan || 'starter',
        paymentEmail: store.userData.customerEmail || user.email,
        paymentName: store.userData.customerName || user.email?.split('@')[0] || 'User',
        stripeSessionId: store.userData.stripeSessionId || null
      };

      console.log('AuthProvider: Using agent data:', agentData);
      
      // Use the safe creation wrapper with locking
      await createAgentSafely(user.id, targetDomain, async () => {
        // Update store with auth user info BEFORE API call
        store.updateUserData({
          authUserId: user.id,
          authUserEmail: user.email,
          paymentEmail: agentData.paymentEmail,
          paymentName: agentData.paymentName,
          domain: agentData.domain,
          voicePreference: agentData.voicePreference,
          selectedPlan: agentData.plan
        });

        // Call the new production-ready API
        const response = await fetch('/api/create-agent-for-auth-user', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`
          },
          body: JSON.stringify(agentData)
        });

        if (!response.ok) {
          // If it's a 409 (duplicate), that's actually success
          if (response.status === 409) {
            console.log('AuthProvider: Agent already exists (409), treating as success');
            
            // Parse the response data for existing agent info
            const existingData = await response.json();
            
            // Update store with existing agent data
            store.updateUserData({
              agentId: existingData.agentId,
              assistantId: existingData.assistantId,
              widgetCode: existingData.widgetCode,
              firstMessage: existingData.firstMessage
            });

            // Trigger success event
            window.dispatchEvent(new CustomEvent('agentSyncComplete', { 
              detail: { agentId: existingData.agentId, success: true, existing: true } 
            }));
            
            return existingData;
          }
          
          // For other errors, get error text
          const errorText = await response.text();
          console.error('AuthProvider: Agent creation failed:', {
            status: response.status,
            statusText: response.statusText,
            error: errorText,
            requestData: agentData
          });
          
          throw new Error(`Agent creation failed: ${response.status} - ${errorText}`);
        }

        const responseData = await response.json();
        console.log('AuthProvider: Agent created successfully:', responseData);

        // Update store with the created agent data
        store.updateUserData({
          agentId: responseData.agentId,
          assistantId: responseData.assistantId,
          widgetCode: responseData.widgetCode,
          firstMessage: responseData.firstMessage,
          paymentStatus: 'completed' // Mark as completed since we created the agent
        });

        console.log('AuthProvider: Successfully created agent for authenticated user');
        
        // Trigger event to notify Dashboard
        window.dispatchEvent(new CustomEvent('agentSyncComplete', { 
          detail: { agentId: responseData.agentId, success: true } 
        }));
        
        // DON'T clear onboarding data here - let the user navigate first
        // The data will be cleared when they actually use the dashboard successfully
        
        return responseData;
      });
      
    } catch (error: any) {
      console.error('AuthProvider: Error creating/linking agent for authenticated user:', error);
      
      // Retry logic for transient errors
      if (retryCount < 3 && !error.message.includes('409')) {
        console.log(`AuthProvider: Retrying agent creation/linking... (${retryCount + 1}/3)`);
        setTimeout(() => createAgentForAuthUser(user, retryCount + 1), 1000);
      } else {
        // Even on final failure, trigger event so user can access dashboard
        window.dispatchEvent(new CustomEvent('agentSyncComplete', { 
          detail: { error: true, message: error.message || 'Agent creation/linking failed after retries' } 
        }));
      }
    } finally {
      setSyncInProgress(false);
    }
  };

  // Handle OAuth callback immediately if detected
  useEffect(() => {
    const handleOAuthCallback = async () => {
      if (isInitialOAuthCallback) {
        console.log('AuthProvider: Detected OAuth callback on mount, processing...');
        console.log('AuthProvider: Initial hash:', initialHash);
        
        try {
          // Extract tokens from the initial hash
          const accessToken = initialHash.split('access_token=')[1]?.split('&')[0];
          const refreshToken = initialHash.split('refresh_token=')[1]?.split('&')[0];
          
          if (accessToken && refreshToken) {
            console.log('AuthProvider: Setting session with extracted tokens');
            const { data, error } = await supabase.auth.setSession({
              access_token: decodeURIComponent(accessToken),
              refresh_token: decodeURIComponent(refreshToken)
            });
            
            if (error) {
              console.error('AuthProvider: Error setting session:', error);
            } else {
              console.log('AuthProvider: Session set successfully:', data.session?.user?.email);
              // Clean up the URL hash
              window.history.replaceState({}, document.title, window.location.pathname);
              // Don't reload - let the auth state change handle the sync
              console.log('AuthProvider: OAuth callback complete, auth state will handle sync');
            }
          } else {
            console.error('AuthProvider: Could not extract tokens from hash');
          }
        } catch (err) {
          console.error('AuthProvider: Error processing OAuth callback:', err);
        }
      }
    };

    handleOAuthCallback();
  }, []);

  // Listen for agent data ready event
  useEffect(() => {
    const handleAgentDataReady = (event: CustomEvent) => {
      console.log('AuthProvider: Agent data ready event received:', event.detail);
      
      if (event.detail?.error) {
        console.log('AuthProvider: Agent creation had errors, but proceeding for user recovery');
        // Even with errors, trigger sync complete event so user can access dashboard
        window.dispatchEvent(new CustomEvent('agentSyncComplete', { 
          detail: { error: true, message: event.detail.message } 
        }));
        return;
      }
      
      if (user) {
        console.log('AuthProvider: Triggering agent creation after successful onboarding');
        createAgentForAuthUser(user);
      }
    };

    window.addEventListener('agentDataReady', handleAgentDataReady as EventListener);
    return () => window.removeEventListener('agentDataReady', handleAgentDataReady as EventListener);
  }, [user]);

  // Session monitoring
  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }: { data: { session: Session | null } }) => {
      console.log('AuthProvider: Initial session check:', session?.user?.email || 'No session');
      setSession(session);
      setUser(session?.user ?? null);
      setIsLoading(false);
      
      // Create agent for user account if signing in for first time
      if (session?.user) {
        createAgentForAuthUser(session.user);
      }
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event: any, session: Session | null) => {
        console.log('AuthProvider: Auth state changed:', event, session?.user?.email || 'No session');
        setSession(session);
        setUser(session?.user ?? null);
        setIsLoading(false);
        
        // Create agent when user signs in
        if (event === 'SIGNED_IN' && session?.user) {
          createAgentForAuthUser(session.user);
        }
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  // Debug logging for session changes
  useEffect(() => {
    const sessionInfo = {
      hasSession: !!session,
      hasUser: !!user,
      isLoading,
      sessionId: session?.access_token?.substring(0, 20) + '...',
      userEmail: user?.email
    };
    console.log('AuthProvider: Session changed:', sessionInfo);
    
    if (user) {
      console.log('AuthProvider: User authenticated:', user.email);
    } else {
      console.log('AuthProvider: User cleared');
    }
  }, [session, user, isLoading]);

  const signIn = async () => {
    console.log('AuthProvider: Starting sign in...');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/dashboard`,
        queryParams: {
          access_type: 'offline',
          prompt: 'consent',
        },
      },
    });

    if (error) {
      console.error('AuthProvider: Sign in error:', error);
    }
  };

  const signOut = async () => {
    console.log('AuthProvider: Signing out...');
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error('AuthProvider: Sign out error:', error);
    }
  };

  return (
    <AuthContext.Provider value={{ user, session, isLoading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export function getStoredUser() {
  return null;
} 