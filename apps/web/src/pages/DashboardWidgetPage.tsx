import React from 'react';
import { DashboardProvider } from '../contexts/DashboardContext';
import DashboardLayout from '../components/layout/DashboardLayout';
import WidgetSection from '../components/dashboard/WidgetSection';

export default function DashboardWidgetPage() {
  return (
    <DashboardProvider>
      <DashboardLayout section="widget">
        <WidgetSection />
      </DashboardLayout>
    </DashboardProvider>
  );
} 