// Shared voice configurations for both demo and agent creation
export interface VoiceConfig {
  id: string;
  name: string;
  description: string;
  preview: string;
  audioFile: string;
  // VAPI configuration
  provider: string;
  voiceId: string;
  model?: string;
  style?: number;
  stability?: number;
  similarityBoost?: number;
}

export const voiceConfigs: Record<string, VoiceConfig> = {
  sarah: {
    id: 'sarah',
    name: 'Sarah',
    description: 'Professional, warm, and friendly',
    preview: 'Hello! I\'m Sarah, and I\'ll be helping your customers learn about your business.',
    audioFile: '/audio/voice-samples/sarah-voice.wav',
    provider: '11labs',
    voiceId: 'sx8pHRzXdQfuUYPGFK7X',
    model: 'eleven_flash_v2',
    style: 0.3,
    stability: 0.5,
    similarityBoost: 0.75
  },
  james: {
    id: 'james',
    name: 'James',
    description: 'Confident, authoritative, and clear',
    preview: 'Hi there! I\'m James, ready to engage with your website visitors professionally.',
    audioFile: '/audio/voice-samples/james-voice.wav',
    provider: 'vapi',
    voiceId: 'Elliot'
  },
  emma: {
    id: 'emma',
    name: 'Emma',
    description: 'Energetic, approachable, and engaging',
    preview: 'Hey! I\'m Emma, and I love helping people discover what makes your business special!',
    audioFile: '/audio/voice-samples/emma-voice.wav',
    provider: '11labs',
    voiceId: 'cgSgspJ2msm6clMCkdW9',
    model: 'eleven_flash_v2',
    style: 0.3,
    stability: 0.5,
    similarityBoost: 0.75
  }
};

// Helper function to get voice config by ID
export const getVoiceConfig = (voiceId: string): VoiceConfig => {
  const config = voiceConfigs[voiceId];
  if (!config) {
    console.warn(`⚠️ Voice config not found for '${voiceId}', falling back to 'sarah'`);
    return voiceConfigs.sarah;
  }
  return config;
};

// Helper function to get all voice options for selection
export const getVoiceOptions = (): VoiceConfig[] => {
  return Object.values(voiceConfigs);
};