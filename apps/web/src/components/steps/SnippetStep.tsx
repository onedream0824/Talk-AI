import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOnboardingStore } from '../../store/onboardingStore';
import { useAuth } from '../AuthProvider';
import { Copy, CheckCircle, Download, ExternalLink } from 'lucide-react';

const SnippetStep: React.FC = () => {
  const navigate = useNavigate();
  const { userData, clearAfterDashboardNavigation } = useOnboardingStore();
  const { user, signIn } = useAuth();
  const [copied, setCopied] = useState(false);
  const [snippet, setSnippet] = useState('');
  const [showSignIn, setShowSignIn] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isCreatingAgent, setIsCreatingAgent] = useState(false);

  // Check if agent is being created (has session_id but no agentId yet)
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const sessionId = urlParams.get('session_id');
    
    if (sessionId && userData.paymentStatus === 'completed' && !userData.agentId) {
      setIsCreatingAgent(true);
      
      // Poll for agent creation completion
      const checkAgentCreation = setInterval(() => {
        const currentData = useOnboardingStore.getState().userData;
        if (currentData.agentId) {
          setIsCreatingAgent(false);
          clearInterval(checkAgentCreation);
        }
      }, 1000);
      
      // Clear interval after 30 seconds (timeout)
      setTimeout(() => {
        clearInterval(checkAgentCreation);
        setIsCreatingAgent(false);
      }, 30000);
      
      return () => clearInterval(checkAgentCreation);
    }
  }, [userData.paymentStatus, userData.agentId]);

  // Generate installation snippet based on user data
  useEffect(() => {
    // Use the real widget code from the backend if available
    if (userData.widgetCode) {
      const installSnippet = `<!-- TalkAI Voice Widget - Add this ONE line to your website -->
${userData.widgetCode}

<!-- That's it! Your voice assistant will appear as a chat bubble. -->`;
      setSnippet(installSnippet);
    } else {
      // Fallback for dev/demo mode
      const domain = userData.domain || 'your-domain.com';
      const agentId = userData.agentId || `demo_${domain.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}`;
      
      // Use the full API URL for the widget script
      const apiUrl = import.meta.env.VITE_API_URL || 'https://api.talkai.com';
      
      const installSnippet = `<!-- TalkAI Voice Widget - Add this ONE line to your website -->
<script src="${apiUrl}/widget.js" data-agent="${agentId}"></script>

<!-- That's it! Your voice assistant will appear as a chat bubble. -->`;
      setSnippet(installSnippet);
    }
  }, [userData]);

  const copyToClipboard = () => {
    navigator.clipboard.writeText(snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadCode = () => {
    const element = document.createElement('a');
    const file = new Blob([snippet], { type: 'text/html' });
    element.href = URL.createObjectURL(file);
    element.download = 'talkai-widget.html';
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const testWidget = () => {
    window.open('/widget-test.html', '_blank');
  };

  const handleGoToDashboard = async () => {
    if (user) {
      // Navigate to dashboard - don't clear data yet, let AuthProvider handle the sync
      navigate('/dashboard');
    } else {
      setShowSignIn(true);
    }
  };

  const handleSignIn = async () => {
    setIsAuthenticating(true);
    try {
      await signIn();
      // Don't navigate here - the OAuth redirect will handle it
      setShowSignIn(false);
    } catch (error) {
      console.error('Sign in failed:', error);
      setIsAuthenticating(false);
    }
  };

  return (
    <div style={{ 
      maxWidth: 'var(--content-max-width)', 
      margin: '0 auto', 
      padding: 'var(--spacing-2xl)',
      display: 'flex',
      flexDirection: 'column',
      gap: 'var(--spacing-2xl)'
    }}>
      {/* Success Header */}
      <div className="text-center" style={{ marginBottom: 'var(--spacing-xl)' }}>
        <div style={{ fontSize: '4rem', marginBottom: 'var(--spacing-lg)' }}>
          {isCreatingAgent ? '⚡' : '🎉'}
        </div>
        <h1 style={{ 
          fontSize: 'var(--font-size-4xl)', 
          fontWeight: '700',
          color: 'var(--color-text)',
          marginBottom: 'var(--spacing-md)',
          margin: 0
        }}>
          {isCreatingAgent ? 'Creating Your Voice Assistant...' : 'Your Voice Assistant is Ready!'}
        </h1>
        <p style={{ 
          fontSize: 'var(--font-size-xl)', 
          color: 'var(--color-text-muted)',
          maxWidth: '600px',
          margin: '0 auto'
        }}>
          {isCreatingAgent 
            ? 'Please wait while we set up your personalized AI assistant'
            : 'Copy this code snippet and paste it into your website'
          }
        </p>
      </div>

      {/* Agent Info Card */}
      {userData.agentId && (
        <div style={{
          background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)',
          border: '1px solid #bfdbfe',
          borderRadius: 'var(--border-radius-xl)',
          padding: 'var(--spacing-xl)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-md)' }}>
            <div style={{
              width: '32px',
              height: '32px',
              backgroundColor: 'var(--color-primary)',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
              fontSize: 'var(--font-size-sm)',
              fontWeight: '600'
            }}>
              AI
            </div>
            <div>
              <h3 style={{ 
                margin: 0, 
                fontSize: 'var(--font-size-lg)', 
                fontWeight: '600',
                color: 'var(--color-text)'
              }}>
                Agent Details
              </h3>
              <p style={{ 
                margin: 0, 
                fontSize: 'var(--font-size-sm)', 
                color: 'var(--color-text-muted)' 
              }}>
                Agent ID: {userData.agentId}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Loading Indicator */}
      {isCreatingAgent && (
        <div style={{
          background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)',
          border: '1px solid #f59e0b',
          borderRadius: 'var(--border-radius-xl)',
          padding: 'var(--spacing-xl)',
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--spacing-md)'
        }}>
          <div style={{
            width: '20px',
            height: '20px',
            border: '2px solid #f59e0b',
            borderTop: '2px solid transparent',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite'
          }} />
          <div>
            <h3 style={{ 
              margin: 0, 
              fontSize: 'var(--font-size-lg)', 
              fontWeight: '600',
              color: 'var(--color-text)'
            }}>
              Setting up your AI assistant...
            </h3>
            <p style={{ 
              margin: 0, 
              fontSize: 'var(--font-size-sm)', 
              color: 'var(--color-text-muted)' 
            }}>
              This may take up to 30 seconds
            </p>
          </div>
        </div>
      )}

      {/* Code Snippet Card */}
      <div className="card" style={{ 
        overflow: 'hidden',
        opacity: isCreatingAgent ? 0.6 : 1,
        pointerEvents: isCreatingAgent ? 'none' : 'auto'
      }}>
        <div style={{
          backgroundColor: 'var(--color-background-alt)',
          padding: 'var(--spacing-xl)',
          borderBottom: '1px solid var(--color-border)'
        }}>
          <h2 style={{ 
            fontSize: 'var(--font-size-lg)', 
            fontWeight: '600',
            color: 'var(--color-text)',
            margin: 0,
            marginBottom: 'var(--spacing-xs)'
          }}>
            {isCreatingAgent ? 'Generating Installation Code...' : 'Installation Code'}
          </h2>
          <p style={{ 
            fontSize: 'var(--font-size-sm)', 
            color: 'var(--color-text-muted)',
            margin: 0
          }}>
            {isCreatingAgent ? 'Your code will appear here shortly' : 'Add this to your website\'s HTML'}
          </p>
        </div>
        
        <div style={{ padding: 'var(--spacing-xl)' }}>
          <div style={{ position: 'relative' }}>
            <pre style={{
              backgroundColor: '#1a1a1a',
              color: '#f5f5f5',
              padding: 'var(--spacing-xl)',
              borderRadius: 'var(--border-radius-lg)',
              overflow: 'auto',
              fontSize: 'var(--font-size-sm)',
              fontFamily: 'monospace',
              lineHeight: '1.6',
              margin: 0
            }}>
              <code>{snippet}</code>
            </pre>
            <button
              onClick={copyToClipboard}
              className="btn"
              style={{
                position: 'absolute',
                top: 'var(--spacing-lg)',
                right: 'var(--spacing-lg)',
                backgroundColor: copied ? 'var(--color-success)' : 'var(--color-surface)',
                color: copied ? 'white' : 'var(--color-text)',
                border: copied ? 'none' : '1px solid var(--color-border)',
                fontSize: 'var(--font-size-sm)',
                padding: 'var(--spacing-sm) var(--spacing-lg)'
              }}
            >
              {copied ? '✓ Copied!' : 'Copy'}
            </button>
          </div>

          <div style={{ 
            display: 'flex', 
            flexWrap: 'wrap',
            gap: 'var(--spacing-md)', 
            marginTop: 'var(--spacing-xl)' 
          }}>
            <button
              onClick={testWidget}
              className="btn btn-primary"
              style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-sm)' }}
            >
              <span>✓</span>
              <span>Test Widget</span>
            </button>
            <button
              onClick={downloadCode}
              className="btn btn-secondary"
              style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-sm)' }}
            >
              <span>⬇️</span>
              <span>Download Code</span>
            </button>
          </div>
        </div>
      </div>

      {/* Installation Instructions */}
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-md)', marginBottom: 'var(--spacing-lg)' }}>
          <div style={{
            width: '32px',
            height: '32px',
            backgroundColor: '#f97316',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 'var(--font-size-sm)'
          }}>
            📋
          </div>
          <h3 style={{ 
            fontSize: 'var(--font-size-lg)', 
            fontWeight: '600',
            color: 'var(--color-text)',
            margin: 0
          }}>
            Installation Instructions
          </h3>
        </div>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-lg)' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--spacing-md)' }}>
            <div style={{
              width: '24px',
              height: '24px',
              backgroundColor: 'var(--color-primary)',
              color: 'white',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 'var(--font-size-sm)',
              fontWeight: '600',
              flexShrink: 0,
              marginTop: '2px'
            }}>
              1
            </div>
            <div>
              <p style={{ 
                fontWeight: '500',
                color: 'var(--color-text)',
                margin: 0,
                marginBottom: 'var(--spacing-xs)'
              }}>
                Copy the code snippet above
              </p>
              <p style={{ 
                fontSize: 'var(--font-size-sm)', 
                color: 'var(--color-text-muted)',
                margin: 0
              }}>
                Click the "Copy" button to copy the widget code
              </p>
            </div>
          </div>
          
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--spacing-md)' }}>
            <div style={{
              width: '24px',
              height: '24px',
              backgroundColor: 'var(--color-primary)',
              color: 'white',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 'var(--font-size-sm)',
              fontWeight: '600',
              flexShrink: 0,
              marginTop: '2px'
            }}>
              2
            </div>
            <div>
              <p style={{ 
                fontWeight: '500',
                color: 'var(--color-text)',
                margin: 0,
                marginBottom: 'var(--spacing-xs)'
              }}>
                Paste it anywhere in your website's HTML (before closing &lt;/body&gt; tag)
              </p>
              <p style={{ 
                fontSize: 'var(--font-size-sm)', 
                color: 'var(--color-text-muted)',
                margin: 0
              }}>
                Add it to your index.html, WordPress theme, or any page where you want the voice assistant
              </p>
            </div>
          </div>
          
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--spacing-md)' }}>
            <div style={{
              width: '24px',
              height: '24px',
              backgroundColor: 'var(--color-primary)',
              color: 'white',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 'var(--font-size-sm)',
              fontWeight: '600',
              flexShrink: 0,
              marginTop: '2px'
            }}>
              3
            </div>
            <div>
              <p style={{ 
                fontWeight: '500',
                color: 'var(--color-text)',
                margin: 0,
                marginBottom: 'var(--spacing-xs)'
              }}>
                That's it! Your voice assistant will appear as a chat bubble
              </p>
              <p style={{ 
                fontSize: 'var(--font-size-sm)', 
                color: 'var(--color-text-muted)',
                margin: 0
              }}>
                Visitors can click the bubble to start talking to your AI assistant
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Features Grid */}
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
        gap: 'var(--spacing-xl)'
      }}>
        <div className="text-center" style={{ 
          padding: 'var(--spacing-xl)',
          backgroundColor: '#f0fdf4',
          border: '1px solid #bbf7d0',
          borderRadius: 'var(--border-radius-xl)'
        }}>
          <div style={{ fontSize: '3rem', marginBottom: 'var(--spacing-md)' }}>🎨</div>
          <h3 style={{ 
            fontSize: 'var(--font-size-lg)', 
            fontWeight: '600',
            color: 'var(--color-text)',
            margin: 0,
            marginBottom: 'var(--spacing-sm)'
          }}>
            Customizable
          </h3>
          <p style={{ 
            fontSize: 'var(--font-size-sm)', 
            color: 'var(--color-text-muted)',
            margin: 0
          }}>
            Change colors, position, and styling
          </p>
        </div>
        
        <div className="text-center" style={{ 
          padding: 'var(--spacing-xl)',
          backgroundColor: '#eff6ff',
          border: '1px solid #bfdbfe',
          borderRadius: 'var(--border-radius-xl)'
        }}>
          <div style={{ fontSize: '3rem', marginBottom: 'var(--spacing-md)' }}>🎙️</div>
          <h3 style={{ 
            fontSize: 'var(--font-size-lg)', 
            fontWeight: '600',
            color: 'var(--color-text)',
            margin: 0,
            marginBottom: 'var(--spacing-sm)'
          }}>
            Voice Ready
          </h3>
          <p style={{ 
            fontSize: 'var(--font-size-sm)', 
            color: 'var(--color-text-muted)',
            margin: 0
          }}>
            Real voice conversations with your customers
          </p>
        </div>
        
        <div className="text-center" style={{ 
          padding: 'var(--spacing-xl)',
          backgroundColor: '#faf5ff',
          border: '1px solid #d8b4fe',
          borderRadius: 'var(--border-radius-xl)'
        }}>
          <div style={{ fontSize: '3rem', marginBottom: 'var(--spacing-md)' }}>📱</div>
          <h3 style={{ 
            fontSize: 'var(--font-size-lg)', 
            fontWeight: '600',
            color: 'var(--color-text)',
            margin: 0,
            marginBottom: 'var(--spacing-sm)'
          }}>
            Mobile Friendly
          </h3>
          <p style={{ 
            fontSize: 'var(--font-size-sm)', 
            color: 'var(--color-text-muted)',
            margin: 0
          }}>
            Works perfectly on all devices
          </p>
        </div>
      </div>

      {/* Configuration Summary */}
      {(userData.domain || userData.voicePreference || userData.selectedPlan) && (
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-md)', marginBottom: 'var(--spacing-lg)' }}>
            <div style={{
              width: '32px',
              height: '32px',
              backgroundColor: 'var(--color-success)',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
              fontSize: 'var(--font-size-sm)'
            }}>
              ✓
            </div>
            <h3 style={{ 
              fontSize: 'var(--font-size-lg)', 
              fontWeight: '600',
              color: 'var(--color-text)',
              margin: 0
            }}>
              Your Assistant Configuration
            </h3>
          </div>
          
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 'var(--spacing-lg)',
            marginBottom: 'var(--spacing-xl)'
          }}>
            {userData.domain && (
              <div>
                <p style={{ 
                  fontSize: 'var(--font-size-sm)', 
                  fontWeight: '500',
                  color: 'var(--color-text-muted)',
                  margin: 0,
                  marginBottom: 'var(--spacing-xs)'
                }}>
                  Domain:
                </p>
                <p style={{ 
                  fontSize: 'var(--font-size-sm)', 
                  color: 'var(--color-text)',
                  margin: 0
                }}>
                  {userData.domain}
                </p>
              </div>
            )}
            {userData.voicePreference && (
              <div>
                <p style={{ 
                  fontSize: 'var(--font-size-sm)', 
                  fontWeight: '500',
                  color: 'var(--color-text-muted)',
                  margin: 0,
                  marginBottom: 'var(--spacing-xs)'
                }}>
                  Voice:
                </p>
                <p style={{ 
                  fontSize: 'var(--font-size-sm)', 
                  color: 'var(--color-text)',
                  margin: 0,
                  textTransform: 'capitalize'
                }}>
                  {userData.voicePreference}
                </p>
              </div>
            )}
            {userData.selectedPlan && (
              <div>
                <p style={{ 
                  fontSize: 'var(--font-size-sm)', 
                  fontWeight: '500',
                  color: 'var(--color-text-muted)',
                  margin: 0,
                  marginBottom: 'var(--spacing-xs)'
                }}>
                  Plan:
                </p>
                <p style={{ 
                  fontSize: 'var(--font-size-sm)', 
                  color: 'var(--color-text)',
                  margin: 0,
                  textTransform: 'capitalize'
                }}>
                  {userData.selectedPlan}
                </p>
              </div>
            )}
            {userData.assistantId && (
              <div>
                <p style={{ 
                  fontSize: 'var(--font-size-sm)', 
                  fontWeight: '500',
                  color: 'var(--color-text-muted)',
                  margin: 0,
                  marginBottom: 'var(--spacing-xs)'
                }}>
                  Assistant ID:
                </p>
                <p style={{ 
                  fontSize: 'var(--font-size-sm)', 
                  color: 'var(--color-text)',
                  margin: 0,
                  fontFamily: 'monospace'
                }}>
                  {userData.assistantId}
                </p>
              </div>
            )}
          </div>
          
          <div style={{
            paddingTop: 'var(--spacing-lg)',
            borderTop: '1px solid var(--color-border)'
          }}>
            <button 
              onClick={handleGoToDashboard}
              className="btn"
              style={{
                width: '100%',
                padding: 'var(--spacing-lg) var(--spacing-2xl)',
                background: 'linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-hover) 100%)',
                color: 'white',
                border: 'none',
                fontSize: 'var(--font-size-lg)',
                fontWeight: '500',
                boxShadow: 'var(--shadow-lg)',
                marginBottom: 'var(--spacing-sm)'
              }}
            >
              {user ? '🚀 Go to Dashboard' : '🏠 Sign Up & Go to Dashboard'}
            </button>
            <p style={{ 
              fontSize: 'var(--font-size-sm)', 
              color: 'var(--color-text-muted)',
              margin: 0,
              textAlign: 'center'
            }}>
              Customize your assistant, view analytics, and manage settings
            </p>
          </div>
        </div>
      )}

      {/* Sign In Modal */}
      {showSignIn && (
        <div style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 'var(--spacing-lg)',
          zIndex: 1000
        }}>
          <div style={{
            backgroundColor: 'var(--color-surface)',
            borderRadius: 'var(--border-radius-xl)',
            padding: 'var(--spacing-2xl)',
            maxWidth: '400px',
            width: '100%',
            boxShadow: 'var(--shadow-lg)'
          }}>
            <h3 style={{ 
              fontSize: 'var(--font-size-2xl)', 
              fontWeight: '700',
              color: 'var(--color-text)',
              margin: 0,
              marginBottom: 'var(--spacing-lg)'
            }}>
              Sign Up to Continue
            </h3>
            <p style={{ 
              color: 'var(--color-text-muted)',
              margin: 0,
              marginBottom: 'var(--spacing-md)'
            }}>
              Create your account to access your personalized dashboard where you can:
            </p>
            <ul style={{
              color: 'var(--color-text-muted)',
              marginBottom: 'var(--spacing-xl)',
              paddingLeft: 'var(--spacing-lg)',
              lineHeight: '1.5',
              fontSize: 'var(--font-size-sm)'
            }}>
              <li>Customize voice, styling, and responses</li>
              <li>Update business content and information</li>
              <li>Monitor conversations and analytics</li>
              <li>Get your widget code anytime</li>
            </ul>
            <div style={{ display: 'flex', gap: 'var(--spacing-lg)' }}>
              <button
                onClick={handleSignIn}
                disabled={isAuthenticating}
                className="btn btn-primary"
                style={{ flex: 1 }}
              >
                {isAuthenticating ? 'Signing In...' : 'Sign Up with Google'}
              </button>
              <button
                onClick={() => setShowSignIn(false)}
                className="btn btn-secondary"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SnippetStep; 