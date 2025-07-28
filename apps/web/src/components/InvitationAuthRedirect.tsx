import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthProvider';
import { useOnboardingStore } from '../store/onboardingStore';

interface InvitationAuthRedirectProps {
  type: 'signin' | 'signup';
}

export default function InvitationAuthRedirect({ type }: InvitationAuthRedirectProps) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const { updateUserData } = useOnboardingStore();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleInvitationAuth = async () => {
      const invitationToken = searchParams.get('invitation');
      
      if (!invitationToken) {
        console.log('InvitationAuthRedirect: No invitation token found, redirecting to main landing');
        navigate('/');
        return;
      }

      console.log(`InvitationAuthRedirect: Processing ${type} with invitation:`, invitationToken);

      try {
        setError(null);

        // Store invitation token for post-auth processing
        localStorage.setItem('pendingInvitation', invitationToken);
        console.log('InvitationAuthRedirect: Stored pending invitation in localStorage:', {
          token: invitationToken,
          type: type,
          storedValue: localStorage.getItem('pendingInvitation')
        });

        // Mark that this is a recent OAuth flow for auto-acceptance
        sessionStorage.setItem('recentOAuthFlow', 'true');

        // Set appropriate auth flow (same as existing system)
        if (type === 'signin') {
          updateUserData({
            authFlow: 'login',
            intendedDestination: '/dashboard',
            invitationToken // Add invitation context
          });
          console.log('InvitationAuthRedirect: Set signin flow for returning user');
        } else {
          updateUserData({
            authFlow: 'onboarding', 
            intendedDestination: '/lookup',
            invitationToken // Add invitation context
          });
          console.log('InvitationAuthRedirect: Set signup flow for new user');
        }

        // Trigger the same OAuth flow as the main app
        console.log('InvitationAuthRedirect: Initiating Google OAuth...');
        await signIn();
        
      } catch (err: any) {
        console.error('InvitationAuthRedirect: OAuth initiation failed:', err);
        setError(err.message || 'Authentication failed. Please try again.');
        
        // Clear stored invitation on error
        localStorage.removeItem('pendingInvitation');
      }
    };

    handleInvitationAuth();
  }, [searchParams, type, signIn, updateUserData, navigate]);

  // Show error state
  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-red-50 to-pink-100 flex items-center justify-center">
        <div className="text-center max-w-md mx-auto p-6">
          <div className="text-red-600 mb-4">
            <svg className="mx-auto h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.996-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Authentication Failed</h2>
          <p className="text-gray-600 mb-4">{error}</p>
          <button
            onClick={() => window.location.href = '/'}
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
          >
            Return to Home
          </button>
        </div>
      </div>
    );
  }

  // Show loading state
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
      <div className="text-center max-w-md mx-auto p-6">
        <div className="flex justify-center mb-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
        </div>
        <h2 className="text-xl font-semibold text-gray-900 mb-2">
          {type === 'signin' ? 'Signing you in...' : 'Setting up your account...'}
        </h2>
        <p className="text-gray-600 mb-2">
          Redirecting to Google OAuth
        </p>
        <p className="text-sm text-gray-500">
          You'll be redirected back after authentication
        </p>
        
        {/* Add invitation context indicator */}
        <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-md">
          <div className="flex items-center">
            <svg className="h-5 w-5 text-blue-400 mr-2" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
            </svg>
            <span className="text-sm text-blue-700">
              Processing team invitation
            </span>
          </div>
        </div>
      </div>
    </div>
  );
} 