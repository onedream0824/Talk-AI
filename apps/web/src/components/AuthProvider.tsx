import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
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
  const isProcessing = useRef(false);

  // Sign in with Google OAuth
  const signIn = async () => {
    try {
      console.log('AuthProvider: Starting Google OAuth sign-in');
      
      // Import onboarding store to check auth flow
      const { useOnboardingStore } = await import('../store/onboardingStore');
      const store = useOnboardingStore.getState();
      const { authFlow, intendedDestination } = store.userData;
      
      // Check for pending invitation first
      const pendingInvitation = localStorage.getItem('pendingInvitation');
      
      // Determine redirect URL based on auth flow
      let redirectUrl = '/lookup'; // Default for sign-up flow
      
      if (pendingInvitation) {
        // If there's a pending invitation, redirect back to the invitation page
        redirectUrl = `/invite/${pendingInvitation}`;
        console.log('AuthProvider: OAuth redirect for invitation:', pendingInvitation);
      } else if (authFlow === 'login') {
        // For login flow, we'll check if they have an org after auth
        // If not, they'll be redirected to /lookup by OrganizationGate
        redirectUrl = '/dashboard';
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
      
      // Add timeout to prevent hanging
      const signOutPromise = supabase.auth.signOut();
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Sign out timeout')), 5000)
      );
      
      console.log('AuthProvider: Calling supabase.auth.signOut()...');
      const { error } = await Promise.race([signOutPromise, timeoutPromise]) as any;
      
      if (error) {
        console.error('AuthProvider: Sign-out error:', error);
        // Don't throw error, still redirect to clear local state
      }
      
      console.log('AuthProvider: Supabase sign-out completed');
      
      // Clear onboarding store on sign out
      const { useOnboardingStore } = await import('../store/onboardingStore');
      useOnboardingStore.getState().clearUserData();
      
      console.log('AuthProvider: Store cleared, redirecting to homepage');
      
      // Navigate to homepage after sign out (even if supabase call failed)
      window.location.href = '/';
      
    } catch (error: any) {
      console.error('AuthProvider: Sign-out failed:', error);
      
      // If sign out fails, still try to clear local state and redirect
      try {
        const { useOnboardingStore } = await import('../store/onboardingStore');
        useOnboardingStore.getState().clearUserData();
      } catch (storeError) {
        console.error('Failed to clear store:', storeError);
      }
      
      console.log('AuthProvider: Force redirecting to homepage due to error');
      window.location.href = '/';
    }
  };

  // Handle successful authentication and routing
  const handleAuthenticatedUser = useCallback(async (user: User) => {
    // Prevent multiple simultaneous executions with user-specific key
    const userKey = `processing_${user.id}`;
    if (isProcessing.current || (window as any)[userKey]) {
      console.log('AuthProvider: Already processing, skipping duplicate call for:', user.email);
      return;
    }
    
    console.log('AuthProvider: Starting handleAuthenticatedUser for:', user.email);
    isProcessing.current = true;
    (window as any)[userKey] = true;
    
    try {
      console.log('AuthProvider: Handling authenticated user:', user.email);
      
      // Import onboarding store
      const { useOnboardingStore } = await import('../store/onboardingStore');
      const store = useOnboardingStore.getState();
      
      // Set authenticated user in onboarding store
      store.setAuthenticatedUser(user.id, user.email || '');
      
      // Skip problematic profile upsert - let database trigger handle it
      console.log('AuthProvider: Skipping profile upsert, checking organization directly');

      // Small delay to let DashboardContext load first and potentially find existing organization
      await new Promise(resolve => setTimeout(resolve, 100));
      console.log('AuthProvider: After delay, proceeding with organization check');

      // MAIN FIX: Ensure user has organization
      try {
        console.log('AuthProvider: Checking if user has organization...');
        
        // Add timeout to prevent hanging (reduced to 1 second for existing users)
        const orgCheckPromise = supabase
          .from('user_profiles')
          .select('current_organization_id')
          .eq('id', user.id)
          .single();
          
        const timeoutPromise = new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Organization check timeout')), 1000)
        );
        
        const { data: profile, error: profileError } = await Promise.race([orgCheckPromise, timeoutPromise]) as any;
        
        console.log('AuthProvider: Organization check result:', { profile, profileError });
        
        if (profileError) {
          console.warn('AuthProvider: Profile query error:', profileError);
          // Try to create organization anyway if profile query fails
          console.log('AuthProvider: Profile query failed, creating organization anyway...');
        }
          
        if (!profile?.current_organization_id) {
          console.log('AuthProvider: User missing organization, creating one...');
          
          // Create organization using database function with detailed logging
          console.log('AuthProvider: Calling create_user_organization RPC...');
          const orgCreationStart = Date.now();
          
          const { data: orgResult, error: orgError } = await supabase.rpc('create_user_organization', {
            p_user_id: user.id,
            p_user_email: user.email || '',
            p_user_name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'User'
          });
          
          const orgCreationTime = Date.now() - orgCreationStart;
          console.log('AuthProvider: RPC completed in', orgCreationTime, 'ms');
          console.log('AuthProvider: Organization creation result:', { orgResult, orgError });
          
          if (orgError) {
            console.error('AuthProvider: Failed to create organization:', orgError);
          } else {
            console.log('AuthProvider: Organization created successfully:', orgResult);
          }
        } else {
          console.log('AuthProvider: User already has organization:', profile.current_organization_id);
        }
      } catch (orgErr) {
        console.error('AuthProvider: Organization check/creation failed:', orgErr);
        
        // Last resort: try to create organization without checking
        try {
          console.log('AuthProvider: Last resort - creating organization without profile check...');
          const lastResortStart = Date.now();
          
          const { data: orgResult, error: orgError } = await supabase.rpc('create_user_organization', {
            p_user_id: user.id,
            p_user_email: user.email || '',
            p_user_name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'User'
          });
          
          const lastResortTime = Date.now() - lastResortStart;
          console.log('AuthProvider: Last resort completed in', lastResortTime, 'ms');
          console.log('AuthProvider: Last resort creation result:', { orgResult, orgError });
          
          if (orgError) {
            console.error('AuthProvider: Last resort failed with error:', orgError);
          } else {
            console.log('AuthProvider: Last resort organization created:', orgResult);
          }
        } catch (lastResortErr) {
          console.error('AuthProvider: Last resort failed with exception:', lastResortErr);
        }
      }

      // CHECK FOR PENDING INVITATIONS FIRST
      const pendingInvitation = localStorage.getItem('pendingInvitation');
      if (pendingInvitation) {
        console.log('AuthProvider: Found pending invitation, processing:', pendingInvitation);
        
        // Don't clear the token yet - let InvitationAcceptancePage handle it
        // localStorage.removeItem('pendingInvitation');
        
        // Redirect to invitation acceptance page to process the invitation
        console.log('AuthProvider: Redirecting to invitation acceptance for automatic processing');
        
        // Set flag to indicate this is from a recent OAuth flow
        sessionStorage.setItem('recentOAuthFlow', 'true');
        
        setTimeout(() => {
          window.location.href = `/invite/${pendingInvitation}`;
        }, 100);
        return; // Exit early, don't do normal routing
      }

      // Simple routing logic - let database trigger handle organizations
      const { authFlow } = store.userData;
      const currentPath = window.location.pathname;
      
      console.log('AuthProvider: Simple routing analysis:', {
        authFlow,
        currentPath,
        userEmail: user.email
      });
      
      if (authFlow === 'login') {
        // Sign-in flow - redirect to dashboard
        console.log('AuthProvider: Sign-in flow, redirecting to dashboard');
        if (currentPath !== '/dashboard') {
          setTimeout(() => {
            window.location.href = '/dashboard';
          }, 100);
        }
      } else {
        // Sign-up flow - continue to lookup/onboarding
        console.log('AuthProvider: Sign-up flow, continuing to onboarding');
        if (currentPath !== '/lookup') {
          setTimeout(() => {
            window.location.href = '/lookup';
          }, 100);
        }
      }

    } catch (error) {
      console.error('AuthProvider: Error in handleAuthenticatedUser:', error);
    } finally {
      isProcessing.current = false;
      // Also clear user-specific flag
      const userKey = `processing_${user.id}`;
      delete (window as any)[userKey];
    }
  }, []);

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
        
        // Handle auth events
        if (event === 'SIGNED_IN' && session?.user) {
          // Always check for pending invitations on any sign-in
          const pendingInvitation = localStorage.getItem('pendingInvitation');
          console.log('AuthProvider: SIGNED_IN event debug:', {
            userEmail: session.user.email,
            hasPendingInvitation: !!pendingInvitation,
            pendingInvitationToken: pendingInvitation,
            isInitialAuthHandled: isInitialAuthHandled.current,
            currentUrl: window.location.href
          });
          
          if (pendingInvitation) {
            // If there's a pending invitation, always process it regardless of initial auth flag
            console.log('AuthProvider: SIGNED_IN with pending invitation, processing...');
            isInitialAuthHandled.current = true; // Mark as handled after invitation processing
            await handleAuthenticatedUser(session.user);
          } else if (!isInitialAuthHandled.current) {
            // Only handle initial auth if no pending invitation and not already handled
            isInitialAuthHandled.current = true;
            await handleAuthenticatedUser(session.user);
          }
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