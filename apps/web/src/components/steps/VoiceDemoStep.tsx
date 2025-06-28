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
  const { nextStep, updateUserData, userData } = useOnboardingStore();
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

  if (showDemo) {
    return (
      <div className="text-center">
        <div style={{ marginBottom: 'var(--spacing-xl)' }}>
          <h2>Test Your Voice Assistant</h2>
          <p className="text-muted">
            Try out your voice assistant with {voiceOptions.find(v => v.id === selectedVoice)?.name}'s voice and your website content.
          </p>
        </div>
        
        <AgentDemoPanel />
        
        <div style={{ 
          marginTop: 'var(--spacing-xl)', 
          display: 'flex', 
          gap: 'var(--spacing-md)', 
          justifyContent: 'center' 
        }}>
          <button
            onClick={() => setShowDemo(false)}
            className="btn btn-secondary"
          >
            ← Change Voice
          </button>
          <button
            onClick={handleContinue}
            className="btn btn-primary"
            style={{ fontSize: 'var(--font-size-lg)', padding: 'var(--spacing-lg) var(--spacing-2xl)' }}
          >
            Continue to Pricing →
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="text-center">
      <h2>Choose Your AI Voice</h2>
      <p className="text-muted" style={{ marginBottom: 'var(--spacing-xl)' }}>
        Select the voice that best represents your brand. Click to hear a preview.
      </p>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-lg)', marginBottom: 'var(--spacing-xl)' }}>
        {voiceOptions.map((voice) => (
          <div
            key={voice.id}
            className={`card ${selectedVoice === voice.id ? 'selected' : ''}`}
            onClick={() => handleVoiceSelect(voice.id)}
            style={{ 
              cursor: 'pointer',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: 'var(--spacing-lg)'
            }}
          >
            <div style={{ textAlign: 'left' }}>
              <h3 style={{ margin: '0 0 var(--spacing-sm) 0', fontSize: 'var(--font-size-lg)' }}>
                {voice.name}
              </h3>
              <p style={{ margin: '0 0 var(--spacing-sm) 0', color: 'var(--color-text-muted)' }}>
                {voice.description}
              </p>
              <p style={{ margin: 0, fontSize: 'var(--font-size-sm)', fontStyle: 'italic' }}>
                "{voice.preview}"
              </p>
            </div>
            
            <button
              onClick={(e) => {
                e.stopPropagation();
                handlePlayPreview(voice.id);
              }}
              className="btn btn-secondary"
              disabled={loadingAudio === voice.id}
              style={{ 
                minWidth: '120px',
                whiteSpace: 'nowrap',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem'
              }}
            >
              {loadingAudio === voice.id ? (
                'Loading...'
              ) : playingVoice === voice.id ? (
                <>⏹ Stop</>
              ) : (
                <>▶ Preview</>
              )}
            </button>
          </div>
        ))}
      </div>
      
      <div style={{ display: 'flex', gap: 'var(--spacing-md)', justifyContent: 'center' }}>
        <button
          onClick={handleTestVoice}
          disabled={!selectedVoice}
          className="btn btn-primary"
          style={{ fontSize: 'var(--font-size-lg)', padding: 'var(--spacing-lg) var(--spacing-2xl)' }}
        >
          Test {selectedVoice ? voiceOptions.find(v => v.id === selectedVoice)?.name : 'Voice'} →
        </button>
      </div>
    </div>
  );
} 