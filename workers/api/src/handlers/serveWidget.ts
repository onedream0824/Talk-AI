interface AgentConfig {
  agentId: string;
  vapiAssistantId: string;
  domain: string;
  userEmail: string;
  plan: string;
  voicePreference: string;
  customization?: {
    color?: string;
    position?: string;
    theme?: string;
  };
}

export async function serveWidget(request: Request, env: any): Promise<Response> {
  const url = new URL(request.url);
  
  // If requesting the widget script
  if (url.pathname === '/widget.js') {
    return serveWidgetScript(env);
  }
  
  // If requesting agent configuration
  if (url.pathname === '/api/agent-config') {
    const agentId = url.searchParams.get('agentId');
    if (!agentId) {
      return Response.json({ error: 'Missing agentId parameter' }, { status: 400 });
    }
    
    return getAgentConfig(agentId, env);
  }
  
  return Response.json({ error: 'Widget endpoint not found' }, { status: 404 });
}

async function serveWidgetScript(env: any): Promise<Response> {
  // This would serve the actual widget JavaScript file
  // For now, we'll return a simple script that loads the real widget
  const widgetScript = `
(function() {
  // Get agent ID from script tag
  const scripts = document.querySelectorAll('script[data-agent], script[data-agent-id]');
  const currentScript = scripts[scripts.length - 1];
  
  if (!currentScript) {
    console.error('TalkAI Widget: No script tag with data-agent or data-agent-id found');
    return;
  }
  
  const agentId = currentScript.getAttribute('data-agent') || currentScript.getAttribute('data-agent-id');
  
  if (!agentId) {
    console.error('TalkAI Widget: Missing data-agent attribute');
    return;
  }
  
  // Load the actual widget with agent configuration
  loadWidget(agentId);
  
  async function loadWidget(agentId) {
    try {
      // Get agent configuration from TalkAI API (use same origin as widget script)
      const scriptSrc = currentScript.src || document.currentScript?.src;
      const apiBase = scriptSrc ? new URL(scriptSrc).origin : 'http://localhost:8787';
      const configUrl = \`\${apiBase}/api/agent-config?agentId=\${agentId}\`;
      
      console.log('🔍 TalkAI Widget Debug Info:');
      console.log('- Agent ID:', agentId);
      console.log('- Script Source:', scriptSrc);
      console.log('- API Base:', apiBase);
      console.log('- Config URL:', configUrl);
      
      const configResponse = await fetch(configUrl);
      console.log('- Config Response Status:', configResponse.status);
      
      if (!configResponse.ok) {
        console.error('TalkAI Widget: Failed to fetch agent config, status:', configResponse.status);
        const errorText = await configResponse.text();
        console.error('Error response:', errorText);
        return;
      }
      
      const config = await configResponse.json();
      console.log('- Config Response:', config);
      
      if (!config.success) {
        console.error('TalkAI Widget: Failed to load agent configuration');
        return;
      }
      
      // Initialize VAPI with the configuration using the HTML script tag version
      const vapiScript = document.createElement('script');
      vapiScript.src = 'https://cdn.jsdelivr.net/gh/VapiAI/html-script-tag@latest/dist/assets/index.js';
      vapiScript.defer = true;
      vapiScript.async = true;
      vapiScript.onerror = () => {
        console.error('Failed to load VAPI HTML script tag SDK from CDN');
      };
      vapiScript.onload = () => initializeVapiWidget(config);
      document.head.appendChild(vapiScript);
      
    } catch (error) {
      console.error('TalkAI Widget: Failed to initialize', error);
    }
  }
  
  function initializeVapiWidget(config) {
    // Create widget container
    const widgetContainer = document.createElement('div');
    widgetContainer.id = 'talkai-widget';
    widgetContainer.style.cssText = \`
      position: fixed;
      bottom: 20px;
      right: 20px;
      z-index: 9999;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    \`;
    document.body.appendChild(widgetContainer);
    
    // Create chat button
    const chatButton = document.createElement('button');
    chatButton.style.cssText = \`
      width: 60px;
      height: 60px;
      border-radius: 50%;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      border: none;
      color: white;
      font-size: 24px;
      cursor: pointer;
      box-shadow: 0 4px 12px rgba(0,0,0,0.2);
      transition: all 0.3s ease;
      display: flex;
      align-items: center;
      justify-content: center;
    \`;
    chatButton.innerHTML = '🎤';
    chatButton.title = 'Start voice chat';
    
    // Add hover effects
    chatButton.addEventListener('mouseenter', () => {
      chatButton.style.transform = 'scale(1.1)';
      chatButton.style.boxShadow = '0 6px 20px rgba(0,0,0,0.3)';
    });
    
    chatButton.addEventListener('mouseleave', () => {
      chatButton.style.transform = 'scale(1)';
      chatButton.style.boxShadow = '0 4px 12px rgba(0,0,0,0.2)';
    });
    
    widgetContainer.appendChild(chatButton);
    
    // Check if VAPI SDK is available (could be either Vapi class or vapiSDK object)
    if (!window.Vapi && (!window.vapiSDK || !window.vapiSDK.run)) {
      console.error('VAPI SDK not loaded - neither Vapi class nor vapiSDK found');
      return;
    }
    
    console.log('🔍 Debugging VAPI initialization');
    console.log('Config received from API:', config);
    console.log('vapiApiKey:', config.vapiApiKey);
    console.log('assistantId:', config.assistantId);
    console.log('firstMessage:', config.firstMessage);
    
    // Ensure we have required fields
    if (!config.vapiApiKey) {
      console.error('❌ Missing vapiApiKey in config');
      return;
    }
    
    if (!config.assistantId) {
      console.error('❌ Missing assistantId in config');
      return;
    }

    try {
      // Initialize VAPI - try both approaches based on what's available
      let vapi;
      
      if (window.Vapi) {
        // Web SDK approach
        console.log('Using VAPI Web SDK approach');
        vapi = new window.Vapi(config.vapiApiKey);
      } else if (window.vapiSDK && window.vapiSDK.run) {
        // HTML script tag approach
        console.log('Using VAPI HTML script tag approach');
        vapi = window.vapiSDK.run({
          apiKey: config.vapiApiKey,
          assistant: config.assistantId,
          config: {
            // Hide the default button since we're using custom UI
            position: "bottom-right",
            offset: "-1000px",
            width: "1px",
            height: "1px"
          }
        });
      } else {
        throw new Error('No VAPI SDK found');
      }
      
      console.log('✅ VAPI client created:', vapi);
      window.talkaiVapi = vapi;

      if (vapi && typeof vapi.on === 'function') {
        // Set up event listeners for VAPI
        vapi.on('call-start', () => {
          console.log('🎙️ VAPI call started');
          window.talkaiWidget && window.talkaiWidget.setCallState('active');
        });

        vapi.on('call-end', () => {
          console.log('📞 VAPI call ended');
          window.talkaiWidget && window.talkaiWidget.setCallState('idle');
        });

        vapi.on('error', (error) => {
          console.error('❌ VAPI error:', error);
          window.talkaiWidget && window.talkaiWidget.setCallState('error');
        });
      }

    } catch (error) {
      console.error('❌ Failed to initialize VAPI:', error);
      return;
    }
    
    // Custom button functionality
    let isCallActive = false;
    
    chatButton.addEventListener('click', async () => {
      const vapi = window.talkaiVapi;
      
      if (!vapi) {
        console.error('❌ VAPI instance not found');
        return;
      }
      
      if (isCallActive) {
        // End call
        try {
          if (vapi.stop) {
            vapi.stop();
          }
        } catch (error) {
          console.error('Failed to stop voice call:', error);
        }
      } else {
        // Start call
        try {
          if (vapi.start) {
            // For Web SDK, pass assistant config
            if (window.Vapi) {
              await vapi.start({
                assistant: config.assistantId,
                assistantOverrides: {
                  firstMessage: config.firstMessage
                }
              });
            } else {
              // For HTML script tag SDK, just pass assistant ID
              await vapi.start(config.assistantId);
            }
          }
        } catch (error) {
          console.error('Failed to start voice call:', error);
          alert('Sorry, there was an issue starting the voice chat. Please try again.');
        }
      }
    });
    
    // Update button state based on call status
    if (window.talkaiVapi && window.talkaiVapi.on) {
      window.talkaiVapi.on('call-start', () => {
        chatButton.innerHTML = '⏹️';
        chatButton.style.background = 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)';
        isCallActive = true;
      });

      window.talkaiVapi.on('call-end', () => {
        chatButton.innerHTML = '🎤';
        chatButton.style.background = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
        isCallActive = false;
      });

      window.talkaiVapi.on('error', (error) => {
        console.error('VAPI error:', error);
        chatButton.innerHTML = '🎤';
        chatButton.style.background = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
        isCallActive = false;
      });
    }
    
    // Expose global widget control functions for testing and manual control
    window.talkaiWidget = {
      open: async () => {
        if (!isCallActive && vapi && vapi.start) {
          try {
            if (window.Vapi) {
              await vapi.start({
                assistant: config.assistantId,
                assistantOverrides: {
                  firstMessage: config.firstMessage
                }
              });
            } else {
              await vapi.start(config.assistantId);
            }
            return true;
          } catch (error) {
            console.error('Failed to start call:', error);
            return false;
          }
        }
        return false;
      },
      close: () => {
        if (isCallActive && vapi && vapi.stop) {
          vapi.stop();
          return true;
        }
        return false;
      },
      toggle: async () => {
        if (isCallActive) {
          return window.talkaiWidget.close();
        } else {
          return await window.talkaiWidget.open();
        }
      },
      isActive: () => isCallActive,
      isWidgetOpen: () => isCallActive, // Alias for test compatibility
      getConfig: () => ({
        agentId: config.agentId,
        assistantId: config.assistantId,
        domain: config.domain,
        firstMessage: config.firstMessage,
        customization: config.customization,
        isActive: isCallActive
      }),
      getCurrentSession: () => isCallActive ? { 
        id: 'active-session',
        agentId: config.agentId,
        startTime: new Date().toISOString(),
        status: 'active'
      } : null,
      isSessionActive: () => isCallActive,
      setCallState: (state) => {
        console.log('Call state updated:', state);
        // This method is called by VAPI SDK for state management
      },
      show: () => {
        if (chatButton) {
          chatButton.style.display = 'block';
        }
      },
      hide: () => {
        if (chatButton) {
          chatButton.style.display = 'none';
        }
      },
      // Event system for compatibility
      on: (eventName, callback) => {
        if (vapi && vapi.on) {
          vapi.on(eventName, callback);
        }
      },
      off: (eventName, callback) => {
        if (vapi && vapi.off) {
          vapi.off(eventName, callback);
        }
      }
    };
    
    console.log('✅ TalkAI Widget initialized successfully!');
  }
})();
`;

  return new Response(widgetScript, {
    headers: {
      'Content-Type': 'application/javascript',
      'Cache-Control': 'public, max-age=3600', // Cache for 1 hour
      'Access-Control-Allow-Origin': '*'
    }
  });
}

