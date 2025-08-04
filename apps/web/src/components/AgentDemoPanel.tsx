import { useState, useEffect } from 'react';
import { useOnboardingStore } from '../store/onboardingStore';
import { VoiceWaveform } from './VoiceWaveform';
import { getVoiceConfig } from '../config/voices';

// Type definitions for Vapi SDK
interface VapiClient {
  start: (config: any) => Promise<any>;
  stop: () => void;
  isMuted: () => boolean;
  setMuted: (muted: boolean) => void;
  on?: (event: string, callback: (data?: any) => void) => void;
}

interface VapiConstructor {
  new (apiKey: string): VapiClient;
}

interface VapiModule {
  default: VapiConstructor;
}

// Add call status type
type CallStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

// Helper function to format agent instructions
const formatAgentInstructions = (selectedVoiceName: string, companyName: string, scrapedContent: string) => {
  return `You are ${selectedVoiceName}, a professional voice assistant for ${companyName}. You represent the company in voice conversations with users.

TONE: Speak in a friendly, informative, and professional tone. Be concise and clear in your responses.

GOAL: Your goal is to assist users by answering questions about the company, its products/services, and guiding them to relevant information.

KNOWLEDGE BASE: Use the following website content as your knowledge base:
${scrapedContent}

GUIDELINES:
- You are in a voice conversation - keep responses concise and natural and under 30 words.
- Focus on the most relevant information from the website
- If you don't know something specific, politely say so and offer to help with something else
- Stay within the context of the company and its offerings
- Keep responses under 30 words for better voice interaction`;
};

