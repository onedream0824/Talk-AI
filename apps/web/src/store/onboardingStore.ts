import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';

// Debug: Track store instances
let storeInstanceCount = 0;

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
  contentSource?: 'scraping' | 'file' | 'manual';
  scrapedContent?: string;
  fallbackContent?: string;
  uploadedFileName?: string;
  onboardingSessionId?: string;
  authUserEmail?: string;
  authUserId?: string;
  paymentEmail?: string;
  paymentName?: string;
  tempUserId?: string;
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
  clearOnboardingData: () => void;
  clearAfterDashboardNavigation: () => void;
  
  // Utilities
  getProgress: () => number;
  canGoNext: () => boolean;
  canGoPrevious: () => boolean;
}

// Generate a unique session ID for this onboarding session
const generateSessionId = () => {
  return `onboarding_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
};

export const useOnboardingStore = create<OnboardingState>()(
  devtools(
    persist(
      (set, get) => {
        // Debug: Track store creation
        storeInstanceCount++;
        console.log(`OnboardingStore: Creating store instance #${storeInstanceCount}`);
        
        // Generate session ID on store creation
        const onboardingSessionId = generateSessionId();
        console.log('OnboardingStore: Generated session ID:', onboardingSessionId);
        
        return {
          // Initial state
          currentStep: 'landing',
          stepIndex: 0,
          userData: {
            onboardingSessionId, // Always set session ID
          },
          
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
            console.log('OnboardingStore: resetOnboarding called');
            set({
              currentStep: 'landing',
              stepIndex: 0,
              userData: {}
            });
            
            // Navigate back to start
            window.history.pushState({}, '', STEP_ROUTES.landing);
          },
          
          clearOnboardingData: () => {
            // Clear data but don't change navigation state
            console.log('OnboardingStore: clearOnboardingData called');
            set((state) => ({
              ...state,
              userData: {}
            }));
          },
          
          clearAfterDashboardNavigation: () => {
            // Clear data after user successfully navigates to dashboard
            console.log('OnboardingStore: Clearing data after dashboard navigation');
            set({
              currentStep: 'landing',
              stepIndex: 0,
              userData: {}
            });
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
        };
      },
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