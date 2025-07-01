import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';

export type OnboardingStep = 'landing' | 'lookup' | 'voice-demo' | 'pricing' | 'pay' | 'snippet';

export const STEPS: OnboardingStep[] = ['landing', 'lookup', 'voice-demo', 'pricing', 'pay', 'snippet'];

export const STEP_ROUTES: Record<OnboardingStep, string> = {
  'landing': '/',
  'lookup': '/lookup',
  'voice-demo': '/voice-demo',
  'pricing': '/pricing',
  'pay': '/pay',
  'snippet': '/snippet'
};

export interface UserData {
  domain?: string;
  companyName?: string;
  industry?: string;
  monthlyVisits?: number;
  selectedPlan?: string;
  voicePreference?: string;
  paymentStatus?: 'pending' | 'completed' | 'failed';
  agentId?: string;
  assistantId?: string;
  widgetCode?: string;
  firstMessage?: string;
  customerEmail?: string;
  customerName?: string;
  stripeSessionId?: string;
}

interface OnboardingState {
  // Current state
  currentStep: OnboardingStep;
  stepIndex: number;
  userData: UserData;
  
  // Navigation
  setStep: (step: OnboardingStep) => void;
  nextStep: () => void;
  previousStep: () => void;
  goToStep: (index: number) => void;
  
  // Data management
  updateUserData: (data: Partial<UserData>) => void;
  resetOnboarding: () => void;
  
  // Utilities
  getProgress: () => number;
  canGoNext: () => boolean;
  canGoPrevious: () => boolean;
}

export const useOnboardingStore = create<OnboardingState>()(
  devtools(
    persist(
      (set, get) => ({
      // Initial state
      currentStep: 'landing',
      stepIndex: 0,
      userData: {},
      
      // Navigation functions
      setStep: (step: OnboardingStep) => {
        const stepIndex = STEPS.indexOf(step);
        if (stepIndex !== -1) {
          set({ currentStep: step, stepIndex });
          
          // Update URL without triggering navigation
          const route = STEP_ROUTES[step];
          if (window.location.pathname !== route) {
            window.history.pushState({}, '', route);
          }
        }
      },
      
      nextStep: () => {
        const { stepIndex } = get();
        const nextIndex = Math.min(stepIndex + 1, STEPS.length - 1);
        const nextStep = STEPS[nextIndex];
        
        set({ currentStep: nextStep, stepIndex: nextIndex });
        
        // Navigate to next route
        const route = STEP_ROUTES[nextStep];
        window.history.pushState({}, '', route);
      },
      
      previousStep: () => {
        const { stepIndex } = get();
        const prevIndex = Math.max(stepIndex - 1, 0);
        const prevStep = STEPS[prevIndex];
        
        set({ currentStep: prevStep, stepIndex: prevIndex });
        
        // Navigate to previous route
        const route = STEP_ROUTES[prevStep];
        window.history.pushState({}, '', route);
      },
      
      goToStep: (index: number) => {
        const clampedIndex = Math.max(0, Math.min(index, STEPS.length - 1));
        const step = STEPS[clampedIndex];
        
        set({ currentStep: step, stepIndex: clampedIndex });
        
        // Navigate to specific route
        const route = STEP_ROUTES[step];
        window.history.pushState({}, '', route);
      },
      
      // Data management
      updateUserData: (data: Partial<UserData>) => {
        set((state) => ({
          userData: { ...state.userData, ...data }
        }));
      },
      
      resetOnboarding: () => {
        set({
          currentStep: 'landing',
          stepIndex: 0,
          userData: {}
        });
        
        // Navigate back to start
        window.history.pushState({}, '', STEP_ROUTES.landing);
      },
      
      // Utilities
      getProgress: () => {
        const { stepIndex } = get();
        return ((stepIndex + 1) / STEPS.length) * 100;
      },
      
      canGoNext: () => {
        const { stepIndex } = get();
        return stepIndex < STEPS.length - 1;
      },
      
      canGoPrevious: () => {
        const { stepIndex } = get();
        return stepIndex > 0;
      }
    }),
    {
      name: 'onboarding-store', // localStorage key
      partialize: (state) => ({ 
        userData: state.userData,
        currentStep: state.currentStep,
        stepIndex: state.stepIndex 
      }) // Only persist essential data
    }
  ),
  {
    name: 'onboarding-devtools'
  }
)
); 