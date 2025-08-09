import React from 'react';
import DashboardLayout from '../components/layout/DashboardLayout';
import ContactsSection from '../components/dashboard/ContactsSection';

export default function DashboardContactsPage() {
  return (
    <DashboardLayout section="contacts">
      <ContactsSection />
    </DashboardLayout>
  );
}
