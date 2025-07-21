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

  // Handle successful authentication and sync with onboarding store
  const handleAuthenticatedUser = async (user: User) => {
    // Prevent double execution
    if (isHandlingAuth) {
      console.log('AuthProvider: Already handling auth, skipping duplicate call');
      return;
    }
    
    setIsHandlingAuth(true);
    console.log('AuthProvider: Starting handleAuthenticatedUser with isHandlingAuth set to true');
    
    try {
      console.log('AuthProvider: Handling authenticated user:', user.email);
      
      // Add small delay to prevent race conditions
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Import onboarding store and sync user data
      const { useOnboardingStore } = await import('../store/onboardingStore');
      const store = useOnboardingStore.getState();
      
      // Set authenticated user in onboarding store
      store.setAuthenticatedUser(user.id, user.email || '');
      console.log('AuthProvider: Set authenticated user in store');
      
      // Create or update user profile in Supabase (no timeout - let it complete)
      try {
        console.log('AuthProvider: Starting profile upsert');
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

      // Check for onboarding flow intent
      const { authFlow, intendedDestination } = store.userData;
      const currentPath = window.location.pathname;
      
      console.log('AuthProvider: Flow analysis:', {
        authFlow,
        intendedDestination,
        currentPath,
        userHasData: !!store.userData.domain,
        isOnboardingFlow: authFlow === 'onboarding',
        isSignInFlow: authFlow === 'login'
      });
      
      // Process the specific auth flows
      if (authFlow === 'onboarding' && intendedDestination) {
        console.log('AuthProvider: SIGN UP onboarding flow detected, intended destination:', intendedDestination);
        
        // Only redirect if not already on the target page
        if (currentPath !== intendedDestination) {
          console.log('AuthProvider: Executing redirect to:', intendedDestination);
          setTimeout(() => {
            window.location.href = intendedDestination;
          }, 100);
        } else {
          console.log('AuthProvider: Already on intended destination, staying put for onboarding');
        }
      } else if (authFlow === 'onboarding' && !intendedDestination) {
        console.log('AuthProvider: SIGN UP onboarding flow active, user is progressing through steps - NO REDIRECTS');
        // User is actively going through onboarding - don't redirect them
        return;
      } else if (authFlow === 'login') {
        console.log('AuthProvider: SIGN IN flow detected, checking for existing agents to determine destination');
        
        try {
          // Use direct REST API call like Dashboard (avoid Supabase client session issues)
          const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
          const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
          
          // Get current session for auth token
          const { data: sessionData } = await supabase.auth.getSession();
          
          if (sessionData.session?.access_token) {
            console.log('AuthProvider: Making direct REST API call to check for existing agents...');
            
            const queryUrl = `${supabaseUrl}/rest/v1/voice_agents?user_id=eq.${user.id}&select=agent_id,domain,status&limit=1`;
            
            const response = await fetch(queryUrl, {
              method: 'GET',
              headers: {
                'apikey': anonKey,
                'Authorization': `Bearer ${sessionData.session.access_token}`,
                'Content-Type': 'application/json'
              }
            });

            let existingAgents = null;
            let agentsError = null;

            if (response.ok) {
              existingAgents = await response.json();
              console.log('AuthProvider: Sign-in agents check result (REST API):', {
                agentsCount: existingAgents?.length || 0,
                currentPath
              });
            } else {
              const errorText = await response.text();
              agentsError = new Error(`API Error ${response.status}: ${errorText}`);
              console.warn('AuthProvider: REST API agents check failed:', agentsError);
            }

            if (agentsError) {
              console.warn('AuthProvider: Error checking existing agents for sign-in:', agentsError);
              // Default to dashboard for sign-in flow
              if (currentPath !== '/dashboard') {
                console.log('AuthProvider: Redirecting to dashboard due to agents error in sign-in');
                setTimeout(() => {
                  window.location.href = '/dashboard';
                }, 100);
              } else {
                console.log('AuthProvider: Already on dashboard, staying put');
              }
            } else if (existingAgents && existingAgents.length > 0) {
              // User has existing agents - redirect to dashboard
              console.log('AuthProvider: Sign-in user has agents, redirecting to dashboard');
              if (currentPath !== '/dashboard') {
                console.log('AuthProvider: Executing redirect to dashboard for sign-in');
                setTimeout(() => {
                  window.location.href = '/dashboard';
                }, 100);
              } else {
                console.log('AuthProvider: Already on dashboard, staying put');
              }
            } else {
              // User has no agents but is signing in - they probably abandoned onboarding, send to lookup
              console.log('AuthProvider: Sign-in user has no agents, sending to onboarding');
              if (currentPath !== '/lookup') {
                console.log('AuthProvider: Executing redirect to lookup for user with no agents');
                setTimeout(() => {
                  window.location.href = '/lookup';
                }, 100);
              } else {
                console.log('AuthProvider: Already on lookup, staying put');
              }
            }
          } else {
            console.warn('AuthProvider: No session token available for agents check, defaulting to dashboard');
            if (currentPath !== '/dashboard') {
              setTimeout(() => {
                window.location.href = '/dashboard';
              }, 100);
            }
          }
        } catch (agentsErr) {
          console.warn('AuthProvider: Agents query failed for sign-in, defaulting to dashboard:', agentsErr);
          if (currentPath !== '/dashboard') {
            setTimeout(() => {
              window.location.href = '/dashboard';
            }, 100);
          }
        }
      } else {
        console.log('AuthProvider: No specific flow detected, checking for existing agents (legacy behavior)');
        // For cases where no specific flow is set, check for existing agents
        try {
          // Use direct REST API call like Dashboard (avoid Supabase client session issues)
          const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
          const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
          
          // Get current session for auth token
          const { data: sessionData } = await supabase.auth.getSession();
          
          if (sessionData.session?.access_token) {
            console.log('AuthProvider: Making direct REST API call for legacy agents check...');
            
            const queryUrl = `${supabaseUrl}/rest/v1/voice_agents?user_id=eq.${user.id}&select=agent_id,domain,status&limit=1`;
            
            const response = await fetch(queryUrl, {
              method: 'GET',
              headers: {
                'apikey': anonKey,
                'Authorization': `Bearer ${sessionData.session.access_token}`,
                'Content-Type': 'application/json'
              }
            });

            let existingAgents = null;
            let agentsError = null;

            if (response.ok) {
              existingAgents = await response.json();
              console.log('AuthProvider: Legacy agents check result (REST API):', {
                agentsCount: existingAgents?.length || 0,
                currentPath
              });
            } else {
              const errorText = await response.text();
              agentsError = new Error(`API Error ${response.status}: ${errorText}`);
              console.warn('AuthProvider: Legacy REST API agents check failed:', agentsError);
            }

            if (agentsError) {
              console.warn('AuthProvider: Error checking existing agents:', agentsError);
              if (currentPath !== '/lookup') {
                console.log('AuthProvider: Redirecting to lookup due to agents error');
                setTimeout(() => {
                  window.location.href = '/lookup';
                }, 100);
              } else {
                console.log('AuthProvider: Already on lookup, staying put');
              }
            } else if (existingAgents && existingAgents.length > 0) {
              console.log('AuthProvider: Returning user with agents, redirecting to dashboard');
              if (currentPath !== '/dashboard') {
                console.log('AuthProvider: Executing redirect to dashboard');
                setTimeout(() => {
                  window.location.href = '/dashboard';
                }, 100);
              } else {
                console.log('AuthProvider: Already on dashboard, staying put');
              }
            } else {
              console.log('AuthProvider: New user without agents, starting onboarding');
              if (currentPath !== '/lookup') {
                console.log('AuthProvider: Executing redirect to lookup');
                setTimeout(() => {
                  window.location.href = '/lookup';
                }, 100);
              } else {
                console.log('AuthProvider: Already on lookup, staying put');
              }
            }
          } else {
            console.warn('AuthProvider: No session token available for legacy agents check, defaulting to lookup');
            if (currentPath !== '/lookup') {
              setTimeout(() => {
                window.location.href = '/lookup';
              }, 100);
            }
          }
        } catch (agentsErr) {
          console.warn('AuthProvider: Agents query failed, defaulting to lookup:', agentsErr);
          if (currentPath !== '/lookup') {
            setTimeout(() => {
              window.location.href = '/lookup';
            }, 100);
          }
        }
      }
      
      console.log('AuthProvider: Completed handleAuthenticatedUser successfully');
      
    } catch (error) {
      console.error('AuthProvider: Error handling authenticated user:', error);
      // Don't redirect on error - just log it and stay put
      console.log('AuthProvider: Staying on current page due to error');
    } finally {
      setIsHandlingAuth(false);
      console.log('AuthProvider: Set isHandlingAuth to false');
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