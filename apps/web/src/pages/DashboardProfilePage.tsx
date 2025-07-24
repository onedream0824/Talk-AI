import React from 'react';
import { DashboardProvider } from '../contexts/DashboardContext';
import DashboardLayout from '../components/layout/DashboardLayout';
import ProfileSection from '../components/dashboard/ProfileSection';

export default function DashboardProfilePage() {
  return (
    <DashboardProvider>
      <DashboardLayout section="profile">
        <ProfileSection />
      </DashboardLayout>
    </DashboardProvider>
  );
} 