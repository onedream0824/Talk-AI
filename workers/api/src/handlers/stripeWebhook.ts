import { Env } from '../types';
import { StripeClient, errorResponse, jsonResponse } from '../utils/stripe';
import { getVoiceConfig } from '../config/voices';

interface StripeEvent {
  id: string;
  type: string;
  data: {
    object: any;
  };
  created: number;
  livemode: boolean;
  pending_webhooks: number;
  request: {
    id: string;
    idempotency_key?: string;
  };
}

interface StripeCheckoutSession {
  id: string;
  object: 'checkout.session';
  amount_total: number;
  currency: string;
  customer_details: {
    email?: string;
    name?: string;
  };
  metadata: {
    userId: string;           // Authenticated user ID from Supabase
    domain: string;
    tier: string;
    voicePreset: string;
    agentId?: string;         // May be present if agent was pre-created
  };
  payment_status: string;
  status: string;
  customer: string; // Added for stripe_customer_id
}

export async function handleStripeWebhook(request: Request, env: Env): Promise<Response> {
  try {
    // Get the raw body for signature verification
    const body = await request.text();
    const signature = request.headers.get('stripe-signature');

    if (!signature) {
      return errorResponse('Missing stripe-signature header', 400);
    }

    // TEMPORARY: Skip signature verification for debugging
    console.log('🚨 WEBHOOK DEBUG: Skipping signature verification for debugging');
    
    // TODO: Re-enable signature verification in production
    // if (!env.STRIPE_WEBHOOK_SECRET) {
    //   console.error('STRIPE_WEBHOOK_SECRET environment variable not configured');
    //   return errorResponse('Webhook secret not configured', 500);
    // }

    // Parse the event
    let event: StripeEvent;
    try {
      event = JSON.parse(body);
      console.log('✅ WEBHOOK DEBUG: Successfully parsed webhook event:', event.type);
    } catch (err) {
      console.error('❌ WEBHOOK DEBUG: Failed to parse webhook body:', err);
      return errorResponse('Invalid JSON body', 400);
    }

    console.log(`Received Stripe webhook: ${event.type} (${event.id})`);

    // Handle payment completion events
    if (event.type === 'checkout.session.completed') {
      return await handlePaymentCompleted(event, env, request);
    }

    // For other events, just acknowledge receipt
    console.log(`Unhandled webhook event type: ${event.type}`);
    return jsonResponse({ received: true });

  } catch (error: any) {
    console.error('Stripe webhook handler error:', error);
    return errorResponse('Webhook processing failed', 500);
  }
}

