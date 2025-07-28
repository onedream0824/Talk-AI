import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../components/AuthProvider';
import { useTeam } from '../contexts/TeamContext';
import { CheckCircle, XCircle, Mail, Users, Building } from 'lucide-react';

interface InvitationDetails {
  id: string;
  email: string;
  role: string;
  organization: {
    id: string;
    name: string;
    slug: string;
  };
  invited_by: {
    full_name: string;
    email: string;
  };
  expires_at: string;
  status: 'pending' | 'accepted' | 'expired' | 'revoked';
}

export default function InvitationAcceptancePage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { acceptInvitation } = useTeam();
  
  const [invitation, setInvitation] = useState<InvitationDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Load invitation details
  useEffect(() => {
    if (!token) {
      setError('Invalid invitation link');
      setLoading(false);
      return;
    }

    // Store invitation token in localStorage as backup
    localStorage.setItem('pendingInvitation', token);
    
    loadInvitationDetails();
  }, [token]);

  // Auto-accept invitation for authenticated users coming from OAuth redirect
  useEffect(() => {
    const autoAcceptInvitation = async () => {
      // Only auto-accept if:
      // 1. User is authenticated
      // 2. Invitation is loaded and valid
      // 3. Emails match
      // 4. User just came from OAuth (check if we're on OAuth callback or recent auth)
      if (
        user && 
        invitation && 
        invitation.status === 'pending' && 
        user.email === invitation.email &&
        !accepting &&
        !success
      ) {
        // Check if this looks like a recent OAuth flow or if there's a pending invitation
        const isRecentAuth = window.location.search.includes('code=') || 
                           sessionStorage.getItem('recentOAuthFlow') === 'true' ||
                           localStorage.getItem('pendingInvitation') === token;
        
        if (isRecentAuth) {
          console.log('InvitationAcceptancePage: Auto-accepting invitation for authenticated user from OAuth');
          
          // Mark that we're processing to prevent duplicate calls
          sessionStorage.setItem('recentOAuthFlow', 'false');
          
          // Automatically accept the invitation
          handleAcceptInvitation();
        }
      }
    };

    // Small delay to ensure all states are properly set
    // Use longer delay for OAuth callbacks to ensure auth completes
    const isOAuthCallback = window.location.search.includes('code=');
    const delay = isOAuthCallback ? 1500 : 500;
    
    const timer = setTimeout(autoAcceptInvitation, delay);
    return () => clearTimeout(timer);
  }, [user, invitation, accepting, success, token]);

  const loadInvitationDetails = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch(`/api/get-invitation?token=${token}`);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to load invitation details');
      }

      const data = await response.json();
      
      if (!data.success || !data.invitation) {
        setError('Invitation not found or has expired');
        return;
      }

      const invitationData = data.invitation;
      
      // Check status and expiration
      if (invitationData.status === 'expired') {
        setError('This invitation has expired');
        return;
      }

      if (invitationData.status === 'accepted') {
        setError('This invitation has already been accepted');
        return;
      }

      if (invitationData.status !== 'pending') {
        setError('This invitation is no longer valid');
        return;
      }

      setInvitation(invitationData);
    } catch (err) {
      console.error('Error loading invitation:', err);
      setError(err instanceof Error ? err.message : 'Failed to load invitation details');
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptInvitation = async () => {
    if (!invitation || !user || !token) return;

    try {
      setAccepting(true);
      setError(null);

      await acceptInvitation(token);
      
      setSuccess(true);
      
      // Redirect to dashboard after 2 seconds
      setTimeout(() => {
        navigate('/dashboard/team');
      }, 2000);
      
    } catch (err) {
      console.error('Error accepting invitation:', err);
      setError(err instanceof Error ? err.message : 'Failed to accept invitation');
    } finally {
      setAccepting(false);
    }
  };

  const formatRole = (role: string) => {
    switch (role) {
      case 'admin': return 'Administrator';
      case 'member': return 'Member';
      case 'owner': return 'Owner';
      default: return role;
    }
  };

  if (loading) {
    // Check if we're in OAuth callback mode
    const isOAuthCallback = window.location.search.includes('code=');
    
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600 mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-300">
            {isOAuthCallback ? 'Completing sign in...' : 'Loading invitation...'}
          </p>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="max-w-md w-full mx-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-8 text-center">
            <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">
              Welcome to the team!
            </h1>
            <p className="text-gray-600 dark:text-gray-400 mb-4">
              You've successfully joined <strong>{invitation?.organization.name}</strong>
            </p>
            <p className="text-sm text-gray-500 dark:text-gray-500">
              Redirecting to dashboard...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (error || !invitation) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="max-w-md w-full mx-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-8 text-center">
            <XCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">
              Invalid Invitation
            </h1>
            <p className="text-gray-600 dark:text-gray-400 mb-6">
              {error}
            </p>
            <button
              onClick={() => navigate('/')}
              className="bg-purple-600 hover:bg-purple-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
            >
              Go to Homepage
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
      <div className="max-w-md w-full mx-4">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-8">
          {/* Header */}
          <div className="text-center mb-6">
            <div className="w-16 h-16 bg-purple-100 dark:bg-purple-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
              <Users className="w-8 h-8 text-purple-600 dark:text-purple-400" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">
              Team Invitation
            </h1>
            <p className="text-gray-600 dark:text-gray-400">
              You've been invited to join an organization
            </p>
          </div>

          {/* Invitation Details */}
          <div className="space-y-4 mb-6">
            <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
              <div className="flex items-center mb-3">
                <Building className="w-5 h-5 text-gray-500 mr-2" />
                <span className="font-medium text-gray-900 dark:text-gray-100">Organization</span>
              </div>
              <p className="text-lg font-semibold text-purple-600 dark:text-purple-400">
                {invitation.organization.name}
              </p>
            </div>

            <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
              <div className="flex items-center mb-3">
                <Mail className="w-5 h-5 text-gray-500 mr-2" />
                <span className="font-medium text-gray-900 dark:text-gray-100">Role</span>
              </div>
              <p className="text-gray-700 dark:text-gray-300">
                {formatRole(invitation.role)}
              </p>
            </div>

            <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
              <div className="flex items-center mb-3">
                <Users className="w-5 h-5 text-gray-500 mr-2" />
                <span className="font-medium text-gray-900 dark:text-gray-100">Invited by</span>
              </div>
              <p className="text-gray-700 dark:text-gray-300">
                {invitation.invited_by.full_name || invitation.invited_by.email}
              </p>
            </div>
          </div>

          {/* User Status Check */}
          {!user ? (
            <div className="space-y-4">
              <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                <p className="text-sm text-blue-800 dark:text-blue-200">
                  Please sign in or create an account to accept this invitation.
                </p>
                <p className="text-xs text-blue-600 dark:text-blue-300 mt-2">
                  💡 If you sign up, you'll automatically join <strong>{invitation.organization.name}</strong> and skip the normal onboarding process.
                </p>
              </div>
              <div className="flex space-x-3">
                <button
                  onClick={() => navigate(`/sign-in?invitation=${token}`)}
                  className="flex-1 bg-purple-600 hover:bg-purple-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
                >
                  Sign In
                </button>
                <button
                  onClick={() => navigate(`/sign-up?invitation=${token}`)}
                  className="flex-1 bg-gray-600 hover:bg-gray-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
                >
                  Sign Up
                </button>
              </div>
            </div>
          ) : user.email !== invitation.email ? (
            <div className="space-y-4">
              <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
                <p className="text-sm text-yellow-800 dark:text-yellow-200">
                  This invitation is for <strong>{invitation.email}</strong>, but you're signed in as <strong>{user.email}</strong>.
                </p>
              </div>
              <div className="flex space-x-3">
                <button
                  onClick={signOut}
                  className="flex-1 bg-gray-600 hover:bg-gray-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
                >
                  Sign Out
                </button>
                <button
                  onClick={() => navigate('/dashboard')}
                  className="flex-1 bg-purple-600 hover:bg-purple-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
                >
                  Continue as {user.email}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-4">
                <p className="text-sm text-green-800 dark:text-green-200">
                  You're signed in as <strong>{user.email}</strong>. Ready to accept this invitation!
                </p>
              </div>
              <button
                onClick={handleAcceptInvitation}
                disabled={accepting}
                className="w-full bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium py-3 px-4 rounded-lg transition-colors flex items-center justify-center"
              >
                {accepting ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Accepting...
                  </>
                ) : (
                  'Accept Invitation'
                )}
              </button>
            </div>
          )}

          {/* Error Display */}
          {error && (
            <div className="mt-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
              <p className="text-sm text-red-800 dark:text-red-200">{error}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
} 