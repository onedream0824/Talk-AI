import React, { useEffect, useRef } from 'react';

interface VapiWidgetPreviewProps {
  settings: {
    mode: string;
    theme: string;
    baseColor: string;
    accentColor: string;
    buttonBaseColor: string;
    buttonAccentColor: string;
    position: string;
    radius: string;
    size: string;
    mainLabel: string;
    startButtonText: string;
    endButtonText: string;
    publicKey: string;
    assistantId: string;
    requireConsent: boolean;
    localStorageKey: string;
    showTranscript: boolean;
  };
}

export default function VapiWidgetPreview({ settings }: VapiWidgetPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!settings.assistantId) return;

    console.log('🚀 Creating VAPI widget following exact documentation pattern...');
    console.log('Settings:', settings);

    // Clean up any existing widgets and scripts
    const existingWidget = document.querySelector('vapi-widget');
    if (existingWidget) {
      console.log('🧹 Removing existing widget');
      existingWidget.remove();
    }

    const existingScript = document.querySelector('script[src*="@vapi-ai/client-sdk-react"]');
    if (existingScript) {
      console.log('🧹 Removing existing script');
      existingScript.remove();
    }

    // Generate the complete widget HTML as per VAPI docs
    const widgetHTML = `
      <vapi-widget
        public-key="${settings.publicKey}"
        assistant-id="${settings.assistantId}"
        mode="${settings.mode}"
        theme="${settings.theme}"
        position="${settings.position}"
        size="${settings.size}"
        radius="${settings.radius}"
        base-color="${settings.baseColor}"
        accent-color="${settings.accentColor}"
        button-base-color="${settings.buttonBaseColor}"
        button-accent-color="${settings.buttonAccentColor}"
        main-label="${settings.mainLabel}"
        start-button-text="${settings.startButtonText}"
        end-button-text="${settings.endButtonText}"
        voice-empty-message="Powered by Talk AI"
        require-consent="${settings.requireConsent}"
        local-storage-key="${settings.localStorageKey}"
        show-transcript="${settings.showTranscript}"
      ></vapi-widget>
    `;

    // Insert widget HTML into the body (following docs pattern)
    document.body.insertAdjacentHTML('beforeend', widgetHTML);
    console.log('📍 Widget HTML added to body');

    // Now add the script (following exact docs pattern)
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/@vapi-ai/client-sdk-react/dist/embed/widget.umd.js';
    script.async = true;
    script.type = 'text/javascript';

    script.onload = () => {
      console.log('✅ VAPI script loaded successfully');
      
      // Add event listeners to the widget after script loads
      const widget = document.querySelector('vapi-widget');
      if (widget) {
        widget.addEventListener('ready', () => {
          console.log('🎉 VAPI Widget is ready!');
        });

        widget.addEventListener('error', (event: any) => {
          console.error('❌ VAPI Widget error:', event.detail);
        });

        widget.addEventListener('call-start', () => {
          console.log('📞 Call started');
        });

        widget.addEventListener('call-end', () => {
          console.log('📞 Call ended');
        });

        // Check widget state after initialization
        setTimeout(() => {
          const computedStyle = window.getComputedStyle(widget);
          console.log('🔍 Widget initialized with style:', {
            display: computedStyle.display,
            position: computedStyle.position,
            visibility: computedStyle.visibility,
            opacity: computedStyle.opacity,
            zIndex: computedStyle.zIndex
          });
        }, 1000);
      }
    };

    script.onerror = (error) => {
      console.error('❌ VAPI script failed to load:', error);
    };

    document.head.appendChild(script);
    console.log('📜 VAPI script added to head');

    // Cleanup function
    return () => {
      console.log('🧹 Cleaning up widget and script');
      const widgetToRemove = document.querySelector('vapi-widget');
      if (widgetToRemove) {
        widgetToRemove.remove();
      }
      const scriptToRemove = document.querySelector('script[src*="@vapi-ai/client-sdk-react"]');
      if (scriptToRemove) {
        scriptToRemove.remove();
      }
    };
  }, [
    // Recreate widget on ANY setting change for now
    settings.assistantId,
    settings.publicKey,
    settings.mode,
    settings.theme,
    settings.position,
    settings.size,
    settings.radius,
    settings.baseColor,
    settings.accentColor,
    settings.buttonBaseColor,
    settings.buttonAccentColor,
    settings.mainLabel,
    settings.startButtonText,
    settings.endButtonText,
    settings.requireConsent,
    settings.localStorageKey,
    settings.showTranscript
  ]);

  // This component doesn't render anything visible - widget is added to body
  return null;
} 