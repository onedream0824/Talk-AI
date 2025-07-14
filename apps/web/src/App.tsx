import { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation, useNavigate, Navigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useOnboardingStore, STEPS, STEP_ROUTES, type OnboardingStep } from './store/onboardingStore';
import ProgressBar from './components/ProgressBar';
import { AuthGate } from './components/AuthGate';
import Dashboard from './components/Dashboard';

// Step components
import LandingStep from './components/steps/LandingStep';
import LookupStep from './components/steps/LookupStep';
import VoiceDemoStep from './components/steps/VoiceDemoStep';
import PricingStep from './components/steps/PricingStep';
import PayStep from './components/steps/PayStep';
import SnippetStep from './components/steps/SnippetStep';

import './App.css';

// Agent creation function
async function createAgentAfterPayment(userData: any) {
  try {
    console.log('🚀 Creating agent after payment with data:', userData);
    
    // First, scrape the domain for content
    console.log('🔍 Scraping domain:', userData.domain);
    const scrapeResponse = await fetch(`/api/scrape?domain=${encodeURIComponent(userData.domain)}`, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      }
    });
    
    const scrapeData = await scrapeResponse.json();
    const scrapedContent = scrapeData.content || '';
    console.log('📄 Scraped content length:', scrapedContent.length);
    
    // Create the voice agent
    const agentResponse = await fetch('/api/create-voice-agent', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        domain: userData.domain,
        voicePreference: userData.voicePreference || 'sarah',
        scrapedContent: scrapedContent,
        plan: userData.selectedPlan || 'starter',
        userEmail: userData.customerEmail || `user@${userData.domain}`,
        userName: userData.customerName || 'User'
      })
    });
    
    if (agentResponse.ok) {
      const agentData = await agentResponse.json();
      console.log('✅ Agent created successfully:', agentData);
      
      // Update the store with agent information
      useOnboardingStore.getState().updateUserData({
        agentId: agentData.agentId,
        assistantId: agentData.assistantId,
        widgetCode: agentData.widgetCode,
        firstMessage: agentData.firstMessage,
        tempUserId: agentData.tempUserId
      });
      
      console.log('✅ Store updated with agent data');
      
      // Trigger a custom event to notify AuthProvider that agent data is ready
      window.dispatchEvent(new CustomEvent('agentDataReady', { 
        detail: { 
          agentId: agentData.agentId, 
          assistantId: agentData.assistantId 
        } 
      }));
    } else {
      const errorText = await agentResponse.text();
      console.error('❌ Failed to create agent:', {
        status: agentResponse.status,
        statusText: agentResponse.statusText,
        error: errorText
      });
      
      // Still trigger the event even if agent creation failed partially
      // This allows the user to proceed to dashboard and potentially retry
      console.log('⚠️ Triggering agentDataReady event despite creation error for user recovery');
      window.dispatchEvent(new CustomEvent('agentDataReady', { 
        detail: { 
          error: true,
          agentId: null, 
          assistantId: null 
        } 
      }));
    }
  } catch (error) {
    console.error('❌ Error creating agent after payment:', {
      error: error instanceof Error ? error.message : error,
      stack: error instanceof Error ? error.stack : undefined,
      userData
    });
    
    // Trigger the event even on error so user can proceed to dashboard
    console.log('⚠️ Triggering agentDataReady event despite error for user recovery');
    window.dispatchEvent(new CustomEvent('agentDataReady', { 
      detail: { 
        error: true,
        message: error instanceof Error ? error.message : 'Unknown error',
        agentId: null, 
        assistantId: null 
      } 
    }));
  }
}

// Route sync component to keep store in sync with URL
function RouteSync() {
  const location = useLocation();
  const navigate = useNavigate();
  const { setStep, currentStep } = useOnboardingStore();

  useEffect(() => {
    // Skip route sync for dashboard - it's not part of onboarding flow
    if (location.pathname === '/dashboard') {
      return;
    }

    // Find step based on current pathname
    const stepEntry = Object.entries(STEP_ROUTES).find(([, route]) => route === location.pathname);
    
    if (stepEntry) {
      const [step] = stepEntry as [OnboardingStep, string];
      if (step !== currentStep) {
        setStep(step);
      }
    } else {
      // If no matching route and not dashboard, redirect to landing
      navigate('/', { replace: true });
    }
  }, [location.pathname, setStep, currentStep, navigate]);

  return null;
}

