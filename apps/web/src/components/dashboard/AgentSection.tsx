import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Globe, 
  Palette,
  Plus,
  Settings,
  ExternalLink,
  AlertCircle,
  Bot,
  X,
  FileText,
  Upload
} from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardContext';
import { useAgentSettings } from '../../hooks/useDashboardHooks';
import { useAuth } from '../AuthProvider';


export default function AgentSection() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    agents,
    selectedAgent,
    agentLimitInfo,
    currentOrganization,
    isLoading,
    loadingError
  } = useDashboard();

  const [showCreateModal, setShowCreateModal] = useState(false);
  
  // Get agent settings hooks for the selected agent
  const {
    language,
    setLanguage,
    isSaving,
    updateSetting,
    handleSave,
    currentUserRole,
    canEditSettings,
    canViewSettings
  } = useAgentSettings();



  // Loading state
  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600 mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-400">Loading agents...</p>
        </div>
      </div>
    );
  }

  // Error state
  if (loadingError) {
    return (
      <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-6">
        <div className="flex items-center">
          <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 mr-2" />
          <h3 className="text-red-800 dark:text-red-200 font-medium">Error loading agents</h3>
        </div>
        <p className="text-red-700 dark:text-red-300 mt-2">{loadingError}</p>
      </div>
    );
  }

  // No agents state
  if (!agents || agents.length === 0) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-12 text-center">
        <Bot className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">No Voice Agents</h3>
        <p className="text-gray-600 dark:text-gray-400 mb-6">
          Create your first AI voice agent to get started with Talk AI.
        </p>
        <button
          onClick={() => setShowCreateModal(true)}
          className="px-6 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-medium rounded-lg transition-all duration-200 flex items-center mx-auto"
        >
          <Plus className="w-5 h-5 mr-2" />
          Create Your First Agent
        </button>
      </div>
    );
  }

  // No selected agent state
  if (!selectedAgent) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-12 text-center">
        <Bot className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
          Select an Agent to Configure
        </h3>
        <p className="text-gray-600 dark:text-gray-400 mb-6">
          Use the agent selector in the header above to choose which agent you want to configure.
        </p>
        {agentLimitInfo?.canCreateMore && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="px-6 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-medium rounded-lg transition-all duration-200 flex items-center mx-auto"
          >
            <Plus className="w-5 h-5 mr-2" />
            Create New Agent
          </button>
        )}
      </div>
    );
  }

    return (
    <div className="space-y-6">
      
      {/* Header with Agent Info */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center">
            <Bot className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
            <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
              Voice Agent Configuration
            </h2>
          </div>
          <div className="flex items-center space-x-4">
            {agentLimitInfo?.canCreateMore && (
              <button
                onClick={() => setShowCreateModal(true)}
                className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors flex items-center"
              >
                <Plus className="w-4 h-4 mr-2" />
                Create New Agent
              </button>
            )}
          </div>
        </div>
        
        <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
          <p className="text-sm text-blue-800 dark:text-blue-200">
            <strong>Configuring:</strong> {selectedAgent.domain}
            <br />
            <span className="text-blue-600 dark:text-blue-300">
              Voice: {selectedAgent.voicePreference} • 
              Status: <span className="capitalize">{selectedAgent.status}</span> • 
              Plan: <span className="capitalize">{selectedAgent.plan}</span>
            </span>
          </p>
        </div>
      </div>

      {/* Agent Configuration */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-6">
          <Settings className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Agent Settings</h3>
        </div>
        
        {!canViewSettings && (
          <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4 mb-6">
            <div className="flex items-center">
              <AlertCircle className="w-5 h-5 text-yellow-600 dark:text-yellow-400 mr-2" />
              <p className="text-yellow-800 dark:text-yellow-200">
                You don't have permission to view these settings. Contact your organization admin.
              </p>
            </div>
          </div>
        )}

        {canViewSettings && (
          <div className="space-y-6">
            {/* Domain */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Domain
              </label>
              <div className="flex items-center space-x-2">
                <input
                  type="text"
                  value={selectedAgent.domain}
                  disabled
                  className="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                />
                <button
                  onClick={() => window.open(`https://${selectedAgent.domain}`, '_blank')}
                  className="px-3 py-2 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Voice Preference */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Voice Preference
            </label>
            <select 
                value={selectedAgent.voicePreference}
              disabled={!canEditSettings}
                onChange={(e) => {
                  console.log('Voice preference changing to:', e.target.value);
                  updateSetting('voicePreference', e.target.value);
                }}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 disabled:bg-gray-50 disabled:dark:bg-gray-800"
              >
                <option value="emma">Emma (Professional Female)</option>
                <option value="james">James (Professional Male)</option>
                <option value="sarah">Sarah (Friendly Female)</option>
            </select>
            </div>

            {/* First Message */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                First Message
              </label>
              <textarea
                value={selectedAgent.firstMessage}
                disabled={!canEditSettings}
                onChange={(e) => updateSetting('firstMessage', e.target.value)}
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 disabled:bg-gray-50 disabled:dark:bg-gray-800"
                placeholder="Hello! How can I help you today?"
              />
          </div>
          
            {/* Voice Tone */}
            {selectedAgent.voiceTone && (
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Voice Tone
            </label>
            <select 
                  value={selectedAgent.voiceTone}
                  disabled={!canEditSettings}
              onChange={(e) => updateSetting('voiceTone', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 disabled:bg-gray-50 disabled:dark:bg-gray-800"
            >
              <option value="professional">Professional</option>
              <option value="friendly">Friendly</option>
              <option value="casual">Casual</option>
            </select>
              </div>
            )}


          
            {/* Language */}
            {language && (
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Language
            </label>
            <select 
              value={language}
                  disabled={!canEditSettings}
              onChange={(e) => setLanguage(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 disabled:bg-gray-50 disabled:dark:bg-gray-800"
                >
                  <option value="en">English</option>
                  <option value="es" disabled>Spanish (Coming Soon)</option>
                  <option value="fr" disabled>French (Coming Soon)</option>
                  <option value="de" disabled>German (Coming Soon)</option>
                  <option value="it" disabled>Italian (Coming Soon)</option>
            </select>
          </div>
            )}

            {/* Save Button */}
            {canEditSettings && (
              <div className="flex justify-end pt-4 border-t border-gray-200 dark:border-gray-700">
          <button
            onClick={handleSave}
            disabled={isSaving}
                  className="px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center"
          >
            {isSaving ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                Saving...
              </>
            ) : (
                    <>
                      <Settings className="w-4 h-4 mr-2" />
                      Save Changes
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </div>



      {/* Quick Actions */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center mb-4">
          <Settings className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-2" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Quick Actions</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            onClick={() => navigate('/dashboard/widget')}
            className="flex items-center p-4 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
          >
            <Palette className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-3" />
            <div className="text-left">
              <div className="font-medium text-gray-900 dark:text-gray-100">Customize Widget</div>
              <div className="text-sm text-gray-600 dark:text-gray-400">Configure appearance and behavior</div>
            </div>
          </button>

          <button
            onClick={() => navigate('/dashboard/content')}
            className="flex items-center p-4 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
          >
            <Globe className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-3" />
            <div className="text-left">
              <div className="font-medium text-gray-900 dark:text-gray-100">Manage Content</div>
              <div className="text-sm text-gray-600 dark:text-gray-400">Update training content and knowledge</div>
            </div>
          </button>
        </div>
      </div>

      {/* Create Agent Modal */}
      {showCreateModal && (
        <CreateAgentModal onClose={() => setShowCreateModal(false)} />
      )}
    </div>
  );
}

// Create Agent Modal Component
function CreateAgentModal({ onClose }: { onClose: () => void }) {
  const { user, session } = useAuth();
  const { currentOrganization, loadAgentSettings } = useDashboard();
  const [creationMethod, setCreationMethod] = useState<'choose' | 'scrape' | 'upload'>('choose');
  const [isCreating, setIsCreating] = useState(false);
  const [isScrapingContent, setIsScrapingContent] = useState(false);
  const [isUploadingFiles, setIsUploadingFiles] = useState(false);
  const [formData, setFormData] = useState({
    domain: '',
    voicePreference: 'Emma',
    firstMessage: 'Hello! How can I help you today?',
    businessName: ''
  });
  const [uploadedFiles, setUploadedFiles] = useState<FileList | null>(null);

  const handleScrapeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    setIsScrapingContent(true);

    try {
      // First, scrape the website content
      console.log('🔍 Scraping content for domain:', formData.domain);
      const scrapeResponse = await fetch(`/api/scrape?domain=${encodeURIComponent(formData.domain.trim())}`);

      if (!scrapeResponse.ok) {
        const errorData = await scrapeResponse.json();
        throw new Error(errorData.error || 'Failed to scrape website content');
      }

      const scrapeData = await scrapeResponse.json();
      const scrapedContent = scrapeData.cleanedHtml || '';
      
      console.log('✅ Content scraped successfully, length:', scrapedContent.length);
      setIsScrapingContent(false);

      await createAgent(scrapedContent, 'scraping');
    } catch (error) {
      console.error('Error scraping content:', error);
      alert('Error scraping website: ' + (error instanceof Error ? error.message : 'Unknown error'));
      setIsCreating(false);
      setIsScrapingContent(false);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!uploadedFiles || uploadedFiles.length === 0) {
      alert('Please select at least one file to upload');
      return;
    }

    setIsCreating(true);
    setIsUploadingFiles(true);

    try {
      // Process uploaded files
      console.log('📁 Processing uploaded files...');
      let combinedContent = '';
      
      for (let i = 0; i < uploadedFiles.length; i++) {
        const file = uploadedFiles[i];
        console.log(`📄 Processing file: ${file.name}`);
        
        if (file.type === 'text/plain' || file.name.endsWith('.txt') || file.name.endsWith('.md')) {
          const text = await file.text();
          combinedContent += `\n\n--- ${file.name} ---\n${text}`;
        } else {
          console.warn(`⚠️ Skipping unsupported file type: ${file.name}`);
        }
      }

      if (!combinedContent.trim()) {
        throw new Error('No valid text content found in uploaded files');
      }

      console.log('✅ Files processed successfully, total content length:', combinedContent.length);
      setIsUploadingFiles(false);

      await createAgent(combinedContent, 'upload');
    } catch (error) {
      console.error('Error processing files:', error);
      alert('Error processing files: ' + (error instanceof Error ? error.message : 'Unknown error'));
      setIsCreating(false);
      setIsUploadingFiles(false);
    }
  };

  const createAgent = async (content: string, contentSource: 'scraping' | 'upload') => {
    try {

      // Use the session from AuthProvider (already available)
      console.log('🔑 Using existing user session...');
      
      if (!session?.access_token) {
        console.error('❌ No valid session token available');
        throw new Error('No valid session token for agent creation');
      }

      console.log('✅ Session available, token length:', session.access_token.length);
      console.log(`📡 Creating agent with ${contentSource} content...`);
      
      const requestPayload = {
        domain: contentSource === 'scraping' ? formData.domain.trim() : `${formData.businessName.toLowerCase().replace(/[^a-z0-9]/g, '')}.ai`,
        voicePreference: formData.voicePreference,
        firstMessage: formData.firstMessage.trim(),
        scrapedContent: content,
        plan: currentOrganization?.subscription_tier || 'starter',
        userEmail: user?.email || '',
        userName: formData.businessName.trim(),
        contentSource: contentSource,
        creationContext: 'dashboard'
      };

      console.log('📡 Making API request with payload:', {
        ...requestPayload,
        scrapedContent: `${content.length} characters`
      });

      const response = await fetch('/api/create-voice-agent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify(requestPayload),
      });

      console.log('📡 API response received, status:', response.status);

      if (response.ok) {
        console.log('✅ Agent created successfully');
        console.log('🔄 Reloading agent settings...');
        // Reload agents after successful creation and select the new agent
        await loadAgentSettings(true);
        console.log('✅ Agent settings reloaded, closing modal...');
        onClose();
      } else {
        const errorData = await response.json();
        console.error('❌ Failed to create agent:', errorData.error || 'Unknown error');
        alert('Failed to create agent: ' + (errorData.error || 'Unknown error'));
      }
    } catch (error) {
      console.error('Error creating agent:', error);
      alert('Error creating agent: ' + (error instanceof Error ? error.message : 'Unknown error'));
    } finally {
      setIsCreating(false);
      setIsScrapingContent(false);
      setIsUploadingFiles(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999]">
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Create New Agent</h3>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {creationMethod === 'choose' && (
            <div className="space-y-4">
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
                Choose how you'd like to create your voice agent:
              </p>
              
              <div className="grid grid-cols-1 gap-4">
                {/* Website Scraping Option */}
                <button
                  onClick={() => setCreationMethod('scrape')}
                  className="p-4 border-2 border-gray-200 dark:border-gray-700 rounded-lg hover:border-purple-300 dark:hover:border-purple-600 hover:bg-purple-50 dark:hover:bg-purple-900/20 transition-all duration-200 text-left group"
                >
                  <div className="flex items-center mb-2">
                    <Globe className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-3" />
                    <h4 className="font-semibold text-gray-900 dark:text-gray-100">Scrape Website</h4>
                  </div>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    Automatically extract information from your website to train the agent
                  </p>
                </button>

                {/* Knowledge Upload Option */}
                <button
                  onClick={() => setCreationMethod('upload')}
                  className="p-4 border-2 border-gray-200 dark:border-gray-700 rounded-lg hover:border-purple-300 dark:hover:border-purple-600 hover:bg-purple-50 dark:hover:bg-purple-900/20 transition-all duration-200 text-left group"
                >
                  <div className="flex items-center mb-2">
                    <FileText className="w-5 h-5 text-purple-600 dark:text-purple-400 mr-3" />
                    <h4 className="font-semibold text-gray-900 dark:text-gray-100">Upload Knowledge</h4>
                  </div>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    Upload text files, documents, or knowledge base content to train the agent
                  </p>
                </button>
              </div>
            </div>
          )}

          {creationMethod === 'scrape' && (
            <form onSubmit={handleScrapeSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Business Name
              </label>
              <input
                type="text"
                required
                value={formData.businessName}
                onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                placeholder="Your Business Name"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Website Domain
              </label>
              <input
                type="text"
                required
                value={formData.domain}
                onChange={(e) => setFormData({ ...formData, domain: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                placeholder="example.com"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Voice Preference
              </label>
              <select
                value={formData.voicePreference}
                onChange={(e) => setFormData({ ...formData, voicePreference: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              >
                <option value="emma">Emma (Professional Female)</option>
                <option value="james">James (Professional Male)</option>
                <option value="sarah">Sarah (Friendly Female)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                First Message
              </label>
              <textarea
                value={formData.firstMessage}
                onChange={(e) => setFormData({ ...formData, firstMessage: e.target.value })}
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                placeholder="Hello! How can I help you today?"
              />
            </div>

              <div className="flex space-x-3 pt-4">
                <button
                  type="button"
                  onClick={() => setCreationMethod('choose')}
                  className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="flex-1 px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-medium rounded-lg transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                >
                  {isCreating ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      {isScrapingContent ? 'Scraping website...' : 'Creating agent...'}
                    </>
                  ) : (
                    'Create Agent'
                  )}
                </button>
              </div>
            </form>
          )}

          {creationMethod === 'upload' && (
            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Business Name
                </label>
                <input
                  type="text"
                  required
                  value={formData.businessName}
                  onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                  placeholder="Your Business Name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Knowledge Files
                </label>
                <div className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-6 text-center hover:border-purple-400 dark:hover:border-purple-500 transition-colors">
                  <Upload className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                  <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">
                    Upload text files (.txt, .md) containing your knowledge base
                  </p>
                  <input
                    type="file"
                    multiple
                    accept=".txt,.md,text/plain,text/markdown"
                    onChange={(e) => setUploadedFiles(e.target.files)}
                    className="hidden"
                    id="knowledge-files"
                  />
                  <label
                    htmlFor="knowledge-files"
                    className="px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors cursor-pointer inline-block"
                  >
                    Choose Files
                  </label>
                  {uploadedFiles && uploadedFiles.length > 0 && (
                    <div className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                      {uploadedFiles.length} file{uploadedFiles.length > 1 ? 's' : ''} selected
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Voice Preference
                </label>
                <select
                  value={formData.voicePreference}
                  onChange={(e) => setFormData({ ...formData, voicePreference: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                >
                  <option value="emma">Emma (Professional Female)</option>
                  <option value="james">James (Professional Male)</option>
                  <option value="sarah">Sarah (Friendly Female)</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  First Message
                </label>
                <textarea
                  value={formData.firstMessage}
                  onChange={(e) => setFormData({ ...formData, firstMessage: e.target.value })}
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                  placeholder="Hello! How can I help you today?"
                />
              </div>

              <div className="flex space-x-3 pt-4">
                <button
                  type="button"
                  onClick={() => setCreationMethod('choose')}
                  className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={isCreating || !uploadedFiles || uploadedFiles.length === 0}
                  className="flex-1 px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-medium rounded-lg transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                >
                  {isCreating ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      {isUploadingFiles ? 'Processing files...' : 'Creating agent...'}
                    </>
                  ) : (
                    'Create Agent'
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
} 