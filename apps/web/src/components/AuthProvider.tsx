import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { SessionContextProvider, useSessionContext, useSupabaseClient } from '@supabase/auth-helpers-react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  signIn: (provider: 'google') => Promise<void>;
  signInWithEmail: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

interface AuthProviderInnerProps {
  children: ReactNode;
}

function AuthProviderInner({ children }: AuthProviderInnerProps) {
  const { session, isLoading } = useSessionContext();
  const supabaseClient = useSupabaseClient();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    if (session?.user) {
      setUser(session.user);
      // Store user info in localStorage for persistence
      localStorage.setItem('talkai_user', JSON.stringify({
        id: session.user.id,
        email: session.user.email,
        name: session.user.user_metadata?.full_name || session.user.email,
        avatar: session.user.user_metadata?.avatar_url
      }));
    } else {
      setUser(null);
      localStorage.removeItem('talkai_user');
    }
  }, [session]);

  const signIn = async (provider: 'google') => {
    try {
      const { error } = await supabaseClient.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/dashboard`,
          queryParams: {
            access_type: 'offline',
            prompt: 'consent',
          }
        }
      });
      
      if (error) {
        console.error('Sign-in error:', error);
        throw new Error(error.message);
      }
    } catch (err) {
      console.error('Unexpected sign-in error:', err);
      throw err;
    }
  };

  const signInWithEmail = async (email: string) => {
    try {
      const { error } = await supabaseClient.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/dashboard`
        }
      });
      
      if (error) {
        console.error('Email sign-in error:', error);
        throw new Error(error.message);
      }
    } catch (err) {
      console.error('Unexpected email sign-in error:', err);
      throw err;
    }
  };

  const signOut = async () => {
    try {
      const { error } = await supabaseClient.auth.signOut();
      if (error) {
        console.error('Sign-out error:', error);
        throw new Error(error.message);
      }
      // Clear localStorage
      localStorage.removeItem('talkai_user');
    } catch (err) {
      console.error('Unexpected sign-out error:', err);
      throw err;
    }
  };

  const value: AuthContextType = {
    user,
    session,
    isLoading,
    signIn,
    signInWithEmail,
    signOut
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  return (
    <SessionContextProvider
      supabaseClient={supabase}
      initialSession={null}
    >
      <AuthProviderInner>
        {children}
      </AuthProviderInner>
    </SessionContextProvider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

// Utility function to get stored user data (for components that need it before auth loads)
export function getStoredUser() {
  try {
    const stored = localStorage.getItem('talkai_user');
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
} 