import React from 'react';
import { Routes, Route, NavLink, useNavigate, Navigate } from 'react-router-dom';
import { 
  Shield, 
  LogOut, 
  Users, 
  Bot, 
  BarChart3, 
  Settings,
  AlertCircle,
  Home,
  Building
} from 'lucide-react';
import { useAdmin } from '../contexts/AdminContext';

// Import dashboard sections
import OverviewSection from './sections/OverviewSection';
import UsersSection from './sections/UsersSection';
import AgentsSection from './sections/AgentsSection';
import AnalyticsSection from './sections/AnalyticsSection';
import SettingsSection from './sections/SettingsSection';
import OrganizationDetail from './sections/OrganizationDetail';
import VoiceAgentDetail from './sections/VoiceAgentDetail';
import OrganizationsSection from './sections/OrganizationsSection';
import { useParams } from 'react-router-dom';

// Wrapper components for detail pages
function OrganizationDetailWrapper() {
  const { id } = useParams();
  const navigate = useNavigate();
  return <OrganizationDetail organizationId={id!} onBack={() => navigate('/dashboard/organizations')} />;
}

function VoiceAgentDetailWrapper() {
  const { id } = useParams();
  const navigate = useNavigate();
  return <VoiceAgentDetail agentId={id!} onBack={() => navigate('/dashboard/agents')} />;
}

export default function AdminDashboard() {
  const { logout } = useAdmin();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navigationItems = [
    { path: 'overview', label: 'Overview', icon: Home },
    { path: 'organizations', label: 'Organizations', icon: Building },
    { path: 'users', label: 'Users', icon: Users },
    { path: 'agents', label: 'Voice Agents', icon: Bot },
    { path: 'analytics', label: 'Analytics', icon: BarChart3 },
    { path: 'settings', label: 'Settings', icon: Settings }
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center">
              <Shield className="w-8 h-8 text-red-600 mr-3" />
              <div>
                <h1 className="text-xl font-bold text-gray-900">
                  TalkAI Admin Panel
                </h1>
                <p className="text-xs text-gray-500">Developer Access</p>
              </div>
            </div>

            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2 px-3 py-1 bg-red-50 rounded-lg">
                <AlertCircle className="w-4 h-4 text-red-600" />
                <span className="text-xs text-red-800 font-medium">ADMIN MODE</span>
              </div>
              
              <button
                onClick={handleLogout}
                className="flex items-center px-3 py-2 text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
              >
                <LogOut className="w-4 h-4 mr-2" />
                Logout
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="flex">
        {/* Sidebar */}
        <nav className="w-64 bg-white border-r border-gray-200 min-h-[calc(100vh-4rem)]">
          <div className="p-4 space-y-2">
            {navigationItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-red-100 text-red-700'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                  }`
                }
              >
                <item.icon className="w-5 h-5 mr-3" />
                {item.label}
              </NavLink>
            ))}
          </div>
        </nav>

        {/* Main Content */}
        <main className="flex-1 p-8">
          <Routes>
            <Route path="overview" element={<OverviewSection />} />
            <Route path="organizations" element={<OrganizationsSection />} />
            <Route path="organizations/:id" element={<OrganizationDetailWrapper />} />
            <Route path="users" element={<UsersSection />} />
            <Route path="agents" element={<AgentsSection />} />
            <Route path="agents/:id" element={<VoiceAgentDetailWrapper />} />
            <Route path="analytics" element={<AnalyticsSection />} />
            <Route path="settings" element={<SettingsSection />} />
            <Route path="/" element={<Navigate to="overview" />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
