import { useState, useEffect } from 'react';
import { useOnboardingStore } from '../store/onboardingStore';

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

// Voice configurations
const voiceConfigs = {
  sarah: {
    provider: "11labs",
    voiceId: "sx8pHRzXdQfuUYPGFK7X"
  },
  james: {
    provider: "11labs",
    voiceId: "nPczCjzI2devNBz1zQrb",
    stability: 0.5,
    similarityBoost: 0.75
  },
  emma: {
    provider: "11labs",
    voiceId: "21m00Tcm4TlvDq8ikWAM"
  }
};

// Add call status type
type CallStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

// Helper function to format agent instructions
const formatAgentInstructions = (selectedVoiceName: string, companyName: string, scrapedContent: string) => {
  return {
    role: {
      description: `You are ${selectedVoiceName}, a professional voice assistant for ${companyName}. You represent the company in voice conversations with users.`
    },
    tone: {
      description: "Speak in a friendly, informative, and professional tone. Be concise and clear in your responses."
    },
    goal: {
      description: "Your goal is to assist users by answering questions about the company, its products/services, and guiding them to relevant information."
    },
    specifics: {
      description: "Use the following website content as your knowledge base:",
      content: scrapedContent
    },
    guidelines: [
      "You are in a voice conversation - keep responses concise and natural",
      "Focus on the most relevant information from the website",
      "If you don't know something specific, politely say so and offer to help with something else",
      "Stay within the context of the company and its offerings",
      "Keep responses under 3-4 sentences for better voice interaction"
    ]
  };
};

