import React, { useEffect } from 'react';

interface TalkAIWidgetProps {
  agentId: string;
  color?: string;
  position?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
  theme?: 'light' | 'dark' | 'auto';
}

export function TalkAIWidget({ 
  agentId, 
  color = '#007bff', 
  position = 'bottom-right',
  theme = 'auto'
}: TalkAIWidgetProps) {
  useEffect(() => {
    // Load widget script
    const script = document.createElement('script');
    script.src = 'https://cdn.talkai.io/widget/1.0.0/widget.js';
    script.setAttribute('data-agent-id', agentId);
    script.setAttribute('data-color', color);
    script.setAttribute('data-position', position);
    script.setAttribute('data-theme', theme);
    script.crossOrigin = 'anonymous';
    script.integrity = 'sha384-2wryY7G2bx0KaqJcujRCKHo5bgr4ZZyDeLAQ96wR9UyDExNrVRM+mFZsy/LpwxgS';
    document.head.appendChild(script);
    
    // CSS is embedded in the JavaScript bundle
    
    return () => {
      script.remove();
    };
  }, [agentId, color, position, theme]);
  
  return null; // Widget renders itself
}