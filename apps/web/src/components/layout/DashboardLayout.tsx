import React, { useState, ReactNode } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../AuthProvider';
import { useDashboard } from '../../contexts/DashboardContext';
import type { DashboardSection } from '../../types/dashboard';
import {
  Home,
  User,
  Bot,
  FileText,
  MessageCircle,
  Palette,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronRight,
  Users,
  ChevronDown,
  Globe,
  Contact
} from 'lucide-react';

interface SidebarItem {
  id: DashboardSection;
  label: string;
  icon: React.ComponentType<any>;
  description: string;
  path: string;
}

const sidebarItems: SidebarItem[] = [
  { id: 'overview', label: 'Overview', icon: Home, description: 'Dashboard overview and analytics', path: '/dashboard' },
  { id: 'profile', label: 'Profile', icon: User, description: 'Manage your account profile', path: '/dashboard/profile' },
  { id: 'agent', label: 'Voice Agent', icon: Bot, description: 'Configure your AI assistant', path: '/dashboard/voice-agent' },
  { id: 'widget', label: 'Widget Playground', icon: Palette, description: 'Customize your widget appearance and behavior', path: '/dashboard/widget' },
  { id: 'content', label: 'Content', icon: FileText, description: 'Manage scraped content and knowledge base', path: '/dashboard/content' },
  { id: 'conversations', label: 'Conversations', icon: MessageCircle, description: 'View conversation history and analytics', path: '/dashboard/conversations' },
  { id: 'contacts', label: 'Contacts', icon: Contact, description: 'Manage captured leads and customer information', path: '/dashboard/contacts' },
  { id: 'team', label: 'Team', icon: Users, description: 'Manage team members and organization settings', path: '/dashboard/team' },
  { id: 'settings', label: 'Settings', icon: Settings, description: 'Application and security settings', path: '/dashboard/settings' }
];

interface DashboardLayoutProps {
  children: ReactNode;
  title?: string;
  section?: DashboardSection;
}

