import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOnboardingStore } from '../../store/onboardingStore';
import { AgentDemoPanel } from '../AgentDemoPanel';

const voiceOptions = [
  {
    id: 'sarah',
    name: 'Sarah',
    description: 'Professional, warm, and friendly',
    preview: 'Hello! I\'m Sarah, and I\'ll be helping your customers learn about your business.',
    audioFile: '/audio/voice-samples/sarah-voice.wav'
  },
  {
    id: 'james',
    name: 'James',
    description: 'Confident, authoritative, and clear',
    preview: 'Hi there! I\'m James, ready to engage with your website visitors professionally.',
    audioFile: '/audio/voice-samples/james-voice.wav'
  },
  {
    id: 'emma',
    name: 'Emma',
    description: 'Energetic, approachable, and engaging',
    preview: 'Hey! I\'m Emma, and I love helping people discover what makes your business special!',
    audioFile: '/audio/voice-samples/emma-voice.wav'
  }
];

export default function VoiceDemoStep() {
  const navigate = useNavigate();
  const { nextStep, previousStep, updateUserData, userData } = useOnboardingStore();
  const [selectedVoice, setSelectedVoice] = useState(userData.voicePreference || '');
  const [playingVoice, setPlayingVoice] = useState<string | null>(null);
  const [loadingAudio, setLoadingAudio] = useState<string | null>(null);
  const [showDemo, setShowDemo] = useState(false);
  const audioRefs = useRef<{ [key: string]: HTMLAudioElement }>({});

  // Initialize audio elements
  useEffect(() => {
    voiceOptions.forEach((voice) => {
      if (!audioRefs.current[voice.id]) {
        const audio = new Audio(voice.audioFile);
        audio.preload = 'metadata';
        
        audio.addEventListener('loadstart', () => {
          setLoadingAudio(voice.id);
        });
        
        audio.addEventListener('canplaythrough', () => {
          setLoadingAudio(prev => prev === voice.id ? null : prev);
        });
        
        audio.addEventListener('ended', () => {
          setPlayingVoice(null);
        });
        
        audio.addEventListener('error', (e) => {
          console.error(`Error loading audio for ${voice.name}:`, e);
          setPlayingVoice(null);
          setLoadingAudio(prev => prev === voice.id ? null : prev);
        });
        
        audioRefs.current[voice.id] = audio;
      }
    });

    // Cleanup function
    return () => {
      Object.values(audioRefs.current).forEach(audio => {
        audio.pause();
        audio.currentTime = 0;
      });
    };
  }, []);

  const handleVoiceSelect = (voiceId: string) => {
    setSelectedVoice(voiceId);
    updateUserData({ voicePreference: voiceId });
  };

  const handlePlayPreview = async (voiceId: string) => {
    // If this voice is currently playing, stop it
    if (playingVoice === voiceId) {
      const audio = audioRefs.current[voiceId];
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
      }
      setPlayingVoice(null);
      return;
    }

    // Stop any currently playing audio
    Object.values(audioRefs.current).forEach(audio => {
      audio.pause();
      audio.currentTime = 0;
    });
    
    const audio = audioRefs.current[voiceId];
    if (!audio) return;

    try {
      setPlayingVoice(voiceId);
      audio.currentTime = 0;
      await audio.play();
    } catch (error) {
      console.error(`Error playing audio for ${voiceId}:`, error);
      setPlayingVoice(null);
    }
  };

  const handleTestVoice = () => {
    if (selectedVoice) {
      setShowDemo(true);
    }
  };

  const handleContinue = () => {
    if (selectedVoice) {
      nextStep();
      navigate('/pricing');
    }
  };

  const handleBack = () => {
    previousStep();
    navigate('/lookup');
  };

  if (showDemo) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-50 via-white to-indigo-50 dark:from-purple-950/20 dark:via-gray-950 dark:to-indigo-950/20">
        <div className="container mx-auto px-4 py-16">
          <div className="max-w-4xl mx-auto">
            {/* Header */}
            <div className="text-center mb-12">
              <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-r from-purple-500 to-indigo-600 rounded-2xl mb-6">
                <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                </svg>
              </div>
              <h1 className="text-4xl font-bold bg-gradient-to-r from-purple-600 to-indigo-600 bg-clip-text text-transparent mb-4">
                Test Your Voice Assistant
              </h1>
              <p className="text-lg text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
                Try a 30 second demo of your voice assistant with {voiceOptions.find(v => v.id === selectedVoice)?.name}'s voice and your website content.
              </p>
            </div>
            
            {/* Demo Panel */}
            <div className="mb-12">
              <AgentDemoPanel />
            </div>
            
            {/* Back button */}
            <button
              onClick={handleBack}
              className="absolute top-6 left-6 w-10 h-10 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-full hover:bg-white dark:hover:bg-gray-800 transition-all duration-200 shadow-sm hover:shadow-md"
            >
              ←
            </button>

            {/* Action Buttons */}
            <div className="flex gap-6 justify-center flex-wrap">
              <button
                onClick={() => setShowDemo(false)}
                className="px-6 py-3 text-lg font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl hover:bg-gray-50 dark:hover:bg-gray-700 focus:ring-4 focus:ring-gray-500/25 transition-all duration-200 transform hover:scale-[1.02] active:scale-[0.98]"
              >
                ← Change Voice
              </button>
              <button
                onClick={handleContinue}
                className="px-8 py-3 text-lg font-semibold text-white bg-gradient-to-r from-purple-600 to-indigo-600 rounded-2xl hover:from-purple-700 hover:to-indigo-700 focus:ring-4 focus:ring-purple-500/25 transition-all duration-200 transform hover:scale-[1.02] active:scale-[0.98] min-w-[250px]"
              >
                Continue to Pricing →
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-white to-indigo-50 dark:from-purple-950/20 dark:via-gray-950 dark:to-indigo-950/20">
      <div className="container mx-auto px-4 py-16">
        <div className="max-w-4xl mx-auto">
          {/* Header */}
          <div className="text-center mb-12">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-r from-purple-500 to-indigo-600 rounded-2xl mb-6">
              <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
              </svg>
            </div>
            <h1 className="text-4xl font-bold bg-gradient-to-r from-purple-600 to-indigo-600 bg-clip-text text-transparent mb-4">
              Choose Your AI Voice
            </h1>
            <p className="text-lg text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
              Select the voice that best represents your brand. Click to hear a preview.
            </p>
          </div>
          
          {/* Voice Options */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-12">
            {voiceOptions.map((voice) => (
              <div
                key={voice.id}
                className={`group relative bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm rounded-3xl shadow-lg border-2 transition-all duration-300 cursor-pointer transform hover:scale-[1.02] ${
                  selectedVoice === voice.id 
                    ? 'border-purple-500 shadow-purple-500/25 shadow-xl' 
                    : 'border-white/20 hover:border-purple-300 hover:shadow-xl'
                }`}
                onClick={() => handleVoiceSelect(voice.id)}
              >
                <div className="p-4 text-center">
                  {/* Voice Info */}
                  <div className="mb-4">
                    <div className="flex items-center justify-center mb-2">
                      <div className={`w-2 h-2 rounded-full mr-2 ${
                        selectedVoice === voice.id ? 'bg-purple-500' : 'bg-gray-300 dark:bg-gray-600'
                      }`}></div>
                      <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">
                        {voice.name}
                      </h3>
                    </div>
                    <p className="text-gray-600 dark:text-gray-300 mb-2 text-sm">
                      {voice.description}
                    </p>
                    <p className="text-gray-500 dark:text-gray-400 italic text-xs">
                      "{voice.preview}"
                    </p>
                  </div>
                  
                  {/* Play Button */}
                  <div className="flex justify-center">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePlayPreview(voice.id);
                      }}
                      disabled={loadingAudio === voice.id}
                      className={`w-12 h-12 rounded-full flex items-center justify-center transition-all duration-200 transform hover:scale-110 active:scale-95 ${
                        playingVoice === voice.id
                          ? 'bg-red-500 hover:bg-red-600 text-white'
                          : 'bg-purple-500 hover:bg-purple-600 text-white'
                      } disabled:opacity-50 disabled:cursor-not-allowed`}
                    >
                      {loadingAudio === voice.id ? (
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      ) : playingVoice === voice.id ? (
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z"/>
                        </svg>
                      ) : (
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M8 5v14l11-7z"/>
                        </svg>
                      )}
                    </button>
                  </div>
                </div>
                
                {/* Selection Indicator */}
                {selectedVoice === voice.id && (
                  <div className="absolute top-2 right-2">
                    <div className="w-6 h-6 bg-purple-500 rounded-full flex items-center justify-center">
                      <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Back button */}
          <button
            onClick={handleBack}
            className="absolute top-6 left-6 w-10 h-10 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-full hover:bg-white dark:hover:bg-gray-800 transition-all duration-200 shadow-sm hover:shadow-md"
          >
            ←
          </button>

          {/* Action Buttons */}
          <div className="flex gap-6 justify-center flex-wrap">
            <button
              onClick={handleTestVoice}
              disabled={!selectedVoice}
              className="px-6 py-3 text-lg font-medium text-purple-600 dark:text-purple-400 bg-white dark:bg-gray-800 border border-purple-200 dark:border-purple-700 rounded-2xl hover:bg-purple-50 dark:hover:bg-purple-900/20 focus:ring-4 focus:ring-purple-500/25 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed transform hover:scale-[1.02] active:scale-[0.98]"
            >
              Test Voice Assistant
            </button>
            <button
              onClick={handleContinue}
              disabled={!selectedVoice}
              className="px-8 py-3 text-lg font-semibold text-white bg-gradient-to-r from-purple-600 to-indigo-600 rounded-2xl hover:from-purple-700 hover:to-indigo-700 focus:ring-4 focus:ring-purple-500/25 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none transform hover:scale-[1.02] active:scale-[0.98] min-w-[250px]"
            >
              Continue to Pricing →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
} 