import { useEffect } from 'react';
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
    const scrapeResponse = await fetch('/api/site-scraper', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ domain: userData.domain })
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
        firstMessage: agentData.firstMessage
      });
      
      console.log('✅ Store updated with agent data');
    } else {
      const errorText = await agentResponse.text();
      console.error('❌ Failed to create agent:', {
        status: agentResponse.status,
        statusText: agentResponse.statusText,
        error: errorText
      });
    }
  } catch (error) {
    console.error('❌ Error creating agent after payment:', {
      error: error instanceof Error ? error.message : error,
      stack: error instanceof Error ? error.stack : undefined,
      userData
    });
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
function AppContent() {
  const location = useLocation();
  const navigate = useNavigate();
  const { currentStep, getProgress, canGoPrevious, previousStep } = useOnboardingStore();

  const pageVariants = {
    initial: { opacity: 0, x: 20 },
    in: { opacity: 1, x: 0 },
    out: { opacity: 0, x: -20 }
  };

  const pageTransition = {
    duration: 0.3
  };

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
                <AuthGate redirectTo="/">
                  <Dashboard />
                </AuthGate>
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
              element={
                (() => {
                  const store = useOnboardingStore.getState();
                  const urlParams = new URLSearchParams(window.location.search);
                  const sessionId = urlParams.get('session_id');
                  
                  // Debug logging
                  console.log('🔍 Snippet page debug:');
                  console.log('  Current URL:', window.location.href);
                  console.log('  URL search params:', window.location.search);
                  console.log('  sessionId:', sessionId);
                  console.log('  paymentStatus:', store.userData.paymentStatus);
                  console.log('  agentId:', store.userData.agentId);
                  console.log('  domain:', store.userData.domain);
                  console.log('  selectedPlan:', store.userData.selectedPlan);
                  console.log('  voicePreference:', store.userData.voicePreference);
                  
                  // Check if userData is empty
                  const userDataKeys = Object.keys(store.userData);
                  console.log('  User data keys:', userDataKeys);
                  console.log('  User data length:', userDataKeys.length);
                  
                  // Try to safely stringify user data
                  try {
                    console.log('  fullUserData:', JSON.stringify(store.userData, null, 2));
                  } catch (error) {
                    console.log('  fullUserData stringify error:', error);
                    console.log('  fullUserData (raw):', store.userData);
                  }

                  // If we have a session_id from Stripe, payment was successful
                  if (sessionId && store.userData.paymentStatus !== 'completed') {
                    console.log('💳 Processing Stripe success, updating payment status...');
                    
                    // Update payment status to completed
                    useOnboardingStore.getState().updateUserData({ 
                      paymentStatus: 'completed',
                      stripeSessionId: sessionId 
                    });
                    
                    // Create agent if not already created and we have the required data
                    if (!store.userData.agentId && store.userData.domain) {
                      console.log('🤖 Starting agent creation...');
                      createAgentAfterPayment(store.userData);
                    } else {
                      console.log('⚠️ Agent creation skipped:', {
                        hasAgentId: !!store.userData.agentId,
                        hasDomain: !!store.userData.domain,
                        agentId: store.userData.agentId,
                        domain: store.userData.domain
                      });
                    }
                  }
                  
                  // Allow access if payment is completed OR if we have a session_id from Stripe
                  const hasAccess = store.userData.paymentStatus === 'completed' || sessionId;
                  
                  return hasAccess ? (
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
                  ) : (
                    <Navigate to="/" replace />
                  );
                })()
              }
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

// Main App component with Router
export default function App() {
  return (
    <Router>
      <AppContent />
    </Router>
  );
}
