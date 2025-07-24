import React from 'react';
import { DashboardProvider } from '../contexts/DashboardContext';
import DashboardLayout from '../components/layout/DashboardLayout';
import ConversationsSection from '../components/dashboard/ConversationsSection';

export default function DashboardConversationsPage() {
  return (
    <DashboardProvider>
      <DashboardLayout section="conversations">
        <ConversationsSection />
      </DashboardLayout>
    </DashboardProvider>
  );
} 