import { type ReactNode } from 'react';
import { useAuth } from './AuthProvider';

interface AuthGateProps {
  children: ReactNode;
  fallback?: ReactNode;
  redirectTo?: string;
}

export function AuthGate({ children, fallback, redirectTo = '/' }: AuthGateProps) {
  const { user, isLoading } = useAuth();

  // Check if we're in the middle of an OAuth callback
  const isOAuthCallback = () => {
    const urlParams = new URLSearchParams(window.location.search);
    const hash = window.location.hash;
    return urlParams.has('code') || hash.includes('access_token') || hash.includes('id_token');
  };

  // Debug logging
  console.log('AuthGate Debug:', {
    user: user ? 'authenticated' : 'null',
    isLoading,
    isOAuthCallback: isOAuthCallback(),
    currentUrl: window.location.href,
    urlParams: window.location.search,
    hash: window.location.hash
  });

  // Show loading state while checking authentication
  // BUT: If user is authenticated and we're in OAuth callback, proceed (don't stay loading)
  if (isLoading || (isOAuthCallback() && !user)) {
    console.log('AuthGate: Showing loading state');
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '400px',
        color: 'var(--color-purple-7)'
      }}>
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '16px'
        }}>
          <div style={{
            width: '32px',
            height: '32px',
            border: '3px solid var(--color-purple-3)',
            borderTop: '3px solid var(--color-purple-7)',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite'
          }} />
          <p style={{ margin: 0, fontSize: '14px' }}>
            {isOAuthCallback() ? 'Completing sign in...' : 'Loading...'}
          </p>
        </div>
      </div>
    );
  }

  // Clean up OAuth callback URL parameters if user is authenticated
  if (user && isOAuthCallback()) {
    console.log('AuthGate: Cleaning up OAuth callback URL');
    const url = new URL(window.location.href);
    url.searchParams.delete('code');
    url.hash = '';
    window.history.replaceState({}, '', url.toString());
  }

  // If user is authenticated, render children
  if (user) {
    console.log('AuthGate: User authenticated, rendering dashboard');
    return <>{children}</>;
  }

  // If user is not authenticated, show fallback or redirect
  console.log('AuthGate: User not authenticated, redirecting to:', redirectTo);
  if (fallback) {
    return <>{fallback}</>;
  }

  // Default fallback: show sign-in prompt
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '400px',
      padding: '2rem',
      textAlign: 'center',
      background: 'var(--color-purple-1)',
      borderRadius: '12px',
      border: '1px solid var(--color-purple-3)',
      margin: '2rem'
    }}>
      <div style={{ 
        fontSize: '3rem',
        marginBottom: '1rem'
      }}>
        🔒
      </div>
      
      <h2 style={{ 
        color: 'var(--color-purple-9)',
        marginBottom: '1rem',
        fontSize: '1.5rem'
      }}>
        Authentication Required
      </h2>
      
      <p style={{ 
        color: 'var(--color-purple-7)',
        marginBottom: '2rem',
        maxWidth: '400px',
        lineHeight: '1.5'
      }}>
        Please sign in to access this feature. You'll be able to create and manage your AI voice assistants once authenticated.
      </p>
      
      <button
        onClick={() => window.location.href = redirectTo}
        style={{
          padding: '12px 24px',
          backgroundColor: 'var(--color-purple-6)',
          color: 'white',
          border: 'none',
          borderRadius: '8px',
          fontSize: '1rem',
          fontWeight: '500',
          cursor: 'pointer',
          transition: 'all 0.2s ease',
        }}
        onMouseOver={(e) => {
          e.currentTarget.style.backgroundColor = 'var(--color-purple-7)';
        }}
        onMouseOut={(e) => {
          e.currentTarget.style.backgroundColor = 'var(--color-purple-6)';
        }}
      >
        Go to Sign In
      </button>
    </div>
  );
}

// Higher-order component version for easier route wrapping
export function withAuthGate<P extends object>(
  Component: React.ComponentType<P>,
  options?: Omit<AuthGateProps, 'children'>
) {
  return function AuthGatedComponent(props: P) {
    return (
      <AuthGate {...options}>
        <Component {...props} />
      </AuthGate>
    );
  };
} 