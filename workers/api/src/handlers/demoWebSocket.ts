import { Env } from '../types';
import { validateNonce } from '../utils/hmac';
import { getClientId, isRateLimited, createRateLimitResponse } from '../utils/rateLimit';

/**
 * Handle WebSocket proxy for demo assistant
 * Route: /api/demo/:nonce
 */
export async function handleDemoWebSocket(request: Request, env: Env): Promise<Response> {
  try {
    // Extract nonce from URL path
    const url = new URL(request.url);
    const pathParts = url.pathname.split('/');
    const nonce = pathParts[pathParts.length - 1]; // Last part is the nonce
    
    if (!nonce) {
      return new Response('Missing nonce parameter', { status: 400 });
    }

    // Check if this is a WebSocket upgrade request
    const upgradeHeader = request.headers.get('Upgrade');
    if (upgradeHeader !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 400 });
    }

    // Validate environment variables
    if (!env.HMAC_SECRET) {
      console.error('HMAC_SECRET not configured');
      return new Response('Server configuration error', { status: 500 });
    }

    if (!env.DEMO_ASSISTANT_ID) {
      console.error('DEMO_ASSISTANT_ID not configured');
      return new Response('Server configuration error', { status: 500 });
    }

    if (!env.CACHE) {
      console.error('KV namespace not configured');
      return new Response('Server configuration error', { status: 500 });
    }

    // Rate limiting check
    const clientId = getClientId(request);
    const rateLimited = await isRateLimited(
      env.CACHE,
      clientId,
      'demo-websocket',
      10, // 10 requests
      30  // per 30 seconds
    );

    if (rateLimited) {
      return createRateLimitResponse(30);
    }

    // Validate nonce
    const nonceValidation = await validateNonce(env.HMAC_SECRET, nonce);
    if (!nonceValidation.valid) {
      if (nonceValidation.expired) {
        return new Response('Nonce expired', { status: 401 });
      }
      return new Response('Invalid nonce', { status: 401 });
    }

    // Create WebSocket pair
    const webSocketPair = new WebSocketPair();
    const [client, server] = Object.values(webSocketPair);

    // Accept the WebSocket connection
    server.accept();

    // Connect to VAPI WebSocket
    const vapiWsUrl = `wss://api.vapi.ai/ws/assistants/${env.DEMO_ASSISTANT_ID}`;
    const vapiWs = new WebSocket(vapiWsUrl);

    // Set up proxy between client and VAPI
    setupWebSocketProxy(server, vapiWs);

    // Set up TTL timeout (30 seconds)
    const timeoutId = setTimeout(() => {
      server.close(1000, 'Session timeout');
      vapiWs.close(1000, 'Session timeout');
    }, 30000);

    // Clean up timeout when connections close
    const cleanup = () => {
      clearTimeout(timeoutId);
    };

    server.addEventListener('close', cleanup);
    vapiWs.addEventListener('close', cleanup);

    return new Response(null, {
      status: 101,
      webSocket: client,
    });

  } catch (error) {
    console.error('Demo WebSocket error:', error);
    return new Response('Internal server error', { status: 500 });
  }
}

/**
 * Set up bidirectional proxy between client and VAPI WebSocket
 */
function setupWebSocketProxy(clientWs: WebSocket, vapiWs: WebSocket) {
  // Forward messages from client to VAPI
  clientWs.addEventListener('message', (event) => {
    try {
      if (vapiWs.readyState === WebSocket.OPEN) {
        vapiWs.send(event.data);
      }
    } catch (error) {
      console.error('Error forwarding message to VAPI:', error);
    }
  });

  // Forward messages from VAPI to client
  vapiWs.addEventListener('message', (event) => {
    try {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(event.data);
      }
    } catch (error) {
      console.error('Error forwarding message to client:', error);
    }
  });

  // Handle client WebSocket close
  clientWs.addEventListener('close', (event) => {
    try {
      if (vapiWs.readyState === WebSocket.OPEN) {
        vapiWs.close(event.code, event.reason);
      }
    } catch (error) {
      console.error('Error closing VAPI WebSocket:', error);
    }
  });

  // Handle VAPI WebSocket close
  vapiWs.addEventListener('close', (event) => {
    try {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.close(event.code, event.reason);
      }
    } catch (error) {
      console.error('Error closing client WebSocket:', error);
    }
  });

  // Handle client WebSocket error
  clientWs.addEventListener('error', (event) => {
    console.error('Client WebSocket error:', event);
    try {
      if (vapiWs.readyState === WebSocket.OPEN) {
        vapiWs.close(1011, 'Client error');
      }
    } catch (error) {
      console.error('Error closing VAPI WebSocket on client error:', error);
    }
  });

  // Handle VAPI WebSocket error
  vapiWs.addEventListener('error', (event) => {
    console.error('VAPI WebSocket error:', event);
    try {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.close(1011, 'Upstream error');
      }
    } catch (error) {
      console.error('Error closing client WebSocket on VAPI error:', error);
    }
  });
} 