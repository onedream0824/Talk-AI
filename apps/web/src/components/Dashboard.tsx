import { useAuth } from './AuthProvider';

export function Dashboard() {
  const { user, signOut } = useAuth();

  return (
    <div style={{
      padding: '2rem',
      maxWidth: '800px',
      margin: '0 auto'
    }}>
      {/* Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '2rem',
        paddingBottom: '1rem',
        borderBottom: '1px solid var(--color-purple-3)'
      }}>
        <div>
          <h1 style={{ 
            color: 'var(--color-purple-9)',
            margin: 0,
            fontSize: '2rem'
          }}>
            Dashboard
          </h1>
          <p style={{ 
            color: 'var(--color-purple-7)',
            margin: '0.5rem 0 0 0'
          }}>
            Welcome back, {user?.user_metadata?.full_name || user?.email}!
          </p>
        </div>
        
        <button
          onClick={signOut}
          style={{
            padding: '8px 16px',
            backgroundColor: 'transparent',
            color: 'var(--color-purple-6)',
            border: '1px solid var(--color-purple-3)',
            borderRadius: '6px',
            fontSize: '0.9rem',
            cursor: 'pointer',
            transition: 'all 0.2s ease'
          }}
          onMouseOver={(e) => {
            e.currentTarget.style.backgroundColor = 'var(--color-purple-1)';
            e.currentTarget.style.borderColor = 'var(--color-purple-4)';
          }}
          onMouseOut={(e) => {
            e.currentTarget.style.backgroundColor = 'transparent';
            e.currentTarget.style.borderColor = 'var(--color-purple-3)';
          }}
        >
          Sign Out
        </button>
      </div>

      {/* User Info Card */}
      <div style={{
        background: 'var(--color-purple-1)',
        borderRadius: '12px',
        border: '1px solid var(--color-purple-3)',
        padding: '1.5rem',
        marginBottom: '2rem'
      }}>
        <h3 style={{ 
          color: 'var(--color-purple-9)',
          margin: '0 0 1rem 0',
          fontSize: '1.2rem'
        }}>
          Account Information
        </h3>
        
        <div style={{ display: 'grid', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--color-purple-7)', fontWeight: '500' }}>Email:</span>
            <span style={{ color: 'var(--color-purple-8)' }}>{user?.email}</span>
          </div>
          
          {user?.user_metadata?.full_name && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--color-purple-7)', fontWeight: '500' }}>Name:</span>
              <span style={{ color: 'var(--color-purple-8)' }}>{user.user_metadata.full_name}</span>
            </div>
          )}
          
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--color-purple-7)', fontWeight: '500' }}>Provider:</span>
            <span style={{ color: 'var(--color-purple-8)' }}>
              {user?.app_metadata?.provider || 'email'}
            </span>
          </div>
          
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--color-purple-7)', fontWeight: '500' }}>User ID:</span>
            <span style={{ 
              color: 'var(--color-purple-6)', 
              fontFamily: 'monospace',
              fontSize: '0.85rem'
            }}>
              {user?.id}
            </span>
          </div>
        </div>
      </div>

      {/* Coming Soon Section */}
      <div style={{
        background: 'var(--color-purple-1)',
        borderRadius: '12px',
        border: '1px solid var(--color-purple-3)',
        padding: '2rem',
        textAlign: 'center'
      }}>
        <div style={{ 
          fontSize: '2.5rem',
          marginBottom: '1rem'
        }}>
          🚀
        </div>
        
        <h3 style={{ 
          color: 'var(--color-purple-9)',
          margin: '0 0 1rem 0',
          fontSize: '1.3rem'
        }}>
          AI Voice Assistant Builder
        </h3>
        
        <p style={{ 
          color: 'var(--color-purple-7)',
          lineHeight: '1.6',
          maxWidth: '500px',
          margin: '0 auto 1.5rem auto'
        }}>
          Create and deploy intelligent voice assistants for your website using VAPI. 
          Configure custom voices, personalities, and integrations to enhance your user experience.
        </p>
        
        <div style={{
          display: 'inline-block',
          padding: '8px 16px',
          backgroundColor: 'var(--color-purple-2)',
          color: 'var(--color-purple-7)',
          borderRadius: '20px',
          fontSize: '0.9rem',
          fontWeight: '500'
        }}>
          Coming Soon
        </div>
      </div>
    </div>
  );
} 