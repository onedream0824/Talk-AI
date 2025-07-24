import React from 'react';
import { DashboardProvider } from '../contexts/DashboardContext';
import DashboardLayout from './layout/DashboardLayout';
import OverviewSection from './dashboard/OverviewSection';
import ProfileSection from './dashboard/ProfileSection';
import AgentSection from './dashboard/AgentSection';
import WidgetSection from './dashboard/WidgetSection';
import ContentSection from './dashboard/ContentSection';
import ConversationsSection from './dashboard/ConversationsSection';
import SettingsSection from './dashboard/SettingsSection';
import type { DashboardSection } from '../types/dashboard';

// This is a test component to verify our new architecture works
// before implementing the full routing migration
export default function DashboardNew() {
  const [activeSection, setActiveSection] = React.useState<DashboardSection>('overview');

  const renderContent = () => {
    switch (activeSection) {
      case 'overview':
        return <OverviewSection />;
      case 'profile':
        return <ProfileSection />;
      case 'agent':
        return <AgentSection />;
      case 'widget':
        return <WidgetSection />;
      case 'content':
        return <ContentSection />;
      case 'conversations':
        return <ConversationsSection />;
      case 'settings':
        return <SettingsSection />;
      default:
        return <OverviewSection />;
    }
  };

  return (
    <DashboardProvider>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
        {/* Simple test navigation */}
        <div className="bg-white dark:bg-gray-800 shadow-sm border-b border-gray-200 dark:border-gray-700 p-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'overview', label: 'Overview' },
              { id: 'profile', label: 'Profile' },
              { id: 'agent', label: 'Voice Agent' },
              { id: 'widget', label: 'Widget' },
              { id: 'content', label: 'Content' },
              { id: 'conversations', label: 'Conversations' },
              { id: 'settings', label: 'Settings' }
            ].map((section) => (
              <button
                key={section.id}
                onClick={() => setActiveSection(section.id as DashboardSection)}
                className={`px-4 py-2 rounded-lg transition-colors ${
                  activeSection === section.id
                    ? 'bg-purple-600 text-white'
                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                }`}
              >
                {section.label}
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="p-6">
          {renderContent()}
        </div>
      </div>
    </DashboardProvider>
  );
}

// Alternative test using the DashboardLayout
export function DashboardNewWithLayout() {
  return (
    <DashboardProvider>
      <DashboardLayout section="overview">
        <OverviewSection />
      </DashboardLayout>
    </DashboardProvider>
  );
} 