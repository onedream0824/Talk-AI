import { useState } from 'react';
import { useAuth } from './AuthProvider';
import { AgentDashboard } from './AgentDashboard';

export function Dashboard() {
  const { user, signOut } = useAuth();
  const [currentView, setCurrentView] = useState<'overview' | 'agents'>('overview');

  if (currentView === 'agents') {
    return <AgentDashboard />;
  }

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

      {/* Navigation */}
      <div style={{
        display: 'flex',
        gap: '1rem',
        marginBottom: '2rem'
      }}>
        <button
          onClick={() => setCurrentView('overview')}
          style={{
            padding: '8px 16px',
            backgroundColor: currentView === 'overview' ? 'var(--color-purple-6)' : 'transparent',
            color: currentView === 'overview' ? 'white' : 'var(--color-purple-6)',
            border: '1px solid var(--color-purple-3)',
            borderRadius: '6px',
            fontSize: '0.9rem',
            cursor: 'pointer',
            transition: 'all 0.2s ease'
          }}
        >
          Overview
        </button>
        <button
          onClick={() => setCurrentView('agents')}
          style={{
            padding: '8px 16px',
            backgroundColor: currentView === 'agents' ? 'var(--color-purple-6)' : 'transparent',
            color: currentView === 'agents' ? 'white' : 'var(--color-purple-6)',
            border: '1px solid var(--color-purple-3)',
            borderRadius: '6px',
            fontSize: '0.9rem',
            cursor: 'pointer',
            transition: 'all 0.2s ease'
          }}
        >
          Voice Agents
        </button>
      </div>

      {/* Voice Assistant Management */}
      <div style={{
        background: 'var(--color-purple-1)',
        borderRadius: '12px',
        border: '1px solid var(--color-purple-3)',
        padding: '2rem',
        marginBottom: '2rem'
      }}>
        <h3 style={{ 
          color: 'var(--color-purple-9)',
          margin: '0 0 1rem 0',
          fontSize: '1.2rem'
        }}>
          Voice Assistants
        </h3>
        <p style={{ color: 'var(--color-purple-7)', marginBottom: '1rem' }}>
          Create and manage AI voice assistants for your websites.
        </p>
        <button
          onClick={() => setCurrentView('agents')}
          style={{
            padding: '12px 24px',
            backgroundColor: 'var(--color-purple-6)',
            color: 'white',
            border: 'none',
            borderRadius: '6px',
            fontSize: '1rem',
            cursor: 'pointer',
            transition: 'all 0.2s ease'
          }}
          onMouseOver={(e) => {
            e.currentTarget.style.backgroundColor = 'var(--color-purple-7)';
          }}
          onMouseOut={(e) => {
            e.currentTarget.style.backgroundColor = 'var(--color-purple-6)';
          }}
        >
          Manage Voice Agents
        </button>
      </div>
    </div>
  );
} 