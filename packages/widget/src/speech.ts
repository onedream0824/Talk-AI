/**
 * Web Speech API wrapper for keyword detection and voice activation
 */

interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList;
  resultIndex: number;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlternative;
  length: number;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultList {
  [index: number]: SpeechRecognitionResult;
  length: number;
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  serviceURI: string;
  grammars: any; // SpeechGrammarList not widely supported
  start(): void;
  stop(): void;
  abort(): void;
  addEventListener(type: 'result', listener: (event: SpeechRecognitionEvent) => void): void;
  addEventListener(type: 'error', listener: (event: Event) => void): void;
  addEventListener(type: 'start' | 'end' | 'soundstart' | 'soundend' | 'speechstart' | 'speechend', listener: (event: Event) => void): void;
}

declare global {
  interface Window {
    SpeechRecognition: {
      new(): SpeechRecognition;
    };
    webkitSpeechRecognition: {
      new(): SpeechRecognition;
    };
  }
}

export interface SpeechConfig {
  keywords: string[];
  language: string;
  continuous: boolean;
  interimResults: boolean;
  confidenceThreshold: number;
}

export class SpeechDetector {
  private recognition: SpeechRecognition | null = null;
  private config: SpeechConfig;
  private isListening: boolean = false;
  private eventListeners: Map<string, Function[]> = new Map();

  constructor(config: Partial<SpeechConfig> = {}) {
    this.config = {
      keywords: ['hey assistant', 'voice chat', 'start call'],
      language: 'en-US',
      continuous: true,
      interimResults: true,
      confidenceThreshold: 0.7,
      ...config
    };
  }

  /**
   * Check if Web Speech API is supported
   */
  static isSupported(): boolean {
    return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  /**
   * Initialize speech recognition
   */
  initialize(): boolean {
    if (!SpeechDetector.isSupported()) {
      console.warn('Web Speech API not supported in this browser');
      return false;
    }

    try {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      this.recognition = new SpeechRecognition();

      this.recognition.continuous = this.config.continuous;
      this.recognition.interimResults = this.config.interimResults;
      this.recognition.lang = this.config.language;
      this.recognition.maxAlternatives = 3;

      this.setupEventListeners();
      return true;
    } catch (error) {
      console.error('Failed to initialize speech recognition:', error);
      return false;
    }
  }

  /**
   * Start listening for keywords
   */
  async startListening(): Promise<void> {
    if (!this.recognition) {
      throw new Error('Speech recognition not initialized');
    }

    if (this.isListening) {
      return;
    }

    try {
      this.recognition.start();
      this.isListening = true;
      this.emit('listening-started');
    } catch (error) {
      console.error('Failed to start speech recognition:', error);
      throw error;
    }
  }

  /**
   * Stop listening for keywords
   */
  stopListening(): void {
    if (!this.recognition || !this.isListening) {
      return;
    }

    try {
      this.recognition.stop();
      this.isListening = false;
      this.emit('listening-stopped');
    } catch (error) {
      console.error('Failed to stop speech recognition:', error);
    }
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<SpeechConfig>): void {
    this.config = { ...this.config, ...newConfig };

    if (this.recognition) {
      this.recognition.lang = this.config.language;
      this.recognition.continuous = this.config.continuous;
      this.recognition.interimResults = this.config.interimResults;
    }
  }

  /**
   * Check if currently listening
   */
  isCurrentlyListening(): boolean {
    return this.isListening;
  }

  /**
   * Set up speech recognition event listeners
   */
  private setupEventListeners(): void {
    if (!this.recognition) return;

    this.recognition.addEventListener('result', (event: SpeechRecognitionEvent) => {
      this.handleSpeechResult(event);
    });

    this.recognition.addEventListener('error', (event: any) => {
      console.error('Speech recognition error:', event.error);
      this.emit('error', event.error);
      this.isListening = false;
    });

    this.recognition.addEventListener('start', () => {
      console.log('Speech recognition started');
      this.isListening = true;
      this.emit('listening-started');
    });

    this.recognition.addEventListener('end', () => {
      console.log('Speech recognition ended');
      this.isListening = false;
      this.emit('listening-stopped');

      // Auto-restart if continuous mode is enabled
      if (this.config.continuous && this.isListening) {
        setTimeout(() => {
          this.startListening().catch(console.error);
        }, 100);
      }
    });

    this.recognition.addEventListener('soundstart', () => {
      this.emit('sound-start');
    });

    this.recognition.addEventListener('soundend', () => {
      this.emit('sound-end');
    });

    this.recognition.addEventListener('speechstart', () => {
      this.emit('speech-start');
    });

    this.recognition.addEventListener('speechend', () => {
      this.emit('speech-end');
    });
  }

  /**
   * Handle speech recognition results
   */
  private handleSpeechResult(event: SpeechRecognitionEvent): void {
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const transcript = result[0].transcript.toLowerCase().trim();
      const confidence = result[0].confidence;

      // Emit transcript event
      this.emit('transcript', {
        transcript,
        confidence,
        isFinal: result.isFinal
      });

      // Check for keyword matches only on final results with sufficient confidence
      if (result.isFinal && confidence >= this.config.confidenceThreshold) {
        const matchedKeyword = this.findKeywordMatch(transcript);
        if (matchedKeyword) {
          this.emit('keyword-detected', {
            keyword: matchedKeyword,
            transcript,
            confidence
          });
        }
      }
    }
  }

  /**
   * Find matching keyword in transcript
   */
  private findKeywordMatch(transcript: string): string | null {
    for (const keyword of this.config.keywords) {
      if (transcript.includes(keyword.toLowerCase())) {
        return keyword;
      }
    }
    return null;
  }

  /**
   * Add event listener
   */
  on(event: string, callback: Function): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event)!.push(callback);
  }

  /**
   * Remove event listener
   */
  off(event: string, callback: Function): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      const index = listeners.indexOf(callback);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    }
  }

  /**
   * Emit event to listeners
   */
  private emit(event: string, ...args: any[]): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.forEach(callback => {
        try {
          callback(...args);
        } catch (error) {
          console.error('Error in speech event listener:', error);
        }
      });
    }
  }

  /**
   * Cleanup and destroy
   */
  destroy(): void {
    this.stopListening();
    this.eventListeners.clear();
    this.recognition = null;
  }
}

/**
 * Create a speech detector instance
 */
export function createSpeechDetector(config?: Partial<SpeechConfig>): SpeechDetector {
  return new SpeechDetector(config);
} 