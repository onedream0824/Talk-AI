import { useNavigate } from 'react-router-dom';
import { useOnboardingStore } from '../../store/onboardingStore';
import { cn } from '../../lib/utils';

export default function LandingStep() {
  const navigate = useNavigate();
  const { nextStep } = useOnboardingStore();

  const handleGetStarted = () => {
    nextStep();
    navigate('/lookup');
  };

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
          Transform your website content into engaging AI voice conversations. 
          Let's get started with your domain analysis and create your personalized voice assistant.
        </p>

        {/* CTA Button */}
        <button 
          onClick={handleGetStarted}
          className={cn(
            "button-gradient px-8 py-4 text-lg font-medium rounded-lg",
            "inline-flex items-center gap-2",
            "animate-scale-in"
          )}
        >
          Get Started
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
              d="M17 8l4 4m0 0l-4 4m4-4H3" 
            />
          </svg>
        </button>

        {/* Features */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 max-w-3xl mx-auto mt-16">
          <div className="flex items-center justify-center gap-3 p-4 card-modern">
            <div className="w-8 h-8 bg-gradient-to-r from-purple-600 to-indigo-600 rounded-lg flex items-center justify-center">
              <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <span className="text-foreground font-medium">5-Minute Setup</span>
          </div>
          
          <div className="flex items-center justify-center gap-3 p-4 card-modern">
            <div className="w-8 h-8 bg-gradient-to-r from-purple-600 to-indigo-600 rounded-lg flex items-center justify-center">
              <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
              </svg>
            </div>
            <span className="text-foreground font-medium">Natural Voice AI</span>
          </div>
          
          <div className="flex items-center justify-center gap-3 p-4 card-modern">
            <div className="w-8 h-8 bg-gradient-to-r from-purple-600 to-indigo-600 rounded-lg flex items-center justify-center">
              <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <span className="text-foreground font-medium">Smart Analytics</span>
          </div>
        </div>
      </div>
    </div>
  );
} 