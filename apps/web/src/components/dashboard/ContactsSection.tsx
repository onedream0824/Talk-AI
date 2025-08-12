import { useState, useEffect } from 'react';
import { 
  Contact as ContactIcon, 
  Mail, 
  User, 
  Phone, 
  Download, 
  Filter,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  Minus,
  Star,
  FileText,
  Calendar,

  Bot,

  X,
  MessageCircle,
  Users,
  PhoneCall,
  Zap
} from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardContext';
import { useAuth } from '../AuthProvider';
import { useOverviewStats } from '../../hooks/useDashboardHooks';
import type { Contact, ContactSummary } from '../../types/dashboard';

export default function ContactsSection() {
  const { selectedAgent } = useDashboard();
  const { session } = useAuth();
  const { totalCalls } = useOverviewStats();

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [summary, setSummary] = useState<ContactSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'with-contact' | 'recent'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'name' | 'calls'>('recent');
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
  const [conversationData, setConversationData] = useState<any>(null);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [editableContact, setEditableContact] = useState<{name: string, email: string} | null>(null);
  const [isEdited, setIsEdited] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Fetch contacts when component mounts or agent changes
  useEffect(() => {
    if (selectedAgent) {
      fetchContacts();
    }
  }, [selectedAgent]);

  const fetchContacts = async () => {
    if (!selectedAgent || !session?.access_token) return;

    setIsLoading(true);
    try {
      const isDevelopment = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      const apiUrl = isDevelopment 
        ? '/api/contacts'
        : `${import.meta.env.VITE_API_BASE_URL || 'https://api.talkai.au'}/api/contacts`;

      const response = await fetch(`${apiUrl}?voiceAgentId=${selectedAgent.id}`, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch contacts: ${response.status}`);
      }

      const data = await response.json();
      setContacts(data.contacts || []);
      setSummary(data.summary || null);
    } catch (error) {
      console.error('Failed to fetch contacts:', error);
      // For now, use mock data if API fails
      setContacts([]);
      setSummary({
        totalContacts: 0,
        newContacts: 0,
        inProgressQueries: 0,
        resolvedQueries: 0,
        inquiryTypes: {},
        sentimentBreakdown: {}
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch conversation details for a specific contact
  const fetchConversationDetails = async (contact: Contact) => {
    if (!session?.access_token) return;

    setLoadingConversation(true);
    try {
      const isDevelopment = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      const apiUrl = isDevelopment 
        ? '/api/conversations'
        : `${import.meta.env.VITE_API_BASE_URL || 'https://api.talkai.au'}/api/conversations`;

      const response = await fetch(`${apiUrl}?voiceAgentId=${selectedAgent?.id}`, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch conversations: ${response.status}`);
      }

      const data = await response.json();
      // Find conversations that match this contact
      const matchingCalls = data.calls?.filter((call: any) => 
        call.customerEmail === contact.customer_email || 
        call.customerName === contact.customer_name ||
        call.id === contact.call_id
      ) || [];
      
      setConversationData({
        contact,
        calls: matchingCalls
      });
    } catch (error) {
      console.error('Failed to fetch conversation details:', error);
    } finally {
      setLoadingConversation(false);
    }
  };



  // Handle contact selection for modal
  const handleContactSelect = (contact: Contact) => {
    setSelectedContact(contact);
    setEditableContact({
      name: contact.customer_name || '',
      email: contact.customer_email || ''
    });
    setIsEdited(false);
    fetchConversationDetails(contact);
  };

  // Handle contact info edit
  const handleContactInfoChange = (field: 'name' | 'email', value: string) => {
    if (!editableContact) return;
    
    const updated = { ...editableContact, [field]: value };
    setEditableContact(updated);
    
    // Check if any changes were made
    const originalName = selectedContact?.customer_name || '';
    const originalEmail = selectedContact?.customer_email || '';
    const hasChanges = updated.name !== originalName || updated.email !== originalEmail;
    setIsEdited(hasChanges);
  };

  // Save contact changes
  const saveContactChanges = async () => {
    if (!selectedContact || !editableContact || !session?.access_token) return;

    setIsSaving(true);
    try {
      const isDevelopment = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      const apiUrl = isDevelopment 
        ? '/api/contacts'
        : `${import.meta.env.VITE_API_BASE_URL || 'https://api.talkai.au'}/api/contacts`;

      const response = await fetch(`${apiUrl}/${selectedContact.id}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          customer_name: editableContact.name || null,
          customer_email: editableContact.email || null,
          // Track that this contact was edited for lead quality analysis
          lead_quality_notes: isEdited ? 'Contact information was edited - original data may have been collected incorrectly' : null
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to update contact: ${response.status}`);
      }

      const updatedContact = await response.json();

      // Update the contacts list with the new data
      setContacts(prevContacts => 
        prevContacts.map(contact => 
          contact.id === selectedContact.id 
            ? { ...contact, id: updatedContact.id, customer_name: editableContact.name, customer_email: editableContact.email }
            : contact
        )
      );

      // Update the selected contact with the new ID
      setSelectedContact(prev => prev ? {
        ...prev,
        id: updatedContact.id, // Update to new contact ID
        customer_name: editableContact.name,
        customer_email: editableContact.email
      } : null);

      // Reset edit state
      setIsEdited(false);
      
      console.log('Contact updated successfully:', updatedContact);
    } catch (error) {
      console.error('Failed to save contact changes:', error);
      // You might want to show a user-friendly error message here
    } finally {
      setIsSaving(false);
    }
  };

  // Cancel contact changes
  const cancelContactChanges = () => {
    if (!selectedContact) return;
    
    setEditableContact({
      name: selectedContact.customer_name || '',
      email: selectedContact.customer_email || ''
    });
    setIsEdited(false);
  };

  // Get sentiment badge
  const getSentimentBadge = (sentiment: string) => {
    switch (sentiment?.toLowerCase()) {
      case 'positive':
        return (
          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
            <TrendingUp className="w-3 h-3 mr-1" />
            Positive
          </span>
        );
      case 'negative':
        return (
          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800">
            <TrendingDown className="w-3 h-3 mr-1" />
            Negative
          </span>
        );
      case 'neutral':
        return (
          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
            <Minus className="w-3 h-3 mr-1" />
            Neutral
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
            <Star className="w-3 h-3 mr-1" />
            Unknown
          </span>
        );
    }
  };

  // Get status badge
  const getStatusBadge = (status: string) => {
    const statusColors = {
      new: 'bg-blue-100 text-blue-800',
      contacted: 'bg-yellow-100 text-yellow-800', 
      'in-progress': 'bg-purple-100 text-purple-800',
      resolved: 'bg-green-100 text-green-800',
      escalated: 'bg-red-100 text-red-800'
    };
    
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusColors[status as keyof typeof statusColors] || 'bg-gray-100 text-gray-800'}`}>
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  };

  // Format duration
  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  };

  // Format date
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // Export contacts to CSV
  const exportToCSV = () => {
    if (contacts.length === 0) return;

    const headers = ['Name', 'Email', 'Inquiry Type', 'First Contact', 'Total Calls', 'Status', 'Sentiment'];
    const csvContent = [
      headers.join(','),
      ...contacts.map(contact => [
        contact.customer_name || 'N/A',
        contact.customer_email || 'N/A',
        contact.inquiry_type || 'N/A',
        formatDate(contact.first_contact_date),
        contact.total_calls,
        contact.status,
        contact.sentiment
      ].join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `contacts-${selectedAgent?.domain}-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Filter contacts based on ROI-focused criteria
  const filteredContacts = contacts.filter(contact => {
    if (filter === 'all') return true;
    if (filter === 'with-contact') {
      return contact.customer_name || contact.customer_email;
    }
    if (filter === 'recent') {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      return new Date(contact.last_contact_date) >= sevenDaysAgo;
    }
    return true;
  });

  // Sort contacts
  const sortedContacts = [...filteredContacts].sort((a, b) => {
    switch (sortBy) {
      case 'name':
        return (a.customer_name || '').localeCompare(b.customer_name || '');
      case 'calls':
        return b.total_calls - a.total_calls;
      case 'recent':
      default:
        return new Date(b.last_contact_date).getTime() - new Date(a.last_contact_date).getTime();
    }
  });

  // Show message if no agent is selected
  if (!selectedAgent) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-12 text-center">
        <Bot className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
          Select an Agent to View Contacts
        </h3>
        <p className="text-gray-600 dark:text-gray-400">
          Use the agent selector in the header above to choose which agent's contacts you want to view.
        </p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-8">
          <div className="flex items-center justify-center">
            <RefreshCw className="w-6 h-6 animate-spin text-purple-600" />
            <span className="ml-2 text-gray-600 dark:text-gray-400">Loading contacts...</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Contact Management</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              Manage and track customer queries handled by your voice assistant
            </p>
          </div>
          <div className="flex items-center space-x-3">
            <button
              onClick={exportToCSV}
              disabled={contacts.length === 0}
              className="flex items-center px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-400 text-white font-medium rounded-lg transition-colors"
            >
              <Download className="w-4 h-4 mr-2" />
              Export CSV
            </button>
            <button
              onClick={fetchContacts}
              className="flex items-center px-4 py-2 border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 font-medium rounded-lg transition-colors"
            >
              <RefreshCw className="w-4 h-4 mr-2" />
              Refresh
            </button>
          </div>
        </div>
        
        <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
          <p className="text-sm text-blue-800 dark:text-blue-200">
            <strong>Viewing contacts for:</strong> {selectedAgent.domain}
            <br />
            <span className="text-blue-600 dark:text-blue-300">
              Voice: {selectedAgent.voicePreference} • 
              Status: <span className="capitalize">{selectedAgent.status}</span>
            </span>
          </p>
        </div>
      </div>

      {/* ROI Analytics Cards */}
      {summary && (
        <div className="grid grid-cols-2 gap-4 mb-6">
          {/* Total Calls */}
          <div className="bg-gradient-to-br from-white via-white to-purple-50/30 
                         dark:from-gray-800 dark:via-gray-800 dark:to-purple-900/20 
                         rounded-xl shadow-sm border border-gray-200/60 dark:border-gray-700/60 p-4 
                         hover:shadow-md hover:border-purple-300/40 dark:hover:border-purple-600/40 
                         transition-all duration-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <div className="p-2 bg-gradient-to-r from-purple-600 to-indigo-600 rounded-lg">
                  <PhoneCall className="w-4 h-4 text-white" />
                </div>
                <div className="ml-3">
                  <p className="text-xs font-medium text-gray-600 dark:text-gray-400">Total Calls</p>
                  <p className="text-xl font-bold bg-gradient-to-r from-purple-600 to-indigo-600 bg-clip-text text-transparent">
                    {totalCalls}
                  </p>
                </div>
              </div>
            </div>
          </div>
          
          {/* Contacts Captured */}
          <div className="bg-gradient-to-br from-white via-white to-green-50/30 
                         dark:from-gray-800 dark:via-gray-800 dark:to-green-900/20 
                         rounded-xl shadow-sm border border-gray-200/60 dark:border-gray-700/60 p-4 
                         hover:shadow-md hover:border-green-300/40 dark:hover:border-green-600/40 
                         transition-all duration-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <div className="p-2 bg-gradient-to-r from-green-600 to-emerald-600 rounded-lg">
                  <Users className="w-4 h-4 text-white" />
                </div>
                <div className="ml-3">
                  <p className="text-xs font-medium text-gray-600 dark:text-gray-400">Contacts Captured</p>
                  <p className="text-xl font-bold bg-gradient-to-r from-green-600 to-emerald-600 bg-clip-text text-transparent">
                    {contacts.filter(contact => contact.customer_name || contact.customer_email).length}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-sm font-medium text-green-600 dark:text-green-400">
                  {totalCalls > 0 ? Math.round((contacts.filter(contact => contact.customer_name || contact.customer_email).length / totalCalls) * 100) : 0}%
                </span>
              </div>
            </div>
          </div>
          
          {/* Conversation Value */}
          <div className="bg-gradient-to-br from-white via-white to-blue-50/30 
                         dark:from-gray-800 dark:via-gray-800 dark:to-blue-900/20 
                         rounded-xl shadow-sm border border-gray-200/60 dark:border-gray-700/60 p-4 
                         hover:shadow-md hover:border-blue-300/40 dark:hover:border-blue-600/40 
                         transition-all duration-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <div className="p-2 bg-gradient-to-r from-blue-600 to-cyan-600 rounded-lg">
                  <MessageCircle className="w-4 h-4 text-white" />
                </div>
                <div className="ml-3">
                  <p className="text-xs font-medium text-gray-600 dark:text-gray-400">Avg. Duration</p>
                  <p className="text-xl font-bold bg-gradient-to-r from-blue-600 to-cyan-600 bg-clip-text text-transparent">
                    {contacts.length > 0 
                      ? Math.round(contacts.reduce((sum, contact) => sum + contact.total_duration, 0) / contacts.length) 
                      : 0}s
                  </p>
                </div>
              </div>
            </div>
          </div>
          
          {/* Lead Quality Score */}
          <div className="bg-gradient-to-br from-white via-white to-orange-50/30 
                         dark:from-gray-800 dark:via-gray-800 dark:to-orange-900/20 
                         rounded-xl shadow-sm border border-gray-200/60 dark:border-gray-700/60 p-4 
                         hover:shadow-md hover:border-orange-300/40 dark:hover:border-orange-600/40 
                         transition-all duration-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <div className="p-2 bg-gradient-to-r from-orange-600 to-amber-600 rounded-lg">
                  <Zap className="w-4 h-4 text-white" />
                </div>
                <div className="ml-3">
                  <p className="text-xs font-medium text-gray-600 dark:text-gray-400">Lead Quality</p>
                  <p className="text-xl font-bold bg-gradient-to-r from-orange-600 to-amber-600 bg-clip-text text-transparent">
                    {contacts.filter(contact => contact.sentiment === 'positive').length > 0 
                      ? Math.round((contacts.filter(contact => contact.sentiment === 'positive').length / Math.max(contacts.length, 1)) * 100)
                      : 0}%
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-sm font-medium text-orange-600 dark:text-orange-400">
                  {contacts.filter(contact => contact.sentiment === 'positive').length}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-gradient-to-r from-white to-gray-50/30 dark:from-gray-800 dark:to-gray-700/30 
                     rounded-2xl shadow-lg border border-gray-200/60 dark:border-gray-700/60 p-6 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2">
              <Filter className="w-4 h-4 text-gray-500" />
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Filter:</span>
            </div>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as any)}
              className="border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-1 text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-purple-500 focus:border-transparent"
            >
              <option value="all">All Interactions</option>
              <option value="with-contact">Captured Contacts</option>
              <option value="recent">Recent Activity</option>
            </select>
          </div>
          
          <div className="flex items-center space-x-2">
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Sort by:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-1 text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="recent">Most Recent</option>
              <option value="name">Name</option>
              <option value="calls">Most Calls</option>
            </select>
          </div>
        </div>
      </div>

      {/* Contacts List */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-gray-200/60 dark:border-gray-700/60 
                     hover:shadow-2xl transition-shadow duration-300">
        {sortedContacts.length === 0 ? (
          <div className="p-8 text-center">
            <div className="p-3 rounded-lg bg-gray-100 dark:bg-gray-700 inline-block mb-4">
              <ContactIcon className="w-6 h-6 text-gray-400" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">No Contacts Yet</h3>
            <p className="text-gray-600 dark:text-gray-400">
              Once visitors provide their contact information and submit queries through your voice assistant, they will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden">
            {/* Table Header */}
            <div className="bg-gradient-to-r from-gray-50 to-purple-50/30 dark:from-gray-700 dark:to-purple-900/30 px-6 py-4 border-b border-gray-200 dark:border-gray-600">
              <div className="grid grid-cols-12 gap-4 text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wide">
                <div className="col-span-4">Contact Info</div>
                <div className="col-span-3">Communication</div>
                <div className="col-span-5">Inquiry Type</div>
              </div>
            </div>
            
            {/* Table Body */}
            <div className="divide-y divide-gray-200 dark:divide-gray-700">
              {sortedContacts.map((contact) => (
                <div 
                  key={contact.id} 
                  className="px-6 py-4 hover:bg-gradient-to-r hover:from-purple-50/50 hover:to-transparent 
                           dark:hover:from-purple-900/20 dark:hover:to-transparent 
                           hover:border-l-4 hover:border-purple-400 transition-all duration-200 cursor-pointer 
                           border-l-4 border-transparent"
                  onClick={() => handleContactSelect(contact)}
                >
                  <div className="grid grid-cols-12 gap-4 items-center">
                    {/* Contact Info */}
                    <div className="col-span-4">
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2">
                          <div className={`w-3 h-3 rounded-full ${contact.customer_name || contact.customer_email ? 'bg-green-500' : 'bg-gray-400'}`}></div>
                          <span className="font-medium text-gray-900 dark:text-gray-100 truncate">
                            {contact.customer_name || 'Anonymous'}
                          </span>
                        </div>
                        <div className="flex items-center space-x-1 text-xs text-gray-500 dark:text-gray-400">
                          <Calendar className="w-3 h-3" />
                          <span>{formatDate(contact.first_contact_date)}</span>
                        </div>
                      </div>
                    </div>
                    
                    {/* Communication */}
                    <div className="col-span-3">
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2">
                          <Mail className="w-4 h-4 text-gray-400 flex-shrink-0" />
                          <span className="text-sm text-gray-600 dark:text-gray-400 truncate">
                            {contact.customer_email || 'No email captured'}
                          </span>
                        </div>
                        {getSentimentBadge(contact.sentiment)}
                      </div>
                    </div>
                    
                    {/* Inquiry Type */}
                    <div className="col-span-5">
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2">
                          <FileText className="w-4 h-4 text-gray-400 flex-shrink-0" />
                          <span className="text-sm text-gray-900 dark:text-gray-100 font-medium">
                            {contact.inquiry_type?.replace(/_/g, ' ').split(' ').map(word => 
                              word.charAt(0).toUpperCase() + word.slice(1)
                            ).join(' ') || 'General Inquiry'}
                          </span>
                        </div>
                        <div className="text-xs text-gray-500 dark:text-gray-400 ml-6">
                          {contact.total_calls} call{contact.total_calls !== 1 ? 's' : ''} • {Math.round(contact.total_duration / 60)}m total • #{contact.call_id?.slice(-6) || 'N/A'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Contact Detail Modal */}
      {selectedContact && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-[9999]">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-4xl w-full max-h-[80vh] overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
              <div className="flex items-center space-x-3">
                <User className="w-5 h-5 text-purple-600" />
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                    {selectedContact.customer_name || 'Anonymous Contact'}
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    Call #{selectedContact.call_id?.slice(-8) || 'Unknown'}
                  </p>
                </div>
                <div className="flex items-center space-x-2 ml-4">
                  {getSentimentBadge(selectedContact.sentiment)}
                  {getStatusBadge(selectedContact.status)}
                </div>
              </div>
              <button
                onClick={() => {
                  setSelectedContact(null);
                  setConversationData(null);
                  setEditableContact(null);
                  setIsEdited(false);
                }}
                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto max-h-[calc(80vh-120px)]">
              {/* Lead Quality Alert */}
              {isEdited && (
                <div className="mb-4 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
                  <div className="flex items-center">
                    <Star className="w-4 h-4 text-amber-600 mr-2" />
                    <span className="text-sm text-amber-800 dark:text-amber-200 font-medium">
                      Lead Quality Impact: Contact information edited - original data may have been collected incorrectly.
                    </span>
                  </div>
                </div>
              )}

              {/* Stacked Layout: Contact Info, Summary, Call Stats, Agent Details */}
              <div className="space-y-6">
                
                {/* Contact Information - Editable */}
                <div className="bg-gradient-to-br from-white to-blue-50/30 dark:from-gray-800 dark:to-blue-900/20 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-5">
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="font-semibold text-gray-900 dark:text-gray-100 flex items-center">
                      <User className="w-4 h-4 mr-2 text-blue-600" />
                      Contact Information
                    </h4>
                    {isEdited && (
                      <div className="w-2 h-2 bg-amber-500 rounded-full animate-pulse"></div>
                    )}
                  </div>
                  
                  <div className="space-y-4">
                    {/* Editable Name */}
                    <div>
                      <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        value={editableContact?.name || ''}
                        onChange={(e) => handleContactInfoChange('name', e.target.value)}
                        placeholder="No name provided"
                        className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg 
                                 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100
                                 focus:ring-2 focus:ring-blue-500 focus:border-transparent
                                 placeholder-gray-400 dark:placeholder-gray-500"
                      />
                    </div>
                    
                    {/* Editable Email */}
                    <div>
                      <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={editableContact?.email || ''}
                        onChange={(e) => handleContactInfoChange('email', e.target.value)}
                        placeholder="No email provided"
                        className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg 
                                 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100
                                 focus:ring-2 focus:ring-blue-500 focus:border-transparent
                                 placeholder-gray-400 dark:placeholder-gray-500"
                      />
                    </div>
                    
                    {/* Read-only Inquiry Type */}
                    <div>
                      <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                        Inquiry Type
                      </label>
                      <div className="px-3 py-2 text-sm bg-gray-50 dark:bg-gray-600 rounded-lg text-gray-700 dark:text-gray-300">
                        {selectedContact.inquiry_type?.replace(/_/g, ' ').split(' ').map(word => 
                          word.charAt(0).toUpperCase() + word.slice(1)
                        ).join(' ') || 'General Inquiry'}
                      </div>
                    </div>

                    {/* Save/Cancel Buttons */}
                    {isEdited && (
                      <div className="flex space-x-2 pt-2">
                        <button
                          onClick={saveContactChanges}
                          disabled={isSaving}
                          className="flex-1 px-3 py-2 text-sm bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 
                                   text-white rounded-lg transition-colors flex items-center justify-center"
                        >
                          {isSaving ? (
                            <>
                              <RefreshCw className="w-3 h-3 mr-1 animate-spin" />
                              Saving...
                            </>
                          ) : (
                            'Save Changes'
                          )}
                        </button>
                        <button
                          onClick={cancelContactChanges}
                          disabled={isSaving}
                          className="flex-1 px-3 py-2 text-sm bg-gray-500 hover:bg-gray-600 disabled:bg-gray-400 
                                   text-white rounded-lg transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Call Summary */}
                {loadingConversation ? (
                  <div className="flex items-center justify-center py-8">
                    <RefreshCw className="w-6 h-6 animate-spin text-purple-600" />
                    <span className="ml-2 text-gray-600 dark:text-gray-400">Loading call summary...</span>
                  </div>
                ) : conversationData && conversationData.calls.length > 0 && conversationData.calls[0]?.summary ? (
                  <div className="bg-gradient-to-br from-blue-50 to-indigo-50/30 dark:from-blue-900/20 dark:to-indigo-900/20 rounded-xl border border-blue-200 dark:border-blue-800 p-5">
                    <h4 className="font-semibold text-blue-900 dark:text-blue-100 flex items-center mb-3">
                      <MessageCircle className="w-4 h-4 mr-2" />
                      Call Summary
                    </h4>
                    <p className="text-sm text-blue-800 dark:text-blue-200 leading-relaxed">
                      {conversationData.calls[0].summary}
                    </p>
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <MessageCircle className="w-12 h-12 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
                    <p className="text-gray-500 dark:text-gray-400">No call summary available</p>
                  </div>
                )}
                
                {/* Call Statistics */}
                <div className="bg-gradient-to-br from-white to-purple-50/30 dark:from-gray-800 dark:to-purple-900/20 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-5">
                  <h4 className="font-semibold text-gray-900 dark:text-gray-100 flex items-center mb-4">
                    <Phone className="w-4 h-4 mr-2 text-purple-600" />
                    Call Statistics
                  </h4>
                  
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600 dark:text-gray-400">Total Calls</span>
                      <span className="font-semibold text-gray-900 dark:text-gray-100">
                        {selectedContact.total_calls}
                      </span>
                    </div>
                    
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600 dark:text-gray-400">Total Duration</span>
                      <span className="font-semibold text-gray-900 dark:text-gray-100">
                        {formatDuration(selectedContact.total_duration)}
                      </span>
                    </div>
                    
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600 dark:text-gray-400">First Contact</span>
                      <span className="font-semibold text-gray-900 dark:text-gray-100">
                        {formatDate(selectedContact.first_contact_date)}
                      </span>
                    </div>
                    
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600 dark:text-gray-400">Sentiment</span>
                      {getSentimentBadge(selectedContact.sentiment)}
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600 dark:text-gray-400">Status</span>
                      {getStatusBadge(selectedContact.status)}
                    </div>
                  </div>
                </div>
                
                {/* Agent Details */}
                <div className="bg-gradient-to-br from-white to-green-50/30 dark:from-gray-800 dark:to-green-900/20 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-5">
                  <h4 className="font-semibold text-gray-900 dark:text-gray-100 flex items-center mb-4">
                    <Bot className="w-4 h-4 mr-2 text-green-600" />
                    Agent Details
                  </h4>
                  
                  <div className="space-y-4">
                    <div>
                      <span className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Domain</span>
                      <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                        {selectedContact.domain || selectedAgent?.domain}
                      </span>
                    </div>
                    
                    <div>
                      <span className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Voice</span>
                      <span className="text-sm text-gray-700 dark:text-gray-300">
                        {selectedContact.voice_preference || selectedAgent?.voicePreference || 'Default'}
                      </span>
                    </div>
                    
                    <div>
                      <span className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Call ID</span>
                      <span className="text-xs font-mono text-gray-500 dark:text-gray-400">
                        #{selectedContact.call_id?.slice(-8) || 'Unknown'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