// Main app content component
// Shared animation variants
const pageVariants = {
  initial: { opacity: 0, x: 20 },
  in: { opacity: 1, x: 0 },
  out: { opacity: 0, x: -20 }
};

const pageTransition = {
  duration: 0.3
};

function AppContent() {
  const location = useLocation();
  const navigate = useNavigate();
  const { currentStep, getProgress, canGoPrevious, previousStep } = useOnboardingStore();

  const handleBackClick = () => {
    if (canGoPrevious()) {
      const currentIndex = useOnboardingStore.getState().stepIndex;
      const previousIndex = Math.max(currentIndex - 1, 0);
      const previousStepName = STEPS[previousIndex];
      const previousRoute = STEP_ROUTES[previousStepName];
      
      previousStep(); // Update store state
      navigate(previousRoute); // Navigate to previous route
    }
  };

  return (
    <div className="app">
      <RouteSync />
      
      {/* Header with progress - hide for snippet step and dashboard */}
      {currentStep !== 'landing' && currentStep !== 'snippet' && location.pathname !== '/dashboard' && (
        <header className="app-header">
          <div className="header-content">
            <div className="brand">
              <h1 className="brand-title">TALK AI</h1>
            </div>
            
            <div className="progress-section">
              <div className="step-info">
                <span className="step-counter">
                  Step {useOnboardingStore.getState().stepIndex + 1} of 6
                </span>
                <span className="progress-percentage">
                  {Math.round(getProgress())}%
                </span>
              </div>
              <ProgressBar progress={getProgress()} />
            </div>
          </div>
        </header>
      )}

      {/* Main content area */}
      <main className={`app-main ${currentStep === 'snippet' ? 'snippet-page' : ''}`}>
        <AnimatePresence mode="wait">
          <Routes key={location.pathname}>
            {/* Dashboard route - full page layout without containers */}
            <Route
              path="/dashboard"
              element={
                (() => {
                  // Process URL parameters on dashboard route (for Google Auth redirects)
                  const urlParams = new URLSearchParams(window.location.search);
                  const agentId = urlParams.get('agentId');
                  const domain = urlParams.get('domain');
                  const selectedPlan = urlParams.get('selectedPlan');
                  const voicePreference = urlParams.get('voicePreference');
                  const paymentStatus = urlParams.get('paymentStatus');
                  
                  // If we have URL parameters, update the onboarding store and potentially create the agent
                  if (agentId && paymentStatus === 'completed') {
                    console.log('🔄 Dashboard: Processing URL parameters...');
                    console.log('  agentId:', agentId);
                    console.log('  domain:', domain);
                    console.log('  selectedPlan:', selectedPlan);
                    console.log('  voicePreference:', voicePreference);
                    
                    // Check if we already have this data in the store
                    const currentData = useOnboardingStore.getState().userData;
                    
                    // Update onboarding store with URL data
                    useOnboardingStore.getState().updateUserData({
                      agentId,
                      domain: domain || '',
                      selectedPlan: selectedPlan || 'starter',
                      voicePreference: voicePreference || 'sarah',
                      paymentStatus: 'completed'
                    });
                    
                    // If we don't have an assistantId, we need to create the agent
                    if (!currentData.assistantId && domain) {
                      console.log('🤖 Dashboard: Missing assistantId, creating agent...');
                      createAgentAfterPayment({
                        agentId,
                        domain,
                        selectedPlan: selectedPlan || 'starter',
                        voicePreference: voicePreference || 'sarah',
                        paymentStatus: 'completed'
                      });
                    }
                    
                    console.log('✅ Dashboard: Updated onboarding store with URL data');
                  }
                  
                  return (
                    <AuthGate redirectTo="/">
                      <Dashboard />
                    </AuthGate>
                  );
                })()
              }
            />
            
            {/* All other routes use the standard container layout */}
            <Route
              path="/"
              element={
                <div className={`content-container ${currentStep === 'snippet' ? 'snippet-container' : ''}`}>
                  <motion.div
                    initial="initial"
                    animate="in"
                    exit="out"
                    variants={pageVariants}
                    transition={pageTransition}
                    className="step-container"
                  >
                    <LandingStep />
                  </motion.div>
                </div>
              }
            />
            <Route
              path="/lookup"
              element={
                <div className={`content-container ${currentStep === 'snippet' ? 'snippet-container' : ''}`}>
                  <motion.div
                    initial="initial"
                    animate="in"
                    exit="out"
                    variants={pageVariants}
                    transition={pageTransition}
                    className="step-container"
                  >
                    <LookupStep />
                  </motion.div>
                </div>
              }
            />
            <Route
              path="/voice-demo"
              element={
                <div className={`content-container ${currentStep === 'snippet' ? 'snippet-container' : ''}`}>
                  <motion.div
                    initial="initial"
                    animate="in"
                    exit="out"
                    variants={pageVariants}
                    transition={pageTransition}
                    className="step-container"
                  >
                    <VoiceDemoStep />
                  </motion.div>
                </div>
              }
            />
            <Route
              path="/pricing"
              element={
                <div className={`content-container ${currentStep === 'snippet' ? 'snippet-container' : ''}`}>
                  <motion.div
                    initial="initial"
                    animate="in"
                    exit="out"
                    variants={pageVariants}
                    transition={pageTransition}
                    className="step-container"
                  >
                    <PricingStep />
                  </motion.div>
                </div>
              }
            />
            <Route
              path="/pay"
              element={
                <div className={`content-container ${currentStep === 'snippet' ? 'snippet-container' : ''}`}>
                  <motion.div
                    initial="initial"
                    animate="in"
                    exit="out"
                    variants={pageVariants}
                    transition={pageTransition}
                    className="step-container"
                  >
                    <PayStep />
                  </motion.div>
                </div>
              }
            />
            <Route
              path="/snippet"
              element={<SnippetRouteHandler />}
            />
          </Routes>
        </AnimatePresence>
      </main>

      {/* Navigation footer (except for landing, final step, and dashboard) */}
      {currentStep !== 'landing' && currentStep !== 'snippet' && location.pathname !== '/dashboard' && (
        <footer className="app-footer">
          <div className="footer-content">
            <button
              onClick={handleBackClick}
              disabled={!canGoPrevious()}
              className="nav-button nav-button--secondary"
              aria-label="Go to previous step"
            >
              ← Back
            </button>
            
            <div className="step-indicators">
              {Array.from({ length: 6 }, (_, i) => (
                <div
                  key={i}
                  className={`step-indicator ${
                    i <= useOnboardingStore.getState().stepIndex ? 'completed' : ''
                  } ${i === useOnboardingStore.getState().stepIndex ? 'current' : ''}`}
                  aria-label={`Step ${i + 1}${i <= useOnboardingStore.getState().stepIndex ? ' completed' : ''}`}
                />
              ))}
            </div>
            
            <div className="nav-spacer" />
          </div>
        </footer>
      )}

      {/* Accessibility announcements */}
    </div>
  );
}

