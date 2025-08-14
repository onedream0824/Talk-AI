import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  RefreshCw, 
  Plus, 
  Edit, 
  Trash2, 
  Eye, 
  Clock, 
  Search,
  Filter,
  Globe,
  AlertCircle,
  CheckCircle,
  Loader,
  Save,
  X,
  ExternalLink,
  Upload,
  Type
} from 'lucide-react';
import { useAuth } from '../AuthProvider';
import { useDashboard } from '../../contexts/DashboardContext';

// Simplified interfaces for core functionality
interface ContentPage {
  id: string;
  title: string;
  slug: string;
  path: string;
  content: string;
  content_type: 'text' | 'markdown' | 'html';
  excerpt?: string;
  source_type: 'scraped' | 'manual' | 'uploaded' | 'generated';
  source_url?: string;
  status: 'active' | 'draft' | 'archived';
  is_primary: boolean;
  created_at: string;
  updated_at: string;
  latest_version?: number;
}

export default function ContentSection() {
  const { session } = useAuth();
  const { selectedAgent } = useDashboard();
  
  // State management
  const [pages, setPages] = useState<ContentPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // UI state
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingPage, setEditingPage] = useState<ContentPage | null>(null);
  const [selectedPage, setSelectedPage] = useState<ContentPage | null>(null);
  const [contentMethod, setContentMethod] = useState<'choose' | 'text' | 'upload'>('choose');
  const [uploadedFiles, setUploadedFiles] = useState<FileList | null>(null);
  const [isProcessingFiles, setIsProcessingFiles] = useState(false);
  
  // Simplified form state
  const [formData, setFormData] = useState({
    title: '',
    slug: '',
    path: '',
    content: '',
    content_type: 'text' as const,
    excerpt: '',
    status: 'active' as const
  });

  // Load content pages
  const loadContentPages = async () => {
    try {
      setLoading(true);
      setError(null);

      // Validate session
      if (!session?.access_token) {
        throw new Error('No authentication session available');
      }

      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.append('status', statusFilter);
      if (searchTerm) params.append('search', searchTerm);
      // Add agent filter - only show content for selected agent
      if (selectedAgent?.id) {
        params.append('agent_id', selectedAgent.id);
      }

      console.log('LoadContentPages: Making API call', {
        hasToken: !!session?.access_token,
        tokenLength: session?.access_token?.length,
        params: params.toString(),
        selectedAgentId: selectedAgent?.id
      });

      const response = await fetch(`/api/content/pages?${params}`, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        }
      });

      console.log('LoadContentPages: Response received', {
        status: response.status,
        statusText: response.statusText,
        ok: response.ok
      });

      if (!response.ok) {
        let errorMessage = 'Failed to load content pages';
        try {
          const errorData = await response.json();
          errorMessage = errorData.error || errorMessage;
        } catch (e) {
          errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();
      setPages(data.pages || []);
      console.log('LoadContentPages: Success', { pageCount: data.pages?.length || 0 });
    } catch (err) {
      console.error('Error loading content pages:', err);
      setError(err instanceof Error ? err.message : 'Failed to load content');
    } finally {
      setLoading(false);
    }
  };

  // Handle file upload content creation
  const handleFileUpload = async () => {
    if (!uploadedFiles || uploadedFiles.length === 0) {
      setError('Please select at least one file to upload');
      return;
    }

    setIsProcessingFiles(true);
    try {
      // Process uploaded files
      console.log('📁 Processing uploaded files...');
      let combinedContent = '';
      let combinedTitle = '';
      
      for (let i = 0; i < uploadedFiles.length; i++) {
        const file = uploadedFiles[i];
        console.log(`📄 Processing file: ${file.name}`);
        
        if (file.type === 'text/plain' || file.name.endsWith('.txt') || file.name.endsWith('.md')) {
          const text = await file.text();
          
          // If no title set yet, use first file name
          if (!combinedTitle) {
            combinedTitle = file.name.replace(/\.[^/.]+$/, ''); // Remove file extension
          }
          
          combinedContent += `\n\n--- ${file.name} ---\n${text}`;
        } else {
          console.warn(`⚠️ Skipping unsupported file type: ${file.name}`);
        }
      }

      if (!combinedContent.trim()) {
        throw new Error('No valid text content found in uploaded files');
      }

      // Auto-populate form with processed content
      const slug = generateSlug(combinedTitle);
      setFormData(prev => ({
        ...prev,
        title: combinedTitle,
        slug: slug,
        path: `/${slug}`,
        content: combinedContent.trim(),
        content_type: 'text',
        source_type: 'uploaded' as any
      }));

      console.log('✅ Files processed successfully, total content length:', combinedContent.length);
      setContentMethod('text'); // Switch to text view to show the processed content
    } catch (err) {
      console.error('Error processing files:', err);
      setError(err instanceof Error ? err.message : 'Failed to process files');
    } finally {
      setIsProcessingFiles(false);
    }
  };

  // Create or update content page
  const saveContentPage = async () => {
    try {
      setError(null);

      // Validate session before making API call
      if (!session?.access_token) {
        throw new Error('No authentication session found. Please refresh the page and try again.');
      }

      // Validate selected agent for new content
      if (!selectedAgent?.id && !editingPage) {
        throw new Error('Please select an agent before creating content.');
      }

      const isEditing = !!editingPage;
      const url = '/api/content/page';
      const method = isEditing ? 'PUT' : 'POST';
      
      // Ensure slug is included
      const dataWithSlug = {
        ...formData,
        slug: formData.slug || generateSlug(formData.title)
      };
      
      // Add voice_agent_id for new content
      const payload = isEditing 
        ? { id: editingPage.id, ...dataWithSlug }
        : { ...dataWithSlug, voice_agent_id: selectedAgent.id };

      console.log('SaveContentPage: Making API call', {
        method,
        url,
        hasToken: !!session?.access_token,
        tokenLength: session?.access_token?.length,
        payload: { ...payload, content: payload.content?.length + ' chars' }
      });

      const response = await fetch(url, {
        method,
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      console.log('SaveContentPage: Response received', {
        status: response.status,
        statusText: response.statusText,
        ok: response.ok
      });

      if (!response.ok) {
        let errorMessage = `Failed to ${isEditing ? 'update' : 'create'} content page`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.error || errorMessage;
        } catch (e) {
          errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }

      // Refresh the pages list
      await loadContentPages();
      
      // Reset form and close modal
      setShowCreateModal(false);
      setEditingPage(null);
      resetForm();
    } catch (err) {
      console.error('Error saving content page:', err);
      setError(err instanceof Error ? err.message : 'Failed to save content');
    }
  };

  // Delete content page
  const deleteContentPage = async (pageId: string) => {
    if (!confirm('Are you sure you want to delete this content page? This action cannot be undone.')) {
      return;
    }

    try {
      const response = await fetch(`/api/content/page?id=${pageId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${session?.access_token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to delete content page');
      }

      await loadContentPages();
    } catch (err) {
      console.error('Error deleting content page:', err);
      setError(err instanceof Error ? err.message : 'Failed to delete content');
    }
  };

  // Reset form state
  const resetForm = () => {
    setFormData({
      title: '',
      slug: '',
      path: '',
      content: '',
      content_type: 'text',
      excerpt: '',
      status: 'active'
    });
    setContentMethod('choose');
    setUploadedFiles(null);
    setIsProcessingFiles(false);
  };

  // Handle edit
  const handleEdit = (page: ContentPage) => {
    setEditingPage(page);
    setFormData({
      title: page.title,
      slug: page.slug,
      path: page.path,
      content: page.content,
      content_type: page.content_type,
      excerpt: page.excerpt || '',
      status: page.status
    });
    setContentMethod('text'); // Always go to text editor for editing
    setShowCreateModal(true);
  };

  // Auto-generate slug from title
  const generateSlug = (title: string) => {
    return title
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .trim();
  };

  // Load data on component mount and when agent changes
  useEffect(() => {
    if (session?.access_token) {
      loadContentPages();
    }
  }, [session, searchTerm, statusFilter, selectedAgent]);

  // Filter pages based on search and status
  const filteredPages = pages.filter(page => {
    const matchesSearch = !searchTerm || 
      page.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      page.content.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesStatus = statusFilter === 'all' || page.status === statusFilter;
    
    return matchesSearch && matchesStatus;
  });

  // Show message if no agent is selected
  if (!selectedAgent) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-12 text-center">
        <FileText className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
          Select an Agent to Manage Content
        </h3>
        <p className="text-gray-600 dark:text-gray-400">
          Use the agent selector in the header above to choose which agent's training content you want to manage.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Agent Context Header */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Content Management</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              Manage training content and knowledge base for your AI agent
            </p>
          </div>
        </div>
        
        <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
          <p className="text-sm text-blue-800 dark:text-blue-200">
            <strong>Managing content for:</strong> {selectedAgent.domain}
            <br />
            <span className="text-blue-600 dark:text-blue-300">
              Voice: {selectedAgent.voicePreference} • 
              Status: <span className="capitalize">{selectedAgent.status}</span>
            </span>
          </p>
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
          <div className="flex items-center">
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 mr-2" />
            <p className="text-sm text-red-800 dark:text-red-200">{error}</p>
          </div>
        </div>
      )}

      {/* Search and Filters */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
              <input
                type="text"
                placeholder="Search content..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              />
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <Filter className="w-4 h-4 text-gray-400" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>
      </div>

      {/* Content Pages List */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700">
        <div className="p-6 border-b border-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <FileText className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Content Pages</h3>
              <span className="ml-2 px-2 py-1 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 text-xs rounded-full">
                {filteredPages.length}
              </span>
            </div>
            <div className="flex items-center space-x-3">
              <button
                onClick={loadContentPages}
                className="flex items-center px-3 py-2 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 rounded-lg transition-colors"
              >
                <RefreshCw className="w-4 h-4 mr-2" />
                Refresh
              </button>
              <button
                onClick={() => {
                  resetForm();
                  setEditingPage(null);
                  setShowCreateModal(true);
                }}
                disabled={!session?.access_token}
                className="flex items-center px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
              >
                <Plus className="w-4 h-4 mr-2" />
                Add Content
              </button>
            </div>
          </div>
        </div>
        
        <div className="divide-y divide-gray-200 dark:divide-gray-700">
          {loading ? (
            <div className="p-8 text-center">
              <Loader className="w-6 h-6 animate-spin text-purple-600 mx-auto mb-2" />
              <p className="text-gray-500 dark:text-gray-400">Loading content...</p>
            </div>
          ) : filteredPages.length === 0 ? (
            <div className="p-8 text-center">
              <FileText className="w-12 h-12 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
              <h4 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-2">No content pages</h4>
              <p className="text-gray-500 dark:text-gray-400 mb-4">
                {searchTerm ? 'No pages match your search criteria.' : 'Your scraped content will appear here, or you can add custom content.'}
              </p>
              <button
                onClick={() => {
                  resetForm();
                  setEditingPage(null);
                  setShowCreateModal(true);
                }}
                className="inline-flex items-center px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-colors"
              >
                <Plus className="w-4 h-4 mr-2" />
                Add Content Page
              </button>
            </div>
          ) : (
            filteredPages.map((page) => (
              <div key={page.id} className="p-4 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center space-x-3 mb-2">
                      <h4 className="font-medium text-gray-900 dark:text-gray-100 truncate">
                        {page.title}
                      </h4>
                      {page.is_primary && (
                        <span className="px-2 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300 text-xs rounded-full">
                          Homepage
                        </span>
                      )}
                      <span className={`px-2 py-1 text-xs rounded-full ${
                        page.status === 'active' 
                          ? 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300'
                          : page.status === 'draft'
                          ? 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-300'
                          : 'bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-300'
                      }`}>
                        {page.status}
                      </span>
                      <span className={`px-2 py-1 text-xs rounded-full ${
                        page.source_type === 'scraped'
                          ? 'bg-purple-100 dark:bg-purple-900/30 text-purple-800 dark:text-purple-300'
                          : 'bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-300'
                      }`}>
                        {page.source_type === 'scraped' ? 'Scraped' : 'Custom'}
                      </span>
                    </div>
                    
                    <div className="flex items-center space-x-4 text-sm text-gray-500 dark:text-gray-400 mb-2">
                      <span className="flex items-center">
                        <Globe className="w-4 h-4 mr-1" />
                        {page.path}
                      </span>
                      {page.source_url && (
                        <a 
                          href={page.source_url} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="flex items-center hover:text-purple-600 dark:hover:text-purple-400 transition-colors"
                        >
                          <ExternalLink className="w-4 h-4 mr-1" />
                          Source
                        </a>
                      )}
                      <span className="flex items-center">
                        <Clock className="w-4 h-4 mr-1" />
                        {new Date(page.updated_at).toLocaleDateString()}
                      </span>
                    </div>
                    
                    {page.excerpt && (
                      <p className="text-sm text-gray-600 dark:text-gray-300 line-clamp-2 mb-2">
                        {page.excerpt}
                      </p>
                    )}
                    
                    <div className="text-xs text-gray-500 dark:text-gray-400">
                      {page.content.length} characters
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-2 ml-4">
                    <button
                      onClick={() => setSelectedPage(page)}
                      className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                      title="View content"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleEdit(page)}
                      className="p-2 text-purple-600 dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-300 transition-colors"
                      title="Edit page"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => deleteContentPage(page.id)}
                      className="p-2 text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 transition-colors"
                      title="Delete page"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
          <div className="flex items-center">
            <FileText className="w-8 h-8 text-purple-600 dark:text-purple-400" />
            <div className="ml-3">
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Total Pages</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{pages.length}</p>
            </div>
          </div>
        </div>
        
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
          <div className="flex items-center">
            <CheckCircle className="w-8 h-8 text-green-600 dark:text-green-400" />
            <div className="ml-3">
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Active</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                {pages.filter(p => p.status === 'active').length}
              </p>
            </div>
          </div>
        </div>
        
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
          <div className="flex items-center">
            <Globe className="w-8 h-8 text-blue-600 dark:text-blue-400" />
            <div className="ml-3">
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Scraped</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                {pages.filter(p => p.source_type === 'scraped').length}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Create/Edit Content Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999] p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-4xl w-full max-h-[95vh] overflow-hidden">
            <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
                {editingPage ? 'Edit Content' : 'Add Content'}
              </h3>
              <button
                onClick={() => {
                  setShowCreateModal(false);
                  setEditingPage(null);
                  resetForm();
                }}
                className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Choice Screen for New Content */}
            {!editingPage && contentMethod === 'choose' && (
              <div className="p-6">
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
                  Choose how you'd like to add content:
                </p>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Plain Text Input Option */}
                  <button
                    onClick={() => setContentMethod('text')}
                    className="p-6 border-2 border-gray-200 dark:border-gray-700 rounded-lg hover:border-purple-300 dark:hover:border-purple-600 hover:bg-purple-50 dark:hover:bg-purple-900/20 transition-all duration-200 text-left group"
                  >
                    <div className="flex items-center mb-3">
                      <Type className="w-6 h-6 text-purple-600 dark:text-purple-400 mr-3" />
                      <h4 className="font-semibold text-gray-900 dark:text-gray-100">Plain Text Input</h4>
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      Manually enter your content using our built-in text editor with support for plain text, Markdown, or HTML
                    </p>
                  </button>

                  {/* File Upload Option */}
                  <button
                    onClick={() => setContentMethod('upload')}
                    className="p-6 border-2 border-gray-200 dark:border-gray-700 rounded-lg hover:border-purple-300 dark:hover:border-purple-600 hover:bg-purple-50 dark:hover:bg-purple-900/20 transition-all duration-200 text-left group"
                  >
                    <div className="flex items-center mb-3">
                      <Upload className="w-6 h-6 text-purple-600 dark:text-purple-400 mr-3" />
                      <h4 className="font-semibold text-gray-900 dark:text-gray-100">Upload Files</h4>
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      Upload text files (.txt, .md) containing your knowledge base or documentation content
                    </p>
                  </button>
                </div>
              </div>
            )}

            {/* File Upload Interface */}
            {contentMethod === 'upload' && (
              <div className="p-6">
                <div className="space-y-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
                      Upload Content Files
                    </label>
                    <div className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-8 text-center hover:border-purple-400 dark:hover:border-purple-500 transition-colors">
                      <Upload className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                      <p className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-2">
                        Upload your content files
                      </p>
                      <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                        Select text files (.txt, .md) containing your knowledge base content
                      </p>
                      <input
                        type="file"
                        multiple
                        accept=".txt,.md,text/plain,text/markdown"
                        onChange={(e) => setUploadedFiles(e.target.files)}
                        className="hidden"
                        id="content-files"
                      />
                      <label
                        htmlFor="content-files"
                        className="px-6 py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-lg cursor-pointer inline-block transition-colors"
                      >
                        Choose Files
                      </label>
                      {uploadedFiles && uploadedFiles.length > 0 && (
                        <div className="mt-4">
                          <p className="text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">
                            {uploadedFiles.length} file{uploadedFiles.length > 1 ? 's' : ''} selected:
                          </p>
                          <div className="space-y-1">
                            {Array.from(uploadedFiles).map((file, index) => (
                              <p key={index} className="text-xs text-gray-600 dark:text-gray-400">
                                📄 {file.name} ({(file.size / 1024).toFixed(1)} KB)
                              </p>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-4">
                    <button
                      onClick={() => setContentMethod('choose')}
                      className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                    >
                      Back
                    </button>
                    <button
                      onClick={handleFileUpload}
                      disabled={!uploadedFiles || uploadedFiles.length === 0 || isProcessingFiles}
                      className="px-6 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-medium rounded-lg transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                    >
                      {isProcessingFiles ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                          Processing...
                        </>
                      ) : (
                        'Process Files'
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Text Editor Interface */}
            {contentMethod === 'text' && (
              <>
                <div className="p-6 overflow-y-auto" style={{ maxHeight: 'calc(95vh - 180px)' }}>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Left Column - Basic Info */}
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                          Page Title *
                        </label>
                        <input
                          type="text"
                          value={formData.title}
                          onChange={(e) => {
                            const title = e.target.value;
                            setFormData(prev => ({
                              ...prev,
                              title,
                              slug: generateSlug(title)
                            }));
                          }}
                          className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                          placeholder="e.g., Homepage, About Us, FAQ"
                        />
                      </div>
                      
                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                          URL Path *
                        </label>
                        <input
                          type="text"
                          value={formData.path}
                          onChange={(e) => setFormData(prev => ({ ...prev, path: e.target.value }))}
                          className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                          placeholder="e.g., /, /about, /contact"
                        />
                      </div>
                      
                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                          Short Description
                        </label>
                        <textarea
                          rows={3}
                          value={formData.excerpt}
                          onChange={(e) => setFormData(prev => ({ ...prev, excerpt: e.target.value }))}
                          className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                          placeholder="Brief description of this content..."
                        />
                      </div>
                      
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                            Content Type
                          </label>
                          <select
                            value={formData.content_type}
                            onChange={(e) => setFormData(prev => ({ ...prev, content_type: e.target.value as any }))}
                            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                          >
                            <option value="text">Plain Text</option>
                            <option value="markdown">Markdown</option>
                            <option value="html">HTML</option>
                          </select>
                        </div>
                        
                        <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                            Status
                          </label>
                          <select
                            value={formData.status}
                            onChange={(e) => setFormData(prev => ({ ...prev, status: e.target.value as any }))}
                            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                          >
                            <option value="active">Active</option>
                            <option value="draft">Draft</option>
                            <option value="archived">Archived</option>
                          </select>
                        </div>
                      </div>
                    </div>
                    
                    {/* Right Column - Content */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Content *
                      </label>
                      <textarea
                        rows={15}
                        value={formData.content}
                        onChange={(e) => setFormData(prev => ({ ...prev, content: e.target.value }))}
                        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 font-mono text-sm"
                        placeholder="Enter your content here..."
                      />
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                        {formData.content.length} characters
                      </p>
                    </div>
                  </div>
                </div>
                
                <div className="flex items-center justify-between p-6 border-t border-gray-200 dark:border-gray-700">
                  <button
                    onClick={() => {
                      if (editingPage) {
                        setShowCreateModal(false);
                        setEditingPage(null);
                        resetForm();
                      } else {
                        setContentMethod('choose');
                      }
                    }}
                    className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                  >
                    {editingPage ? 'Cancel' : 'Back'}
                  </button>
                  <button
                    onClick={saveContentPage}
                    disabled={!formData.title || !formData.path || !formData.content || !session?.access_token}
                    className="flex items-center px-6 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-medium rounded-lg transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Save className="w-4 h-4 mr-2" />
                    {editingPage ? 'Update' : 'Save'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* View Content Modal */}
      {selectedPage && (
        <div className="fixed inset-0 bg-white bg-opacity-70 flex items-center justify-center z-[9999] p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-4xl w-full max-h-[95vh] overflow-hidden">
            <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
                {selectedPage.title}
              </h3>
              <button
                onClick={() => setSelectedPage(null)}
                className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto" style={{ maxHeight: 'calc(95vh - 180px)' }}>
              <div className="space-y-4">
                <div className="flex items-center space-x-4 text-sm text-gray-500 dark:text-gray-400">
                  <span>Path: {selectedPage.path}</span>
                  <span>•</span>
                  <span>Status: {selectedPage.status}</span>
                  <span>•</span>
                  <span>Type: {selectedPage.content_type}</span>
                  <span>•</span>
                  <span>Updated: {new Date(selectedPage.updated_at).toLocaleDateString()}</span>
                </div>
                
                {selectedPage.excerpt && (
                  <div className="p-4 bg-gray-50 dark:bg-gray-700 rounded-lg">
                    <p className="text-sm text-gray-600 dark:text-gray-300">{selectedPage.excerpt}</p>
                  </div>
                )}
                
                <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
                  <h4 className="font-medium text-gray-900 dark:text-gray-100 mb-3">Content</h4>
                  <div className="prose dark:prose-invert max-w-none">
                    {selectedPage.content_type === 'html' ? (
                      <div dangerouslySetInnerHTML={{ __html: selectedPage.content }} />
                    ) : (
                      <pre className="whitespace-pre-wrap text-sm text-gray-700 dark:text-gray-300">
                        {selectedPage.content}
                      </pre>
                    )}
                  </div>
                </div>
              </div>
            </div>
            
            <div className="flex items-center justify-end space-x-3 p-6 border-t border-gray-200 dark:border-gray-700">
              <button
                onClick={() => {
                  setSelectedPage(null);
                  handleEdit(selectedPage);
                }}
                className="flex items-center px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-colors"
              >
                <Edit className="w-4 h-4 mr-2" />
                Edit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
} 