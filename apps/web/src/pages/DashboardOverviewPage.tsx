import React from 'react';
import { DashboardProvider } from '../contexts/DashboardContext';
import DashboardLayout from '../components/layout/DashboardLayout';
import OverviewSection from '../components/dashboard/OverviewSection';

export default function DashboardOverviewPage() {
  return (
    <DashboardProvider>
      <DashboardLayout section="overview">
        <OverviewSection />
      </DashboardLayout>
    </DashboardProvider>
  );
} 