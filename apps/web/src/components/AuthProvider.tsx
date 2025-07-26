import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isHandlingAuth, setIsHandlingAuth] = useState(false);
  const isInitialAuthHandled = useRef(false);

  // Sign in with Google OAuth
  const signIn = async () => {
    try {
      console.log('AuthProvider: Starting Google OAuth sign-in');
      
      // Import onboarding store to check auth flow
      const { useOnboardingStore } = await import('../store/onboardingStore');
      const store = useOnboardingStore.getState();
      const { authFlow, intendedDestination } = store.userData;
      
      // Determine redirect URL based on auth flow
      let redirectUrl = '/lookup'; // Default for sign-up flow
      
      if (authFlow === 'login') {
        redirectUrl = '/dashboard'; // Sign-in flow goes to dashboard
      } else if (authFlow === 'onboarding' && intendedDestination) {
        redirectUrl = intendedDestination; // Use intended destination for onboarding
      }
      
      console.log('AuthProvider: OAuth redirect determined:', {
        authFlow,
        intendedDestination,
        redirectUrl
      });
      
      // Configure OAuth with dynamic redirect
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}${redirectUrl}`,
          queryParams: {
            access_type: 'offline',
            prompt: 'select_account'
          }
        }
      });

      if (error) {
        console.error('AuthProvider: OAuth sign-in error:', error);
        throw error;
      }
      
      // Note: The redirect will happen automatically, so this function won't return normally
      console.log('AuthProvider: OAuth redirect initiated');
      
    } catch (error: any) {
      console.error('AuthProvider: Sign-in failed:', error);
      throw new Error(error.message || 'Authentication failed');
    }
  };

  // Sign out
  const signOut = async () => {
    try {
      console.log('AuthProvider: Signing out user');
      
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.error('AuthProvider: Sign-out error:', error);
        throw error;
      }
      
      // Clear onboarding store on sign out
      const { useOnboardingStore } = await import('../store/onboardingStore');
      useOnboardingStore.getState().clearUserData();
      
      console.log('AuthProvider: Sign-out successful');
      
    } catch (error: any) {
      console.error('AuthProvider: Sign-out failed:', error);
      throw error;
    }
  };

  // Handle successful authentication and routing
  const handleAuthenticatedUser = async (user: User) => {
    // Prevent double execution
    if (isHandlingAuth) {
      console.log('AuthProvider: Already handling auth, skipping duplicate call');
      return;
    }
    
    setIsHandlingAuth(true);
    console.log('AuthProvider: Starting handleAuthenticatedUser');
    
    try {
      console.log('AuthProvider: Handling authenticated user:', user.email);
      
      // Import onboarding store
      const { useOnboardingStore } = await import('../store/onboardingStore');
      const store = useOnboardingStore.getState();
      
      // Set authenticated user in onboarding store
      store.setAuthenticatedUser(user.id, user.email || '');
      
      // Create or update user profile in Supabase
      try {
        const { error: profileError } = await supabase
          .from('user_profiles')
          .upsert({
            id: user.id,
            email: user.email || '',
            full_name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'User',
            updated_at: new Date().toISOString()
          }, {
            onConflict: 'id'
          });

        if (profileError) {
          console.warn('AuthProvider: User profile upsert warning:', profileError);
        } else {
          console.log('AuthProvider: User profile created/updated successfully');
        }
      } catch (profileErr) {
        console.warn('AuthProvider: Profile upsert failed, continuing anyway:', profileErr);
      }

      // Handle routing based on auth flow
      const { authFlow } = store.userData;
      const currentPath = window.location.pathname;
      const urlParams = new URLSearchParams(window.location.search);
      const invitationToken = urlParams.get('invitation') || localStorage.getItem('pendingInvitation');
      
      console.log('AuthProvider: Routing analysis:', {
        authFlow,
        currentPath,
        invitationToken,
        isSignInFlow: authFlow === 'login'
      });
      
      // Check if this is an invitation-based signup
      if (invitationToken && authFlow === 'onboarding') {
        console.log('AuthProvider: Invitation-based signup detected, accepting invitation and redirecting to dashboard');
        
        const acceptInvitationWithRetry = async (retries = 3) => {
          for (let attempt = 1; attempt <= retries; attempt++) {
            try {
              // Wait a bit for session to be fully available
              if (attempt > 1) {
                await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
              }
              
              const currentSession = await supabase.auth.getSession();
              const accessToken = currentSession.data.session?.access_token;
              
              if (!accessToken) {
                console.log(`AuthProvider: No access token available, attempt ${attempt}/${retries}`);
                if (attempt === retries) throw new Error('No access token available');
                continue;
              }

              const response = await fetch('/api/accept-invitation', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': `Bearer ${accessToken}`
                },
                body: JSON.stringify({ token: invitationToken })
              });

              if (response.ok) {
                console.log('AuthProvider: Invitation accepted successfully');
                // Clear the invitation from URL and localStorage
                localStorage.removeItem('pendingInvitation');
                window.history.replaceState({}, '', '/dashboard/team');
                setTimeout(() => {
                  window.location.href = '/dashboard/team';
                }, 100);
                return true;
              } else {
                const errorData = await response.json();
                console.error('AuthProvider: Failed to accept invitation:', errorData);
                if (attempt === retries) throw new Error(errorData.error || 'Failed to accept invitation');
              }
            } catch (err) {
              console.error(`AuthProvider: Error accepting invitation (attempt ${attempt}/${retries}):`, err);
              if (attempt === retries) throw err;
            }
          }
          return false;
        };
        
        try {
          await acceptInvitationWithRetry();
        } catch (invitationErr) {
          console.error('AuthProvider: All invitation attempts failed, falling back to normal onboarding');
          // Fall back to normal onboarding flow
          if (currentPath !== '/lookup') {
            setTimeout(() => {
              window.location.href = '/lookup';
            }, 100);
          }
        }
        
        return; // Exit early since we're handling invitation flow
      }
      
      if (authFlow === 'login') {
        // Sign-in flow - check for invitation token first
        if (invitationToken) {
          console.log('AuthProvider: Invitation token detected during sign-in, accepting invitation');
          
          try {
            const currentSession = await supabase.auth.getSession();
            const accessToken = currentSession.data.session?.access_token;
            
            if (!accessToken) {
              console.error('AuthProvider: No access token available during sign-in');
              // Continue with normal flow
            } else {
              const response = await fetch('/api/accept-invitation', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': `Bearer ${accessToken}`
                },
                body: JSON.stringify({ token: invitationToken })
              });

              if (response.ok) {
                console.log('AuthProvider: Invitation accepted successfully during sign-in');
                // Clear the invitation from URL and localStorage
                localStorage.removeItem('pendingInvitation');
                window.history.replaceState({}, '', '/dashboard/team');
                setTimeout(() => {
                  window.location.href = '/dashboard/team';
                }, 100);
                return; // Exit early
              } else {
                const errorData = await response.json();
                console.error('AuthProvider: Failed to accept invitation during sign-in:', errorData);
              }
            }
          } catch (invitationErr) {
            console.error('AuthProvider: Error accepting invitation during sign-in:', invitationErr);
          }
        }
        
        // Normal sign-in flow - check if user has existing agents
        console.log('AuthProvider: Sign-in flow detected, checking for existing agents');
        
        try {
          const { data: existingAgents } = await supabase
            .from('voice_agents')
            .select('agent_id, domain, status')
            .eq('user_id', user.id)
            .limit(1);

          if (existingAgents && existingAgents.length > 0) {
            // User has existing agents - redirect to dashboard
            console.log('AuthProvider: Sign-in user has agents, redirecting to dashboard');
            if (currentPath !== '/dashboard') {
              setTimeout(() => {
                window.location.href = '/dashboard';
              }, 100);
            }
          } else {
            // User has no agents - send to onboarding
            console.log('AuthProvider: Sign-in user has no agents, sending to onboarding');
            if (currentPath !== '/lookup') {
              setTimeout(() => {
                window.location.href = '/lookup';
              }, 100);
            }
          }
        } catch (agentsErr) {
          console.warn('AuthProvider: Error checking agents, defaulting to dashboard:', agentsErr);
          if (currentPath !== '/dashboard') {
            setTimeout(() => {
              window.location.href = '/dashboard';
            }, 100);
          }
        }
      } else if (authFlow === 'onboarding') {
        // Sign-up flow - let user continue with onboarding
        console.log('AuthProvider: Sign-up onboarding flow - staying put for user to continue');
      } else {
        // Legacy/unknown flow - check for existing agents
        console.log('AuthProvider: Legacy flow, checking for existing agents');
        try {
          const { data: existingAgents } = await supabase
            .from('voice_agents')
            .select('agent_id')
            .eq('user_id', user.id)
            .limit(1);

          if (existingAgents && existingAgents.length > 0) {
            if (currentPath !== '/dashboard') {
              setTimeout(() => {
                window.location.href = '/dashboard';
              }, 100);
            }
          } else {
            if (currentPath !== '/lookup') {
              setTimeout(() => {
                window.location.href = '/lookup';
              }, 100);
            }
          }
        } catch (err) {
          console.warn('AuthProvider: Error in legacy flow, defaulting to lookup:', err);
          if (currentPath !== '/lookup') {
            setTimeout(() => {
              window.location.href = '/lookup';
            }, 100);
          }
        }
      }
      
    } catch (error) {
      console.error('AuthProvider: Error handling authenticated user:', error);
    } finally {
      setIsHandlingAuth(false);
    }
  };

  // Initialize auth state and listen for changes
  useEffect(() => {
    console.log('AuthProvider: Initializing auth state');
    
    // Get initial session
    const initializeAuth = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (error) {
          console.error('AuthProvider: Initial session error:', error);
        } else {
          console.log('AuthProvider: Initial session check:', session?.user?.email || 'No session');
          setSession(session);
          setUser(session?.user ?? null);
          
          // Handle authenticated user if session exists (only once)
          if (session?.user && !isInitialAuthHandled.current) {
            isInitialAuthHandled.current = true;
            await handleAuthenticatedUser(session.user);
          }
        }
      } catch (error) {
        console.error('AuthProvider: Auth initialization error:', error);
      } finally {
        setIsLoading(false);
      }
    };

    initializeAuth();

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        console.log('AuthProvider: Auth state changed:', event, session?.user?.email || 'No session');
        
        setSession(session);
        setUser(session?.user ?? null);
        setIsLoading(false);
        
        // Handle auth events (but not initial SIGNED_IN if we already handled it)
        if (event === 'SIGNED_IN' && session?.user && !isInitialAuthHandled.current) {
          isInitialAuthHandled.current = true;
          await handleAuthenticatedUser(session.user);
        } else if (event === 'SIGNED_OUT') {
          console.log('AuthProvider: User signed out');
          isInitialAuthHandled.current = false;
          
          // Clear onboarding store
          const { useOnboardingStore } = await import('../store/onboardingStore');
          useOnboardingStore.getState().clearUserData();
        }
      }
    );

    return () => {
      console.log('AuthProvider: Cleaning up auth subscription');
      subscription.unsubscribe();
    };
  }, []); // Empty dependency array to run only once

  // Debug logging for auth state changes
  useEffect(() => {
    const authInfo = {
      hasSession: !!session,
      hasUser: !!user,
      isLoading,
      userEmail: user?.email,
      userId: user?.id
    };
    console.log('AuthProvider: Auth state updated:', authInfo);
  }, [session, user, isLoading]);

  const value: AuthContextType = {
    user,
    session,
    isLoading,
    signIn,
    signOut
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
} 