import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useAuth } from '../components/AuthProvider';
import { useDashboard } from './DashboardContext';

export type UserRole = 'owner' | 'admin' | 'member';

export interface Organization {
  id: string;
  name: string;
  slug: string;
  billing_email?: string;
  subscription_status: 'trial' | 'active' | 'past_due' | 'canceled' | 'unpaid';
  subscription_tier: 'basic' | 'pro' | 'enterprise';
  stripe_customer_id?: string;
  max_members: number;
  max_agents: number;
  settings: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface OrganizationMember {
  id: string;
  organization_id: string;
  user_id: string;
  role: UserRole;
  invited_by?: string;
  joined_at: string;
  last_active: string;
  permissions: Record<string, any>;
  created_at: string;
  updated_at: string;
  // Populated from user_profiles
  email?: string;
  full_name?: string;
  avatar_url?: string;
}

export interface OrganizationInvitation {
  id: string;
  organization_id: string;
  email: string;
  role: UserRole;
  invited_by: string;
  token: string;
  expires_at: string;
  accepted_at?: string;
  accepted_by?: string;
  revoked_at?: string;
  revoked_by?: string;
  created_at: string;
  // Populated data
  invited_by_name?: string;
}

interface TeamContextType {
  // State
  currentOrganization: Organization | null;
  currentUserRole: UserRole | null;
  userOrganizations: Organization[];
  members: OrganizationMember[];
  invitations: OrganizationInvitation[];
  isLoading: boolean;
  isInviting: boolean;
  error: string | null;

  // Organization management
  loadUserOrganizations: () => Promise<void>;
  switchOrganization: (organizationId: string, orgObject?: any) => Promise<void>;
  createOrganization: (data: { name: string; slug: string }) => Promise<Organization>;
  updateOrganization: (organizationId: string, updates: Partial<Organization>) => Promise<void>;
  deleteOrganization: (organizationId: string) => Promise<void>;

  // Member management
  loadMembers: () => Promise<void>;
  inviteUser: (email: string, role: UserRole) => Promise<void>;
  updateMemberRole: (memberId: string, role: UserRole) => Promise<void>;
  removeMember: (memberId: string) => Promise<void>;
  transferOwnership: (newOwnerUserId: string) => Promise<void>;

  // Invitation management
  loadInvitations: () => Promise<void>;
  revokeInvitation: (invitationId: string) => Promise<void>;
  resendInvitation: (invitationId: string) => Promise<void>;
  acceptInvitation: (token: string) => Promise<void>;

  // Permission helpers
  canInviteUsers: () => boolean;
  canManageMembers: () => boolean;
  canManageOrganization: () => boolean;
  canDeleteOrganization: () => boolean;
}

const TeamContext = createContext<TeamContextType | undefined>(undefined);

export function useTeam() {
  const context = useContext(TeamContext);
  if (!context) {
    throw new Error('useTeam must be used within a TeamProvider');
  }
  return context;
}

interface TeamProviderProps {
  children: ReactNode;
}



export function TeamProvider({ children }: TeamProviderProps) {
  const { user, session } = useAuth();
  const { currentOrganization, currentUserRole } = useDashboard();
  const [userOrganizations, setUserOrganizations] = useState<Organization[]>([]);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [invitations, setInvitations] = useState<OrganizationInvitation[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isInviting, setIsInviting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // API helper
  const apiCall = async (endpoint: string, options: RequestInit = {}) => {
    if (!session?.access_token) {
      throw new Error('Not authenticated');
    }

    const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1${endpoint}`, {
      ...options,
      headers: {
        'Authorization': `Bearer ${session.access_token}`,
        'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });

    if (!response.ok) {
      const errorData = await response.text();
      throw new Error(`API Error ${response.status}: ${errorData}`);
    }

    // Handle empty responses (common for PATCH/PUT operations)
    const responseText = await response.text();
    if (!responseText) {
      return null;
    }

    try {
      return JSON.parse(responseText);
    } catch (err) {
      console.error('Failed to parse JSON response:', responseText);
      throw new Error('Invalid JSON response from server');
    }
  };

  // Load user organizations
  const loadUserOrganizations = async () => {
    if (!user?.id) return;

    try {
      setIsLoading(true);
      setError(null);

      // Get organizations user is a member of
      const data = await apiCall(`/organization_members?user_id=eq.${user.id}&select=*,organizations(*)`);
      
      const orgs = data.map((membership: any) => ({
        ...membership.organizations,
        userRole: membership.role
      }));
      
      setUserOrganizations(orgs);

      // Set current organization if not set
      if (!currentOrganization && orgs.length > 0) {
        // Try to get from user profile first
        const profileData = await apiCall(`/user_profiles?id=eq.${user.id}&select=current_organization_id`);
        const currentOrgId = profileData[0]?.current_organization_id;
        
        const targetOrg = currentOrgId 
          ? orgs.find(org => org.id === currentOrgId) || orgs[0]
          : orgs[0];
          
        // Pass the organization object directly instead of just the ID
        await switchOrganization(targetOrg.id, targetOrg);
      }
    } catch (err) {
      console.error('Error loading organizations:', err);
      setError(err instanceof Error ? err.message : 'Failed to load organizations');
    } finally {
      setIsLoading(false);
    }
  };

  // Switch to different organization
  const switchOrganization = async (organizationId: string, orgObject?: any) => {
    if (!user?.id) return;

    try {
      // Use provided organization object or find in userOrganizations
      const org = orgObject || userOrganizations.find(o => o.id === organizationId);
      if (!org) {
        throw new Error('Organization not found');
      }

      // setCurrentOrganization(org); // This is now managed by DashboardContext
      // setCurrentUserRole(org.userRole); // This is now managed by DashboardContext

      // Update user profile with current organization
      await apiCall(`/user_profiles?id=eq.${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ current_organization_id: organizationId }),
      });

