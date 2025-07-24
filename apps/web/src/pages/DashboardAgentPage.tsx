import React from 'react';
import { DashboardProvider } from '../contexts/DashboardContext';
import DashboardLayout from '../components/layout/DashboardLayout';
import AgentSection from '../components/dashboard/AgentSection';

export default function DashboardAgentPage() {
  return (
    <DashboardProvider>
      <DashboardLayout section="agent">
        <AgentSection />
      </DashboardLayout>
    </DashboardProvider>
  );
} 