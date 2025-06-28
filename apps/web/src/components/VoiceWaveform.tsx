import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Mic, MicOff, Loader2 } from 'lucide-react';

interface VoiceWaveformProps {
  isCallActive: boolean;
  volumeLevel?: number;
  onToggleCall: () => void;
  size?: number;
}

export const VoiceWaveform: React.FC<VoiceWaveformProps> = ({
  isCallActive,
  volumeLevel = 0,
  onToggleCall,
  size = 80, // Increase to a more reasonable size that will actually be smaller on screen
}) => {
  const [status, setStatus] = useState<'idle' | 'connecting' | 'active'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [hovered, setHovered] = useState(false);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isCallActive) {
      setStatus('active');
      intervalRef.current = setInterval(() => {
        setElapsed(prev => prev + 1);
      }, 1000);
    } else {
      setStatus('idle');
      setElapsed(0);
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    }
  }, [isCallActive]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="flex items-center justify-center w-full">
      <motion.button
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          background: 'linear-gradient(135deg, #1a202c, #2d3748)',
          border: 'none',
          padding: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.2)',
          cursor: 'pointer',
          outline: 'none'
        }}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={onToggleCall}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {status === 'connecting' ? (
          <Loader2 
            className="animate-spin text-white" 
            size={size * 0.4}
          />
        ) : status === 'active' ? (
          hovered ? (
            <MicOff 
              className="text-white" 
              size={size * 0.4}
            />
          ) : (
            <div className="text-white text-xs font-medium">
              {formatTime(elapsed)}
            </div>
          )
        ) : (
          <Mic 
            className="text-white" 
            size={size * 0.4}
          />
        )}
      </motion.button>
    </div>
  );
}; 