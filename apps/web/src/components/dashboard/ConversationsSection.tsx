import React, { useState } from 'react';
import { 
  MessageCircle, 
  Phone, 
  Clock, 
  ChevronRight, 
  Play, 
  RefreshCw, 
  X,
  FileText,
  TrendingUp,
  TrendingDown,
  Minus,
  Star,
  Bot
} from 'lucide-react';
import { useConversations } from '../../hooks/useDashboardHooks';
import { useDashboard } from '../../contexts/DashboardContext';
import { useAuth } from '../AuthProvider';

export default function ConversationsSection() {
  const { selectedAgent } = useDashboard();
  const { conversations, isLoading, hasMore, fetchConversations, loadMore } = useConversations();
  const [selectedConversation, setSelectedConversation] = useState<any | null>(null);
  const { session } = useAuth();

  // Handle authenticated recording playback
  const playRecording = async (recordingUrl: string, callId: string) => {
    try {
      const isDevelopment = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      const apiUrl = isDevelopment 
        ? '/api/recordings'
        : `${import.meta.env.VITE_API_BASE_URL || 'https://api.talkai.au'}/api/recordings`;

      if (!session?.access_token) {
        console.error('No access token available for recording playback');
        // Fallback to original URL if no auth token
        window.open(recordingUrl, '_blank');
        return;
      }

      const response = await fetch(`${apiUrl}/${callId}`, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch recording: ${response.status}`);
      }

      // Create a blob URL from the response and open it
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      
      // Open in new tab
      const newWindow = window.open(blobUrl, '_blank');
      if (!newWindow) {
        // If popup blocked, download instead
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = `recording-${callId}.wav`;
        link.click();
      }
      
      // Clean up blob URL after a delay
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
      
    } catch (error) {
      console.error('Failed to play recording:', error);
      // Fallback to original URL (for VAPI recordings)
      window.open(recordingUrl, '_blank');
    }
  };

  // Get end reason badge styling
  const getEndReasonBadge = (endReason?: string) => {
    switch (endReason?.toLowerCase()) {
      case 'customer-ended-call':
        return 'bg-green-100 text-green-800';
      case 'assistant-ended-call':
        return 'bg-blue-100 text-blue-800';
      case 'failed':
      case 'error':
        return 'bg-red-100 text-red-800';
      case 'no-answer':
      case 'busy':
        return 'bg-yellow-100 text-yellow-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  // Format end reason for display
  const formatEndReason = (endReason?: string) => {
    if (!endReason) return 'Unknown';
    return endReason
      .split('-')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  // Get sentiment badge
  const getSentimentBadge = (sentiment?: string) => {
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

  // Format duration
  const formatDuration = (seconds?: number) => {
    if (!seconds) return '0s';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  };

  // Format date
  const formatDate = (dateString?: string) => {
    if (!dateString) return 'Unknown';
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // Show message if no agent is selected
  if (!selectedAgent) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-12 text-center">
        <Bot className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
          Select an Agent to View Conversations
        </h3>
        <p className="text-gray-600 dark:text-gray-400">
          Use the agent selector in the header above to choose which agent's conversations you want to view.
        </p>
      </div>
    );
  }

  if (isLoading && conversations.length === 0) {
    return (
      <div className="space-y-6">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-8">
          <div className="flex items-center justify-center">
            <RefreshCw className="w-6 h-6 animate-spin text-purple-600" />
            <span className="ml-2 text-gray-600 dark:text-gray-400">Loading conversations...</span>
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
            <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Conversation History</h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              Click on any conversation to view the full transcript
            </p>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold text-purple-600">{conversations.length}</div>
            <div className="text-xs text-gray-500 dark:text-gray-400">Total conversations</div>
          </div>
        </div>
        
        <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
          <p className="text-sm text-blue-800 dark:text-blue-200">
            <strong>Viewing conversations for:</strong> {selectedAgent.domain}
            <br />
            <span className="text-blue-600 dark:text-blue-300">
              Voice: {selectedAgent.voicePreference} • 
              Status: <span className="capitalize">{selectedAgent.status}</span>
            </span>
          </p>
        </div>
      </div>

      {/* Conversations List */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700">
        {conversations.length === 0 ? (
          <div className="p-8 text-center">
            <div className="p-3 rounded-lg bg-gray-100 dark:bg-gray-700 inline-block mb-4">
              <MessageCircle className="w-6 h-6 text-gray-400" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">No Conversations Yet</h3>
            <p className="text-gray-600 dark:text-gray-400">
              Once visitors start using your voice assistant, their conversations will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200 dark:divide-gray-700">
            {conversations.map((call, index) => (
              <div 
                key={call.id || index} 
                className="p-6 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors cursor-pointer"
                onClick={() => setSelectedConversation(call)}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center space-x-3 mb-2">
                      <Phone className="w-4 h-4 text-purple-600" />
                      <span className="font-medium text-gray-900 dark:text-gray-100">
                        Call #{call.id?.slice(-8) || 'Unknown'}
                      </span>
                      {getSentimentBadge(call.sentiment)}
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        call.status === 'completed' 
                          ? 'bg-green-100 text-green-800' 
                          : call.status === 'failed'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-yellow-100 text-yellow-800'
                      }`}>
                        {call.status || 'unknown'}
                      </span>
                    </div>
                    
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm text-gray-600 dark:text-gray-400">
                      <div>
                        <span className="font-medium">Duration:</span>
                        <div className="flex items-center mt-1">
                          <Clock className="w-3 h-3 mr-1" />
                          {formatDuration(call.duration)}
                        </div>
                      </div>
                      <div>
                        <span className="font-medium">Started:</span>
                        <div className="mt-1">{formatDate(call.createdAt || call.startedAt)}</div>
                      </div>
                      <div>
                        <span className="font-medium">End Reason:</span>
                        <div className="mt-1">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${getEndReasonBadge(call.end_reason || call.endedReason)}`}>
                            {formatEndReason(call.end_reason || call.endedReason)}
                          </span>
                        </div>
                      </div>
                      <div>
                        <span className="font-medium">Recording:</span>
                        <div className="mt-1">
                          {call.recordingUrl ? (
                            <button 
                              onClick={(e) => {
                                e.stopPropagation();
                                playRecording(call.recordingUrl, call.id);
                              }}
                              className="text-purple-600 hover:text-purple-700 flex items-center transition-colors"
                            >
                              <Play className="w-3 h-3 mr-1" />
                              Play
                            </button>
                          ) : (
                            <span className="text-gray-400">None</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Customer Information */}
                    {(call.customer_name || call.customer_email || call.inquiry_type) && (
                      <div className="mt-3 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-700">
                        <div className="flex items-center mb-2">
                          <FileText className="w-4 h-4 text-blue-600 mr-2" />
                          <span className="text-sm font-medium text-blue-800 dark:text-blue-300">Customer Information</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                          {call.customer_name && (
                            <div>
                              <span className="font-medium text-gray-700 dark:text-gray-300">Name:</span>
                              <div className="text-gray-900 dark:text-gray-100">{call.customer_name}</div>
                            </div>
                          )}
                          {call.customer_email && (
                            <div>
                              <span className="font-medium text-gray-700 dark:text-gray-300">Email:</span>
                              <div className="text-gray-900 dark:text-gray-100">{call.customer_email}</div>
                            </div>
                          )}
                          {call.inquiry_type && (
                            <div>
                              <span className="font-medium text-gray-700 dark:text-gray-300">Inquiry:</span>
                              <div className="text-gray-900 dark:text-gray-100">{call.inquiry_type}</div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {call.transcript && (
                      <div className="mt-3 p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                        <span className="text-xs font-medium text-gray-700 dark:text-gray-300 uppercase tracking-wide">Transcript Preview</span>
                        <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 line-clamp-2">
                          {call.transcript.slice(0, 150)}...
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="ml-4 flex-shrink-0">
                    <ChevronRight className="w-5 h-5 text-gray-400" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Load More Button */}
        {hasMore && (
          <div className="p-6 border-t border-gray-200 dark:border-gray-700">
            <button
              onClick={loadMore}
              disabled={isLoading}
              className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 disabled:bg-purple-400 text-white font-medium py-3 px-6 rounded-lg transition-all duration-200 flex items-center justify-center"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin mr-2" />
                  Loading...
                </>
              ) : (
                'Load More Conversations'
              )}
            </button>
          </div>
        )}
      </div>

      {/* Conversation Detail Modal */}
      {selectedConversation && (
        <div className="fixed inset-0 bg-white bg-opacity-70 flex items-center justify-center p-4 z-[9999]">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-4xl w-full max-h-[80vh] overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
              <div className="flex items-center space-x-3">
                <Phone className="w-5 h-5 text-purple-600" />
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                  Call #{selectedConversation.id?.slice(-8) || 'Unknown'}
                </h3>
                {getSentimentBadge(selectedConversation.sentiment)}
              </div>
              <button
                onClick={() => setSelectedConversation(null)}
                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto max-h-[calc(80vh-120px)]">
              {/* Call Details */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6 text-sm">
                <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-3">
                  <span className="font-medium text-gray-700 dark:text-gray-300">Duration</span>
                  <div className="flex items-center mt-1">
                    <Clock className="w-3 h-3 mr-1 text-gray-500" />
                    <span className="text-gray-900 dark:text-gray-100">{formatDuration(selectedConversation.duration)}</span>
                  </div>
                </div>
                <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-3">
                  <span className="font-medium text-gray-700 dark:text-gray-300">Started</span>
                  <div className="mt-1 text-gray-900 dark:text-gray-100">
                    {formatDate(selectedConversation.createdAt || selectedConversation.startedAt)}
                  </div>
                </div>
                <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-3">
                  <span className="font-medium text-gray-700 dark:text-gray-300">End Reason</span>
                  <div className="mt-1">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getEndReasonBadge(selectedConversation.end_reason || selectedConversation.endedReason)}`}>
                      {formatEndReason(selectedConversation.end_reason || selectedConversation.endedReason)}
                    </span>
                  </div>
                </div>
                <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-3">
                  <span className="font-medium text-gray-700 dark:text-gray-300">Recording</span>
                  <div className="mt-1">
                    {selectedConversation.recordingUrl ? (
                      <button 
                        onClick={() => playRecording(selectedConversation.recordingUrl, selectedConversation.id)}
                        className="text-purple-600 hover:text-purple-700 flex items-center transition-colors"
                      >
                        <Play className="w-3 h-3 mr-1" />
                        Play Recording
                      </button>
                    ) : (
                      <span className="text-gray-400">No recording</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Customer Information */}
              {(selectedConversation.customer_name || selectedConversation.customer_email || selectedConversation.inquiry_type) && (
                <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4 border border-blue-200 dark:border-blue-700">
                  <h4 className="font-medium text-blue-800 dark:text-blue-300 mb-3 flex items-center">
                    <FileText className="w-4 h-4 mr-2" />
                    Customer Information
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {selectedConversation.customer_name && (
                      <div className="bg-white dark:bg-gray-800 rounded-lg p-3">
                        <span className="font-medium text-gray-700 dark:text-gray-300">Name</span>
                        <div className="mt-1 text-gray-900 dark:text-gray-100">{selectedConversation.customer_name}</div>
                      </div>
                    )}
                    {selectedConversation.customer_email && (
                      <div className="bg-white dark:bg-gray-800 rounded-lg p-3">
                        <span className="font-medium text-gray-700 dark:text-gray-300">Email</span>
                        <div className="mt-1 text-gray-900 dark:text-gray-100">{selectedConversation.customer_email}</div>
                      </div>
                    )}
                    {selectedConversation.inquiry_type && (
                      <div className="bg-white dark:bg-gray-800 rounded-lg p-3">
                        <span className="font-medium text-gray-700 dark:text-gray-300">Inquiry Type</span>
                        <div className="mt-1 text-gray-900 dark:text-gray-100">{selectedConversation.inquiry_type}</div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Full Transcript */}
              <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
                <h4 className="font-medium text-gray-900 dark:text-gray-100 mb-3 flex items-center">
                  <MessageCircle className="w-4 h-4 mr-2" />
                  Full Transcript
                </h4>
                {selectedConversation.transcript ? (
                  <div className="space-y-3">
                    {selectedConversation.transcript.split('\n').map((line: string, index: number) => {
                      const isUser = line.startsWith('User:');
                      const isAI = line.startsWith('AI:');
                      
                      if (!isUser && !isAI) return null;
                      
                      return (
                        <div key={index} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                          <div className={`max-w-[80%] rounded-lg px-4 py-2 ${
                            isUser 
                              ? 'bg-purple-600 text-white' 
                              : 'bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 border border-gray-200 dark:border-gray-600'
                          }`}>
                            <div className="text-xs font-medium mb-1 opacity-70">
                              {isUser ? 'User' : 'Assistant'}
                            </div>
                            <div className="text-sm">
                              {line.replace(/^(User:|AI:)\s*/, '')}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-gray-500 dark:text-gray-400 italic">No transcript available</p>
                )}
              </div>

              {/* Summary */}
              {selectedConversation.summary && (
                <div className="mt-6 bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4">
                  <h4 className="font-medium text-blue-900 dark:text-blue-100 mb-2 flex items-center">
                    <FileText className="w-4 h-4 mr-2" />
                    Call Summary
                  </h4>
                  <p className="text-blue-800 dark:text-blue-200 text-sm">
                    {selectedConversation.summary}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
} 