import React, { useState, useEffect, useRef } from 'react';
import { Volume2, Play, Pause, Loader2 } from 'lucide-react';
import { createVapiVoiceService, Voice, TtsConfig } from '../../services/VapiVoiceService';

interface VoiceSelectorProps {
  assistantId?: string;
  agentId: string;
  currentVoiceId?: string;
  currentTtsConfig?: TtsConfig;
  onVoiceChange?: (voiceId: string, voiceName: string, ttsConfig: TtsConfig) => void;
  onSave?: (promise: Promise<void>) => void;
  language?: string;
  disabled?: boolean;
}

export default function VoiceSelector({
  assistantId,
  agentId,
  currentVoiceId,
  currentTtsConfig,
  onVoiceChange,
  onSave,
  language,
  disabled = false
}: VoiceSelectorProps) {
  const [voices, setVoices] = useState<Voice[]>([]);
  const [selectedVoiceId, setSelectedVoiceId] = useState(currentVoiceId || '');
  const [ttsConfig, setTtsConfig] = useState<TtsConfig>(currentTtsConfig || {
    speed: 1.0,
    pitch: 1.0,
    stability: 0.5,
    similarity_boost: 0.5
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playingVoice, setPlayingVoice] = useState<string | null>(null);
  
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Initialize Vapi service - for now we'll use a placeholder
  // In production, this should come from a secure configuration
  const vapiService = createVapiVoiceService('ade4e0d3-7a5b-4452-b167-2d49752d3730');

  useEffect(() => {
    loadVoices();
    return () => {
      // Cleanup on unmount
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  const loadVoices = async () => {
    try {
      setIsLoading(true);
      setError(null);
      
      abortControllerRef.current = new AbortController();
      const fetchedVoices = await vapiService.getVoices(abortControllerRef.current.signal);
      
      // Filter by language if specified
      const filteredVoices = language 
        ? fetchedVoices.filter(voice => voice.locale?.startsWith(language))
        : fetchedVoices;
      
      setVoices(filteredVoices);
    } catch (err) {
      if (err instanceof Error && err.name !== 'AbortError') {
        setError('Failed to load voices. Please try again.');
        console.error('Error loading voices:', err);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleVoiceChange = async (voiceId: string) => {
    const selectedVoice = voices.find(v => v.id === voiceId);
    if (!selectedVoice) return;

    setSelectedVoiceId(voiceId);
    
    // Update Vapi and database if we have the necessary IDs
    if (assistantId && agentId) {
      try {
        setIsSaving(true);
        
        const updatePromise = vapiService.updateVoiceSettings(
          assistantId,
          agentId,
          voiceId,
          selectedVoice.name,
          ttsConfig
        );
        
        // Let parent handle the saving state
        if (onSave) {
          onSave(updatePromise.then(() => {}));
        }
        
        await updatePromise;
      } catch (err) {
        console.error('Error updating voice:', err);
        setError('Failed to update voice settings');
      } finally {
        setIsSaving(false);
      }
    }
    
    // Notify parent of change
    if (onVoiceChange) {
      onVoiceChange(voiceId, selectedVoice.name, ttsConfig);
    }
  };

  const handleTtsConfigChange = (key: keyof TtsConfig, value: number) => {
    const newConfig = { ...ttsConfig, [key]: value };
    setTtsConfig(newConfig);
    
    // Notify parent of change
    if (onVoiceChange && selectedVoiceId) {
      const selectedVoice = voices.find(v => v.id === selectedVoiceId);
      if (selectedVoice) {
        onVoiceChange(selectedVoiceId, selectedVoice.name, newConfig);
      }
    }
  };

  const handlePlayPreview = async (voiceId: string) => {
    // Stop current audio if playing
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }

    if (playingVoice === voiceId) {
      setPlayingVoice(null);
      return;
    }

    try {
      setPlayingVoice(voiceId);
      
      // For now, we'll use a simple text-to-speech preview
      // In a real implementation, you'd call the Vapi preview API
      const sampleText = "Hello! This is a preview of how I sound. I'm excited to help your customers.";
      
      // Create a simple audio preview (this would be replaced with actual Vapi preview API)
      const utterance = new SpeechSynthesisUtterance(sampleText);
      utterance.rate = ttsConfig.speed || 1.0;
      utterance.pitch = ttsConfig.pitch || 1.0;
      
      utterance.onend = () => {
        setPlayingVoice(null);
      };
      
      speechSynthesis.speak(utterance);
    } catch (err) {
      console.error('Error playing preview:', err);
      setPlayingVoice(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-4">
        <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
        <span className="ml-2 text-gray-600 dark:text-gray-300">Loading voices...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
        <p className="text-red-800 dark:text-red-200">{error}</p>
        <button
          onClick={loadVoices}
          className="mt-2 text-sm text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-200"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Voice Selection */}
      <div>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          Voice
        </label>
        <div className="relative">
          <select
            value={selectedVoiceId}
            onChange={(e) => handleVoiceChange(e.target.value)}
            disabled={disabled || isSaving}
            className="w-full px-3 py-2 pr-10 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 disabled:opacity-50"
          >
            <option value="">Select a voice...</option>
            {voices.map((voice) => (
              <option key={voice.id} value={voice.id}>
                {voice.name} {voice.gender && `(${voice.gender})`} {voice.locale && `- ${voice.locale}`}
              </option>
            ))}
          </select>
          
          {/* Preview Button */}
          {selectedVoiceId && (
            <button
              onClick={() => handlePlayPreview(selectedVoiceId)}
              disabled={disabled}
              className="absolute right-2 top-1/2 transform -translate-y-1/2 p-1 text-purple-600 dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-300 disabled:opacity-50"
              title="Preview voice"
            >
              {playingVoice === selectedVoiceId ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Voice Settings */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Speed: {ttsConfig.speed?.toFixed(1) || '1.0'}
          </label>
          <input
            type="range"
            min="0.5"
            max="2.0"
            step="0.1"
            value={ttsConfig.speed || 1.0}
            onChange={(e) => handleTtsConfigChange('speed', parseFloat(e.target.value))}
            disabled={disabled}
            className="w-full h-2 bg-gray-200 dark:bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Pitch: {ttsConfig.pitch?.toFixed(1) || '1.0'}
          </label>
          <input
            type="range"
            min="0.5"
            max="2.0"
            step="0.1"
            value={ttsConfig.pitch || 1.0}
            onChange={(e) => handleTtsConfigChange('pitch', parseFloat(e.target.value))}
            disabled={disabled}
            className="w-full h-2 bg-gray-200 dark:bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Stability: {ttsConfig.stability?.toFixed(1) || '0.5'}
          </label>
          <input
            type="range"
            min="0.0"
            max="1.0"
            step="0.1"
            value={ttsConfig.stability || 0.5}
            onChange={(e) => handleTtsConfigChange('stability', parseFloat(e.target.value))}
            disabled={disabled}
            className="w-full h-2 bg-gray-200 dark:bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Similarity: {ttsConfig.similarity_boost?.toFixed(1) || '0.5'}
          </label>
          <input
            type="range"
            min="0.0"
            max="1.0"
            step="0.1"
            value={ttsConfig.similarity_boost || 0.5}
            onChange={(e) => handleTtsConfigChange('similarity_boost', parseFloat(e.target.value))}
            disabled={disabled}
            className="w-full h-2 bg-gray-200 dark:bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
          />
        </div>
      </div>

      {/* Status */}
      {isSaving && (
        <div className="flex items-center text-sm text-gray-600 dark:text-gray-300">
          <Loader2 className="w-4 h-4 animate-spin mr-2" />
          Updating voice settings...
        </div>
      )}
    </div>
  );
} 