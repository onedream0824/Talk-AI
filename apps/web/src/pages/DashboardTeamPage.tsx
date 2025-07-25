import React from 'react';
import { DashboardProvider } from '../contexts/DashboardContext';
import { TeamProvider } from '../contexts/TeamContext';
import DashboardLayout from '../components/layout/DashboardLayout';
import TeamManagementSection from '../components/dashboard/TeamManagementSection';

export default function DashboardTeamPage() {
  return (
    <DashboardProvider>
      <TeamProvider>
        <DashboardLayout section="team" title="Team Management">
          <TeamManagementSection />
        </DashboardLayout>
      </TeamProvider>
    </DashboardProvider>
  );
} 