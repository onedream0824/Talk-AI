import React from 'react';
import { DashboardProvider } from '../contexts/DashboardContext';
import DashboardLayout from '../components/layout/DashboardLayout';
import ContentSection from '../components/dashboard/ContentSection';

export default function DashboardContentPage() {
  return (
    <DashboardProvider>
      <DashboardLayout section="content">
        <ContentSection />
      </DashboardLayout>
    </DashboardProvider>
  );
} 