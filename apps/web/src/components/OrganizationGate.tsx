import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from './AuthProvider';

interface OrganizationGateProps {
  children: React.ReactNode;
}

export function OrganizationGate({ children }: OrganizationGateProps) {
  const { user, session } = useAuth();
  const [hasOrganization, setHasOrganization] = useState<boolean | null>(null);
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    let timeoutId: NodeJS.Timeout;
    
    const checkOrganization = async () => {
      if (!user || !session) {
        console.log('OrganizationGate: No user or session, setting isChecking to false');
        setIsChecking(false);
        return;
      }

      // Set a timeout to prevent hanging
      timeoutId = setTimeout(() => {
        console.error('OrganizationGate: Organization check timed out, assuming no organization');
        setHasOrganization(false);
        setIsChecking(false);
      }, 3000); // 3 second timeout

      try {
        console.log('OrganizationGate: Checking organization for user:', user.id);
        
        // Use fetch API directly to avoid potential Supabase client issues
        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
        const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
        
        const response = await fetch(
          `${supabaseUrl}/rest/v1/organization_members?user_id=eq.${user.id}&select=organization_id&limit=1`,
          {
            headers: {
              'apikey': supabaseAnonKey,
              'Authorization': `Bearer ${session.access_token}`,
              'Content-Type': 'application/json',
            },
          }
        );

        const memberships = await response.json();
        console.log('OrganizationGate: Query result:', { memberships, status: response.status });

        // Clear the timeout since we got a response
        clearTimeout(timeoutId);

        if (!response.ok) {
          console.error('OrganizationGate: Error checking organization:', response.statusText);
          setHasOrganization(false);
          setIsChecking(false);
        } else {
          const hasMembership = Array.isArray(memberships) && memberships.length > 0;
          console.log('OrganizationGate: User has organization:', hasMembership, 'memberships:', memberships);
          setHasOrganization(hasMembership);
          setIsChecking(false);
        }
      } catch (error) {
        clearTimeout(timeoutId);
        console.error('OrganizationGate: Unexpected error:', error);
        setHasOrganization(false);
        setIsChecking(false);
      }
    };

    checkOrganization();

    // Cleanup on unmount
    return () => {
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [user, session]);

  // Debug current state
  console.log('OrganizationGate: Current state:', { 
    isChecking, 
    hasOrganization, 
    hasUser: !!user,
    hasSession: !!session 
  });

  // Show loading state while checking
  if (isChecking) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50 dark:bg-gray-900">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-3 border-gray-300 border-t-blue-600 rounded-full animate-spin" />
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Loading your workspace...
          </p>
        </div>
      </div>
    );
  }

  // If no user or session, let AuthGate handle it
  if (!user || !session) {
    console.log('OrganizationGate: No user or session after check, letting AuthGate handle');
    return <>{children}</>;
  }

  // If user doesn't have an organization, redirect to lookup
  if (hasOrganization === false) {
    console.log('OrganizationGate: User has no organization, redirecting to /lookup');
    return <Navigate to="/lookup" replace />;
  }

  // User has an organization, render children
  console.log('OrganizationGate: User has organization, rendering children');
  return <>{children}</>;
}
