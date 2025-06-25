import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOnboardingStore } from '../../store/onboardingStore';

const voiceOptions = [
  {
    id: 'sarah',
    name: 'Sarah',
    description: 'Professional, warm, and friendly',
    preview: 'Hello! I\'m Sarah, and I\'ll be helping your customers learn about your business.'
  },
  {
    id: 'james',
    name: 'James',
    description: 'Confident, authoritative, and clear',
    preview: 'Hi there! I\'m James, ready to engage with your website visitors professionally.'
  },
  {
    id: 'emma',
    name: 'Emma',
    description: 'Energetic, approachable, and engaging',
    preview: 'Hey! I\'m Emma, and I love helping people discover what makes your business special!'
  }
];

export default function VoiceDemoStep() {
  const navigate = useNavigate();
  const { nextStep, updateUserData, userData } = useOnboardingStore();
  const [selectedVoice, setSelectedVoice] = useState(userData.voicePreference || '');
  const [playingVoice, setPlayingVoice] = useState<string | null>(null);

  const handleVoiceSelect = (voiceId: string) => {
    setSelectedVoice(voiceId);
    updateUserData({ voicePreference: voiceId });
  };

  const handlePlayPreview = (voiceId: string) => {
    setPlayingVoice(voiceId);
    // Simulate audio playback
    setTimeout(() => {
      setPlayingVoice(null);
    }, 3000);
  };

  const handleContinue = () => {
    if (selectedVoice) {
      nextStep();
      navigate('/pricing');
    }
  };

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
              disabled={playingVoice === voice.id}
              style={{ minWidth: '100px' }}
            >
              {playingVoice === voice.id ? 'Playing...' : '▶ Preview'}
            </button>
          </div>
        ))}
      </div>
      
      <button
        onClick={handleContinue}
        disabled={!selectedVoice}
        className="btn btn-primary"
        style={{ fontSize: 'var(--font-size-lg)', padding: 'var(--spacing-lg) var(--spacing-2xl)' }}
      >
        Continue with {selectedVoice ? voiceOptions.find(v => v.id === selectedVoice)?.name : 'Selected Voice'}
      </button>
    </div>
  );
} 