// Snippet route handler component
function SnippetRouteHandler() {
  const userData = useOnboardingStore(state => state.userData);
  const [hasProcessedPayment, setHasProcessedPayment] = useState(false);
  const [shouldRedirect, setShouldRedirect] = useState(false);
  
  const urlParams = new URLSearchParams(window.location.search);
  const sessionId = urlParams.get('session_id');
  
  // Debug logging - only runs when actually on /snippet route
  console.log('🔍 Snippet page debug:');
  console.log('  Current URL:', window.location.href);
  console.log('  URL search params:', window.location.search);
  console.log('  sessionId:', sessionId);
  console.log('  paymentStatus:', userData.paymentStatus);
  console.log('  agentId:', userData.agentId);
  console.log('  domain:', userData.domain);
  console.log('  selectedPlan:', userData.selectedPlan);
  console.log('  voicePreference:', userData.voicePreference);
  console.log('  hasProcessedPayment:', hasProcessedPayment);
  
  // Check if userData is empty
  const userDataKeys = Object.keys(userData);
  console.log('  User data keys:', userDataKeys);
  console.log('  User data length:', userDataKeys.length);
  
  // Try to safely stringify user data
  try {
    console.log('  fullUserData:', JSON.stringify(userData, null, 2));
  } catch (error) {
    console.log('  fullUserData stringify error:', error);
    console.log('  fullUserData (raw):', userData);
  }

  // Handle payment processing and agent creation - only once
  useEffect(() => {
    // Skip if we've already processed this payment session
    if (hasProcessedPayment) {
      console.log('⏭️ Payment already processed, skipping...');
      return;
    }

    // Skip if no session ID (not coming from payment)
    if (!sessionId) {
      console.log('❌ No session ID found');
      return;
    }

    // Skip if payment already marked as completed (avoid double processing)
    if (userData.paymentStatus === 'completed' && userData.stripeSessionId === sessionId) {
      console.log('✅ Payment already completed for this session');
      setHasProcessedPayment(true);
      return;
    }

    console.log('💳 Processing Stripe success, updating payment status...');
    
    // Mark that we're processing to prevent duplicates
    setHasProcessedPayment(true);
    
    // Update payment status to completed
    useOnboardingStore.getState().updateUserData({ 
      paymentStatus: 'completed',
      stripeSessionId: sessionId 
    });
    
    // Check if we have the essential data needed for agent creation
    if (userData.domain && userData.selectedPlan && userData.voicePreference) {
      console.log('🤖 Starting agent creation with existing data...');
      createAgentAfterPayment(userData);
    } else {
      console.log('⚠️ Missing essential data for agent creation:');
      console.log('  domain:', userData.domain);
      console.log('  selectedPlan:', userData.selectedPlan);
      console.log('  voicePreference:', userData.voicePreference);
      
      // Check if we can recover data from URL parameters (from previous flow)
      const urlDomain = urlParams.get('domain');
      const urlPlan = urlParams.get('plan');
      const urlVoice = urlParams.get('voice');
      
      if (urlDomain || urlPlan || urlVoice) {
        console.log('🔄 Recovering data from URL parameters...');
        const recoveredData = {
          domain: urlDomain || userData.domain || 'demo-site.com',
          selectedPlan: urlPlan || userData.selectedPlan || 'starter',
          voicePreference: urlVoice || userData.voicePreference || 'sarah',
          paymentStatus: 'completed' as const,
          stripeSessionId: sessionId,
          // Keep any existing data
          ...userData
        };
        
        console.log('🔄 Using recovered data:', recoveredData);
        useOnboardingStore.getState().updateUserData(recoveredData);
        createAgentAfterPayment(recoveredData);
      } else {
        // If no URL recovery possible, use sensible defaults
        console.log('🔄 Using default values for agent creation...');
        const defaultData = {
          domain: 'demo-site.com',
          selectedPlan: 'starter',
          voicePreference: 'sarah',
          paymentStatus: 'completed' as const,
          stripeSessionId: sessionId,
          // Keep any existing data
          ...userData
        };
        
        useOnboardingStore.getState().updateUserData(defaultData);
        createAgentAfterPayment(defaultData);
      }
    }
  }, [sessionId, hasProcessedPayment]); // Only depend on sessionId and processing flag

  // Listen for successful agent creation to redirect to dashboard
  useEffect(() => {
    function handleAgentSyncComplete() {
      console.log('🎉 Agent sync completed, redirecting to dashboard...');
      setShouldRedirect(true);
    }

    window.addEventListener('agentSyncComplete', handleAgentSyncComplete);
    return () => window.removeEventListener('agentSyncComplete', handleAgentSyncComplete);
  }, []);

  // Handle redirect to dashboard
  if (shouldRedirect) {
    console.log('🔄 Redirecting to dashboard...');
    return <Navigate to="/dashboard" replace />;
  }
  
  // More flexible access check - allow if we have payment completed, session_id, or agent data
  const hasAccess = userData.paymentStatus === 'completed' || 
                  sessionId || 
                  (userData.agentId && userData.assistantId);
  
  // If no access and no data at all, redirect to start
  if (!hasAccess && userDataKeys.length === 0) {
    console.log('🚫 No access and no data - redirecting to home');
    return <Navigate to="/" replace />;
  }
  
  // If we have some data but no payment completion, show loading or redirect
  if (!hasAccess && userDataKeys.length > 0) {
    console.log('⏳ Have data but no payment completion - staying on snippet page');
  }
  
  return (
    <div className={`content-container snippet-container`}>
      <motion.div
        initial="initial"
        animate="in"
        exit="out"
        variants={pageVariants}
        transition={pageTransition}
        className="snippet-step-container"
      >
        <SnippetStep />
      </motion.div>
    </div>
  );
}

// Main App component with Router
export default function App() {
  return (
    <Router>
      <AppContent />
    </Router>
  );
}