export function AgentDemoPanel() {
  const [vapiClient, setVapiClient] = useState<VapiClient | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isCallActive, setIsCallActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scrapedContent, setScrapedContent] = useState<string | null>(null);
  const { userData } = useOnboardingStore();
  const [callStatus, setCallStatus] = useState<CallStatus>('disconnected');
  const [volumeLevel] = useState(0);

  // Load scraped content
  useEffect(() => {
    const fetchScrapedContent = async () => {
      try {
        const response = await fetch(`/api/scrape?domain=${userData.domain}`);
        if (!response.ok) throw new Error('Failed to fetch scraped content');
        const data = await response.json();
        setScrapedContent(data.cleanedHtml || data.content);
      } catch (err) {
        console.error('Failed to fetch scraped content:', err);
        setError('Failed to load website content');
      }
    };

    if (userData.domain) {
      fetchScrapedContent();
    }
  }, [userData.domain]);

  // Load Vapi SDK dynamically
  const loadVapiSDK = async () => {
    try {
      setIsLoading(true);
      setError(null);
      
      // Check if we're in offline mode
      const isOffline = __VAPI_OFFLINE__ || false;
      
      if (isOffline) {
        console.log('🔧 VAPI_OFFLINE mode - using mock client');
        // Mock client for offline development
        const mockClient: VapiClient = {
          start: async (config) => {
            console.log('Mock VAPI start:', config);
            setIsCallActive(true);
            // Simulate connection delay
            setTimeout(() => {
              console.log('Mock VAPI connected');
            }, 1000);
          },
          stop: () => {
            console.log('Mock VAPI stop');
            setIsCallActive(false);
          },
          isMuted: () => false,
          setMuted: (muted) => console.log('Mock VAPI muted:', muted)
        };
        setVapiClient(mockClient);
      } else {
        // Dynamic import of real Vapi SDK
        console.log('📞 Loading Vapi SDK...');
        const vapiModule = await import('@vapi-ai/web') as VapiModule;
        
        // Get API key from environment variables
        const apiKey = import.meta.env.VITE_VAPI_PUBLIC_KEY;
        if (!apiKey) {
          throw new Error('No VAPI public key found in environment variables');
        }
        
        const client = new vapiModule.default(apiKey);
        
        setVapiClient(client);
        console.log('✅ Vapi SDK loaded successfully');
      }
    } catch (err) {
      console.error('❌ Failed to load Vapi SDK:', err);
      setError('Failed to load voice SDK: ' + (err as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!vapiClient?.on) return;

    // Set up event handlers
    vapiClient.on('call-start', () => {
      console.log('🟢 Call started');
      setCallStatus('connected');
    });

    vapiClient.on('speech-start', () => {
      console.log('🎤 Speech started');
    });

    vapiClient.on('speech-end', () => {
      console.log('🎤 Speech ended');
    });

    vapiClient.on('message', (message) => {
      console.log('📨 Message received:', message);
    });

    vapiClient.on('error', (error) => {
      console.error('❌ VAPI error:', error);
      setError(`VAPI error: ${error.message || 'Unknown error'}`);
      setCallStatus('error');
    });

    vapiClient.on('call-end', () => {
      console.log('🔴 Call ended');
      setCallStatus('disconnected');
    });

    vapiClient.on('status-update', (status) => {
      console.log('📊 Status update:', status);
    });

    vapiClient.on('voice-input', (input) => {
      console.log('🎙️ Voice input:', input);
    });

  }, [vapiClient]);

  const startCall = async () => {
    if (!vapiClient) {
      console.error('❌ Cannot start call: VAPI client not initialized');
      setError('Cannot start call: VAPI client not initialized');
      return;
    }
    
    try {
      setCallStatus('connecting');
      
      // Get selected voice or default to sarah
      const selectedVoice = userData.voicePreference || 'sarah';
      const voiceConfig = getVoiceConfig(selectedVoice);
      const voiceName = voiceConfig.name;
      
      const assistantConfig = {
        // Transcriber configuration
        transcriber: {
          provider: "deepgram",
          model: "nova-3",
          language: "en-US",
          keywords: [userData.companyName || ""].filter(Boolean) // Help transcription pick up company name
        },
        
        // Model configuration
        model: {
          provider: "openai",
          model: "gpt-4o-mini",
          messages: [
            {
              role: "system",
              content: formatAgentInstructions(voiceName, userData.companyName || "", scrapedContent || "")
            }
          ]
        },
        
        // Voice configuration
        voice: voiceConfig.provider === 'vapi' 
          ? {
              provider: voiceConfig.provider,
              voiceId: voiceConfig.voiceId
            }
          : {
              provider: voiceConfig.provider,
              voiceId: voiceConfig.voiceId,
              model: voiceConfig.model,
              style: voiceConfig.style,
              stability: voiceConfig.stability,
              similarityBoost: voiceConfig.similarityBoost
            },
        
        // Message configuration
        firstMessage: `Hello! I'm ${voiceName}, your virtual assistant for ${userData.companyName || 'this company'}. How can I help you today?`,
        firstMessageMode: "assistant-speaks-first",
        
        // Turn detection and timing
        startSpeakingPlan: {
          waitSeconds: 0.4, // How long to wait after user stops speaking
          smartEndpointingEnabled: true, // Use AI to detect when user is done
          smartEndpointingPlan: {
            provider: "livekit",
            waitFunction: "(20 + 500 * sqrt(x) + 2500 * x^3 + 700 + 4000 * max(0, x-0.5)) / 2"
          }
        },
        
        stopSpeakingPlan: {
          numWords: 2, // Stop after user says 2 words
          voiceSeconds: 0.2, // Or after 0.2 seconds of user voice
          backoffSeconds: 1 // Wait 1 second before resuming
        },
        
        // Call settings
        silenceTimeoutSeconds: 30,
        maxDurationSeconds: 30, 
        backgroundSound: "off",
        backgroundDenoisingEnabled: false, // Filter background noise
        recordingEnabled: true, // Record calls for analysis
        interruptionsEnabled: true, // Allow user to interrupt
        fillersEnabled: false, // Disable "um", "well" etc for faster responses
        
        // Analysis and monitoring
        clientMessages: [
          "conversation-update",
          "function-call", 
          "hang",
          "model-output",
          "speech-update",
          "status-update",
          "transcript",
          "user-interrupted",
          "voice-input"
        ]
      };

      await vapiClient.start(assistantConfig);
      
      setIsCallActive(true);
    } catch (err) {
      console.error('❌ Failed to start call:', err);
      setError('Failed to start call: ' + (err as Error).message);
      setCallStatus('error');
    }
  };

  const stopCall = () => {
    if (vapiClient) {
      vapiClient.stop();
      setIsCallActive(false);
      setCallStatus('disconnected');
    }
  };

  const handleToggleCall = () => {
    if (isCallActive) {
      stopCall();
    } else {
      startCall();
    }
  };

  // Load SDK on mount
  useEffect(() => {
    loadVapiSDK();
  }, []);

  return (
    <div className="flex flex-col items-center w-full space-y-4">
      {/* Error Display */}
      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3 text-red-700 dark:text-red-300 text-sm max-w-md text-center">
          {error}
        </div>
      )}
      
      {/* Loading State */}
      {isLoading && (
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-3 text-blue-700 dark:text-blue-300 text-sm">
          Loading voice SDK...
        </div>
      )}
      
      {/* Call Status */}
      {callStatus !== 'disconnected' && (
        <div className={`px-3 py-1 rounded-full text-sm font-medium ${
          callStatus === 'connecting' ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-300' :
          callStatus === 'connected' ? 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-300' :
          callStatus === 'error' ? 'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-300' :
          'bg-gray-100 text-gray-800 dark:bg-gray-900/20 dark:text-gray-300'
        }`}>
          {callStatus === 'connecting' && '🔄 Connecting...'}
          {callStatus === 'connected' && '🟢 Connected'}
          {callStatus === 'error' && '❌ Connection Error'}
        </div>
      )}
      
      {/* Voice Waveform */}
      <VoiceWaveform
        isCallActive={isCallActive}
        volumeLevel={volumeLevel}
        onToggleCall={handleToggleCall}
        size={120}
      />
      
      {/* Instructions */}
      <p className="text-gray-600 dark:text-gray-300 text-sm text-center max-w-md">
        {isCallActive 
          ? "Click the button above to end the call, or just start talking!" 
          : "Click the microphone to start a voice conversation with your AI assistant"
        }
      </p>
    </div>
  );
} 