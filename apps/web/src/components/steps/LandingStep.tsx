import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useOnboardingStore } from '../../store/onboardingStore';

export default function LandingStep() {
  const navigate = useNavigate();
  const { nextStep } = useOnboardingStore();

  const handleGetStarted = () => {
    nextStep();
    navigate('/lookup');
  };

  return (
    <div className="text-center">
      <h1>Welcome to TALK AI</h1>
      <p className="text-muted" style={{ fontSize: 'var(--font-size-lg)', marginBottom: 'var(--spacing-xl)' }}>
        Transform your website content into engaging AI voice conversations. 
        Let's get started with your domain analysis.
      </p>
      
      <button 
        onClick={handleGetStarted}
        className="btn btn-primary"
        style={{ fontSize: 'var(--font-size-lg)', padding: 'var(--spacing-lg) var(--spacing-2xl)' }}
      >
        Get Started
      </button>
    </div>
  );
} 