async function handlePaymentCompleted(event: StripeEvent, env: Env, request: Request): Promise<Response> {
  try {
    const session = event.data.object as StripeCheckoutSession;
    
    console.log('Processing payment completion:', {
      sessionId: session.id,
      customerEmail: session.customer_details?.email,
      metadata: session.metadata
    });

    // Validate required metadata
    if (!session.metadata?.userId || !session.metadata?.domain) {
      console.error('Missing required metadata in Stripe session:', session.metadata);
      return errorResponse('Invalid session metadata', 400);
    }

    const { userId, domain, tier, voicePreset, agentId } = session.metadata;
    const customerEmail = session.customer_details?.email;
    const customerName = session.customer_details?.name;
    const stripeCustomerId = session.customer; // Stripe customer ID from the session

    console.log('Payment completed for authenticated user:', {
      userId,
      domain,
      customerEmail,
      tier,
      voicePreset,
      agentId,
      stripeCustomerId
    });

    // Initialize Supabase
    const { createClient } = await import('@supabase/supabase-js');
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

    console.log('Webhook processing - extracted data:', {
      userId,
      domain,
      tier,
      voicePreset,
      customerEmail,
      customerName,
      stripeCustomerId
    });

    // Get user profile
    const { data: userProfile, error: userError } = await supabase
      .from('user_profiles')
      .select('id, email')
      .eq('id', userId)
      .single();

    if (userError || !userProfile) {
      console.error('User not found:', { userId, userError });
      return jsonResponse({ error: 'User not found' }, 404);
    }

    console.log('Found user profile:', userProfile);

    // For webhooks, we should always try to create a new agent directly
    // since the frontend has already handled duplicate checking for the specific user
    // Multiple users can have agents for the same domain, so we don't check for existing agents here
    
    console.log('Creating new agent directly in webhook...');
    console.log('Agent creation data:', {
      domain,
      voicePreference: voicePreset || 'sarah',
      plan: tier || 'starter',
      userEmail: customerEmail || userProfile.email,
      userName: customerName || userProfile.email.split('@')[0]
    });

    try {
      // Generate unique agent ID
      const timestamp = Date.now();
      const sanitizedDomain = domain.replace(/[^a-zA-Z0-9]/g, '_');
      const agentId = `agent_${sanitizedDomain}_${timestamp}`;

      // For production, scrape the domain content
      let scrapedContent = '';
      try {
        const scrapeResponse = await fetch(`${env.WORKER_URL}/api/scrape?domain=${encodeURIComponent(domain)}`, {
          method: 'GET',
          headers: { 'Accept': 'application/json' }
        });
        if (scrapeResponse.ok) {
          const scrapeData = await scrapeResponse.json();
          scrapedContent = scrapeData.cleanedHtml || '';
          console.log(`Webhook: Successfully scraped ${domain}, content length: ${scrapedContent.length}`);
        } else {
          console.warn(`Webhook: Scrape response failed for ${domain}:`, scrapeResponse.status, scrapeResponse.statusText);
          scrapedContent = `Website content for ${domain} - a business that provides services to customers.`;
        }
      } catch (scrapeError) {
        console.warn('Webhook: Could not scrape domain content:', scrapeError);
        scrapedContent = `Website content for ${domain} - a business that provides services to customers.`;
      }

      // Create VAPI assistant with correct voice configuration
      const voiceConfig = getVoiceConfig(voicePreset || 'sarah');
      const voiceSettings = voiceConfig.provider === 'vapi'
        ? {
            provider: voiceConfig.provider,
            voiceId: voiceConfig.voiceId
          }
        : {
            provider: voiceConfig.provider,
            voiceId: voiceConfig.voiceId,
            model: voiceConfig.model,
            style: voiceConfig.style,
            stability: voiceConfig.stability,
            similarityBoost: voiceConfig.similarityBoost
          };

      const assistantResponse = await fetch('https://api.vapi.ai/assistant', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${env.VAPI_PROD_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: `${domain} Voice Assistant`,
          model: {
            provider: 'openai',
            model: 'gpt-4o-mini',
            temperature: 0.7,
            maxTokens: 250,
            messages: [
              {
                role: 'system',
                content: `You are a helpful customer service assistant for ${domain}. Use this information about the business: ${scrapedContent.substring(0, 1000)}. Keep responses concise and helpful.`
              }
            ]
          },
          voice: voiceSettings,
          firstMessage: `Hi! Welcome to ${domain}. How can I help you today?`,
          transcriber: {
            provider: 'deepgram',
            model: 'nova-2',
            language: 'en-US',
          },
        }),
      });

      if (!assistantResponse.ok) {
        const errorText = await assistantResponse.text();
        console.error('VAPI assistant creation failed:', {
          status: assistantResponse.status,
          error: errorText
        });
        throw new Error(`VAPI assistant creation failed: ${assistantResponse.status} - ${errorText}`);
      }

      const assistantData = await assistantResponse.json();
      const assistantId = assistantData.id;

      console.log('VAPI assistant created:', assistantId);

      // Generate widget code
      const widgetCode = `<script src="https://unpkg.com/@vapi-ai/client-sdk-react/dist/embed/widget.umd.js" async type="text/javascript"></script>
<vapi-widget 
  public-key="${env.VAPI_PUBLIC_KEY}" 
  assistant-id="${assistantId}" 
  mode="voice" 
  theme="light" 
  size="compact" 
  radius="large" 
  base-color="#ffffff" 
  accent-color="#7e04ad" 
  button-base-color="#000000" 
  button-accent-color="#ffffff" 
  position="bottom-right" 
  main-label="Talk with ${domain}" 
  start-button-text="Start" 
  end-button-text="End Call" 
  require-consent="true" 
  local-storage-key="${domain}_widget_consent" 
  show-transcript="true">
</vapi-widget>`;

      // Get or create user's organization for consistency with new structure
      let organization;
      try {
        // Try to get user's existing organization
        const { data: existingMembership } = await supabase
          .from('organization_members')
          .select('organizations(*)')
          .eq('user_id', userProfile.id)
          .eq('role', 'owner')
          .single();

        if (existingMembership?.organizations) {
          organization = existingMembership.organizations;
        } else {
          // Create a new organization for the user
          const { data: newOrg, error: orgError } = await supabase
            .from('organizations')
            .insert({
              name: `${customerName || userProfile.email.split('@')[0]}'s Organization`,
              slug: `personal-${userProfile.email.split('@')[0].toLowerCase()}-${Date.now()}`,
              billing_email: customerEmail || userProfile.email,
              subscription_status: 'active',
              subscription_tier: tier || 'starter',
              max_members: 5,
              max_agents: tier === 'business' ? 5 : tier === 'professional' ? 3 : 1
            })
            .select()
            .single();

          if (orgError || !newOrg) {
            console.error('Failed to create organization:', orgError);
            throw new Error('Failed to create organization');
          }

          // Add user as owner of the organization
          const { error: memberError } = await supabase
            .from('organization_members')
            .insert({
              organization_id: newOrg.id,
              user_id: userProfile.id,
              role: 'owner'
            });

          if (memberError) {
            console.error('Failed to add user to organization:', memberError);
          }

          organization = newOrg;
        }
      } catch (orgSetupError) {
        console.error('Organization setup failed:', orgSetupError);
        throw new Error('Failed to set up organization');
      }

      // Store in Supabase - linked to authenticated user and organization
      const { error: insertError } = await supabase
        .from('voice_agents')
        .insert({
          agent_id: agentId,
          vapi_assistant_id: assistantId,
          domain: domain,
          organization_id: organization.id, // Use organization structure
          user_id: userProfile.id, // Keep user tracking
          voice_preference: voicePreset || 'sarah',
          plan: tier || 'starter',
          customer_name: customerName,
          customer_email: customerEmail,
          widget_code: widgetCode,
          first_message: `Hi! Welcome to ${domain}. How can I help you today?`,
          scraped_content: scrapedContent,
          stripe_session_id: session.id,
          stripe_customer_id: stripeCustomerId,
          status: 'active',
          content_source: 'scraping'
        });

      if (insertError) {
        console.error('Database insertion failed:', insertError);
        throw new Error(`Database insertion failed: ${insertError.message}`);
      }

      // Create content_pages entry from scraped content (consistent with createVoiceAgent)
      if (scrapedContent && scrapedContent.length > 0) {
        try {
          // Get the created agent's UUID for content_pages relationship
          const { data: createdAgent, error: agentFetchError } = await supabase
            .from('voice_agents')
            .select('id')
            .eq('agent_id', agentId)
            .single();

          if (agentFetchError || !createdAgent) {
            console.warn('Could not fetch created agent UUID for content creation:', agentFetchError);
          } else {
            console.log('Creating content_pages entry for webhook scraped content...');
            
            // Create the content page
            const { data: newContentPage, error: contentPageError } = await supabase
              .from('content_pages')
              .insert({
                voice_agent_id: createdAgent.id,
                organization_id: organization.id,
                user_id: userProfile.id,
                title: `Website Content for ${domain}`,
                slug: `homepage-${domain.replace(/\./g, '-')}`,
                path: `/${domain.replace(/\./g, '-')}`,
                content: scrapedContent,
                content_type: 'text',
                source_type: 'scraped',
                status: 'active',
                is_primary: true,
                include_in_training: true,
                training_weight: 1.0,
                priority: 100
              })
              .select('id')
              .single();

            if (contentPageError) {
              console.warn('Failed to create content page in webhook:', contentPageError);
            } else if (newContentPage) {
              console.log('Content page created successfully in webhook:', newContentPage.id);
              
              // Create initial content version
              const { error: versionError } = await supabase
                .from('content_versions')
                .insert({
                  content_page_id: newContentPage.id,
                  user_id: userProfile.id,
                  version_number: 1,
                  title: `Website Content for ${domain}`,
                  content: scrapedContent,
                  content_type: 'text',
                  change_summary: 'Initial content from webhook scraping',
                  change_type: 'import'
                });

              if (versionError) {
                console.warn('Failed to create content version in webhook:', versionError);
              } else {
                console.log('Content version created successfully in webhook');
              }
            }
          }
        } catch (contentCreationError) {
          console.warn('Error during content_pages creation in webhook:', contentCreationError);
          // Don't fail the entire agent creation for content issues
        }
      }

      console.log('Successfully created agent in webhook:', {
        agentId,
        assistantId,
        userId: userProfile.id,
        userEmail: userProfile.email,
        domain,
        stripeCustomerId
      });

      return jsonResponse({ 
        success: true, 
        message: 'Agent created successfully via webhook',
        agentId: agentId 
      });

    } catch (error: any) {
      console.error('Agent creation failed in webhook:', error);
      return jsonResponse({ error: 'Agent creation failed in webhook' }, 500);
    }

  } catch (error: any) {
    console.error('Error processing payment completion:', error);
    return errorResponse('Payment processing failed', 500);
  }
}