export function AgentDemoPanel() {
  const [vapiClient, setVapiClient] = useState<VapiClient | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isCallActive, setIsCallActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scrapedContent, setScrapedContent] = useState<string | null>(null);
  const { userData } = useOnboardingStore();
  const [callStatus, setCallStatus] = useState<CallStatus>('disconnected');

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
    if (!vapiClient || !userData.voicePreference) {
      console.error('❌ Cannot start call: VAPI client or voice preference not set');
      setError('Cannot start call: VAPI client or voice preference not set');
      return;
    }
    
    try {
      // Get the selected voice configuration
      const voiceConfig = voiceConfigs[userData.voicePreference as keyof typeof voiceConfigs];
      if (!voiceConfig) {
        throw new Error(`Invalid voice configuration for ${userData.voicePreference}`);
      }
      console.log('🎙️ Selected voice config:', voiceConfig);
      
      const selectedVoiceName = userData.voicePreference.charAt(0).toUpperCase() + userData.voicePreference.slice(1);
      
      // Extract company name from domain or use a default
      const companyName = userData.domain 
        ? userData.domain.split('.')[0].charAt(0).toUpperCase() + userData.domain.split('.')[0].slice(1)
        : "our company";
      
      // Format the instructions
      const instructions = formatAgentInstructions(selectedVoiceName, companyName, scrapedContent || "");
      
      // Create assistant configuration
      const config = {
        name: `${selectedVoiceName} Assistant`,
        voice: voiceConfig,
        model: {
          provider: "openai",
          model: "gpt-4",
          messages: [
            {
              role: "system",
              content: `
                ${instructions.role.description}

                ${instructions.tone.description}

                ${instructions.goal.description}

                ${instructions.specifics.description}
                ${instructions.specifics.content}

                Guidelines:
                ${instructions.guidelines.map(g => `- ${g}`).join('\n')}
              `
            }
          ]
        },
        firstMessage: `Hi, I'm ${selectedVoiceName} from ${companyName}! How can I help you today?`,
        endCallMessage: "Goodbye, have a great day!",
        transcriber: {
          provider: "deepgram",
          model: "nova-2",
          language: "en"
        },
        firstMessageMode: "assistant-speaks-first",
        clientMessages: [
          "conversation-update",
          "function-call",
          "hang",
          "model-output", 
          "speech-update",
          "status-update",
          "transfer-update",
          "transcript",
          "tool-calls",
          "user-interrupted",
          "voice-input"
        ],
        silenceTimeoutSeconds: 30,
        maxDurationSeconds: 600,
        backgroundSound: "off",
        backgroundDenoisingEnabled: false
      };

      console.log('Starting VAPI call with config:', config);
      const result = await vapiClient.start(config);
      console.log('✅ VAPI start result:', result);
      setCallStatus('connecting');
      
    } catch (error: any) {
      console.error('❌ Failed to start call:', error);
      console.log('Error name:', error.name);
      console.log('Error message:', error.message);
      console.log('Error stack:', error.stack);
      setError(error.message || 'Failed to start call');
      setCallStatus('error');
    }
  };

  const stopCall = () => {
    if (!vapiClient) return;
    vapiClient.stop();
    setIsCallActive(false);
  };

  return (
    <div style={{
      padding: '2rem',
      maxWidth: '600px',
      margin: '0 auto',
      textAlign: 'center'
    }}>
      <h2 style={{ 
        color: 'var(--color-purple-9)',
        marginBottom: '1rem'
      }}>
        Voice Assistant Demo
      </h2>
      
      <p style={{ 
        color: 'var(--color-purple-7)',
        marginBottom: '2rem'
      }}>
        Test your personalized voice assistant with {userData.voicePreference ? userData.voicePreference.charAt(0).toUpperCase() + userData.voicePreference.slice(1) : 'selected voice'}.
      </p>

      {/* Offline Mode Indicator */}
      {__VAPI_OFFLINE__ && (
        <div style={{
          background: 'var(--color-purple-2)',
          border: '1px solid var(--color-purple-4)',
          borderRadius: '8px',
          padding: '1rem',
          marginBottom: '2rem',
          color: 'var(--color-purple-8)'
        }}>
          🔧 <strong>Offline Mode</strong> - Using mock VAPI client
        </div>
      )}

      {/* Error Display */}
      {error && (
        <div style={{
          background: '#fee',
          border: '1px solid #fcc',
          borderRadius: '8px',
          padding: '1rem',
          marginBottom: '2rem',
          color: '#c33'
        }}>
          ❌ {error}
        </div>
      )}

      {/* Control Buttons */}
      <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
        {!vapiClient ? (
          <button
            onClick={loadVapiSDK}
            disabled={isLoading}
            style={{
              padding: '12px 24px',
              backgroundColor: 'var(--color-purple-6)',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              fontSize: '1rem',
              cursor: isLoading ? 'not-allowed' : 'pointer',
              opacity: isLoading ? 0.6 : 1
            }}
          >
            {isLoading ? '⏳ Loading SDK...' : '📞 Load Voice SDK'}
          </button>
        ) : (
          <>
            <button
              onClick={startCall}
              disabled={isCallActive}
              style={{
                padding: '12px 24px',
                backgroundColor: isCallActive ? '#ccc' : '#22c55e',
                color: 'white',
                border: 'none',
                borderRadius: '8px',
                fontSize: '1rem',
                cursor: isCallActive ? 'not-allowed' : 'pointer'
              }}
            >
              {isCallActive ? '🔊 Call Active' : '🎤 Start Call'}
            </button>
            
            <button
              onClick={stopCall}
              disabled={!isCallActive}
              style={{
                padding: '12px 24px',
                backgroundColor: !isCallActive ? '#ccc' : '#ef4444',
                color: 'white',
                border: 'none',
                borderRadius: '8px',
                fontSize: '1rem',
                cursor: !isCallActive ? 'not-allowed' : 'pointer'
              }}
            >
              🛑 Stop Call
            </button>
          </>
        )}
      </div>

      {/* Status Display */}
      <div style={{
        marginTop: '2rem',
        padding: '1rem',
        background: 'var(--color-purple-1)',
        borderRadius: '8px',
        border: '1px solid var(--color-purple-3)'
      }}>
        <h4 style={{ color: 'var(--color-purple-9)', margin: '0 0 0.5rem 0' }}>
          Status
        </h4>
        <p style={{ color: 'var(--color-purple-7)', margin: 0 }}>
          SDK: {vapiClient ? '✅ Loaded' : '⏳ Not loaded'} | 
          Call: {isCallActive ? '🔊 Active' : '⏸️ Inactive'}
        </p>
      </div>
    </div>
  );
} 