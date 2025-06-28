import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOnboardingStore } from '../../store/onboardingStore';
import { useAuth } from '../AuthProvider';

export default function SnippetStep() {
  const navigate = useNavigate();
  const { userData } = useOnboardingStore();
  const { user, signIn, isLoading } = useAuth();
  const [copied, setCopied] = useState(false);
  const [snippet, setSnippet] = useState('');
  const [showSignIn, setShowSignIn] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  // Generate installation snippet based on user data
  useEffect(() => {
    const domain = userData.domain || 'your-domain.com';
    const voice = userData.voicePreference || 'sarah';
    const plan = userData.selectedPlan || 'starter';
    
    // Generate a demo agent ID (in production, this would come from your backend)
    const demoAgentId = 'demo-agent-' + Math.random().toString(36).substr(2, 9);
    
    const generatedSnippet = `<!-- TalkAI Voice Widget -->
<script src="https://yourdomain.com/widget.js" 
        data-agent="${demoAgentId}"
        data-vapi-key="YOUR_VAPI_PUBLIC_KEY_HERE"
        data-color="#007bff"
        data-position="bottom-right">
</script>

<!-- Alternative configuration method -->
<script>
  // Optional: Configure via JavaScript
  window.VapiWidgetConfig = {
    agentId: "${demoAgentId}",
    vapiPublicKey: "YOUR_VAPI_PUBLIC_KEY_HERE",
    color: "#007bff",
    position: "bottom-right",
    theme: "auto",
    size: "medium"
  };
</script>`;
    
    setSnippet(generatedSnippet);
  }, [userData]);

  // Handle authentication state changes - redirect to dashboard when user signs in
  useEffect(() => {
    if (user && isAuthenticating) {
      // User just signed in, redirect to dashboard
      setIsAuthenticating(false);
      setShowSignIn(false);
      navigate('/dashboard');
    }
  }, [user, isAuthenticating, navigate]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([snippet], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'talkai-widget-installation.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleGoToDashboard = () => {
    if (user) {
      // User is already authenticated, go to dashboard
      navigate('/dashboard');
    } else {
      // User needs to sign in first
      setShowSignIn(true);
    }
  };

  const handleSignIn = async () => {
    try {
      setIsAuthenticating(true);
      await signIn('google');
      // Redirect will be handled by useEffect when user state changes
    } catch (error) {
      console.error('Sign in failed:', error);
      setIsAuthenticating(false);
      alert('Sign in failed. Please try again.');
    }
  };

  const handleTestWidget = () => {
    // Open a test page with the widget
    const testHTML = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>TalkAI Widget Test</title>
    <style>
        body {
            font-family: Arial, sans-serif;
            padding: 40px;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            min-height: 100vh;
            margin: 0;
        }
        .demo-content {
            max-width: 800px;
            margin: 0 auto;
            text-align: center;
        }
        h1 { font-size: 3rem; margin-bottom: 1rem; }
        p { font-size: 1.2rem; margin-bottom: 2rem; opacity: 0.9; }
    </style>
</head>
<body>
    <div class="demo-content">
        <h1>🎤 TalkAI Widget Demo</h1>
        <p>Look for the voice chat bubble in the bottom-right corner!</p>
        <p>Click it to start a conversation with your AI assistant.</p>
        <p><small>Note: You'll need a real VAPI public key for this to work.</small></p>
    </div>
    
    ${snippet}
</body>
</html>`;
    
    const blob = new Blob([testHTML], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div style={{ maxWidth: '700px', margin: '0 auto' }}>
      <div className="text-center" style={{ marginBottom: 'var(--spacing-xl)' }}>
        <h2>🎉 Your Voice Widget is Ready!</h2>
        <p className="text-muted">
          Add this simple code snippet to your website and start engaging visitors with AI-powered voice conversations.
        </p>
      </div>

      {/* Configuration Summary */}
      <div style={{
        backgroundColor: 'var(--color-background-alt)',
        padding: 'var(--spacing-lg)',
        borderRadius: 'var(--border-radius-lg)',
        marginBottom: 'var(--spacing-xl)'
      }}>
        <h3 style={{ margin: '0 0 var(--spacing-md) 0' }}>Your Configuration</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--spacing-md)' }}>
          <div>
            <strong>Domain:</strong><br />
            <span style={{ color: 'var(--color-text-muted)' }}>{userData.domain || 'Not specified'}</span>
          </div>
          <div>
            <strong>Voice:</strong><br />
            <span style={{ color: 'var(--color-text-muted)' }}>
              {userData.voicePreference ? 
                userData.voicePreference.charAt(0).toUpperCase() + userData.voicePreference.slice(1) : 
                'Not selected'
              }
            </span>
          </div>
          <div>
            <strong>Plan:</strong><br />
            <span style={{ color: 'var(--color-text-muted)' }}>
              {userData.selectedPlan ? 
                userData.selectedPlan.charAt(0).toUpperCase() + userData.selectedPlan.slice(1) : 
                'Not selected'
              }
            </span>
          </div>
        </div>
      </div>

      {/* Installation Code */}
      <div style={{ marginBottom: 'var(--spacing-xl)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-md)' }}>
          <h3 style={{ margin: 0 }}>Installation Code</h3>
          <div style={{ display: 'flex', gap: 'var(--spacing-sm)' }}>
            <button
              onClick={handleTestWidget}
              className="btn btn-primary"
              style={{ fontSize: 'var(--font-size-sm)' }}
            >
              🧪 Test Widget
            </button>
            <button
              onClick={handleCopy}
              className="btn btn-secondary"
              style={{ fontSize: 'var(--font-size-sm)' }}
            >
              {copied ? '✓ Copied!' : '📋 Copy'}
            </button>
            <button
              onClick={handleDownload}
              className="btn btn-secondary"
              style={{ fontSize: 'var(--font-size-sm)' }}
            >
              💾 Download
            </button>
          </div>
        </div>
        
        <div style={{
          backgroundColor: 'var(--color-gray-900)',
          color: 'var(--color-gray-100)',
          padding: 'var(--spacing-lg)',
          borderRadius: 'var(--border-radius-lg)',
          fontFamily: 'Monaco, Consolas, "Courier New", monospace',
          fontSize: 'var(--font-size-sm)',
          lineHeight: 1.5,
          overflow: 'auto',
          maxHeight: '400px'
        }}>
          <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{snippet}</pre>
        </div>
      </div>

      {/* Instructions */}
      <div style={{
        backgroundColor: 'var(--color-primary-light)',
        padding: 'var(--spacing-lg)',
        borderRadius: 'var(--border-radius-lg)',
        marginBottom: 'var(--spacing-xl)'
      }}>
        <h4 style={{ margin: '0 0 var(--spacing-md) 0', color: 'var(--color-primary)' }}>
          📋 Installation Instructions
        </h4>
        <ol style={{ margin: 0, paddingLeft: 'var(--spacing-lg)' }}>
          <li style={{ marginBottom: 'var(--spacing-sm)' }}>
            Copy the code above and paste it before the closing <code>&lt;/body&gt;</code> tag on your website
          </li>
          <li style={{ marginBottom: 'var(--spacing-sm)' }}>
            Replace <code>YOUR_VAPI_PUBLIC_KEY_HERE</code> with your VAPI public key from <a href="https://dashboard.vapi.ai" target="_blank" rel="noopener noreferrer">dashboard.vapi.ai</a>
          </li>
          <li style={{ marginBottom: 'var(--spacing-sm)' }}>
            Test the widget by visiting your website - a voice chat bubble will appear in the bottom-right corner
          </li>
          <li>
            Customize the appearance by modifying the <code>data-color</code> and <code>data-position</code> attributes
          </li>
        </ol>
      </div>

      {/* Features Highlight */}
      <div style={{
        backgroundColor: 'var(--color-success-light)',
        padding: 'var(--spacing-lg)',
        borderRadius: 'var(--border-radius-lg)',
        marginBottom: 'var(--spacing-xl)'
      }}>
        <h4 style={{ margin: '0 0 var(--spacing-md) 0', color: 'var(--color-success)' }}>
          ✨ Widget Features
        </h4>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--spacing-md)' }}>
          <div>
            <strong>🎯 Smart Positioning</strong><br />
            <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
              Automatically adapts to mobile and desktop
            </span>
          </div>
          <div>
            <strong>🎨 Brand Matching</strong><br />
            <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
              Customizable colors and themes
            </span>
          </div>
          <div>
            <strong>⚡ Fast Loading</strong><br />
            <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
              Lightweight and optimized for performance
            </span>
          </div>
          <div>
            <strong>🔒 Privacy First</strong><br />
            <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
              No tracking, respects user privacy
            </span>
          </div>
        </div>
      </div>

      {/* Next Steps */}
      <div className="text-center">
        <h4 style={{ marginBottom: 'var(--spacing-md)' }}>🚀 What's Next?</h4>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 'var(--spacing-md)', marginBottom: 'var(--spacing-xl)' }}>
          <div className="card" style={{ textAlign: 'center' }}>
            <h5>📊 Dashboard</h5>
            <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
              Monitor conversations, analytics, and manage your agents
            </p>
          </div>
          <div className="card" style={{ textAlign: 'center' }}>
            <h5>🤖 Create Agents</h5>
            <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
              Build custom AI assistants for different use cases
            </p>
          </div>
          <div className="card" style={{ textAlign: 'center' }}>
            <h5>📈 Scale Up</h5>
            <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
              Upgrade your plan as your traffic grows
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 'var(--spacing-md)', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button 
            onClick={handleGoToDashboard}
            className="btn btn-primary" 
            style={{ fontSize: 'var(--font-size-lg)' }}
          >
            {user ? 'Go to Dashboard' : 'Sign Up & Go to Dashboard'}
          </button>
          <button 
            onClick={handleTestWidget}
            className="btn btn-secondary" 
            style={{ fontSize: 'var(--font-size-lg)' }}
          >
            🧪 Test Widget
          </button>
        </div>
      </div>

      {/* Sign In Modal */}
      {showSignIn && !user && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            backgroundColor: 'white',
            padding: 'var(--spacing-2xl)',
            borderRadius: 'var(--border-radius-lg)',
            maxWidth: '400px',
            width: '90%',
            textAlign: 'center',
            boxShadow: '0 10px 30px rgba(0, 0, 0, 0.3)'
          }}>
            <h3 style={{ marginBottom: 'var(--spacing-lg)' }}>Sign Up to Access Your Dashboard</h3>
            <p style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--spacing-xl)' }}>
              Create an account to manage your AI voice assistants, view analytics, and create custom agents.
            </p>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-md)' }}>
              <button
                onClick={handleSignIn}
                disabled={isLoading || isAuthenticating}
                className="btn btn-primary"
                style={{ 
                  fontSize: 'var(--font-size-lg)',
                  padding: 'var(--spacing-lg) var(--spacing-xl)'
                }}
              >
                {isLoading || isAuthenticating ? 'Signing in...' : '🔐 Sign in with Google'}
              </button>
              
              <button
                onClick={() => setShowSignIn(false)}
                className="btn btn-secondary"
                style={{ fontSize: 'var(--font-size-md)' }}
              >
                Maybe Later
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
} 