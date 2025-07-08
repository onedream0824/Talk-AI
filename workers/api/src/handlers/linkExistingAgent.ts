import { createClient } from '@supabase/supabase-js';

interface LinkAgentRequest {
  domain: string;
  tempUserId?: string; // Optional - if not provided, we'll find by domain
}

/**
 * Link an existing anonymous agent to an authenticated user
 * This handles the case where a user created an agent during onboarding
 * but then signed in with a different user ID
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

    // Check if user already has an agent for this domain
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

    // Find anonymous agent for this domain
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

    if (!anonymousAgent) {
      return Response.json({ 
        error: 'No existing agent found for this domain',
        domain: domain,
        tempUserId: tempUserId
      }, { status: 404 });
    }

    console.log('Found anonymous agent to link:', anonymousAgent.agent_id);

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

  } catch (error: any) {
    console.error('Agent linking error:', error);
    return Response.json({ 
      error: 'Failed to link agent to user', 
      details: error.message 
    }, { status: 500 });
  }
} 