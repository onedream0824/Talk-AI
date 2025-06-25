import React, { useState, useEffect } from 'react';
import { useOnboardingStore } from '../../store/onboardingStore';

export default function SnippetStep() {
  const { userData } = useOnboardingStore();
  const [copied, setCopied] = useState(false);
  const [snippet, setSnippet] = useState('');

  // Generate installation snippet based on user data
  useEffect(() => {
    const domain = userData.domain || 'your-domain.com';
    const voice = userData.voicePreference || 'sarah';
    const plan = userData.selectedPlan || 'starter';
    
    const generatedSnippet = `<!-- TalkAI Installation Code -->
<script>
  (function() {
    var talkAI = document.createElement('script');
    talkAI.src = 'https://cdn.talkai.com/widget.js';
    talkAI.async = true;
    talkAI.setAttribute('data-domain', '${domain}');
    talkAI.setAttribute('data-voice', '${voice}');
    talkAI.setAttribute('data-plan', '${plan}');
    talkAI.setAttribute('data-api-key', 'YOUR_API_KEY_HERE');
    
    var firstScript = document.getElementsByTagName('script')[0];
    firstScript.parentNode.insertBefore(talkAI, firstScript);
  })();
</script>

<!-- Optional: Custom styling -->
<style>
  .talkai-widget {
    position: fixed;
    bottom: 20px;
    right: 20px;
    z-index: 1000;
  }
</style>`;
    
    setSnippet(generatedSnippet);
  }, [userData]);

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
    a.download = 'talkai-installation.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ maxWidth: '700px', margin: '0 auto' }}>
      <div className="text-center" style={{ marginBottom: 'var(--spacing-xl)' }}>
        <h2>🎉 Welcome to TalkAI!</h2>
        <p className="text-muted">
          Your AI voice assistant is ready! Add this code to your website to get started.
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
            Replace <code>YOUR_API_KEY_HERE</code> with your actual API key (check your email)
          </li>
          <li style={{ marginBottom: 'var(--spacing-sm)' }}>
            Test the widget by visiting your website - it should appear in the bottom-right corner
          </li>
          <li>
            Customize the styling and positioning as needed for your brand
          </li>
        </ol>
      </div>

      {/* Next Steps */}
      <div className="text-center">
        <h4 style={{ marginBottom: 'var(--spacing-md)' }}>🚀 What's Next?</h4>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 'var(--spacing-md)', marginBottom: 'var(--spacing-xl)' }}>
          <div className="card" style={{ textAlign: 'center' }}>
            <h5>📊 Dashboard</h5>
            <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
              Monitor conversations and analytics in your dashboard
            </p>
          </div>
          <div className="card" style={{ textAlign: 'center' }}>
            <h5>🎨 Customize</h5>
            <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
              Personalize your AI's responses and appearance
            </p>
          </div>
          <div className="card" style={{ textAlign: 'center' }}>
            <h5>📈 Scale</h5>
            <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
              Upgrade your plan as your traffic grows
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 'var(--spacing-md)', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button className="btn btn-primary" style={{ fontSize: 'var(--font-size-lg)' }}>
            Go to Dashboard
          </button>
          <button className="btn btn-secondary" style={{ fontSize: 'var(--font-size-lg)' }}>
            View Documentation
          </button>
        </div>
      </div>
    </div>
  );
} 