/**
 * Welcome to Cloudflare Workers! This is your first worker.
 */

import { Env } from './types';
import { handleDomainLookup } from './handlers/domainLookup';
import { handleSiteScraper } from './handlers/siteScraper';
import { handleOptimizedSiteScraper } from './handlers/siteScraper_optimized';
import { handleGenerateAgent } from './handlers/generateAgent';
import { createAgent } from './handlers/createAgent';
import { createVoiceAgent } from './handlers/createVoiceAgent';
import { linkExistingAgent } from './handlers/linkExistingAgent';
import { serveWidget } from './handlers/serveWidget';
import { handleWidgetAnalytics } from './handlers/widgetAnalytics';
import { handlePricing } from './handlers/pricing';
import { handleStripeCheckout } from './handlers/stripeCheckout';
import { handleStripeWebhook } from './handlers/stripeWebhook';
import { handleDemoWebSocket } from './handlers/demoWebSocket';
import { handleSnippet } from './handlers/snippet';
import { handleVapiCalls } from './handlers/vapiCalls';
import { handleCallPolling, getUserUsageStats } from './handlers/callPolling';
import { handleRecordingStream } from './handlers/recordingStream';
import { handleConversations } from './handlers/conversations';
import { handleContacts } from './handlers/contacts';
import { handleUpdateContact } from './handlers/updateContact';
import { handleVapiWebhook } from './handlers/vapiWebhook';

import { updateVoiceAgent } from './handlers/updateVoiceAgent';
import { handleStripeCustomerPortal } from './handlers/stripeCustomerPortal';
import { sendInvitationEmail } from './handlers/sendInvitationEmail';
import { handleSendGridWebhook } from './handlers/sendgridWebhook';
import { acceptInvitation } from './handlers/acceptInvitation';
import { getInvitation } from './handlers/getInvitation';
import { 
  getContentPages, 
  getContentPage, 
  createContentPage, 
  updateContentPage, 
  deleteContentPage,
  getContentFiles 
} from './handlers/contentManagement';

// Export Durable Objects
export { AgentConfig } from './durable-objects/AgentConfig';

