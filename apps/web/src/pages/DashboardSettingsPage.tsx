import React from 'react';
import { DashboardProvider } from '../contexts/DashboardContext';
import DashboardLayout from '../components/layout/DashboardLayout';
import SettingsSection from '../components/dashboard/SettingsSection';

export default function DashboardSettingsPage() {
  return (
    <DashboardProvider>
      <DashboardLayout section="settings">
        <SettingsSection />
      </DashboardLayout>
    </DashboardProvider>
  );
} 