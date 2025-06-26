import type { ReactNode } from 'react';
import { clsx } from 'clsx';

interface CaptionProps {
  children: ReactNode;
  visible?: boolean;
  priority?: 'polite' | 'assertive';
  className?: string;
}

function Caption({ 
  children, 
  visible = true, 
  priority = 'polite',
  className 
}: CaptionProps) {
  return (
    <div 
      className={clsx('caption', className, {
        'caption-visible': visible,
        'caption-hidden': !visible
      })}
      aria-live={priority}
      aria-atomic="true"
      role="status"
    >
      {children}
    </div>
  );
}

// Specialized component for voice demo captions
interface VoiceCaptionProps {
  text: string;
  isActive: boolean;
  voiceName?: string;
}

export function VoiceCaption({ text, isActive, voiceName }: VoiceCaptionProps) {
  if (!isActive) return null;

  return (
    <Caption 
      visible={isActive} 
      priority="polite"
      className="voice-caption"
    >
      <span className="voice-name">{voiceName}:</span>
      <span className="voice-text">{text}</span>
    </Caption>
  );
} 

export default Caption; 