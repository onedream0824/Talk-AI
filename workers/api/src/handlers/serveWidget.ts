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
  const scripts = document.querySelectorAll('script[data-agent]');
  const currentScript = scripts[scripts.length - 1];
  const agentId = currentScript.getAttribute('data-agent');
  
  if (!agentId) {
    console.error('TalkAI Widget: Missing data-agent attribute');
    return;
  }
  
  // Load the actual widget with agent configuration
  loadWidget(agentId);
  
  async function loadWidget(agentId) {
    try {
      // Get agent configuration
      const configResponse = await fetch(\`/api/agent-config?agentId=\${agentId}\`);
      const config = await configResponse.json();
      
      if (!config.success) {
        console.error('TalkAI Widget: Failed to load agent configuration');
        return;
      }
      
      // Initialize VAPI with the configuration
      const vapiScript = document.createElement('script');
      vapiScript.src = 'https://cdn.jsdelivr.net/npm/@vapi-ai/web@latest/dist/index.js';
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
    
    // Initialize VAPI
    const vapi = new window.Vapi(config.vapiPublicKey);
    
    let isCallActive = false;
    
    chatButton.addEventListener('click', async () => {
      if (isCallActive) {
        // End call
        vapi.stop();
        chatButton.innerHTML = '🎤';
        chatButton.style.background = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
        isCallActive = false;
      } else {
        // Start call
        try {
          await vapi.start({
            assistantId: config.assistantId,
            assistantOverrides: {
              firstMessage: config.firstMessage || \`Hi! I'm the voice assistant for \${config.domain}. How can I help you today?\`
            }
          });
          chatButton.innerHTML = '⏹️';
          chatButton.style.background = 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)';
          isCallActive = true;
        } catch (error) {
          console.error('Failed to start voice call:', error);
          alert('Sorry, there was an issue starting the voice chat. Please try again.');
        }
      }
    });
    
    // Handle VAPI events
    vapi.on('call-start', () => {
      console.log('Voice call started');
      isCallActive = true;
    });
    
    vapi.on('call-end', () => {
      console.log('Voice call ended');
      chatButton.innerHTML = '🎤';
      chatButton.style.background = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
      isCallActive = false;
    });
    
    vapi.on('error', (error) => {
      console.error('VAPI error:', error);
      chatButton.innerHTML = '🎤';
      chatButton.style.background = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
      isCallActive = false;
    });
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
      vapiPublicKey: env.VAPI_PUBLIC_KEY, // Your public VAPI key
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
  
  // For demo purposes, return a mock configuration
  if (agentId.startsWith('agent_') || agentId.startsWith('demo_')) {
    return {
      agentId,
      vapiAssistantId: 'demo-assistant-id',
      domain: 'example.com',
      userEmail: 'demo@example.com',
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