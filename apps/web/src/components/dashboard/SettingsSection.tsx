import React, { useState } from 'react';
import { 
  Star, 
  User, 
  Shield, 
  Settings, 
  LogOut
} from 'lucide-react';
import { useAuth } from '../AuthProvider';

export default function SettingsSection() {
  const { user, session, signOut } = useAuth();
  const [darkMode, setDarkMode] = useState(false);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [smsNotifications, setSmsNotifications] = useState(false);
  const [isLoadingPortal, setIsLoadingPortal] = useState(false);

  // Function to open Stripe Customer Portal
  const openCustomerPortal = async () => {
    setIsLoadingPortal(true);
    
    try {
      if (!session?.access_token) {
        throw new Error('Not authenticated');
      }

      // Use relative path in development (Vite proxy) or absolute URL in production
      const isDevelopment = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      const apiUrl = isDevelopment 
        ? '/api/stripe/customer-portal'  // Uses Vite proxy to localhost:8787
        : `${import.meta.env.VITE_API_BASE_URL || 'https://api.talkai.au'}/api/stripe/customer-portal`;
      
      console.log('Making customer portal request to:', apiUrl);
      
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          returnUrl: `${window.location.origin}/dashboard/settings`
        })
      });

      console.log('Customer portal response:', response.status, response.statusText);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to access billing portal');
      }

      const data = await response.json();
      
      // Open Stripe Customer Portal in new tab
      window.open(data.portalUrl, '_blank');
      
    } catch (error) {
      console.error('Error opening customer portal:', error);
      
      // More user-friendly error messages
      let errorMessage = 'Unknown error occurred';
      
      if (error instanceof Error) {
        if (error.message.includes('No active subscription found')) {
          errorMessage = 'No billing information found. This may be because your account was created before our billing integration. Please contact support for assistance.';
        } else if (error.message.includes('No Stripe customer found')) {
          errorMessage = 'Your account is not yet linked to our billing system. Please contact support or complete a new subscription flow.';
        } else if (error.message.includes('Not authenticated')) {
          errorMessage = 'Please sign in again to access billing features.';
        } else {
          errorMessage = error.message;
        }
      }
      
      alert(`Billing Portal Access: ${errorMessage}`);
    } finally {
      setIsLoadingPortal(false);
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* Plan & Billing */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Star className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Plan & Billing</h3>
        </div>
        
        <div className="space-y-4">
          <div className="bg-gradient-to-r from-purple-50 to-indigo-50 dark:from-purple-900/20 dark:to-indigo-900/20 rounded-lg p-6 border border-purple-200 dark:border-purple-800">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h4 className="font-medium text-purple-900 dark:text-purple-100 text-lg">Stripe Customer Portal</h4>
                <p className="text-sm text-purple-700 dark:text-purple-300 mt-1">
                  Securely manage your subscription, billing, and payment methods
                </p>
              </div>
              <div className="flex flex-col items-end space-y-2">
                <button
                  onClick={openCustomerPortal}
                  disabled={isLoadingPortal}
                  className="bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium py-3 px-6 rounded-lg transition-colors flex items-center"
                >
                  {isLoadingPortal ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      Opening...
                    </>
                  ) : (
                    <>
                      <span>Manage Billing</span>
                      <svg className="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-2M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
          
          <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4 border border-blue-200 dark:border-blue-800">
            <div className="flex items-start">
              <div className="w-4 h-4 bg-blue-600 rounded-full mr-3 mt-0.5 flex-shrink-0"></div>
              <div>
                <h5 className="font-medium text-blue-800 dark:text-blue-200 mb-1">Secure Billing Portal</h5>
                <p className="text-sm text-blue-700 dark:text-blue-300">
                  Your billing is managed through Stripe's secure Customer Portal. This ensures your payment information
                  remains safe and gives you full control over your subscription.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Team & Access */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <User className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Team & Access</h3>
        </div>
        
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100">Team Members</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">1 of 5 seats used</p>
            </div>
            <button className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-colors">
              Invite Users
            </button>
          </div>
          
          <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-full bg-purple-500 flex items-center justify-center text-white text-sm font-medium">
                  {user?.user_metadata?.full_name?.[0] || user?.email?.[0]?.toUpperCase() || 'U'}
                </div>
                <div>
                  <p className="font-medium text-gray-900 dark:text-gray-100">
                    {user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'User'}
                  </p>
                  <p className="text-sm text-gray-500 dark:text-gray-400">{user?.email} • Owner</p>
                </div>
              </div>
              <select className="px-3 py-1 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100">
                <option>Owner</option>
                <option>Admin</option>
                <option>Member</option>
              </select>
            </div>
          </div>
          
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100">Role Management</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">Configure permissions for team members</p>
            </div>
            <button className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg transition-colors">
              Configure
            </button>
          </div>
        </div>
      </div>

      {/* Security & API */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Shield className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Security & API</h3>
        </div>
        
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100">API Keys</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">Manage API access for integrations</p>
            </div>
            <button className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-colors">
              Manage Keys
            </button>
          </div>
          
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100">Webhooks</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">Configure webhook endpoints for events</p>
            </div>
            <button className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg transition-colors">
              Configure
            </button>
          </div>
        </div>
      </div>

      {/* App Preferences */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Settings className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">App Preferences</h3>
        </div>
        
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100">Dark Mode</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">Toggle dark/light theme</p>
            </div>
            <button
              onClick={() => setDarkMode(!darkMode)}
              className={`relative w-12 h-6 rounded-full transition-colors ${
                darkMode ? 'bg-purple-600' : 'bg-gray-300'
              }`}
            >
              <div
                className={`absolute w-5 h-5 bg-white rounded-full top-0.5 transition-transform ${
                  darkMode ? 'translate-x-6' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
          
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100">Email Notifications</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">Receive updates via email</p>
            </div>
            <button
              onClick={() => setEmailNotifications(!emailNotifications)}
              className={`relative w-12 h-6 rounded-full transition-colors ${
                emailNotifications ? 'bg-purple-600' : 'bg-gray-300'
              }`}
            >
              <div
                className={`absolute w-5 h-5 bg-white rounded-full top-0.5 transition-transform ${
                  emailNotifications ? 'translate-x-6' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
          
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100">SMS Notifications</h4>
              <p className="text-sm text-gray-500 dark:text-gray-400">Receive alerts via SMS</p>
            </div>
            <button
              onClick={() => setSmsNotifications(!smsNotifications)}
              className={`relative w-12 h-6 rounded-full transition-colors ${
                smsNotifications ? 'bg-purple-600' : 'bg-gray-300'
              }`}
            >
              <div
                className={`absolute w-5 h-5 bg-white rounded-full top-0.5 transition-transform ${
                  smsNotifications ? 'translate-x-6' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
          
          <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
            <h5 className="font-medium text-gray-900 dark:text-gray-100 mb-3">Email Preferences</h5>
            <div className="space-y-2">
              <label className="flex items-center">
                <input type="checkbox" defaultChecked className="rounded border-gray-300 text-purple-600 focus:ring-purple-500" />
                <span className="ml-2 text-sm text-gray-700 dark:text-gray-300">Account updates</span>
              </label>
              <label className="flex items-center">
                <input type="checkbox" defaultChecked className="rounded border-gray-300 text-purple-600 focus:ring-purple-500" />
                <span className="ml-2 text-sm text-gray-700 dark:text-gray-300">Usage alerts</span>
              </label>
              <label className="flex items-center">
                <input type="checkbox" className="rounded border-gray-300 text-purple-600 focus:ring-purple-500" />
                <span className="ml-2 text-sm text-gray-700 dark:text-gray-300">Marketing emails</span>
              </label>
              <label className="flex items-center">
                <input type="checkbox" defaultChecked className="rounded border-gray-300 text-purple-600 focus:ring-purple-500" />
                <span className="ml-2 text-sm text-gray-700 dark:text-gray-300">Security alerts</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Data & Privacy */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-6">Data & Privacy</h3>
        
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
          <h5 className="font-medium text-blue-800 dark:text-blue-300 mb-2">Privacy & Terms</h5>
          <div className="space-y-2">
            <a href="#" className="block text-sm text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300">
              Privacy Policy
            </a>
            <a href="#" className="block text-sm text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300">
              Terms of Service
            </a>
            <a href="#" className="block text-sm text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300">
              Data Processing Agreement
            </a>
          </div>
        </div>
      </div>

      {/* Account Actions */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-6">Account Actions</h3>
        
        <div className="space-y-4">
          <button
            onClick={signOut}
            className="w-full flex items-center justify-center p-3 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4 mr-2" />
            <span className="font-medium">Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
} 