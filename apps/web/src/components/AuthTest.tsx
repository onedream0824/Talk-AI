import { useAuth } from './AuthProvider'

export default function AuthTest() {
  const { user, isLoading, signIn, signOut } = useAuth()

  const handleGoogleSignIn = async () => {
    try {
      await signIn('google')
    } catch (err) {
      alert('Sign-in failed: ' + (err as Error).message)
    }
  }

  const handleSignOut = async () => {
    try {
      await signOut()
    } catch (err) {
      console.error('Sign-out error:', err)
    }
  }



  return (
    <div style={{ 
      margin: '2rem 0', 
      padding: '1.5rem', 
      border: '2px solid var(--color-purple-4)', 
      borderRadius: '8px',
      backgroundColor: 'var(--color-purple-1)',
      maxWidth: '600px'
    }}>
      <h3 style={{ color: 'var(--color-purple-9)', marginBottom: '1rem' }}>
        🔐 Authentication Test
      </h3>
      
      {isLoading ? (
        <p style={{ color: 'var(--color-purple-7)' }}>Loading authentication state...</p>
      ) : user ? (
        <div>
          <div style={{ marginBottom: '1rem' }}>
            <p style={{ color: 'var(--color-purple-8)', margin: '0.5rem 0' }}>
              ✅ Signed in as: <strong>{user.email}</strong>
            </p>
            {user.user_metadata?.full_name && (
              <p style={{ color: 'var(--color-purple-7)', margin: '0.5rem 0' }}>
                Name: {user.user_metadata.full_name}
              </p>
            )}
            <p style={{ color: 'var(--color-purple-6)', margin: '0.5rem 0', fontSize: '0.9rem' }}>
              Provider: {user.app_metadata?.provider || 'Unknown'}
            </p>
            <p style={{ color: 'var(--color-purple-6)', margin: '0.5rem 0', fontSize: '0.8rem' }}>
              Session persisted in localStorage ✅
            </p>
          </div>
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <a 
              href="/dashboard"
              style={{
                padding: '8px 16px',
                backgroundColor: 'var(--color-purple-6)',
                color: 'white',
                border: 'none',
                borderRadius: '6px',
                fontSize: '0.9rem',
                fontWeight: '500',
                textDecoration: 'none',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                display: 'inline-block'
              }}
            >
              Go to Dashboard
            </a>
            
            <button 
              onClick={handleSignOut}
              className="btn btn-secondary"
            >
              Sign Out
            </button>
          </div>
        </div>
      ) : (
        <div>
          <p style={{ color: 'var(--color-purple-7)', marginBottom: '1rem' }}>
            Test your Google OAuth setup:
          </p>
          <button 
            onClick={handleGoogleSignIn}
            className="btn btn-primary"
            style={{ 
              backgroundColor: 'var(--color-purple-6)',
              borderColor: 'var(--color-purple-6)'
            }}
          >
            🔐 Sign in with Google
          </button>
        </div>
      )}
    </div>
  )
} 