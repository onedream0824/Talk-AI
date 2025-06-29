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
      
      {/* Header with progress - hide for snippet step */}
      {currentStep !== 'landing' && currentStep !== 'snippet' && (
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
        <div className={`content-container ${currentStep === 'snippet' ? 'snippet-container' : ''}`}>
          <AnimatePresence mode="wait">
            <Routes key={location.pathname}>
              <Route
                path="/"
                element={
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
                }
              />
              <Route
                path="/lookup"
                element={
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
                }
              />
              <Route
                path="/voice-demo"
                element={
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
                }
              />
              <Route
                path="/pricing"
                element={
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
                }
              />
              <Route
                path="/pay"
                element={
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
                }
              />
              <Route
                path="/snippet"
                element={
                  // Protect snippet page - only accessible after payment
                  useOnboardingStore.getState().userData.paymentStatus === 'completed' ? (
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
                  ) : (
                    <Navigate to="/" replace />
                  )
                }
              />
              <Route
                path="/dashboard"
                element={
                  <AuthGate redirectTo="/">
                    <motion.div
                      initial="initial"
                      animate="in"
                      exit="out"
                      variants={pageVariants}
                      transition={pageTransition}
                      className="step-container"
                    >
                      <Dashboard />
                    </motion.div>
                  </AuthGate>
                }
              />
            </Routes>
          </AnimatePresence>
        </div>
      </main>

      {/* Navigation footer (except for landing and final step) */}
      {currentStep !== 'landing' && currentStep !== 'snippet' && (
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
