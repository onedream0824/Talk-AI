import { createClient } from '@supabase/supabase-js';

interface LinkAgentRequest {
  domain: string;
  tempUserId?: string; // Optional - if not provided, we'll find by domain
}

/**
 * Link an existing anonymous agent to an authenticated user
 * This handles the case where a user created an agent during onboarding
 * but then signed in with a different user ID
 * 
 * UPDATED: Now checks both new voice_agents table and legacy assistants/sites tables
 * and migrates legacy agents to the new system
 */
export async function linkExistingAgent(request: Request, env: any): Promise<Response> {
  try {
    const { domain, tempUserId }: LinkAgentRequest = await request.json();

    // Validate required fields
    if (!domain) {
      return Response.json({ 
        error: 'Missing required field: domain' 
      }, { status: 400 });
    }

    // Get authenticated user from JWT token
    const authHeader = request.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return Response.json({ 
        error: 'Missing or invalid Authorization header' 
      }, { status: 401 });
    }

    // Initialize Supabase with service role for auth verification
    const supabase = createClient(
      env.SUPABASE_URL,
      env.SUPABASE_SERVICE_KEY
    );

    // Verify the JWT token and get user
    const jwt = authHeader.substring(7);
    const { data: { user }, error: authError } = await supabase.auth.getUser(jwt);
    
    if (authError || !user) {
      console.error('Auth verification failed:', authError);
      return Response.json({ 
        error: 'Invalid or expired authentication token' 
      }, { status: 401 });
    }

    console.log('Linking agent for authenticated user:', user.email, 'domain:', domain);

    // STEP 1: Check if user already has an agent for this domain in voice_agents table
    const { data: existingAuthAgent } = await supabase
      .from('voice_agents')
      .select('*')
      .eq('user_id', user.id)
      .eq('domain', domain)
      .single();

    if (existingAuthAgent) {
      console.log('User already has an agent for this domain:', existingAuthAgent.agent_id);
      return Response.json({ 
        success: true,
        linked: false,
        agent: {
          agentId: existingAuthAgent.agent_id,
          assistantId: existingAuthAgent.vapi_assistant_id,
          domain: existingAuthAgent.domain,
          widgetCode: existingAuthAgent.widget_code,
          firstMessage: existingAuthAgent.first_message
        },
        message: 'User already has an agent for this domain'
      });
    }

    // STEP 2: Look for anonymous agent in voice_agents table
    let anonymousAgent;
    
    if (tempUserId) {
      // Look for agent with specific temp user ID
      const { data } = await supabase
        .from('voice_agents')
        .select('*')
        .eq('user_id', tempUserId)
        .eq('domain', domain)
        .single();
      anonymousAgent = data;
    } else {
      // Look for any agent with this domain (most recent)
      const { data } = await supabase
        .from('voice_agents')
        .select('*')
        .eq('domain', domain)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();
      anonymousAgent = data;
    }

    if (anonymousAgent) {
      console.log('Found anonymous agent in voice_agents table:', anonymousAgent.agent_id);

      // Update the agent to link it to the authenticated user
      const { data: updatedAgent, error: updateError } = await supabase
        .from('voice_agents')
        .update({
          user_id: user.id,
          customer_email: user.email,
          updated_at: new Date().toISOString()
        })
        .eq('id', anonymousAgent.id)
        .select('*')
        .single();

      if (updateError) {
        console.error('Failed to link agent:', updateError);
        return Response.json({ 
          error: 'Failed to link agent to user',
          details: updateError.message 
        }, { status: 500 });
      }

      console.log('Successfully linked agent to authenticated user:', {
        agentId: updatedAgent.agent_id,
        userId: user.id,
        userEmail: user.email,
        domain: domain
      });

      return Response.json({
        success: true,
        linked: true,
        agent: {
          agentId: updatedAgent.agent_id,
          assistantId: updatedAgent.vapi_assistant_id,
          domain: updatedAgent.domain,
          widgetCode: updatedAgent.widget_code,
          firstMessage: updatedAgent.first_message,
          voicePreference: updatedAgent.voice_preference,
          plan: updatedAgent.plan
        },
        message: 'Agent successfully linked to authenticated user'
      });
    }

    // STEP 3: Check legacy assistants/sites tables for existing agents
    console.log('No agent found in voice_agents table, checking legacy assistants/sites tables...');

    // First, find sites with matching domain
    const { data: legacySites } = await supabase
      .from('sites')
      .select('*')
      .eq('domain', domain)
      .order('created_at', { ascending: false });

    if (!legacySites || legacySites.length === 0) {
      console.log('No legacy sites found for domain:', domain);
      return Response.json({ 
        error: 'No existing agent found for this domain',
        domain: domain,
        tempUserId: tempUserId
      }, { status: 404 });
    }

    // Find the most recent site with an assistant
    let legacyAgent = null;
    let legacySite = null;

    for (const site of legacySites) {
      const { data: assistant } = await supabase
        .from('assistants')
        .select('*')
        .eq('site_id', site.id)
        .single();

      if (assistant && assistant.assistant_id) {
        legacyAgent = assistant;
        legacySite = site;
        break;
      }
    }

    if (!legacyAgent || !legacySite) {
      console.log('No legacy assistant found for domain:', domain);
      return Response.json({ 
        error: 'No existing agent found for this domain',
        domain: domain,
        tempUserId: tempUserId
      }, { status: 404 });
    }

    console.log('Found legacy agent to migrate:', legacyAgent.assistant_id, 'from site:', legacySite.id);

    // STEP 4: Migrate legacy agent to new voice_agents table
    const migrationTimestamp = Date.now();
    const migratedAgentId = `migrated_${legacySite.domain.replace(/[^a-zA-Z0-9]/g, '_')}_${migrationTimestamp}`;

    // Generate widget code for the migrated agent
    const widgetCode = `<!-- TalkAI Widget -->
<script src="https://cdn.talkai.au/widget.js" data-agent-id="${migratedAgentId}" async></script>`;

    // Insert into voice_agents table
    const { data: migratedAgent, error: migrationError } = await supabase
      .from('voice_agents')
      .insert({
        user_id: user.id,
        agent_id: migratedAgentId,
        vapi_assistant_id: legacyAgent.assistant_id,
        domain: legacySite.domain,
        company_name: legacySite.company_name,
        voice_preference: legacyAgent.voice_preference || 'female',
        first_message: legacyAgent.first_message || `Hi! Welcome to ${legacySite.domain}. How can I help you today?`,
        plan: 'starter', // Default plan for migrated agents
        status: 'active',
        widget_code: widgetCode,
        scraped_content: legacySite.scraped_content,
        customer_email: user.email,
        content_source: 'migration',
        customization: JSON.stringify({
          color: '#667eea',
          position: 'bottom-right',
          theme: 'modern'
        })
      })
      .select('*')
      .single();

    if (migrationError) {
      console.error('Failed to migrate legacy agent:', migrationError);
      return Response.json({ 
        error: 'Failed to migrate legacy agent to new system',
        details: migrationError.message 
      }, { status: 500 });
    }

    console.log('Successfully migrated legacy agent:', {
      legacyAssistantId: legacyAgent.assistant_id,
      newAgentId: migratedAgent.agent_id,
      userId: user.id,
      userEmail: user.email,
      domain: domain
    });

    return Response.json({
      success: true,
      linked: true,
      migrated: true,
      agent: {
        agentId: migratedAgent.agent_id,
        assistantId: migratedAgent.vapi_assistant_id,
        domain: migratedAgent.domain,
        widgetCode: migratedAgent.widget_code,
        firstMessage: migratedAgent.first_message,
        voicePreference: migratedAgent.voice_preference,
        plan: migratedAgent.plan
      },
      message: 'Legacy agent successfully migrated and linked to authenticated user'
    });

  } catch (error: any) {
    console.error('Agent linking error:', error);
    return Response.json({ 
      error: 'Failed to link agent to user', 
      details: error.message 
    }, { status: 500 });
  }
} 