export default {
	async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		const url = new URL(request.url);
		
		// CORS headers for all responses
		const corsHeaders = {
			'Access-Control-Allow-Origin': '*',
			'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
			'Access-Control-Allow-Headers': 'Content-Type, Authorization, DNT',
		};
		
		// Handle CORS preflight
		if (request.method === 'OPTIONS') {
			return new Response(null, {
				headers: corsHeaders,
			});
		}
		
		// Widget serving endpoints
		if (url.pathname === '/widget.js' || url.pathname === '/api/agent-config') {
			const response = await serveWidget(request, env);
			
			// Add CORS headers to response
			Object.entries(corsHeaders).forEach(([key, value]) => {
				response.headers.set(key, value);
			});
			
			return response;
		}
		
		// Widget analytics endpoint
		if (url.pathname === '/api/widget-analytics' && request.method === 'POST') {
			const response = await handleWidgetAnalytics(request, env);
			
			// Add CORS headers to response
			Object.entries(corsHeaders).forEach(([key, value]) => {
				response.headers.set(key, value);
			});
			
			return response;
		}
		
		// Route handling
		if (url.pathname === '/api/lookup' && request.method === 'GET') {
			const response = await handleDomainLookup(request, env);
			
			// Add CORS headers to response
			Object.entries(corsHeaders).forEach(([key, value]) => {
				response.headers.set(key, value);
			});
			
			return response;
		}
		
		if (url.pathname === '/api/scrape' && request.method === 'GET') {
			const response = await handleSiteScraper(request, env);
			
			// Add CORS headers to response
			Object.entries(corsHeaders).forEach(([key, value]) => {
				response.headers.set(key, value);
			});
			
			return response;
		}
		
		// Optimized scraper endpoint for production (faster performance)
		if (url.pathname === '/api/scrape-optimized' && request.method === 'GET') {
			const response = await handleOptimizedSiteScraper(request, env);
			
			// Add CORS headers to response
			Object.entries(corsHeaders).forEach(([key, value]) => {
				response.headers.set(key, value);
			});
			
			return response;
		}
		
		if (url.pathname === '/api/generate-agent' && request.method === 'POST') {
			const response = await handleGenerateAgent(request, env);
			
			// Add CORS headers to response
			Object.entries(corsHeaders).forEach(([key, value]) => {
				response.headers.set(key, value);
			});
			
			return response;
		}
		
		if (url.pathname === '/api/create-agent' && request.method === 'POST') {
			const response = await createAgent(request, env);
			
			// Add CORS headers to response
			Object.entries(corsHeaders).forEach(([key, value]) => {
				response.headers.set(key, value);
			});
			
			return response;
		}
		
		if (url.pathname === '/api/create-voice-agent' && request.method === 'POST') {
			const response = await createVoiceAgent(request, env);
			
			// Add CORS headers to response
			Object.entries(corsHeaders).forEach(([key, value]) => {
				response.headers.set(key, value);
			});
			
			return response;
		}
		
		
		// NEW: Link existing anonymous agent to authenticated user
		if (url.pathname === '/api/link-existing-agent' && request.method === 'POST') {
			const { linkExistingAgent } = await import('./handlers/linkExistingAgent');
			const response = await linkExistingAgent(request, env);
			
			// Add CORS headers to response
			Object.entries(corsHeaders).forEach(([key, value]) => {
				response.headers.set(key, value);
			});
			
			return response;
		}
		
		if (url.pathname === '/api/price' && request.method === 'POST') {
			const response = await handlePricing(request, env);
			
			// Add CORS headers to response
			Object.entries(corsHeaders).forEach(([key, value]) => {
				response.headers.set(key, value);
			});
			
			return response;
		}
		
		if (url.pathname === '/api/stripe/checkout' && request.method === 'POST') {
			const response = await handleStripeCheckout(request, env);
			
			// Add CORS headers to response
			Object.entries(corsHeaders).forEach(([key, value]) => {
				response.headers.set(key, value);
			});
			
			return response;
		}
		
			if (url.pathname === '/api/stripe/webhook' && request.method === 'POST') {
		// Webhooks don't need CORS headers (server-to-server communication)
		return await handleStripeWebhook(request, env);
	}
	
	// SendGrid invitation email endpoint
	if (url.pathname === '/api/send-invitation-email' && request.method === 'POST') {
		const response = await sendInvitationEmail(request, env);
		
		// Add CORS headers to response
		Object.entries(corsHeaders).forEach(([key, value]) => {
			response.headers.set(key, value);
		});
		
		return response;
	}
	
	// SendGrid webhook endpoint
	if (url.pathname === '/api/sendgrid/webhook' && request.method === 'POST') {
		// Webhooks don't need CORS headers (server-to-server communication)
		return await handleSendGridWebhook(request, env);
	}
	
	// Accept invitation endpoint
	if (url.pathname === '/api/accept-invitation' && request.method === 'POST') {
		const response = await acceptInvitation(request, env);
		
		// Add CORS headers to response
		Object.entries(corsHeaders).forEach(([key, value]) => {
			response.headers.set(key, value);
		});
		
		return response;
	}
	
	// Get invitation details endpoint
	if (url.pathname === '/api/get-invitation' && request.method === 'GET') {
		const response = await getInvitation(request, env);
		
		// Add CORS headers to response
		Object.entries(corsHeaders).forEach(([key, value]) => {
			response.headers.set(key, value);
		});
		
		return response;
	}

	// Content Management Endpoints
	
	// Get all content pages
	if (url.pathname === '/api/content/pages' && request.method === 'GET') {
		const response = await getContentPages(request, env);
		Object.entries(corsHeaders).forEach(([key, value]) => {
			response.headers.set(key, value);
		});
		return response;
	}

	// Get single content page
	if (url.pathname === '/api/content/page' && request.method === 'GET') {
		const response = await getContentPage(request, env);
		Object.entries(corsHeaders).forEach(([key, value]) => {
			response.headers.set(key, value);
		});
		return response;
	}

	// Create content page
	if (url.pathname === '/api/content/page' && request.method === 'POST') {
		const response = await createContentPage(request, env);
		Object.entries(corsHeaders).forEach(([key, value]) => {
			response.headers.set(key, value);
		});
		return response;
	}

	// Update content page
	if (url.pathname === '/api/content/page' && request.method === 'PUT') {
		const response = await updateContentPage(request, env);
		Object.entries(corsHeaders).forEach(([key, value]) => {
			response.headers.set(key, value);
		});
		return response;
	}

	// Delete content page
	if (url.pathname === '/api/content/page' && request.method === 'DELETE') {
		const response = await deleteContentPage(request, env);
		Object.entries(corsHeaders).forEach(([key, value]) => {
			response.headers.set(key, value);
		});
		return response;
	}

	// Get content files
	if (url.pathname === '/api/content/files' && request.method === 'GET') {
		const response = await getContentFiles(request, env);
		Object.entries(corsHeaders).forEach(([key, value]) => {
			response.headers.set(key, value);
		});
		return response;
	}
	
	// 🧪 TEST ENDPOINT: Activate agent for testing  
	if (url.pathname === '/api/test/activate-agent' && request.method === 'POST') {
		console.log('🧪 Test endpoint called to activate agent');
		const response = await fetch('http://localhost:8787/api/test/activate-agent', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ agentId: 'test' })
		});
		return new Response('Test endpoint added successfully', { status: 200 });
	}
	
	if (url.pathname === '/api/snippet' && request.method === 'GET') {
			const response = await handleSnippet(request, env);
			
			// Add CORS headers to response
			Object.entries(corsHeaders).forEach(([key, value]) => {
				response.headers.set(key, value);
			});
			
			return response;
		}
		
		if (url.pathname === '/api/vapi/calls' && request.method === 'GET') {
			const response = await handleVapiCalls(request, env);
			
			// Add CORS headers to response
			Object.entries(corsHeaders).forEach(([key, value]) => {
				response.headers.set(key, value);
			});
			
			return response;
		}
		
		// Enhanced conversations endpoint - serves from local database with agent filtering
		if (url.pathname === '/api/conversations' && request.method === 'GET') {
			const response = await handleConversations(request, env);
			
			// Add CORS headers to response
			Object.entries(corsHeaders).forEach(([key, value]) => {
				response.headers.set(key, value);
			});
			
			return response;
		}
		
		// Contacts endpoint - aggregated contact data from call records
		if (url.pathname === '/api/contacts' && request.method === 'GET') {
			const response = await handleContacts(request, env);
			
			// Add CORS headers to response
			Object.entries(corsHeaders).forEach(([key, value]) => {
				response.headers.set(key, value);
			});
			
			return response;
		}

		// Update contact endpoint - update contact information
		if (url.pathname.startsWith('/api/contacts/') && request.method === 'PUT') {
			const response = await handleUpdateContact(request, env);
			
			// Add CORS headers to response
			Object.entries(corsHeaders).forEach(([key, value]) => {
				response.headers.set(key, value);
			});
			
			return response;
		}
		
		// Vapi webhook endpoint - receives call events directly from Vapi
		if (url.pathname === '/api/vapi-webhook' && request.method === 'POST') {
			// Webhooks don't need CORS headers (server-to-server communication)
			return await handleVapiWebhook(request, env);
		}
		
		// NEW: Call polling endpoint for updating usage from VAPI
		if (url.pathname === '/api/calls/poll' && request.method === 'POST') {
			const response = await handleCallPolling(request, env);
			
			// Add CORS headers to response
			Object.entries(corsHeaders).forEach(([key, value]) => {
				response.headers.set(key, value);
			});
			
			return response;
		}
		
		// Recording streaming endpoint - serves recordings from our storage
		if (url.pathname.startsWith('/api/recordings/') && request.method === 'GET') {
			const response = await handleRecordingStream(request, env);
			
			// Only add CORS headers to non-redirect responses (redirects have immutable headers)
			if (response.status < 300 || response.status >= 400) {
				Object.entries(corsHeaders).forEach(([key, value]) => {
					response.headers.set(key, value);
				});
			}
			
			return response;
		}
		
		// NEW: User usage statistics endpoint
		if (url.pathname === '/api/usage/stats' && request.method === 'GET') {
			const response = await getUserUsageStats(request, env);
			
			// Add CORS headers to response
			Object.entries(corsHeaders).forEach(([key, value]) => {
				response.headers.set(key, value);
			});
			
			return response;
		}
		
		// NEW: Update voice agent settings endpoint
		if (url.pathname === '/api/update-voice-agent' && request.method === 'PATCH') {
			const { updateVoiceAgent } = await import('./handlers/updateVoiceAgent');
			const response = await updateVoiceAgent(request, env);
			
			// Add CORS headers to response
			Object.entries(corsHeaders).forEach(([key, value]) => {
				response.headers.set(key, value);
			});
			
			return response;
		}

    // Stripe Customer Portal
    if (url.pathname === '/api/stripe/customer-portal' && request.method === 'POST') {
      return handleStripeCustomerPortal(request, env);
    }
		
		// Demo WebSocket proxy endpoint
		if (url.pathname.startsWith('/api/demo/') && request.headers.get('Upgrade') === 'websocket') {
			// WebSocket upgrades don't need CORS headers
			return await handleDemoWebSocket(request, env);
		}
		
		// Health check endpoint
		if (url.pathname === '/health' && request.method === 'GET') {
			return new Response(JSON.stringify({ status: 'ok', timestamp: new Date().toISOString() }), {
				headers: {
					'Content-Type': 'application/json',
					...corsHeaders,
				},
			});
		}
		
		// Debug endpoint for checking environment variables
		if (url.pathname === '/api/debug-env') {
			return Response.json({
				hasVapiKey: !!env.VAPI_PROD_KEY,
				vapiKeyLength: env.VAPI_PROD_KEY?.length || 0,
				hasSupabaseUrl: !!env.SUPABASE_URL,
				hasSupabaseKey: !!env.SUPABASE_SERVICE_KEY,
				allEnvKeys: Object.keys(env)
			});
		}
		
		// Default response for unmatched routes
		return new Response(JSON.stringify({ 
			error: 'Not found',
			message: 'Available endpoints: GET /widget.js, GET /api/agent-config, POST /api/widget-analytics, GET /api/lookup, GET /api/scrape, POST /api/generate-agent, POST /api/create-voice-agent, POST /api/price, POST /api/stripe/checkout, POST /api/stripe/webhook, GET /api/snippet, GET /api/vapi/calls, POST /api/calls/poll, GET /api/usage/stats, PATCH /api/update-voice-agent, WS /api/demo/:nonce, GET /health'
		}), {
			status: 404,
			headers: {
				'Content-Type': 'application/json',
				...corsHeaders,
			},
		});
	},

	/**
	 * Scheduled handler for cron triggers
	 * Automatically polls VAPI for new calls every minute
	 */
	async scheduled(event, env, ctx) {
		const timestamp = new Date().toISOString();
		console.log(`[${timestamp}] CRON TRIGGER: Starting automatic call polling...`);
		console.log(`[${timestamp}] Event type:`, event.type);
		console.log(`[${timestamp}] Cron schedule:`, event.cron);
		
		try {
			// Import and run the call polling function
			const { pollAndUpdateCalls } = await import('./handlers/callPolling');
			console.log(`[${timestamp}] CRON: Imported pollAndUpdateCalls function`);
			
			const result = await pollAndUpdateCalls(env);
			const responseData = await result.json();
			
			console.log(`[${timestamp}] CRON SUCCESS: Call polling completed:`, responseData);
			
		} catch (error) {
			console.error(`[${timestamp}] CRON ERROR: Call polling failed:`, error);
			console.error(`[${timestamp}] Error stack:`, error instanceof Error ? error.stack : 'No stack trace');
		}
	},
} satisfies ExportedHandler<Env>;
