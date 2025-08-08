// Shared voice configurations for agent creation
export interface VoiceConfig {
  id: string;
  name: string;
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
    provider: '11labs',
    voiceId: 'pNInz6obpgDQGcFmaJgB',
    model: 'eleven_flash_v2',
    style: 0.3,
    stability: 0.5,
    similarityBoost: 0.75
  },
  james: {
    id: 'james',
    name: 'James',
    provider: 'vapi',
    voiceId: 'Elliot'
  },
  emma: {
    id: 'emma',
    name: 'Emma',
    provider: '11labs',
    voiceId: 'ThT5KcBeYPX3keUQqHPh',
    model: 'eleven_flash_v2',
    style: 0.3,
    stability: 0.5,
    similarityBoost: 0.75
  }
};

// Helper function to get voice config by ID
export const getVoiceConfig = (voiceId: string): VoiceConfig => {
  return voiceConfigs[voiceId] || voiceConfigs.sarah; // Default to sarah if not found
};