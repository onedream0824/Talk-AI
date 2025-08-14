import { createClient } from '@supabase/supabase-js';

interface OrganizationStatsResponse {
  totalMinutes: number;
  minuteLimit: number;
  usagePercentage: number;
  subscriptionPlan: string;
  // Credit system fields
  actualMinutes?: number;
  usageCredit?: number;
  netMinutes?: number;
  totalConversations: number;
  totalContacts: number;
  avgDurationAcrossAllAgents: number;
  conversationGrowth: number;
  contactGrowth: number;
  minutesGrowth: number;
  totalAgents: number;
  activeAgents: number;
  recentConversations: Array<{
    id: string;
    agentDomain: string;
    duration: number;
    timestamp: string;
    type: 'webCall' | 'inboundPhoneCall' | 'outboundPhoneCall';
  }>;
  agentConversationCounts: { [agentDomain: string]: number };
}

export async function getOrganizationStats(request: Request, env: any): Promise<Response> {
  try {
    console.log('🔍 [OrganizationStats] Starting request...');
    
    // Create Supabase client
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
    
    // Get the authorization header
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Authorization required' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Invalid token' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Get user's organization
    const { data: orgMember, error: orgError } = await supabase
      .from('organization_members')
      .select(`
        organization_id,
        organizations!inner (
          id,
          name,
          subscription_tier,
          minute_limit
        )
      `)
      .eq('user_id', user.id)
      .single();

    if (orgError || !orgMember) {
      return new Response(JSON.stringify({ error: 'Organization not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const organizationId = orgMember.organization_id;
    const organization = Array.isArray(orgMember.organizations) 
      ? orgMember.organizations[0] 
      : orgMember.organizations;

    console.log('📊 [OrganizationStats] Organization:', { 
      id: organizationId, 
      name: organization.name,
      tier: organization.subscription_tier 
    });

    // Get current month usage using existing RPC
    const { data: usageData, error: usageError } = await supabase
      .rpc('get_organization_current_usage', { org_id: organizationId });

    console.log('💾 [OrganizationStats] Usage data:', { usageData, usageError });

    if (usageError) {
      console.error('Error getting usage data:', usageError);
      return new Response(JSON.stringify({ error: 'Failed to get usage data' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Get all voice agents for this organization
    const { data: agents, error: agentsError } = await supabase
      .from('voice_agents')
      .select('id, domain, status')
      .eq('organization_id', organizationId);

    if (agentsError) {
      console.error('Error getting agents:', agentsError);
      return new Response(JSON.stringify({ error: 'Failed to get agents' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Get conversation stats for current month from call_records table
    const currentMonth = new Date().toISOString().slice(0, 7); // YYYY-MM format
    const agentIds = agents?.map(a => a.id) || [];
    
    const { data: conversationStats, error: conversationError } = await supabase
      .from('call_records')
      .select('voice_agent_id, duration_seconds, call_type, created_at')
      .in('voice_agent_id', agentIds)
      .gte('created_at', `${currentMonth}-01`)
      .lt('created_at', `${getNextMonth(currentMonth)}-01`);

    if (conversationError) {
      console.error('Error getting conversation stats:', conversationError);
      return new Response(JSON.stringify({ error: 'Failed to get conversation stats' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    console.log('🤖 [OrganizationStats] Agents:', { count: agents?.length || 0, agents });

    // Get contact data from call_records for current month (need customer info for deduplication)
    const { data: contactStats, error: contactError } = await supabase
      .from('call_records')
      .select('voice_agent_id, customer_email, customer_name, call_id, created_at')
      .in('voice_agent_id', agentIds)
      .gte('created_at', `${currentMonth}-01`)
      .lt('created_at', `${getNextMonth(currentMonth)}-01`);

    console.log('📞 [OrganizationStats] Contact raw records:', { 
      rawRecords: contactStats?.length || 0, 
      contactError,
      currentMonth,
      sampleRecord: contactStats?.[0] // Show first record to see what fields exist
    });

    if (contactError) {
      console.error('Error getting contact stats:', contactError);
      return new Response(JSON.stringify({ error: 'Failed to get contact stats' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Get previous month data for growth calculations
    const previousMonth = getPreviousMonth(currentMonth);
    
    const { data: prevConversations, error: prevConvError } = await supabase
      .from('call_records')
      .select('voice_agent_id')
      .in('voice_agent_id', agentIds)
      .gte('created_at', `${previousMonth}-01`)
      .lt('created_at', `${currentMonth}-01`);

    const { data: prevContacts, error: prevContactError } = await supabase
      .from('call_records')
      .select('voice_agent_id, customer_email, customer_name, call_id')
      .in('voice_agent_id', agentIds)
      .gte('created_at', `${previousMonth}-01`)
      .lt('created_at', `${currentMonth}-01`);

    // Deduplicate contacts using the same logic as contacts.ts
    const uniqueContacts = new Set();
    const uniquePrevContacts = new Set();

    // Count unique contacts for current month (only records with customer info)
    contactStats?.forEach(record => {
      // Only count as contact if we have customer email or name
      if (record.customer_email || record.customer_name) {
        const contactKey = record.customer_email || record.customer_name;
        uniqueContacts.add(contactKey);
        
        // Debug first few contacts
        if (uniqueContacts.size <= 3) {
          console.log(`🔍 Contact found:`, {
            customer_email: record.customer_email,
            customer_name: record.customer_name,
            contactKey
          });
        }
      }
    });

    // Count unique contacts for previous month (only records with customer info)
    prevContacts?.forEach(record => {
      // Only count as contact if we have customer email or name
      if (record.customer_email || record.customer_name) {
        const contactKey = record.customer_email || record.customer_name;
        uniquePrevContacts.add(contactKey);
      }
    });

    // Calculate stats
    const totalConversations = conversationStats?.length || 0;
    const totalContacts = uniqueContacts.size;
    const prevTotalConversations = prevConversations?.length || 0;
    const prevTotalContacts = uniquePrevContacts.size;

    console.log('📊 [OrganizationStats] Calculated stats:', {
      totalConversations,
      totalContacts,
      uniqueContactKeys: Array.from(uniqueContacts).slice(0, 3) // Show first 3 for debugging
    });

    // Calculate growth percentages
    const conversationGrowth = prevTotalConversations > 0 
      ? ((totalConversations - prevTotalConversations) / prevTotalConversations) * 100 
      : 0;
    const contactGrowth = prevTotalContacts > 0 
      ? ((totalContacts - prevTotalContacts) / prevTotalContacts) * 100 
      : 0;

    // Calculate average duration across all agents
    const totalDuration = conversationStats?.reduce((sum, conv) => sum + (conv.duration_seconds || 0), 0) || 0;
    const avgDurationAcrossAllAgents = totalConversations > 0 ? Math.round(totalDuration / totalConversations) : 0;

    // Get recent conversations (last 10) - filter by agent IDs
    const { data: recentConversations, error: recentError } = await supabase
      .from('call_records')
      .select('id, duration_seconds, call_type, created_at, voice_agent_id')
      .in('voice_agent_id', agentIds)
      .order('created_at', { ascending: false })
      .limit(10);

    // Calculate per-agent conversation counts
    const agentConversationCounts: { [domain: string]: number } = {};
    if (agents && conversationStats) {
      // Create agent lookup map
      const agentMap = new Map(agents.map(agent => [agent.id, agent.domain]));
      
      // Count conversations per agent
      conversationStats.forEach(conv => {
        const domain = agentMap.get(conv.voice_agent_id);
        if (domain) {
          agentConversationCounts[domain] = (agentConversationCounts[domain] || 0) + 1;
        }
      });
    }

    // Calculate active agents count
    const activeAgents = agents?.filter(agent => agent.status === 'active').length || 0;

    // Format response
    const response: OrganizationStatsResponse = {
      totalMinutes: usageData?.total_minutes || 0, // This is now net minutes
      minuteLimit: organization.minute_limit || 0,
      usagePercentage: usageData?.usage_percentage || 0, // Based on net minutes
      subscriptionPlan: organization.subscription_tier,
      // Credit system fields
      actualMinutes: usageData?.actual_minutes || 0,
      usageCredit: usageData?.usage_credit || 0,
      netMinutes: usageData?.net_minutes || 0,
      totalConversations,
      totalContacts,
      avgDurationAcrossAllAgents,
      conversationGrowth: Math.round(conversationGrowth * 10) / 10, // Round to 1 decimal
      contactGrowth: Math.round(contactGrowth * 10) / 10,
      minutesGrowth: 0, // TODO: Implement minutes growth calculation
      totalAgents: agents?.length || 0,
      activeAgents,
      recentConversations: recentConversations?.map(conv => {
        const agent = agents?.find(a => a.id === conv.voice_agent_id);
        return {
          id: conv.id,
          agentDomain: agent?.domain || 'unknown',
          duration: conv.duration_seconds || 0,
          timestamp: conv.created_at,
          type: conv.call_type || 'webCall'
        };
      }) || [],
      agentConversationCounts
    };

    return new Response(JSON.stringify(response), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (error) {
    console.error('Error in getOrganizationStats:', error);
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

// Helper functions
function getNextMonth(monthStr: string): string {
  const [year, month] = monthStr.split('-').map(Number);
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  return `${nextYear}-${nextMonth.toString().padStart(2, '0')}`;
}

function getPreviousMonth(monthStr: string): string {
  const [year, month] = monthStr.split('-').map(Number);
  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;
  return `${prevYear}-${prevMonth.toString().padStart(2, '0')}`;
}
