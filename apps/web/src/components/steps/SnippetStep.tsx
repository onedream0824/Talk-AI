import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOnboardingStore } from '../../store/onboardingStore';
import { useAuth } from '../AuthProvider';
import { Copy, CheckCircle } from 'lucide-react';

const SnippetStep: React.FC = () => {
  const navigate = useNavigate();
  const { userData, clearAfterDashboardNavigation, previousStep } = useOnboardingStore();
  const { user, signIn } = useAuth();
  const [copied, setCopied] = useState(false);
  const [snippet, setSnippet] = useState('');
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
      const installSnippet = `<!-- TalkAI Voice Widget - Add this to your website -->
${userData.widgetCode}

<!-- That's it! Your voice assistant will appear in the bottom-right corner. -->`;
      setSnippet(installSnippet);
    } else if (userData.assistantId) {
      // Use VAPI widget format based on documentation
      const installSnippet = `<!-- TalkAI Voice Widget - Add this to your website -->
<script src="https://unpkg.com/@vapi-ai/client-sdk-react/dist/embed/widget.umd.js" async type="text/javascript"></script>
<vapi-widget 
  public-key="${import.meta.env.VITE_VAPI_PUBLIC_KEY || 'your-vapi-public-key'}" 
  assistant-id="${userData.assistantId}" 
  mode="voice"
  theme="light"
  size="compact"
  radius="large"
  base-color="#ffffff"
  accent-color="#7e04ad"
  button-base-color="#000000"
  button-accent-color="#ffffff"
  position="bottom-right"
  main-label="Talk with ${userData.domain}"
  start-button-text="Start"
  end-button-text="End Call"
  voice-empty-message="Powered by Talk AI"
  require-consent="true"
  local-storage-key="${userData.domain}_widget_consent"
  show-transcript="true">
</vapi-widget>

<!-- That's it! Your voice assistant will appear in the bottom-right corner. -->`;
      setSnippet(installSnippet);
    } else {
      // Fallback for cases where agent creation is in progress
      const installSnippet = `<!-- TalkAI Voice Widget - Generating... -->
<!-- Your widget code will appear here once your voice agent is ready. -->
<!-- Please wait while we create your personalized assistant. -->`;
      setSnippet(installSnippet);
    }
  }, [userData]);

  const copyToClipboard = () => {
    navigator.clipboard.writeText(snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleGoToDashboard = async () => {
    if (user) {
      // Navigate to dashboard - don't clear data yet, let AuthProvider handle the sync
      navigate('/dashboard');
    } else {
      // If not authenticated, trigger sign in with Google
      try {
        await signIn();
      } catch (error) {
        console.error('Sign in failed:', error);
      }
    }
  };

  const handleBack = () => {
    previousStep();
    navigate('/pay');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-purple-50">
      <div className="max-w-4xl mx-auto px-6 py-12">
        {/* Success Header */}
        <div className="text-center mb-12">
          <div className="text-6xl mb-6">
            {isCreatingAgent ? '⚡' : '🎉'}
          </div>
          <h1 className="text-4xl font-bold text-gray-900 mb-4">
            {isCreatingAgent ? 'Creating Your Voice Assistant...' : 'Your Voice Assistant is Ready!'}
          </h1>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto">
            {isCreatingAgent 
              ? 'Please wait while we set up your personalized AI assistant'
              : 'Copy this code snippet and paste it into your website'
            }
          </p>
        </div>

        {/* Loading Indicator */}
        {isCreatingAgent && (
          <div className="bg-gradient-to-r from-amber-50 to-yellow-50 border border-amber-200 rounded-xl p-6 mb-8 flex items-center gap-4">
            <div className="w-5 h-5 border-2 border-amber-500 border-t-transparent rounded-full animate-spin"></div>
            <div>
              <h3 className="text-lg font-semibold text-gray-900">
                Setting up your AI assistant...
              </h3>
              <p className="text-gray-600">
                This may take up to 30 seconds
              </p>
            </div>
          </div>
        )}

        {/* Code Snippet Card */}
        <div className={`bg-white rounded-2xl border border-gray-200 shadow-lg overflow-hidden mb-8 ${isCreatingAgent ? 'opacity-60 pointer-events-none' : ''}`}>
          <div className="bg-gradient-to-r from-purple-600 to-indigo-600 px-6 py-4">
            <h2 className="text-lg font-semibold text-white">
              {isCreatingAgent ? 'Generating Installation Code...' : 'Installation Code'}
            </h2>
            <p className="text-purple-100 text-sm">
              {isCreatingAgent ? 'Your code will appear here shortly' : 'Add this to your website\'s HTML'}
            </p>
          </div>
          
          <div className="p-6">
            <div className="relative">
              <pre className="bg-gray-900 text-gray-100 p-6 rounded-lg overflow-auto text-sm font-mono leading-relaxed">
                <code>{snippet}</code>
              </pre>
              <button
                onClick={copyToClipboard}
                className={`absolute top-4 right-4 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                  copied 
                    ? 'bg-green-500 text-white' 
                    : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                }`}
              >
                {copied ? (
                  <span className="flex items-center gap-2">
                    <CheckCircle size={16} />
                    Copied!
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Copy size={16} />
                    Copy
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Configuration Summary (if available) */}
        {(userData.domain || userData.voicePreference || userData.selectedPlan) && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-lg p-6 mb-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
                <CheckCircle className="w-5 h-5 text-green-600" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900">
                Assistant Configuration
              </h3>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
              {userData.domain && (
                <div>
                  <p className="text-gray-500 font-medium mb-1">Domain:</p>
                  <p className="text-gray-900">{userData.domain}</p>
                </div>
              )}
              {userData.voicePreference && (
                <div>
                  <p className="text-gray-500 font-medium mb-1">Voice:</p>
                  <p className="text-gray-900 capitalize">{userData.voicePreference}</p>
                </div>
              )}
              {userData.selectedPlan && (
                <div>
                  <p className="text-gray-500 font-medium mb-1">Plan:</p>
                  <p className="text-gray-900 capitalize">{userData.selectedPlan}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Back button */}
        <button
          onClick={handleBack}
          className="absolute top-6 left-6 w-10 h-10 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-full hover:bg-white dark:hover:bg-gray-800 transition-all duration-200 shadow-sm hover:shadow-md"
        >
          ←
        </button>

        {/* Dashboard Button */}
        <div className="text-center">
          <button 
            onClick={handleGoToDashboard}
            className="button-gradient px-8 py-4 text-lg font-semibold rounded-xl shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all duration-200"
          >
            {user ? 'Go to Dashboard' : '🚀 Sign Up & Go to Dashboard'}
          </button>
          <p className="text-gray-500 text-sm mt-3">
            Customize your assistant, view analytics, and manage settings
          </p>
        </div>
      </div>
    </div>
  );
};

export default SnippetStep;