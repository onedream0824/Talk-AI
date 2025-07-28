import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';

// Steps in the onboarding flow
export type OnboardingStep = 'landing' | 'lookup' | 'voice' | 'pricing' | 'pay' | 'snippet';

export const STEPS: OnboardingStep[] = ['landing', 'lookup', 'voice', 'pricing', 'pay', 'snippet'];

export const STEP_ROUTES: Record<OnboardingStep, string> = {
  landing: '/',
  lookup: '/lookup',
  voice: '/voice',
  pricing: '/pricing',
  pay: '/pay',
  snippet: '/snippet'
};

// Simplified UserData interface for authenticated users
export interface UserData {
  // Core user identification (set after authentication)
  userId?: string;              // Authenticated user ID from Supabase
  userEmail?: string;           // Authenticated user email
  
  // Domain and business info
  domain?: string;
  companyName?: string;
  industry?: string;
  monthlyVisits?: number;
  
  // Voice and plan selection
  selectedPlan?: string;
  voicePreference?: string;
  
  // Payment and agent creation
  paymentStatus?: 'pending' | 'completed' | 'failed';
  stripeSessionId?: string;
  customerEmail?: string;       // From payment form (should match userEmail)
  customerName?: string;        // From payment form
  
  // Agent data (populated after creation)
  agentId?: string;
  assistantId?: string;
  widgetCode?: string;
  firstMessage?: string;
  
  // Content handling
  contentSource?: 'scraping' | 'file' | 'manual';
  scrapedContent?: string;
  fallbackContent?: string;
  uploadedFileName?: string;
  
  // Session management
  onboardingSessionId?: string; // Session tracking for this onboarding flow
  authFlow?: 'onboarding' | 'login'; // Track if this is new signup or returning user
  intendedDestination?: string; // Where to go after auth completes
  invitationToken?: string; // Team invitation token for post-auth processing
  
  // Legacy fields (for backward compatibility during migration)
  tempUserId?: string;          // DEPRECATED: Remove after migration
  authUserId?: string;          // DEPRECATED: Use userId instead
  authUserEmail?: string;       // DEPRECATED: Use userEmail instead
  paymentEmail?: string;        // DEPRECATED: Use customerEmail instead
  paymentName?: string;         // DEPRECATED: Use customerName instead
}

export interface OnboardingState {
  currentStep: OnboardingStep;
  stepIndex: number;
  userData: UserData;
  
  // Navigation
  setStep: (step: OnboardingStep) => void;
  nextStep: () => void;
  previousStep: () => void;
  
  // Data management
  updateUserData: (data: Partial<UserData>) => void;
  clearUserData: () => void;
  
  // Session management
  setAuthenticatedUser: (userId: string, userEmail: string) => void;
  isUserAuthenticated: () => boolean;
  
  // Dashboard navigation (clears onboarding data)
  clearAfterDashboardNavigation: () => void;
}

// Helper to generate session IDs
function generateSessionId(): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 15);
  return `onboarding_${timestamp}_${random}`;
}

// Track store instances for debugging
let storeInstanceCount = 0;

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
          
          // Data management
          updateUserData: (data: Partial<UserData>) => {
            set(state => ({
              userData: { ...state.userData, ...data }
            }));
            
            console.log('OnboardingStore: Updated user data:', data);
          },
          
          clearUserData: () => {
            const newSessionId = generateSessionId();
            set({ 
              userData: { 
                onboardingSessionId: newSessionId 
              }
            });
            console.log('OnboardingStore: Cleared user data, new session:', newSessionId);
          },
          
          // Authentication helpers
          setAuthenticatedUser: (userId: string, userEmail: string) => {
            console.log('OnboardingStore: Setting authenticated user:', userEmail);
            set(state => ({
              userData: { 
                ...state.userData, 
                userId,
                userEmail,
                // Clear legacy fields
                tempUserId: undefined,
                authUserId: undefined,
                authUserEmail: undefined
              }
            }));
          },
          
          isUserAuthenticated: () => {
            const { userData } = get();
            return !!(userData.userId && userData.userEmail);
          },
          
          // Dashboard navigation cleanup
          clearAfterDashboardNavigation: () => {
            console.log('OnboardingStore: Clearing data after dashboard navigation');
            
            // Keep only essential user identification
            const { userData } = get();
            const essentialData = {
              userId: userData.userId,
              userEmail: userData.userEmail,
              onboardingSessionId: generateSessionId() // New session for any future onboarding
            };
            
            set({ 
              currentStep: 'landing',
              stepIndex: 0,
              userData: essentialData
            });
          }
        };
      },
      {
        name: 'onboarding-store',
        version: 2, // Increment version to trigger migration
        // Migrate old data structure to new simplified structure
        migrate: (persistedState: any, version: number) => {
          console.log('OnboardingStore: Migrating from version', version);
          
          if (version < 2) {
            // Migrate from complex ID structure to simplified authenticated structure
            const oldData = persistedState?.userData || {};
            const migratedData = {
              ...persistedState,
              userData: {
                onboardingSessionId: oldData.onboardingSessionId || generateSessionId(),
                // Map old fields to new structure
                userId: oldData.authUserId || oldData.userId,
                userEmail: oldData.authUserEmail || oldData.userEmail,
                domain: oldData.domain,
                companyName: oldData.companyName,
                industry: oldData.industry,
                monthlyVisits: oldData.monthlyVisits,
                selectedPlan: oldData.selectedPlan,
                voicePreference: oldData.voicePreference,
                paymentStatus: oldData.paymentStatus,
                stripeSessionId: oldData.stripeSessionId,
                customerEmail: oldData.customerEmail || oldData.paymentEmail,
                customerName: oldData.customerName || oldData.paymentName,
                agentId: oldData.agentId,
                assistantId: oldData.assistantId,
                widgetCode: oldData.widgetCode,
                firstMessage: oldData.firstMessage,
                contentSource: oldData.contentSource,
                scrapedContent: oldData.scrapedContent,
                fallbackContent: oldData.fallbackContent,
                uploadedFileName: oldData.uploadedFileName
              }
            };
            
            console.log('OnboardingStore: Migration completed');
            return migratedData;
          }
          
          return persistedState;
        }
      }
    ),
    { name: 'onboarding' }
  )
); 