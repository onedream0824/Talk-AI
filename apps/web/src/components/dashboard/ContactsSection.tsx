import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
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
  Clock,
  Bot,
  ExternalLink,
  Eye,
  X,
  MessageCircle
} from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardContext';
import { useAuth } from '../AuthProvider';
import type { Contact, ContactSummary } from '../../types/dashboard';

export default function ContactsSection() {
  const { selectedAgent } = useDashboard();
  const { session } = useAuth();
  const navigate = useNavigate();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [summary, setSummary] = useState<ContactSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'new' | 'in-progress' | 'resolved'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'name' | 'calls'>('recent');
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
  const [conversationData, setConversationData] = useState<any>(null);
  const [loadingConversation, setLoadingConversation] = useState(false);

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

  // Navigate to conversations page with filter
  const navigateToConversations = () => {
    navigate('/dashboard/conversations');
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

  // Filter contacts
  const filteredContacts = contacts.filter(contact => {
    if (filter === 'all') return true;
    return contact.status === filter;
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

      {/* Summary Cards */}
      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
            <div className="flex items-center">
              <div className="p-2 bg-purple-100 dark:bg-purple-900/30 rounded-lg">
                <ContactIcon className="w-6 h-6 text-purple-600" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Total Contacts</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{summary.totalContacts}</p>
              </div>
            </div>
          </div>
          
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
            <div className="flex items-center">
              <div className="p-2 bg-blue-100 dark:bg-blue-900/30 rounded-lg">
                <User className="w-6 h-6 text-blue-600" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600 dark:text-gray-400">New Contacts</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{summary.newContacts}</p>
              </div>
            </div>
          </div>
          
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
            <div className="flex items-center">
              <div className="p-2 bg-yellow-100 dark:bg-yellow-900/30 rounded-lg">
                <Clock className="w-6 h-6 text-yellow-600" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600 dark:text-gray-400">In Progress</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{summary.inProgressQueries}</p>
              </div>
            </div>
          </div>
          
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
            <div className="flex items-center">
              <div className="p-2 bg-green-100 dark:bg-green-900/30 rounded-lg">
                <TrendingUp className="w-6 h-6 text-green-600" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Resolved</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{summary.resolvedQueries}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2">
              <Filter className="w-4 h-4 text-gray-500" />
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Filter:</span>
            </div>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as any)}
              className="border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-1 text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="all">All Contacts</option>
              <option value="new">New</option>
              <option value="in-progress">In Progress</option>
              <option value="resolved">Resolved</option>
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
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700">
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
            <div className="bg-gray-50 dark:bg-gray-700 px-6 py-3 border-b border-gray-200 dark:border-gray-600">
              <div className="grid grid-cols-12 gap-4 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">
                <div className="col-span-3">Name</div>
                <div className="col-span-3">Email</div>
                <div className="col-span-2">Inquiry Type</div>
                <div className="col-span-1">Status</div>
                <div className="col-span-1">Calls</div>
                <div className="col-span-1">Call ID</div>
                <div className="col-span-1">Actions</div>
              </div>
            </div>
            
            {/* Table Body */}
            <div className="divide-y divide-gray-200 dark:divide-gray-700">
              {sortedContacts.map((contact) => (
                <div 
                  key={contact.id} 
                  className="px-6 py-4 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors cursor-pointer"
                  onClick={() => {
                    setSelectedContact(contact);
                    fetchConversationDetails(contact);
                  }}
                >
                  <div className="grid grid-cols-12 gap-4 items-center">
                    {/* Name */}
                    <div className="col-span-3">
                      <div className="flex items-center space-x-2">
                        <User className="w-4 h-4 text-gray-400 flex-shrink-0" />
                        <span className="font-medium text-gray-900 dark:text-gray-100 truncate">
                          {contact.customer_name || 'Anonymous'}
                        </span>
                      </div>
                    </div>
                    
                    {/* Email */}
                    <div className="col-span-3">
                      <div className="flex items-center space-x-2">
                        <Mail className="w-4 h-4 text-gray-400 flex-shrink-0" />
                        <span className="text-sm text-gray-600 dark:text-gray-400 truncate">
                          {contact.customer_email || 'No email'}
                        </span>
                      </div>
                    </div>
                    
                    {/* Inquiry Type */}
                    <div className="col-span-2">
                      <div className="flex items-center space-x-2">
                        <FileText className="w-4 h-4 text-gray-400 flex-shrink-0" />
                        <span className="text-sm text-gray-600 dark:text-gray-400 truncate">
                          {contact.inquiry_type || 'General'}
                        </span>
                      </div>
                    </div>
                    
                    {/* Status */}
                    <div className="col-span-1">
                      {getStatusBadge(contact.status)}
                    </div>
                    
                    {/* Call Count */}
                    <div className="col-span-1">
                      <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                        {contact.total_calls}
                      </span>
                    </div>
                    
                    {/* Call ID */}
                    <div className="col-span-1">
                      <span className="text-xs font-mono text-gray-500 dark:text-gray-400">
                        #{contact.call_id?.slice(-6) || 'N/A'}
                      </span>
                    </div>
                    
                    {/* Actions */}
                    <div className="col-span-1">
                      <div className="flex items-center space-x-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedContact(contact);
                            fetchConversationDetails(contact);
                          }}
                          className="p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded transition-colors"
                          title="View transcript"
                        >
                          <Eye className="w-4 h-4 text-gray-500 hover:text-purple-600" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            navigateToConversations();
                          }}
                          className="p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded transition-colors"
                          title="View in conversations"
                        >
                          <ExternalLink className="w-4 h-4 text-gray-500 hover:text-purple-600" />
                        </button>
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
              <div className="flex items-center space-x-2">
                <button
                  onClick={navigateToConversations}
                  className="flex items-center px-3 py-2 text-sm bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-colors"
                >
                  <MessageCircle className="w-4 h-4 mr-2" />
                  View in Conversations
                </button>
                <button
                  onClick={() => {
                    setSelectedContact(null);
                    setConversationData(null);
                  }}
                  className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5 text-gray-500" />
                </button>
              </div>
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto max-h-[calc(80vh-120px)]">
              {/* Contact Details */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
                  <h4 className="font-medium text-gray-700 dark:text-gray-300 mb-2">Contact Information</h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex items-center">
                      <User className="w-4 h-4 mr-2 text-gray-500" />
                      <span>{selectedContact.customer_name || 'No name provided'}</span>
                    </div>
                    <div className="flex items-center">
                      <Mail className="w-4 h-4 mr-2 text-gray-500" />
                      <span>{selectedContact.customer_email || 'No email provided'}</span>
                    </div>
                    <div className="flex items-center">
                      <FileText className="w-4 h-4 mr-2 text-gray-500" />
                      <span>{selectedContact.inquiry_type || 'General inquiry'}</span>
                    </div>
                  </div>
                </div>
                
                <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
                  <h4 className="font-medium text-gray-700 dark:text-gray-300 mb-2">Call Statistics</h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex items-center">
                      <Phone className="w-4 h-4 mr-2 text-gray-500" />
                      <span>{selectedContact.total_calls} total calls</span>
                    </div>
                    <div className="flex items-center">
                      <Clock className="w-4 h-4 mr-2 text-gray-500" />
                      <span>{formatDuration(selectedContact.total_duration)} total time</span>
                    </div>
                    <div className="flex items-center">
                      <Calendar className="w-4 h-4 mr-2 text-gray-500" />
                      <span>{formatDate(selectedContact.first_contact_date)}</span>
                    </div>
                  </div>
                </div>
                
                <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
                  <h4 className="font-medium text-gray-700 dark:text-gray-300 mb-2">Agent Details</h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex items-center">
                      <Bot className="w-4 h-4 mr-2 text-gray-500" />
                      <span>{selectedContact.domain}</span>
                    </div>
                    <div>
                      <span className="text-gray-600 dark:text-gray-400">Voice: {selectedContact.voice_preference}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Conversation Data */}
              {loadingConversation ? (
                <div className="flex items-center justify-center py-8">
                  <RefreshCw className="w-6 h-6 animate-spin text-purple-600" />
                  <span className="ml-2 text-gray-600 dark:text-gray-400">Loading conversation details...</span>
                </div>
              ) : conversationData && conversationData.calls.length > 0 ? (
                <div className="space-y-4">
                  <h4 className="font-medium text-gray-900 dark:text-gray-100 flex items-center">
                    <MessageCircle className="w-4 h-4 mr-2" />
                    Conversation History ({conversationData.calls.length} calls)
                  </h4>
                  {conversationData.calls.map((call: any, index: number) => (
                    <div key={call.id} className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center space-x-2">
                          <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                            Call #{call.id?.slice(-8) || 'Unknown'}
                          </span>
                          <span className="text-xs text-gray-500 dark:text-gray-400">
                            {formatDate(call.startedAt)}
                          </span>
                        </div>
                        <div className="flex items-center space-x-2">
                          <span className="text-xs text-gray-500 dark:text-gray-400">
                            {formatDuration(call.duration)}
                          </span>
                          {getSentimentBadge(call.sentiment)}
                        </div>
                      </div>
                      
                      {call.transcript ? (
                        <div className="bg-white dark:bg-gray-800 rounded-lg p-3 max-h-40 overflow-y-auto">
                          <div className="space-y-2">
                            {call.transcript.split('\n').map((line: string, lineIndex: number) => {
                              const isUser = line.startsWith('User:');
                              const isAI = line.startsWith('AI:');
                              
                              if (!isUser && !isAI) return null;
                              
                              return (
                                <div key={lineIndex} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                                  <div className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${
                                    isUser 
                                      ? 'bg-purple-600 text-white' 
                                      : 'bg-gray-100 dark:bg-gray-600 text-gray-900 dark:text-gray-100'
                                  }`}>
                                    <div className="text-xs font-medium mb-1 opacity-70">
                                      {isUser ? 'User' : 'Assistant'}
                                    </div>
                                    {line.replace(/^(User:|AI:)\s*/, '')}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm text-gray-500 dark:text-gray-400 italic">No transcript available</p>
                      )}
                      
                      {call.summary && (
                        <div className="mt-3 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                          <h5 className="text-xs font-medium text-blue-900 dark:text-blue-100 mb-1">Summary</h5>
                          <p className="text-sm text-blue-800 dark:text-blue-200">{call.summary}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <MessageCircle className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-gray-500 dark:text-gray-400">No conversation details available</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
