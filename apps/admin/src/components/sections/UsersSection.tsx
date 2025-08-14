import React, { useState, useEffect } from 'react';
import { Users, UserPlus, Trash2, RefreshCw, Mail, Building, Calendar, Shield, Search, Filter } from 'lucide-react';
import { useAdmin } from '../../contexts/AdminContext';

interface UserData {
  id: string;
  email: string;
  full_name: string;
  company: string;
  created_at: string;
  current_organization_id: string;
  organization?: {
    name: string;
    subscription_tier: string;
  };
  role?: string;
  last_sign_in?: string;
  usage?: {
    total_minutes: number;
    total_calls: number;
  };
}

export default function UsersSection() {
  const { supabaseAdmin } = useAdmin();
  const [users, setUsers] = useState<UserData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterRole, setFilterRole] = useState<string>('all');
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set());

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserData | null>(null);

  // Form state for new user
  const [newUser, setNewUser] = useState({
    email: '',
    password: '',
    full_name: '',
    company: ''
  });

  const loadUsers = async () => {
    if (!supabaseAdmin) return;
    
    setLoading(true);
    setError(null);
    
    try {
      // Get all users with their profiles
      const { data: profiles, error: profilesError } = await supabaseAdmin
        .from('user_profiles')
        .select(`
          *,
          organizations!user_profiles_current_organization_id_fkey(
            name,
            subscription_tier
          )
        `)
        .order('created_at', { ascending: false });

      if (profilesError) throw profilesError;

      // Get organization members to find roles
      const { data: members } = await supabaseAdmin
        .from('organization_members')
        .select('user_id, role, organization_id');

      const memberMap: { [key: string]: any } = {};
      members?.forEach(member => {
        memberMap[member.user_id] = member;
      });

      // Get usage data for each user
      const { data: callRecords } = await supabaseAdmin
        .from('call_records')
        .select('user_id, duration_seconds');

      const usageMap: { [key: string]: { total_minutes: number; total_calls: number } } = {};
      callRecords?.forEach(record => {
        if (!usageMap[record.user_id]) {
          usageMap[record.user_id] = { total_minutes: 0, total_calls: 0 };
        }
        usageMap[record.user_id].total_minutes += (record.duration_seconds || 0) / 60;
        usageMap[record.user_id].total_calls++;
      });

      // Get auth users for last sign in
      const { data: { users: authUsers } } = await supabaseAdmin.auth.admin.listUsers();
      const authMap: { [key: string]: any } = {};
      authUsers?.forEach(user => {
        authMap[user.id] = user;
      });

      // Combine all data
      const enrichedUsers = profiles?.map(profile => ({
        ...profile,
        organization: profile.organizations,
        role: memberMap[profile.id]?.role || 'member',
        last_sign_in: authMap[profile.id]?.last_sign_in_at,
        usage: usageMap[profile.id] || { total_minutes: 0, total_calls: 0 }
      })) || [];

      setUsers(enrichedUsers);
    } catch (err) {
      console.error('Error loading users:', err);
      setError('Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  const createDemoAccount = async () => {
    if (!supabaseAdmin) return;
    
    try {
      const email = newUser.email || `demo-${Date.now()}@example.com`;
      const password = newUser.password || Math.random().toString(36).slice(-12) + 'Aa1!';
      
      // Create auth user
      const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true
      });

      if (authError) throw authError;

      const userId = authData.user.id;

      // Check if profile already exists (in case of orphaned auth user)
      const { data: existingProfile } = await supabaseAdmin
        .from('user_profiles')
        .select('id')
        .eq('id', userId)
        .single();

      if (!existingProfile) {
        // Create user profile only if it doesn't exist
        const { error: profileError } = await supabaseAdmin
          .from('user_profiles')
          .insert({
            id: userId,
            email,
            full_name: newUser.full_name || 'Demo User',
            company: newUser.company || 'Demo Company'
          });

        if (profileError) throw profileError;
      } else {
        // Update existing profile
        const { error: updateError } = await supabaseAdmin
          .from('user_profiles')
          .update({
            email,
            full_name: newUser.full_name || 'Demo User',
            company: newUser.company || 'Demo Company'
          })
          .eq('id', userId);

        if (updateError) throw updateError;
      }

      // Create organization
      const { data: orgData, error: orgError } = await supabaseAdmin
        .from('organizations')
        .insert({
          name: `${newUser.company || 'Demo'} Organization`,
          slug: `demo-${Date.now()}`,
          billing_email: email,
          subscription_tier: 'starter',
          subscription_plan: 'starter'
        })
        .select()
        .single();

      if (orgError) throw orgError;

      // Add user as owner of organization
      const { error: memberError } = await supabaseAdmin
        .from('organization_members')
        .insert({
          organization_id: orgData.id,
          user_id: userId,
          role: 'owner'
        });

      if (memberError) throw memberError;

      // Update user's current organization
      const { error: updateOrgError } = await supabaseAdmin
        .from('user_profiles')
        .update({ current_organization_id: orgData.id })
        .eq('id', userId);

      if (updateOrgError) throw updateOrgError;

      alert(`Demo account created!\nEmail: ${email}\nPassword: ${password}`);
      setShowCreateModal(false);
      setNewUser({ email: '', password: '', full_name: '', company: '' });
      loadUsers();
    } catch (err) {
      console.error('Error creating demo account:', err);
      alert('Failed to create demo account: ' + (err as any).message);
    }
  };

  const resetUsage = async (userId: string) => {
    if (!supabaseAdmin) return;
    
    try {
      // Get user's organization
      const { data: profile } = await supabaseAdmin
        .from('user_profiles')
        .select('current_organization_id')
        .eq('id', userId)
        .single();

      if (profile?.current_organization_id) {
        // Delete all usage records for the organization
        const { error } = await supabaseAdmin
          .from('agent_usage')
          .delete()
          .eq('organization_id', profile.current_organization_id);

        if (error) throw error;

        alert('Usage reset successfully!');
        setShowResetModal(false);
        setSelectedUser(null);
      }
    } catch (err) {
      console.error('Error resetting usage:', err);
      alert('Failed to reset usage: ' + (err as any).message);
    }
  };

  const deleteUser = async (userId: string) => {
    if (!supabaseAdmin) return;
    
    if (!confirm('Are you sure you want to delete this user? This action cannot be undone.')) {
      return;
    }
    
    try {
      // Delete auth user (this will cascade to profile due to foreign key)
      const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
      
      if (error) throw error;
      
      alert('User deleted successfully!');
      loadUsers();
    } catch (err) {
      console.error('Error deleting user:', err);
      alert('Failed to delete user: ' + (err as any).message);
    }
  };

  useEffect(() => {
    loadUsers();
  }, [supabaseAdmin]);

  // Filter users based on search and role
  const filteredUsers = users.filter(user => {
    const matchesSearch = searchTerm === '' || 
      user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.company?.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesRole = filterRole === 'all' || user.role === filterRole;
    
    return matchesSearch && matchesRole;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading users...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="text-red-800">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-900">User Management</h2>
        <div className="flex items-center space-x-3">
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors"
          >
            <UserPlus className="w-4 h-4 mr-2" />
            Create User
          </button>
          <button
            onClick={loadUsers}
            className="flex items-center px-4 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </button>
        </div>
      </div>

      {/* Search and Filter Bar */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <div className="flex items-center space-x-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search users by email, name, or company..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500 focus:border-transparent"
            />
          </div>
          <div className="flex items-center space-x-2">
            <Filter className="w-4 h-4 text-gray-400" />
            <select
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500"
            >
              <option value="all">All Roles</option>
              <option value="owner">Owners</option>
              <option value="admin">Admins</option>
              <option value="member">Members</option>
            </select>
          </div>
        </div>
      </div>

      {/* User Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <p className="text-xs font-medium text-gray-500 uppercase">Total Users</p>
          <p className="text-2xl font-semibold text-gray-900 mt-1">{users.length}</p>
        </div>
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <p className="text-xs font-medium text-gray-500 uppercase">Owners</p>
          <p className="text-2xl font-semibold text-gray-900 mt-1">
            {users.filter(u => u.role === 'owner').length}
          </p>
        </div>
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <p className="text-xs font-medium text-gray-500 uppercase">Active Today</p>
          <p className="text-2xl font-semibold text-gray-900 mt-1">
            {users.filter(u => {
              if (!u.last_sign_in) return false;
              const lastSignIn = new Date(u.last_sign_in);
              const today = new Date();
              return lastSignIn.toDateString() === today.toDateString();
            }).length}
          </p>
        </div>
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <p className="text-xs font-medium text-gray-500 uppercase">New This Week</p>
          <p className="text-2xl font-semibold text-gray-900 mt-1">
            {users.filter(u => {
              const created = new Date(u.created_at);
              const weekAgo = new Date();
              weekAgo.setDate(weekAgo.getDate() - 7);
              return created >= weekAgo;
            }).length}
          </p>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">User</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Organization</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Role</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Usage</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Created</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Last Active</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredUsers.map((user) => (
                <tr key={user.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div>
                      <p className="font-medium text-gray-900">{user.full_name || 'No name'}</p>
                      <p className="text-xs text-gray-500">{user.email}</p>
                      {user.company && (
                        <p className="text-xs text-gray-400">{user.company}</p>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {user.organization ? (
                      <div>
                        <p className="text-gray-900">{user.organization.name}</p>
                        <span className={`inline-flex px-2 py-0.5 text-xs rounded ${
                          user.organization.subscription_tier === 'enterprise' ? 'bg-purple-100 text-purple-800' :
                          user.organization.subscription_tier === 'professional' ? 'bg-blue-100 text-blue-800' :
                          user.organization.subscription_tier === 'business' ? 'bg-green-100 text-green-800' :
                          'bg-gray-100 text-gray-800'
                        }`}>
                          {user.organization.subscription_tier}
                        </span>
                      </div>
                    ) : (
                      <span className="text-gray-400">No organization</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 text-xs rounded ${
                      user.role === 'owner' ? 'bg-purple-100 text-purple-800' :
                      user.role === 'admin' ? 'bg-blue-100 text-blue-800' :
                      'bg-gray-100 text-gray-800'
                    }`}>
                      <Shield className="w-3 h-3 mr-1" />
                      {user.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-xs">
                      <p className="text-gray-900">{Math.round(user.usage.total_minutes)} min</p>
                      <p className="text-gray-500">{user.usage.total_calls} calls</p>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-xs text-gray-600">
                      {new Date(user.created_at).toLocaleDateString()}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-xs text-gray-600">
                      {user.last_sign_in ? 
                        new Date(user.last_sign_in).toLocaleDateString() : 
                        'Never'
                      }
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end space-x-2">
                      <button
                        onClick={() => {
                          setSelectedUser(user);
                          setShowResetModal(true);
                        }}
                        className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded"
                        title="Reset Usage"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => deleteUser(user.id)}
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded"
                        title="Delete User"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create User Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Create New User</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                <input
                  type="email"
                  value={newUser.email}
                  onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500"
                  placeholder="user@example.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                <input
                  type="text"
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500"
                  placeholder="Auto-generated if empty"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
                <input
                  type="text"
                  value={newUser.full_name}
                  onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500"
                  placeholder="John Doe"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Company</label>
                <input
                  type="text"
                  value={newUser.company}
                  onChange={(e) => setNewUser({ ...newUser, company: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500"
                  placeholder="Acme Inc"
                />
              </div>
            </div>
            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => {
                  setShowCreateModal(false);
                  setNewUser({ email: '', password: '', full_name: '', company: '' });
                }}
                className="px-4 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={createDemoAccount}
                className="px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors"
              >
                Create User
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Usage Modal */}
      {showResetModal && selectedUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Reset Usage</h3>
            <p className="text-gray-600 mb-4">
              Are you sure you want to reset usage for <strong>{selectedUser.email}</strong>? 
              This will delete all usage records for their organization.
            </p>
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => {
                  setShowResetModal(false);
                  setSelectedUser(null);
                }}
                className="px-4 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => resetUsage(selectedUser.id)}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
              >
                Reset Usage
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}