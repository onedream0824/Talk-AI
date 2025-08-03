import { useNavigate } from 'react-router-dom';
import { useOnboardingStore } from '../../store/onboardingStore';
import { useAuth } from '../AuthProvider';
import { cn } from '../../lib/utils';
import { useState } from 'react';

export default function LandingStep() {
  const navigate = useNavigate();
  const { nextStep, updateUserData } = useOnboardingStore();
  const { signIn, isLoading: authLoading } = useAuth();
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Handle "Get Started" - Sign Up Flow
  const handleGetStarted = async () => {
    try {
      setIsAuthenticating(true);
      setAuthError(null);
      
      // Save the intended flow in onboarding store before auth
      updateUserData({
        authFlow: 'onboarding',
        intendedDestination: '/lookup'
      });
      
      console.log('LandingStep: Initiating Google OAuth for SIGN UP onboarding flow');
      
      // Trigger Google OAuth - this will redirect to Google
      // The AuthProvider will handle the callback and redirect to /lookup
      await signIn();
      
    } catch (error: any) {
      console.error('LandingStep: Authentication failed:', error);
      setAuthError(error.message || 'Authentication failed. Please try again.');
      setIsAuthenticating(false);
    }
  };

  // Handle "Sign In" - Returning User Flow
  const handleSignIn = async () => {
    try {
      setIsAuthenticating(true);
      setAuthError(null);
      
      // Save the intended flow for returning users
      updateUserData({
        authFlow: 'login',  // Changed from 'signin' to 'login' to match AuthProvider
        intendedDestination: '/dashboard'
      });
      
      console.log('LandingStep: Initiating Google OAuth for SIGN IN flow');
      
      // Trigger Google OAuth - this will redirect to Google
      // The AuthProvider will handle the callback and redirect to /dashboard or check for existing agents
      await signIn();
      
    } catch (error: any) {
      console.error('LandingStep: Sign in failed:', error);
      setAuthError(error.message || 'Sign in failed. Please try again.');
      setIsAuthenticating(false);
    }
  };

  const isLoading = authLoading || isAuthenticating;

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-white to-indigo-50 dark:from-purple-950/20 dark:via-gray-950 dark:to-indigo-950/20">{/* Direct gradient background */}
      
      <div className="relative text-center max-w-4xl mx-auto py-16 px-4">
        {/* Badge */}
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-100 to-indigo-100 rounded-full text-purple-700 text-sm font-medium mb-8 animate-fade-in">
          <div className="w-2 h-2 bg-purple-600 rounded-full animate-pulse" />
          <span>AI-Powered Voice Assistant</span>
        </div>

        {/* Main heading */}
        <h1 className="text-5xl sm:text-6xl font-bold text-gray-900 mb-8 tracking-tight animate-fade-in">
          Welcome to{" "}
          <span className="text-gradient">
            TALK AI
          </span>
        </h1>

        {/* Subtitle */}
        <p className="text-xl text-muted-foreground mb-12 max-w-2xl mx-auto leading-relaxed animate-fade-in">
          Transform your website content into engaging AI voice conversations.<br /> 
          Get started with your domain analysis and <span className="text-gradient">create your personalized voice assistant in <span className="underline">minutes.</span></span>
        </p>  

        {/* Auth Error Display */}
        {authError && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 max-w-md mx-auto">
            <p className="text-sm">{authError}</p>
            <button 
              onClick={() => setAuthError(null)}
              className="mt-2 text-xs text-red-600 hover:text-red-800 underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* CTA Button */}
        <button 
          onClick={handleGetStarted}
          disabled={isLoading}
          className={cn(
            "button-gradient px-8 py-4 text-lg font-medium rounded-lg",
            "inline-flex items-center gap-2",
            "animate-scale-in",
            "disabled:opacity-50 disabled:cursor-not-allowed",
            "transition-all duration-200"
          )}
        >
          {isLoading ? (
            <>
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              {isAuthenticating ? 'Signing you in...' : 'Loading...'}
            </>
          ) : (
            <>
              Sign up with Google
              <svg 
                className="w-5 h-5" 
                fill="none" 
                stroke="currentColor" 
                viewBox="0 0 24 24"
              >
                <path 
                  strokeLinecap="round" 
                  strokeLinejoin="round" 
                  strokeWidth={2} 
                  d="M13 7l5 5m0 0l-5 5m5-5H6" 
                />
              </svg>
            </>
          )}
        </button>

        {/* Privacy Notice */}
        <p className="text-sm text-gray-500 mt-4 max-w-md mx-auto">
          By continuing, you agree to our Terms of Service and Privacy Policy. 
          We'll use your Google account to create your personalized voice assistant.
        </p>

        {/* Login Option for Returning Users */}
        <div className="mt-8 pt-8 border-t border-gray-200">
          <p className="text-sm text-gray-600 mb-2">
            Already have an account?
          </p>
          <button
            onClick={handleSignIn}
            disabled={isLoading}
            className="text-sm text-purple-600 hover:text-purple-700 font-medium underline disabled:opacity-50"
          >
            Sign in with Google
          </button>
        </div>
      </div>
    </div>
  );
} 