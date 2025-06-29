/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run `npm run dev` in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run `npm run deploy` to publish your worker
 *
 * Bind resources to your worker in `wrangler.jsonc`. After adding bindings, a type definition for the
 * `Env` object can be regenerated with `npm run cf-typegen`.
 *
 * Learn more at https://developers.cloudflare.com/workers/
 */

import { Env } from './types';
import { handleDomainLookup } from './handlers/domainLookup';
import { handleSiteScraper } from './handlers/siteScraper';
import { handleGenerateAgent } from './handlers/generateAgent';
import { createAgent } from './handlers/createAgent';
import { createVoiceAgent } from './handlers/createVoiceAgent';
import { serveWidget } from './handlers/serveWidget';

export default {
	async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		const url = new URL(request.url);
		
		// CORS headers for all responses
		const corsHeaders = {
			'Access-Control-Allow-Origin': '*',
			'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
			'Access-Control-Allow-Headers': 'Content-Type',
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
		
		// Health check endpoint
		if (url.pathname === '/health' && request.method === 'GET') {
			return new Response(JSON.stringify({ status: 'ok', timestamp: new Date().toISOString() }), {
				headers: {
					'Content-Type': 'application/json',
					...corsHeaders,
				},
			});
		}
		
		// Default response for unmatched routes
		return new Response(JSON.stringify({ 
			error: 'Not found',
			message: 'Available endpoints: GET /widget.js, GET /api/agent-config, GET /api/lookup, GET /api/scrape, POST /api/generate-agent, POST /api/create-voice-agent, GET /health'
		}), {
			status: 404,
			headers: {
				'Content-Type': 'application/json',
				...corsHeaders,
			},
		});
	},
} satisfies ExportedHandler<Env>;