      // Load organization data
      await Promise.all([loadMembers(), loadInvitations()]);
    } catch (err) {
      console.error('Error switching organization:', err);
      setError(err instanceof Error ? err.message : 'Failed to switch organization');
    }
  };

  // Create new organization
  const createOrganization = async (data: { name: string; slug: string }): Promise<Organization> => {
    if (!user?.id) throw new Error('Not authenticated');

    try {
      setIsLoading(true);
      setError(null);

      // Create organization
      const [orgData] = await apiCall('/organizations', {
        method: 'POST',
        body: JSON.stringify({
          name: data.name,
          slug: data.slug,
          billing_email: user.email,
        }),
      });

      // Add user as owner
      await apiCall('/organization_members', {
        method: 'POST',
        body: JSON.stringify({
          organization_id: orgData.id,
          user_id: user.id,
          role: 'owner',
        }),
      });

      // Reload organizations
      await loadUserOrganizations();
      
      return orgData;
    } catch (err) {
      console.error('Error creating organization:', err);
      const message = err instanceof Error ? err.message : 'Failed to create organization';
      setError(message);
      throw new Error(message);
    } finally {
      setIsLoading(false);
    }
  };

  // Update organization
  const updateOrganization = async (organizationId: string, updates: Partial<Organization>) => {
    try {
      setError(null);
      await apiCall(`/organizations?id=eq.${organizationId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });

      // Update local state
      // if (currentOrganization?.id === organizationId) { // This is now managed by DashboardContext
      //   setCurrentOrganization({ ...currentOrganization, ...updates });
      // }
      
      await loadUserOrganizations();
    } catch (err) {
      console.error('Error updating organization:', err);
      setError(err instanceof Error ? err.message : 'Failed to update organization');
    }
  };

  // Delete organization
  const deleteOrganization = async (organizationId: string) => {
    try {
      setError(null);
      await apiCall(`/organizations?id=eq.${organizationId}`, {
        method: 'DELETE',
      });

      // If this was current org, switch to another
      // if (currentOrganization?.id === organizationId) { // This is now managed by DashboardContext
      //   setCurrentOrganization(null);
      //   setCurrentUserRole(null);
      //   await loadUserOrganizations();
      // }
    } catch (err) {
      console.error('Error deleting organization:', err);
      setError(err instanceof Error ? err.message : 'Failed to delete organization');
    }
  };

  // Load organization members
  const loadMembers = async () => {
    if (!currentOrganization?.id) {
      console.log('TeamContext: loadMembers - no currentOrganization.id');
      return;
    }

    try {
      console.log('TeamContext: Loading members for organization:', currentOrganization.id);
      
      // Use the view that includes user profiles
      const data = await apiCall(
        `/organization_members_with_profiles?organization_id=eq.${currentOrganization.id}`
      );
      
      console.log('TeamContext: Members loaded:', { count: data?.length || 0, data });
      setMembers(data || []);
    } catch (err) {
      console.error('Error loading members:', err);
      setError(err instanceof Error ? err.message : 'Failed to load members');
    }
  };

  // Update member role
  const updateMemberRole = async (memberId: string, role: UserRole) => {
    try {
      setError(null);
      await apiCall(`/organization_members?id=eq.${memberId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role, updated_at: new Date().toISOString() }),
      });
      await loadMembers();
    } catch (err) {
      console.error('Error updating member role:', err);
      setError(err instanceof Error ? err.message : 'Failed to update member role');
    }
  };

  // Remove member
  const removeMember = async (memberId: string) => {
    try {
      setError(null);
      await apiCall(`/organization_members?id=eq.${memberId}`, {
        method: 'DELETE',
      });
      await loadMembers();
    } catch (err) {
      console.error('Error removing member:', err);
      setError(err instanceof Error ? err.message : 'Failed to remove member');
    }
  };

  // Transfer ownership
  const transferOwnership = async (newOwnerUserId: string) => {
    if (!currentOrganization?.id || !user?.id) return;

    try {
      setError(null);
      
      // Update current owner to admin
      await apiCall(`/organization_members?organization_id=eq.${currentOrganization.id}&user_id=eq.${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: 'admin', updated_at: new Date().toISOString() }),
      });

      // Update new owner
      await apiCall(`/organization_members?organization_id=eq.${currentOrganization.id}&user_id=eq.${newOwnerUserId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: 'owner', updated_at: new Date().toISOString() }),
      });

      await loadMembers();
      // Note: Current user role will be updated when they refresh or switch context
    } catch (err) {
      console.error('Error transferring ownership:', err);
      setError(err instanceof Error ? err.message : 'Failed to transfer ownership');
    }
  };

  // Load invitations
  const loadInvitations = async () => {
    if (!currentOrganization?.id) return;

    try {
      // Use the view that includes invited_by profile
      const data = await apiCall(
        `/organization_invitations_with_profiles?organization_id=eq.${currentOrganization.id}`
      );
      
      setInvitations(data || []);
    } catch (err) {
      console.error('Error loading invitations:', err);
      setError(err instanceof Error ? err.message : 'Failed to load invitations');
    }
  };

  // Invite user
  const inviteUser = async (email: string, role: UserRole) => {
    if (!currentOrganization?.id || !user?.id) return;

    try {
      setIsInviting(true);
      setError(null);

      // Generate invitation token and set expiry (7 days)
      const token = crypto.randomUUID();
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 7);

      // Create invitation in database
      console.log('Creating invitation with data:', {
        organization_id: currentOrganization.id,
        email,
        role,
        invited_by: user.id,
        token,
        expires_at: expiresAt.toISOString(),
      });

      const invitationData = await apiCall('/organization_invitations', {
        method: 'POST',
        headers: {
          'Prefer': 'return=representation'
        },
        body: JSON.stringify({
          organization_id: currentOrganization.id,
          email,
          role,
          invited_by: user.id,
          token,
          expires_at: expiresAt.toISOString(),
        }),
      });

      console.log('Invitation created - raw response:', invitationData);
      console.log('Invitation created - type:', typeof invitationData);
      console.log('Invitation created - is array:', Array.isArray(invitationData));

      // Send invitation email
      try {
        const invitationId = invitationData?.[0]?.id || invitationData?.id;
        console.log('Sending email for invitation ID:', invitationId);
        console.log('Full invitation data:', invitationData);

        const emailResponse = await fetch('/api/send-invitation-email', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session?.access_token}`
          },
          body: JSON.stringify({
            invitationId,
            organizationName: currentOrganization.name,
            inviterName: user.user_metadata?.full_name || user.email,
            inviterEmail: user.email,
            recipientEmail: email,
            recipientRole: role,
            invitationToken: token
          })
        });

        if (!emailResponse.ok) {
          const errorData = await emailResponse.json();
          console.warn('Failed to send invitation email:', errorData);
          // Don't fail the whole operation if email fails
          setError(`Invitation created successfully, but failed to send email: ${errorData.message || 'Unknown error'}`);
        } else {
          const emailResult = await emailResponse.json();
          console.log('Invitation email sent successfully:', emailResult);
        }
      } catch (emailError) {
        console.warn('Error sending invitation email:', emailError);
        setError(`Invitation created successfully, but failed to send email: ${emailError instanceof Error ? emailError.message : 'Unknown error'}`);
      }
      
      await loadInvitations();
    } catch (err) {
      console.error('Error inviting user:', err);
      
      // Handle specific error cases
      let errorMessage = 'Failed to invite user';
      if (err instanceof Error) {
        if (err.message.includes('duplicate key') || err.message.includes('23505')) {
          errorMessage = `${email} has already been invited to this organization. Check the pending invitations section below.`;
        } else {
          errorMessage = err.message;
        }
      }
      
      setError(errorMessage);
    } finally {
      setIsInviting(false);
    }
  };

  // Revoke invitation
  const revokeInvitation = async (invitationId: string) => {
    if (!user?.id) return;

    try {
      setError(null);
      await apiCall(`/organization_invitations?id=eq.${invitationId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          revoked_at: new Date().toISOString(),
          revoked_by: user.id,
        }),
      });
      
      await loadInvitations();
    } catch (err) {
      console.error('Error revoking invitation:', err);
      setError(err instanceof Error ? err.message : 'Failed to revoke invitation');
    }
  };

  // Resend invitation
  const resendInvitation = async (invitationId: string) => {
    try {
      setError(null);
      
      // Update expiry date
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 7);
      
      await apiCall(`/organization_invitations?id=eq.${invitationId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          expires_at: expiresAt.toISOString(),
        }),
      });

      // TODO: Resend invitation email
      console.log('Invitation resent');
      
      await loadInvitations();
    } catch (err) {
      console.error('Error resending invitation:', err);
      setError(err instanceof Error ? err.message : 'Failed to resend invitation');
    }
  };

  // Accept invitation
  const acceptInvitation = async (token: string) => {
    if (!user?.id || !session?.access_token) {
      throw new Error('User not authenticated');
    }

    try {
      setError(null);
      
      const response = await fetch('/api/accept-invitation', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({ token })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to accept invitation');
      }

      const data = await response.json();
      console.log('Invitation accepted successfully:', data);

      // Clear any pending invitation from localStorage
      localStorage.removeItem('pendingInvitation');

      // Reload data to reflect the new organization membership
      await loadUserOrganizations();
      
      return data;
    } catch (err) {
      console.error('Error accepting invitation:', err);
      setError(err instanceof Error ? err.message : 'Failed to accept invitation');
      throw err;
    }
  };

  // Permission helpers
  const canInviteUsers = () => currentUserRole === 'owner' || currentUserRole === 'admin';
  const canManageMembers = () => currentUserRole === 'owner' || currentUserRole === 'admin';
  const canManageOrganization = () => currentUserRole === 'owner' || currentUserRole === 'admin';
  const canDeleteOrganization = () => currentUserRole === 'owner';

  // Initialize on user change
  useEffect(() => {
    if (user?.id && session) {
      loadUserOrganizations();
    } else {
      // setCurrentOrganization(null); // This is now managed by DashboardContext
      // setCurrentUserRole(null); // This is now managed by DashboardContext
      setUserOrganizations([]);
      setMembers([]);
      setInvitations([]);
    }
  }, [user?.id, session]);

  // Load members and invitations when organization changes
  useEffect(() => {
    if (currentOrganization?.id) {
      console.log('TeamContext: currentOrganization changed, loading members and invitations for:', currentOrganization.id);
      loadMembers();
      loadInvitations();
    } else {
      console.log('TeamContext: No currentOrganization, clearing members and invitations');
      setMembers([]);
      setInvitations([]);
    }
  }, [currentOrganization?.id]);

  const value: TeamContextType = {
    currentOrganization,
    // setCurrentOrganization, // This is now managed by DashboardContext
    currentUserRole: currentUserRole as UserRole | null,
    userOrganizations,
    loadUserOrganizations,
    switchOrganization,
    createOrganization,
    updateOrganization,
    deleteOrganization,
    members,
    loadMembers,
    updateMemberRole,
    removeMember,
    transferOwnership,
    invitations,
    loadInvitations,
    inviteUser,
    revokeInvitation,
    resendInvitation,
    acceptInvitation,
    isLoading,
    isInviting,
    error,
    canInviteUsers,
    canManageMembers,
    canManageOrganization,
    canDeleteOrganization,
  };

  return <TeamContext.Provider value={value}>{children}</TeamContext.Provider>;
}

// Types are already exported at the top of the file 