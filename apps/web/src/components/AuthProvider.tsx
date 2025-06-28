import React, { createContext, useContext, useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import type { Session, User } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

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
              // Force a page reload to ensure everything syncs properly
              window.location.reload();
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

  // Session monitoring
  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      console.log('AuthProvider: Initial session check:', session?.user?.email || 'No session');
      setSession(session);
      setUser(session?.user ?? null);
      setIsLoading(false);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        console.log('AuthProvider: Auth state changed:', event, session?.user?.email || 'No session');
        setSession(session);
        setUser(session?.user ?? null);
        setIsLoading(false);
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