export default function DashboardLayout({ children, title, section }: DashboardLayoutProps) {
  const { user, signOut } = useAuth();
  const { avatarUrl, saveMessage, agents, selectedAgent, setSelectedAgent } = useDashboard();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [agentSelectorOpen, setAgentSelectorOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  // Determine active section from current route
  const getActiveSectionFromPath = (pathname: string): DashboardSection => {
    if (pathname === '/dashboard') return 'overview';
    if (pathname.startsWith('/dashboard/profile')) return 'profile';
    if (pathname.startsWith('/dashboard/voice-agent')) return 'agent';
    if (pathname.startsWith('/dashboard/widget')) return 'widget';
    if (pathname.startsWith('/dashboard/content')) return 'content';
    if (pathname.startsWith('/dashboard/conversations')) return 'conversations';
    if (pathname.startsWith('/dashboard/contacts')) return 'contacts';
    if (pathname.startsWith('/dashboard/team')) return 'team';
    if (pathname.startsWith('/dashboard/settings')) return 'settings';
    if (pathname.startsWith('/dashboard/metrics')) return 'metrics';
    return 'overview';
  };

  const activeSection = section || getActiveSectionFromPath(location.pathname);

  const handleNavigation = (path: string) => {
    navigate(path);
    setSidebarOpen(false); // Close mobile sidebar when navigating
  };

  const getPageTitle = () => {
    if (title) return title;
    
    switch (activeSection) {
      case 'agent': return 'Voice Agent';
      case 'widget': return 'Widget Playground';
      case 'metrics': return 'Metrics';
      default: return activeSection.charAt(0).toUpperCase() + activeSection.slice(1);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 z-40 lg:hidden bg-black bg-opacity-50"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div className={`
        fixed inset-y-0 left-0 w-72 bg-white dark:bg-gray-800 shadow-lg transform transition-transform duration-300 ease-in-out z-50
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        <div className="flex flex-col h-full">
          {/* Sidebar Header */}
          <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
            <button
              onClick={() => handleNavigation('/dashboard')}
              className="hover:opacity-80 transition-opacity"
            >
              <h1 className="text-2xl font-bold bg-gradient-to-r from-purple-600 to-indigo-600 bg-clip-text text-transparent">
                TALK AI
              </h1>
            </button>
            <button
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* User Info */}
          <div className="p-4 border-b border-gray-200 dark:border-gray-700">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 rounded-full overflow-hidden bg-white dark:bg-gray-700 border-2 border-gray-200 dark:border-gray-600 flex items-center justify-center text-gray-600 dark:text-gray-300 font-semibold text-xs">
                {avatarUrl ? (
                  <img 
                    src={avatarUrl} 
                    alt="Profile" 
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>
                    {user?.user_metadata?.full_name?.[0] || user?.email?.[0]?.toUpperCase() || 'U'}
                  </span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-gray-900 dark:text-gray-100 truncate">
                  {user?.user_metadata?.full_name || 'User'}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                  {user?.email}
                </p>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavigation(item.path)}
                  className={`w-full flex items-center px-3 py-2.5 rounded-lg transition-colors text-left group ${
                    isActive
                      ? 'bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 font-medium'
                      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                  }`}
                >
                  <Icon className="w-4 h-4 mr-3 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <span className="block font-medium text-sm">{item.label}</span>
                    <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">
                      {item.description}
                    </span>
                  </div>
                  {isActive && <ChevronRight className="w-3 h-3 flex-shrink-0" />}
                </button>
              );
            })}
          </nav>

          {/* Sign Out */}
          <div className="p-3 border-t border-gray-200 dark:border-gray-700">
            <button
              onClick={signOut}
              className="w-full flex items-center px-3 py-2 text-gray-700 dark:text-gray-300 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-600 dark:hover:text-red-400 rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4 mr-3" />
              <span className="font-medium text-sm">Sign Out</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="lg:ml-72">
        {/* Top Bar */}
        <header className="bg-white dark:bg-gray-800 shadow-sm border-b border-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between px-6 py-4">
            <div className="flex items-center space-x-4">
              <button
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
                {getPageTitle()}
              </h2>
              
              {/* Agent Selector - Show only for agent-specific sections */}
              {agents && agents.length > 1 && ['agent', 'widget', 'content', 'conversations', 'contacts', 'metrics'].includes(activeSection) && (
                <div className="relative">
                  <button
                    onClick={() => setAgentSelectorOpen(!agentSelectorOpen)}
                    className="flex items-center px-3 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg transition-colors border border-gray-200 dark:border-gray-600"
                  >
                    <Globe className="w-4 h-4 mr-2 text-purple-600 dark:text-purple-400" />
                    <span className="text-sm font-medium text-gray-900 dark:text-gray-100 mr-2">
                      {selectedAgent ? selectedAgent.domain : 'Select Agent'}
                    </span>
                    <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform ${agentSelectorOpen ? 'rotate-180' : ''}`} />
                  </button>
                  
                  {/* Agent Dropdown */}
                  {agentSelectorOpen && (
                    <div className="absolute top-full left-0 mt-1 w-72 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg z-50">
                      <div className="p-2">
                        {agents.map((agent) => (
                          <button
                            key={agent.id}
                            onClick={() => {
                              setSelectedAgent(agent);
                              setAgentSelectorOpen(false);
                              
                              // Persist selected agent to localStorage
                              try {
                                localStorage.setItem('selectedAgentId', agent.agentId);
                                console.log('✅ DashboardLayout: Saved selected agent to localStorage:', agent.domain);
                              } catch (error) {
                                console.warn('⚠️ DashboardLayout: Failed to save to localStorage:', error);
                              }
                            }}
                            className={`w-full flex items-center px-3 py-2 rounded-lg text-left transition-colors ${
                              selectedAgent?.id === agent.id
                                ? 'bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400'
                                : 'hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-900 dark:text-gray-100'
                            }`}
                          >
                            <Bot className="w-4 h-4 mr-3 flex-shrink-0" />
                            <div className="min-w-0 flex-1">
                              <div className="font-medium truncate">{agent.domain}</div>
                              <div className="text-xs text-gray-500 dark:text-gray-400 truncate">
                                {agent.voicePreference} • {agent.status}
                              </div>
                            </div>
                            {selectedAgent?.id === agent.id && (
                              <div className="w-2 h-2 bg-purple-600 rounded-full ml-2 flex-shrink-0"></div>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
            
            {/* Save Message */}
            {saveMessage && (
              <div className="bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300 px-4 py-2 rounded-lg text-sm">
                {saveMessage}
              </div>
            )}
          </div>
        </header>

        {/* Page Content */}
        <main className="overflow-y-auto">
          <div className="p-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
} 