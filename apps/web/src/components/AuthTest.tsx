import { useSessionContext, useSupabaseClient } from '@supabase/auth-helpers-react'

export default function AuthTest() {
  const { session, isLoading } = useSessionContext()
  const supabase = useSupabaseClient()

  const handleGoogleSignIn = async () => {
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin + '/'
        }
      })
      if (error) {
        console.error('Google sign-in error:', error)
        alert('Sign-in failed: ' + error.message)
      }
    } catch (err) {
      console.error('Unexpected error:', err)
    }
  }

  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut()
    if (error) {
      console.error('Sign-out error:', error)
    }
  }

  if (isLoading) {
    return <div>Loading...</div>
  }

  if (session) {
    return (
      <div style={{ padding: '20px', border: '1px solid #ccc', margin: '20px' }}>
        <h3>✅ Authenticated!</h3>
        <p><strong>Email:</strong> {session.user.email}</p>
        <p><strong>Provider:</strong> {session.user.app_metadata.provider}</p>
        <button onClick={handleSignOut} style={{ 
          padding: '10px 20px', 
          backgroundColor: '#ff4444', 
          color: 'white', 
          border: 'none', 
          borderRadius: '5px' 
        }}>
          Sign Out
        </button>
      </div>
    )
  }

  return (
    <div style={{ padding: '20px', border: '1px solid #ccc', margin: '20px' }}>
      <h3>🔐 Authentication Test</h3>
      <p>Test your Google OAuth setup:</p>
      <button onClick={handleGoogleSignIn} style={{ 
        padding: '10px 20px', 
        backgroundColor: '#4285f4', 
        color: 'white', 
        border: 'none', 
        borderRadius: '5px' 
      }}>
        Sign in with Google
      </button>
    </div>
  )
} 