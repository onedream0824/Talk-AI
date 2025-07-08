import { supabase } from '../lib/supabase';

// TypeScript interfaces for Vapi API
export interface Voice {
  id: string;
  name: string;
  gender?: 'male' | 'female' | 'neutral';
  locale?: string;
  provider?: string;
  description?: string;
}

export interface TtsConfig {
  stability?: number;
  similarity_boost?: number;
  style?: number;
  use_speaker_boost?: boolean;
  speed?: number;
  pitch?: number;
}

export interface Assistant {
  id: string;
  voice_settings: {
    voice_id: string;
  };
  metadata?: Record<string, any>;
  name?: string;
  model?: string;
  first_message?: string;
}

export interface VoiceUpdatePayload {
  voice: {
    provider: string;
    voiceId: string;
  };
  transcriber?: {
    provider: string;
    model?: string;
  };
}

// In-memory cache for voices (5 minute TTL)
let voicesCache: { voices: Voice[]; timestamp: number } | null = null;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

class VapiVoiceService {
  private baseUrl = 'https://api.vapi.ai';
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  /**
   * Fetch available voices from Vapi API with caching
   */
  async getVoices(signal?: AbortSignal): Promise<Voice[]> {
    // Check cache first
    if (voicesCache && Date.now() - voicesCache.timestamp < CACHE_TTL) {
      return voicesCache.voices;
    }

    try {
      const response = await fetch(`${this.baseUrl}/voice`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        signal,
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch voices: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      
      // Map the response to our Voice interface
      const voices: Voice[] = (data.voices || data || []).map((voice: any) => ({
        id: voice.id || voice.voiceId,
        name: voice.name || voice.displayName || voice.id,
        gender: voice.gender,
        locale: voice.locale || voice.language,
        provider: voice.provider,
        description: voice.description,
      }));

      // Update cache
      voicesCache = {
        voices,
        timestamp: Date.now(),
      };

      return voices;
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw error;
      }
      console.error('Error fetching voices:', error);
      throw new Error('Failed to fetch available voices');
    }
  }

  /**
   * Update assistant voice settings via Vapi API
   */
  async patchAssistantVoice(
    assistantId: string,
    payload: VoiceUpdatePayload,
    signal?: AbortSignal
  ): Promise<Assistant> {
    try {
      const response = await fetch(`${this.baseUrl}/assistant/${assistantId}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal,
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to update assistant: ${response.status} ${errorText}`);
      }

      const assistant = await response.json();
      return assistant;
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw error;
      }
      console.error('Error updating assistant:', error);
      throw new Error('Failed to update assistant voice settings');
    }
  }

  /**
   * Update voice preference in Supabase after successful Vapi update
   */
  async updateVoicePreferenceInDB(
    agentId: string,
    voiceId: string,
    voiceName: string
  ): Promise<void> {
    try {
      const { error } = await supabase
        .from('voice_agents')
        .update({
          voice_preference: voiceName,
          updated_at: new Date().toISOString(),
        })
        .eq('id', agentId);

      if (error) {
        throw error;
      }
    } catch (error) {
      console.error('Error updating voice preference in database:', error);
      throw new Error('Failed to update voice preference in database');
    }
  }

  /**
   * Combined method to update voice settings both in Vapi and local DB
   */
  async updateVoiceSettings(
    assistantId: string,
    agentId: string,
    voiceId: string,
    voiceName: string,
    ttsConfig?: TtsConfig,
    signal?: AbortSignal
  ): Promise<Assistant> {
    // Prepare the payload for Vapi API
    const payload: VoiceUpdatePayload = {
      voice: {
        provider: 'playht', // Default provider, can be made configurable
        voiceId: voiceId,
      },
    };

    // Update assistant in Vapi
    const updatedAssistant = await this.patchAssistantVoice(assistantId, payload, signal);

    // Update local database
    await this.updateVoicePreferenceInDB(agentId, voiceId, voiceName);

    return updatedAssistant;
  }

  /**
   * Clear the voices cache (useful for testing or forcing refresh)
   */
  clearVoicesCache(): void {
    voicesCache = null;
  }
}

/**
 * Factory function to create a new VapiVoiceService instance
 */
export function createVapiVoiceService(apiKey: string): VapiVoiceService {
  return new VapiVoiceService(apiKey);
}

export default VapiVoiceService; 