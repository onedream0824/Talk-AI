import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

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

  // NEW: Production-ready agent creation for authenticated users
  const createAgentForAuthUser = async (user: User, retryCount = 0) => {
    if (syncInProgress) {
      console.log('AuthProvider: Agent creation already in progress, skipping...');
      return;
    }

    setSyncInProgress(true);
    
    try {
      const { useOnboardingStore } = await import('../store/onboardingStore');
      const store = useOnboardingStore.getState();
      console.log('AuthProvider: Creating agent for authenticated user...');
      console.log('AuthProvider: User ID:', user.id);
      console.log('AuthProvider: User email:', user.email);
      console.log('AuthProvider: Onboarding data:', store.userData);
      
      // Check if we have the essential data for agent creation
      if (store.userData.domain && store.userData.selectedPlan && store.userData.voicePreference && 
          store.userData.paymentStatus === 'completed') {
        
        // Get the auth token for API call
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) {
          throw new Error('No valid session found');
        }

        // Update store with auth user info
        store.updateUserData({
          authUserId: user.id,
          authUserEmail: user.email,
          paymentEmail: store.userData.customerEmail,
          paymentName: store.userData.customerName
        });

        // Call the new production-ready API
        const response = await fetch('/api/create-agent-for-auth-user', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`
          },
          body: JSON.stringify({
            onboardingSessionId: store.userData.onboardingSessionId,
            domain: store.userData.domain,
            voicePreference: store.userData.voicePreference,
            plan: store.userData.selectedPlan,
            paymentEmail: store.userData.customerEmail,
            paymentName: store.userData.customerName,
            stripeSessionId: store.userData.stripeSessionId
          })
        });

        if (!response.ok) {
          const errorText = await response.text();
          console.error('AuthProvider: Agent creation failed:', {
            status: response.status,
            statusText: response.statusText,
            error: errorText
          });
          throw new Error(`Agent creation failed: ${response.status} - ${errorText}`);
        }

        const agentData = await response.json();
        console.log('AuthProvider: Agent created successfully:', agentData);

        // Update store with the created agent data
        store.updateUserData({
          agentId: agentData.agentId,
          assistantId: agentData.assistantId,
          widgetCode: agentData.widgetCode,
          firstMessage: agentData.firstMessage
        });

        console.log('AuthProvider: Successfully created agent for authenticated user');
        
        // Trigger event to notify Dashboard
        window.dispatchEvent(new CustomEvent('agentSyncComplete', { 
          detail: { agentId: agentData.agentId, success: true } 
        }));
        
        // Clear onboarding data after successful creation
        console.log('AuthProvider: Clearing onboarding data after successful agent creation');
        const { clearAfterDashboardNavigation } = useOnboardingStore.getState();
        clearAfterDashboardNavigation();
        
      } else {
        console.log('AuthProvider: Incomplete data for agent creation, skipping');
        console.log('  domain:', store.userData.domain);
        console.log('  selectedPlan:', store.userData.selectedPlan);
        console.log('  voicePreference:', store.userData.voicePreference);
        console.log('  paymentStatus:', store.userData.paymentStatus);
      }
      
    } catch (error) {
      console.error('AuthProvider: Error creating agent for authenticated user:', error);
      
      // Retry logic for transient errors
      if (retryCount < 3) {
        console.log(`AuthProvider: Retrying agent creation... (${retryCount + 1}/3)`);
        setTimeout(() => createAgentForAuthUser(user, retryCount + 1), 1000);
      } else {
        // Even on final failure, trigger event so user can access dashboard
        window.dispatchEvent(new CustomEvent('agentSyncComplete', { 
          detail: { error: true, message: 'Agent creation failed after retries' } 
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