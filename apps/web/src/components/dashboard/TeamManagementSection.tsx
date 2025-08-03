import React, { useState } from 'react';
import { useTeam } from '../../contexts/TeamContext';
import type { UserRole, OrganizationMember, OrganizationInvitation } from '../../contexts/TeamContext';
import { 
  Users, 
  UserPlus, 
  Mail, 
  Crown, 
  Shield, 
  User as UserIcon,
  MoreVertical,
  Check,
  X,
  Clock,
  Send,
  AlertTriangle,
  Building,
  Plus,
  Settings,
  Trash2,
  ExternalLink,
  Copy,
  RefreshCw
} from 'lucide-react';

export default function TeamManagementSection() {
  const {
    currentOrganization,
    currentUserRole,
    userOrganizations,
    members,
    invitations,
    isLoading,
    isInviting,
    error,
    inviteUser,
    updateMemberRole,
    removeMember,
    transferOwnership,
    revokeInvitation,
    resendInvitation,
    loadMembers,
    loadInvitations,
    canInviteUsers,
    canManageMembers,
    canManageOrganization,
    switchOrganization
  } = useTeam();

  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('member');
  const [selectedMember, setSelectedMember] = useState<OrganizationMember | null>(null);
  const [showMemberActions, setShowMemberActions] = useState<string | null>(null);

  if (!currentOrganization) {
    return (
      <div className="space-y-6">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-8">
          <div className="text-center">
            <Building className="w-12 h-12 mx-auto mb-4 text-gray-400" />
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">No Organization Selected</h3>
            <p className="text-gray-600 dark:text-gray-400">
              Please select an organization to manage team members.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const handleInviteUser = async () => {
    if (!inviteEmail.trim()) return;

    try {
      await inviteUser(inviteEmail.trim(), inviteRole);
      setInviteEmail('');
      setInviteRole('member');
      setShowInviteModal(false);
    } catch (err) {
      console.error('Failed to invite user:', err);
    }
  };

  const handleTransferOwnership = async () => {
    if (!selectedMember) return;

    try {
      await transferOwnership(selectedMember.user_id);
      setShowTransferModal(false);
      setSelectedMember(null);
    } catch (err) {
      console.error('Failed to transfer ownership:', err);
    }
  };

  const getRoleIcon = (role: UserRole) => {
    switch (role) {
      case 'owner': return <Crown className="w-4 h-4 text-yellow-500" />;
      case 'admin': return <Shield className="w-4 h-4 text-purple-500" />;
      case 'member': return <UserIcon className="w-4 h-4 text-gray-500" />;
    }
  };

  const getRoleBadge = (role: UserRole) => {
    const colors = {
      owner: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200',
      admin: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200',
      member: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200'
    };

    return (
      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${colors[role]}`}>
        {getRoleIcon(role)}
        <span className="ml-1 capitalize">{role}</span>
      </span>
    );
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  const isExpired = (dateString: string) => {
    return new Date(dateString) < new Date();
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
          <div className="flex items-center">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 mr-2" />
            <span className="text-red-800 dark:text-red-200">{error}</span>
          </div>
        </div>
      )}

      {/* Organization Header */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-lg flex items-center justify-center">
              <Building className="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
                {currentOrganization.name}
              </h2>
              <div className="flex items-center space-x-4 mt-1">
                <span className="text-sm text-gray-500 dark:text-gray-400">
                  {members.length} of {currentOrganization.max_members} members
                </span>
                {getRoleBadge(currentUserRole!)}
              </div>
            </div>
          </div>
          
          <div className="flex items-center space-x-2">
            <button
              onClick={() => {
                loadMembers();
                loadInvitations();
              }}
              className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            
            {canInviteUsers() && (
              <button
                onClick={() => setShowInviteModal(true)}
                className="inline-flex items-center px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-medium rounded-lg transition-colors"
              >
                <UserPlus className="w-4 h-4 mr-2" />
                Invite Member
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Organization Switcher (if user belongs to multiple orgs) */}
      {userOrganizations.length > 1 && (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Switch Organization</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {userOrganizations.map((org) => (
              <button
                key={org.id}
                onClick={() => switchOrganization(org.id)}
                className={`p-4 rounded-lg border-2 transition-colors text-left ${
                  org.id === currentOrganization.id
                    ? 'border-purple-500 bg-purple-50 dark:bg-purple-900/20'
                    : 'border-gray-200 dark:border-gray-600 hover:border-gray-300 dark:hover:border-gray-500'
                }`}
              >
                <div className="font-medium text-gray-900 dark:text-gray-100">{org.name}</div>
                <div className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                  {currentUserRole && getRoleBadge(currentUserRole)}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Team Members */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center">
            <Users className="w-5 h-5 mr-2" />
            Team Members ({members.length})
          </h3>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <RefreshCw className="w-6 h-6 animate-spin text-purple-600" />
            <span className="ml-2 text-gray-600 dark:text-gray-400">Loading members...</span>
          </div>
        ) : members.length === 0 ? (
          <div className="text-center py-8">
            <Users className="w-12 h-12 mx-auto mb-4 text-gray-400" />
            <h4 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-2">No Team Members</h4>
            <p className="text-gray-600 dark:text-gray-400">
              {canInviteUsers() ? 'Invite your first team member to get started.' : 'No members have been added yet.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {members.map((member) => (
              <div
                key={member.id}
                className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-700 rounded-lg"
              >
                <div className="flex items-center space-x-4">
                  <div className="w-10 h-10 rounded-full bg-white dark:bg-gray-600 border-2 border-gray-200 dark:border-gray-500 flex items-center justify-center">
                    {member.avatar_url ? (
                      <img 
                        src={member.avatar_url} 
                        alt={member.full_name || member.email} 
                        className="w-full h-full rounded-full object-cover"
                      />
                    ) : (
                      <span className="text-gray-600 dark:text-gray-300 font-semibold">
                        {(member.full_name || member.email || 'U')[0].toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="font-medium text-gray-900 dark:text-gray-100">
                      {member.full_name || 'Unknown User'}
                    </div>
                    <div className="text-sm text-gray-500 dark:text-gray-400">
                      {member.email}
                    </div>
                    <div className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                      Joined {formatDate(member.joined_at)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center space-x-3">
                  {getRoleBadge(member.role)}
                  
                  {canManageMembers() && member.role !== 'owner' && (
                    <div className="relative">
                      <button
                        onClick={() => setShowMemberActions(showMemberActions === member.id ? null : member.id)}
                        className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-600"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                      
                      {showMemberActions === member.id && (
                        <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 z-10">
                          <div className="py-1">
                            {member.role !== 'admin' && currentUserRole === 'owner' && (
                              <button
                                onClick={() => updateMemberRole(member.id, 'admin')}
                                className="w-full px-4 py-2 text-left text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                              >
                                Promote to Admin
                              </button>
                            )}
                            {member.role === 'admin' && currentUserRole === 'owner' && (
                              <button
                                onClick={() => updateMemberRole(member.id, 'member')}
                                className="w-full px-4 py-2 text-left text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                              >
                                Demote to Member
                              </button>
                            )}
                            {currentUserRole === 'owner' && (
                              <button
                                onClick={() => {
                                  setSelectedMember(member);
                                  setShowTransferModal(true);
                                  setShowMemberActions(null);
                                }}
                                className="w-full px-4 py-2 text-left text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                              >
                                Transfer Ownership
                              </button>
                            )}
                            <button
                              onClick={() => {
                                removeMember(member.id);
                                setShowMemberActions(null);
                              }}
                              className="w-full px-4 py-2 text-left text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                            >
                              Remove Member
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pending Invitations */}
      {invitations.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center mb-6">
            <Mail className="w-5 h-5 mr-2" />
            Pending Invitations ({invitations.filter(inv => !inv.accepted_at && !inv.revoked_at).length})
          </h3>

          <div className="space-y-4">
            {invitations
              .filter(inv => !inv.accepted_at && !inv.revoked_at)
              .map((invitation) => (
                <div
                  key={invitation.id}
                  className="flex items-center justify-between p-4 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg border border-yellow-200 dark:border-yellow-800"
                >
                  <div className="flex items-center space-x-4">
                    <div className="w-10 h-10 rounded-full bg-yellow-100 dark:bg-yellow-900/30 flex items-center justify-center">
                      <Mail className="w-5 h-5 text-yellow-600 dark:text-yellow-400" />
                    </div>
                    <div>
                      <div className="font-medium text-gray-900 dark:text-gray-100">
                        {invitation.email}
                      </div>
                      <div className="text-sm text-gray-500 dark:text-gray-400">
                        Invited by {invitation.invited_by_name} • {getRoleBadge(invitation.role)}
                      </div>
                      <div className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                        {isExpired(invitation.expires_at) ? (
                          <span className="text-red-600 dark:text-red-400">
                            Expired {formatDate(invitation.expires_at)}
                          </span>
                        ) : (
                          <span>Expires {formatDate(invitation.expires_at)}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {canInviteUsers() && (
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => resendInvitation(invitation.id)}
                        className="p-2 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg"
                        title="Resend invitation"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => revokeInvitation(invitation.id)}
                        className="p-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg"
                        title="Revoke invitation"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Invite User Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 bg-white bg-opacity-70 flex items-center justify-center z-[9999]">
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 max-w-md w-full mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Invite Team Member</h3>
              <button
                onClick={() => setShowInviteModal(false)}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Email Address
                </label>
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                  placeholder="colleague@company.com"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Role
                </label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                >
                  <option value="member">Member - Can view and basic actions</option>
                  {currentUserRole === 'owner' && (
                    <option value="admin">Admin - Can manage members and settings</option>
                  )}
                </select>
              </div>

              <div className="flex space-x-3 pt-4">
                <button
                  onClick={() => setShowInviteModal(false)}
                  className="flex-1 px-4 py-2 bg-gray-200 hover:bg-gray-300 dark:bg-gray-600 dark:hover:bg-gray-500 text-gray-800 dark:text-gray-200 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleInviteUser}
                  disabled={!inviteEmail.trim() || isInviting}
                  className="flex-1 px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
                >
                  {isInviting ? 'Sending...' : 'Send Invite'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Transfer Ownership Modal */}
      {showTransferModal && selectedMember && (
        <div className="fixed inset-0 bg-white bg-opacity-70 flex items-center justify-center z-[9999]">
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 max-w-md w-full mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-red-800 dark:text-red-300">Transfer Ownership</h3>
              <button
                onClick={() => setShowTransferModal(false)}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mb-6">
              <div className="flex items-center mb-3">
                <AlertTriangle className="w-5 h-5 text-red-600 mr-2" />
                <span className="text-sm font-medium text-red-800 dark:text-red-300">Critical Action</span>
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                You are about to transfer ownership of <strong>{currentOrganization.name}</strong> to{' '}
                <strong>{selectedMember.full_name || selectedMember.email}</strong>.
              </p>
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3">
                <p className="text-xs text-red-800 dark:text-red-200">
                  <strong>This action cannot be undone:</strong><br />
                  • You will become an admin<br />
                  • They will have full control<br />
                  • They can remove you from the organization
                </p>
              </div>
            </div>

            <div className="flex space-x-3">
              <button
                onClick={() => setShowTransferModal(false)}
                className="flex-1 px-4 py-2 bg-gray-200 hover:bg-gray-300 dark:bg-gray-600 dark:hover:bg-gray-500 text-gray-800 dark:text-gray-200 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleTransferOwnership}
                className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors"
              >
                Transfer Ownership
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
} 