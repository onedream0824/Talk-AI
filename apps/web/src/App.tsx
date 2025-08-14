import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useSearchParams, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './components/AuthProvider';
import { DashboardProvider } from './contexts/DashboardContext';
import { TeamProvider } from './contexts/TeamContext';
import { AuthGate } from './components/AuthGate';
import { OrganizationGate } from './components/OrganizationGate';
import DashboardNew from './components/DashboardNew';
import Dashboard from './components/Dashboard';
import LandingStep from './components/steps/LandingStep';
import LookupStep from './components/steps/LookupStep';
import VoiceDemoStep from './components/steps/VoiceDemoStep';
import PricingStep from './components/steps/PricingStep';
import PayStep from './components/steps/PayStep';
import SnippetStep from './components/steps/SnippetStep';
import { useOnboardingStore } from './store/onboardingStore';

// Dashboard page imports
import DashboardOverviewPage from './pages/DashboardOverviewPage';
import DashboardProfilePage from './pages/DashboardProfilePage';
import DashboardAgentPage from './pages/DashboardAgentPage';
import DashboardWidgetPage from './pages/DashboardWidgetPage';
import DashboardContentPage from './pages/DashboardContentPage';
import DashboardConversationsPage from './pages/DashboardConversationsPage';
import DashboardContactsPage from './pages/DashboardContactsPage';
import DashboardTeamPage from './pages/DashboardTeamPage';
import DashboardSettingsPage from './pages/DashboardSettingsPage';
import InvitationAcceptancePage from './pages/InvitationAcceptancePage';
import InvitationAuthRedirect from './components/InvitationAuthRedirect';