async function getAgentConfig(agentId: string, env: any): Promise<Response> {
  try {
    // Look up agent configuration from database
    const agentConfig = await lookupAgentConfig(agentId, env.DB);
    
    if (!agentConfig) {
      return Response.json({ 
        success: false, 
        error: 'Agent not found' 
      }, { status: 404 });
    }
    
    // Return configuration needed for the widget
    return Response.json({
      success: true,
      agentId: agentConfig.agentId,
      assistantId: agentConfig.vapiAssistantId,
      domain: agentConfig.domain,
      vapiApiKey: env.VAPI_PUBLIC_KEY, // Use PUBLIC key for client-side widget
      firstMessage: generateFirstMessage(agentConfig.domain),
      customization: agentConfig.customization || {
        color: '#667eea',
        position: 'bottom-right',
        theme: 'modern'
      }
    });
    
  } catch (error) {
    console.error('Error getting agent config:', error);
    return Response.json({ 
      success: false, 
      error: 'Failed to load agent configuration' 
    }, { status: 500 });
  }
}

async function lookupAgentConfig(agentId: string, db: any): Promise<AgentConfig | null> {
  // This would query your database for the agent configuration
  // For now, we'll simulate it
  console.log('Looking up agent config for:', agentId);
  
  // Example D1 SQL:
  // const result = await db.prepare(`
  //   SELECT * FROM agents WHERE agent_id = ?
  // `).bind(agentId).first();
  // 
  // return result ? {
  //   agentId: result.agent_id,
  //   vapiAssistantId: result.vapi_assistant_id,
  //   domain: result.domain,
  //   userEmail: result.user_email,
  //   plan: result.plan,
  //   voicePreference: result.voice_preference,
  //   customization: result.customization ? JSON.parse(result.customization) : undefined
  // } : null;
  
  // For demo purposes, return a mock configuration for known agent IDs
  if (agentId.startsWith('agent_') || agentId.startsWith('demo_') || agentId === 'f5d852d4-f4f3-45d0-8eab-d414317372f5') {
    return {
      agentId,
      vapiAssistantId: 'f5d852d4-f4f3-45d0-8eab-d414317372f5', // Use a valid VAPI assistant ID
      domain: 'talkai-demo.com',
      userEmail: 'demo@talkai.com',
      plan: 'starter',
      voicePreference: 'sarah'
    };
  }
  
  return null;
}

function generateFirstMessage(domain: string): string {
  const domainName = domain.replace(/^www\./, '').replace(/\.(com|org|net|io)$/, '');
  return `Hi! I'm the voice assistant for ${domainName}. How can I help you today?`;
} 