function App() {
  return (
    <AuthProvider>
      <DashboardProvider>
        <TeamProvider>
          <Router>
          <div className="App">
            <Routes>
            {/* Public routes */}
            <Route path="/" element={<LandingStep />} />
            
            {/* Protected onboarding routes */}
            <Route 
              path="/lookup" 
              element={
                <AuthGate redirectTo="/">
                  <LookupStep />
                </AuthGate>
              } 
            />
            <Route 
              path="/voice" 
              element={
                <AuthGate redirectTo="/">
                  <VoiceDemoStep />
                </AuthGate>
              } 
            />
            <Route 
              path="/pricing" 
              element={
                <AuthGate redirectTo="/">
                  <PricingStep />
                </AuthGate>
              } 
            />
            <Route 
              path="/pay" 
              element={
                <AuthGate redirectTo="/">
                  <PayStep />
                </AuthGate>
              } 
            />
            
            {/* Protected results routes */}
            <Route 
              path="/snippet" 
              element={
                <AuthGate redirectTo="/">
                  <SnippetRouteHandler />
                </AuthGate>
              } 
            />
            
            {/* Dashboard routes */}
            <Route path="/dashboard-test" element={<DashboardNew />} />
            <Route 
              path="/dashboard" 
              element={
                <AuthGate redirectTo="/">
                  <OrganizationGate>
                    <Navigate to="/dashboard/overview" replace />
                  </OrganizationGate>
                </AuthGate>
              } 
            />
            <Route 
              path="/dashboard/overview" 
              element={
                <AuthGate redirectTo="/">
                  <OrganizationGate>
                    <DashboardOverviewPage />
                  </OrganizationGate>
                </AuthGate>
              } 
            />
            <Route 
              path="/dashboard/profile" 
              element={
                <AuthGate redirectTo="/">
                  <OrganizationGate>
                    <DashboardProfilePage />
                  </OrganizationGate>
                </AuthGate>
              } 
            />
            <Route 
              path="/dashboard/voice-agent" 
              element={
                <AuthGate redirectTo="/">
                  <OrganizationGate>
                    <DashboardAgentPage />
                  </OrganizationGate>
                </AuthGate>
              } 
            />
            <Route 
              path="/dashboard/widget" 
              element={
                <AuthGate redirectTo="/">
                  <OrganizationGate>
                    <DashboardWidgetPage />
                  </OrganizationGate>
                </AuthGate>
              } 
            />
            <Route 
              path="/dashboard/content" 
              element={
                <AuthGate redirectTo="/">
                  <OrganizationGate>
                    <DashboardContentPage />
                  </OrganizationGate>
                </AuthGate>
              } 
            />
            <Route 
              path="/dashboard/conversations" 
              element={
                <AuthGate redirectTo="/">
                  <OrganizationGate>
                    <DashboardConversationsPage />
                  </OrganizationGate>
                </AuthGate>
              } 
            />
            <Route 
              path="/dashboard/contacts" 
              element={
                <AuthGate redirectTo="/">
                  <OrganizationGate>
                    <DashboardContactsPage />
                  </OrganizationGate>
                </AuthGate>
              } 
            />
            <Route 
              path="/dashboard/team" 
              element={
                <AuthGate redirectTo="/">
                  <OrganizationGate>
                    <DashboardTeamPage />
                  </OrganizationGate>
                </AuthGate>
              } 
            />
            <Route 
              path="/dashboard/settings" 
              element={
                <AuthGate redirectTo="/">
                  <OrganizationGate>
                    <DashboardSettingsPage />
                  </OrganizationGate>
                </AuthGate>
              } 
            />
            
            {/* Invitation acceptance route */}
            <Route 
              path="/invite/:token" 
              element={<InvitationAcceptancePage />} 
            />
            
            {/* Invitation OAuth redirect routes */}
            <Route 
              path="/sign-in" 
              element={<InvitationAuthRedirect type="signin" />} 
            />
            <Route 
              path="/sign-up" 
              element={<InvitationAuthRedirect type="signup" />} 
            />
            
            {/* Legacy dashboard route (keep for backward compatibility) */}
            <Route 
              path="/dashboard-legacy" 
              element={
                <AuthGate redirectTo="/">
                  <Dashboard />
                </AuthGate>
              } 
            />
            
            {/* Catch all route */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </Router>
    </TeamProvider>
    </DashboardProvider>
    </AuthProvider>
  );
}

// Snippet route handler component
function SnippetRouteHandler() {
  const { userData, updateUserData, isUserAuthenticated } = useOnboardingStore();
  const { user, session } = useAuth(); // Get user and session from AuthProvider
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  
  const sessionId = searchParams.get('session_id');
  const paymentStatus = searchParams.get('payment_status');
  
  console.log('🔍 Snippet page debug:');
  console.log('  Current URL:', window.location.href);
  console.log('  sessionId:', sessionId);
  console.log('  paymentStatus:', paymentStatus);
  console.log('  userData.paymentStatus:', userData.paymentStatus);
  console.log('  userData.agentId:', userData.agentId);
  console.log('  isUserAuthenticated:', isUserAuthenticated());

  useEffect(() => {
    console.log('🔄 Snippet useEffect triggered:', {
      sessionId,
      'userData.paymentStatus': userData.paymentStatus,
      'userData.agentId': userData.agentId,
      'userData.domain': userData.domain,
      'isUserAuthenticated()': isUserAuthenticated()
    });

    // If coming from Stripe with session_id, mark payment as completed
    // Check for both null/undefined and 'pending' status
    if (sessionId && (!userData.paymentStatus || userData.paymentStatus === 'pending')) {
      console.log('📦 Updating payment status from Stripe redirect');
      updateUserData({
        paymentStatus: 'completed',
        stripeSessionId: sessionId
      });
      return; // Let the next effect cycle handle agent creation
    }
    
    // If payment is completed but no agent yet, trigger agent creation
    if (userData.paymentStatus === 'completed' && !userData.agentId && userData.domain && isUserAuthenticated()) {
      console.log('🤖 Payment completed, creating agent...');
      createAgentAfterPayment();
    }
  }, [sessionId, userData.paymentStatus, userData.agentId, userData.domain, updateUserData, isUserAuthenticated]);

  const createAgentAfterPayment = async () => {
    try {
      console.log('🚀 Creating agent after payment completion');
      
      if (!isUserAuthenticated()) {
        console.error('User not authenticated for agent creation');
        return;
      }

      console.log('✅ User authentication verified');

      // First, check if an agent already exists for this domain
      console.log('🔍 Checking for existing agent for domain:', userData.domain);
      const existingAgent = await checkForExistingAgent();
      if (existingAgent) {
        console.log('✅ Found existing agent, using it instead of creating new one:', existingAgent);
        updateUserData({
          agentId: existingAgent.agent_id,
          assistantId: existingAgent.vapi_assistant_id,
          widgetCode: existingAgent.widget_code,
          firstMessage: existingAgent.first_message
        });
        return;
      }
      
      console.log('🆕 No existing agent found, proceeding with creation');

      // First, use uploaded file content, then scraped content, then scrape if needed
      let scrapedContent = userData.fallbackContent || userData.scrapedContent;
      if (!scrapedContent && userData.domain) {
        console.log('🔍 Scraping domain:', userData.domain);
        try {
          const scrapeResponse = await fetch(`/api/scrape?url=${encodeURIComponent(`https://${userData.domain}`)}`, {
            method: 'GET',
            headers: { 'Accept': 'application/json' }
          });
          
          if (scrapeResponse.ok) {
            const scrapeData = await scrapeResponse.json();
            scrapedContent = scrapeData.content || '';
            console.log('📄 Scraped content length:', scrapedContent?.length || 0);
            
            // Update store with scraped content
            updateUserData({ scrapedContent });
          } else {
            console.warn('Scraping failed with status:', scrapeResponse.status);
          }
        } catch (scrapeError) {
          console.warn('Scraping failed, continuing without content:', scrapeError);
        }
      } else {
        const contentSource = userData.fallbackContent ? 'uploaded file' : 'existing scraped content';
        console.log(`📄 Using ${contentSource}, length:`, scrapedContent?.length || 0);
      }

      console.log('🔑 Using auth session from AuthProvider...');

      // Use session from AuthProvider instead of calling getSession
      if (!session?.access_token) {
        console.error('❌ No valid session token for agent creation');
        return;
      }

      console.log('✅ Session retrieved successfully');

      // Get the authenticated user's email
      const authenticatedUserEmail = session.user?.email;
      if (!authenticatedUserEmail) {
        console.error('❌ No authenticated user email available');
        return;
      }

      console.log('✅ User email verified:', authenticatedUserEmail);

      // Create the voice agent
      console.log('📡 Making API call to create voice agent...');
      
      const requestPayload = {
        domain: userData.domain,
        voicePreference: userData.voicePreference || 'sarah',
        scrapedContent: scrapedContent,
        plan: userData.selectedPlan || 'starter',
        userEmail: authenticatedUserEmail, // Always use authenticated user's email
        userName: userData.customerName || session.user?.user_metadata?.full_name || authenticatedUserEmail.split('@')[0] || 'User',
        contentSource: userData.contentSource || 'scraping', // Add content source info
        uploadedFileName: userData.uploadedFileName, // Add filename for file uploads
        fallbackContent: userData.fallbackContent // Add fallback content if available
      };
      
      console.log('📡 Request payload:', requestPayload);
      console.log('📡 Auth token present:', !!session.access_token);
      console.log('📡 Auth token length:', session.access_token?.length);
      
      const agentResponse = await fetch('/api/create-voice-agent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify(requestPayload)
      });
      
      console.log('📡 Agent API response status:', agentResponse.status);
      console.log('📡 Agent API response headers:', Object.fromEntries(agentResponse.headers.entries()));
      
      if (agentResponse.ok) {
        const agentData = await agentResponse.json();
        console.log('✅ Agent created successfully:', agentData);
        
        // Update the store with agent information
        updateUserData({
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
          error: errorText,
          headers: Object.fromEntries(agentResponse.headers.entries())
        });
      }
    } catch (error) {
      console.error('❌ Agent creation error:', error);
    }
  };

  const checkForExistingAgent = async () => {
    try {
      if (!session?.access_token || !userData.domain) {
        return null;
      }

      // Query the user's organization to get organization_id first
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      
      // Get user's organization
      const orgResponse = await fetch(`${supabaseUrl}/rest/v1/organization_members?user_id=eq.${session.user.id}&select=organization_id`, {
        headers: {
          'apikey': anonKey,
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!orgResponse.ok) {
        console.warn('Failed to get user organization');
        return null;
      }

      const orgData = await orgResponse.json();
      if (!orgData.length) {
        console.warn('No organization found for user');
        return null;
      }

      const organizationId = orgData[0].organization_id;
      
      // Check for existing agent with this domain in this organization
      const agentResponse = await fetch(`${supabaseUrl}/rest/v1/voice_agents?domain=eq.${userData.domain}&organization_id=eq.${organizationId}&select=*`, {
        headers: {
          'apikey': anonKey,
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!agentResponse.ok) {
        console.warn('Failed to check for existing agents');
        return null;
      }

      const agents = await agentResponse.json();
      return agents.length > 0 ? agents[0] : null;
    } catch (error) {
      console.error('Error checking for existing agent:', error);
      return null;
    }
  };

  // Show snippet step
  return <SnippetStep />;
}

function AppContent() {
  const { currentStep, setStep } = useOnboardingStore();

  // Update onboarding step based on route
  useEffect(() => {
    const path = window.location.pathname;
    
    const routeToStep: Record<string, any> = {
      '/': 'landing',
      '/lookup': 'lookup',
      '/voice': 'voice',
      '/pricing': 'pricing',
      '/pay': 'pay',
      '/snippet': 'snippet'
    };

    const step = routeToStep[path];
    if (step && step !== currentStep) {
      setStep(step);
    }
  }, [currentStep, setStep]);

  return null; // This component only handles route synchronization
}

export default App;
