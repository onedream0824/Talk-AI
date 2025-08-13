import { createClient } from '@supabase/supabase-js';
import { Env } from '../types';

interface ContactData {
  id: string;
  call_id: string;
  agent_id: string;
  voice_agent_id: string;
  customer_name?: string;
  customer_email?: string;
  inquiry_type?: string;
  first_contact_date: string;
  last_contact_date: string;
  total_calls: number;
  total_duration: number;
  sentiment: 'positive' | 'negative' | 'neutral' | 'unknown';
  status: 'new' | 'contacted' | 'in-progress' | 'resolved' | 'escalated';
  notes?: string;
  domain: string;
  voice_preference: string;
}

interface ContactSummary {
  totalContacts: number;
  newContacts: number;
  inProgressQueries: number;
  resolvedQueries: number;
  inquiryTypes: { [key: string]: number };
  sentimentBreakdown: { [key: string]: number };
}

/**
 * Enhanced contacts API that aggregates contact data from call_records
 * Groups contacts by customer_email/customer_name and provides analytics
 */
export async function handleContacts(request: Request, env: Env): Promise<Response> {
  
  const url = new URL(request.url);
  
  // Extract query parameters
  const agentId = url.searchParams.get('agentId'); // Our internal agent_id
  const voiceAgentId = url.searchParams.get('voiceAgentId'); // UUID reference 
  const limit = parseInt(url.searchParams.get('limit') || '100');
  
  if (!agentId && !voiceAgentId) {
    return new Response(JSON.stringify({
      error: 'Missing agent identifier',
      message: 'Please provide either agentId or voiceAgentId parameter'
    }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  
  // Get authorization token and verify user
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({
      error: 'Unauthorized',
      message: 'Valid authentication token required'
    }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  
  const token = authHeader.slice(7);
  
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) {
    return new Response(JSON.stringify({
      error: 'Configuration error',
      message: 'Supabase configuration missing'
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
  
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user) {
    return new Response(JSON.stringify({
      error: 'Invalid token',
      message: 'Authentication failed'
    }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  
  try {
    // Build query to get call records with contact information
    let query = supabase
      .from('call_records')
      .select(`
        id,
        call_id,
        agent_id,
        voice_agent_id,
        customer_name,
        customer_email,
        inquiry_type,
        started_at,
        ended_at,
        duration_seconds,
        sentiment,
        voice_agents!call_records_voice_agent_id_fkey(id, domain, voice_preference, organization_id)
      `)
      .not('customer_name', 'is', null)
      .or('customer_email.not.is.null,customer_name.not.is.null')
      .order('started_at', { ascending: false });
    
    // Filter by agent
    if (voiceAgentId) {
      query = query.eq('voice_agent_id', voiceAgentId);
    } else if (agentId) {
      query = query.eq('agent_id', agentId);
    }
    
    const { data: callRecords, error: queryError } = await query;
    
    if (queryError) {
      console.error('Error fetching contacts:', queryError);
      return new Response(JSON.stringify({
        error: 'Failed to fetch contacts',
        message: queryError.message,
        contacts: [],
        summary: {
          totalContacts: 0,
          newContacts: 0,
          inProgressQueries: 0,
          resolvedQueries: 0,
          inquiryTypes: {},
          sentimentBreakdown: {}
        },
        totalCalls: 0
      }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Get total call count for this agent (including calls without contact info)
    let totalCallsQuery = supabase
      .from('call_records')
      .select('id', { count: 'exact', head: true });
    
    if (voiceAgentId) {
      totalCallsQuery = totalCallsQuery.eq('voice_agent_id', voiceAgentId);
    } else if (agentId) {
      totalCallsQuery = totalCallsQuery.eq('agent_id', agentId);
    }
    
    const { count: totalCalls, error: countError } = await totalCallsQuery;
    
    if (countError) {
      console.error('Error getting total calls count:', countError);
    }
    
    // Verify user has access to these contacts (through organization membership)
    if (callRecords && callRecords.length > 0) {
      const organizationId = callRecords[0].voice_agents?.organization_id;
      
      if (organizationId) {
        const { data: membership } = await supabase
          .from('organization_members')
          .select('role')
          .eq('organization_id', organizationId)
          .eq('user_id', user.id)
          .single();
        
        if (!membership) {
          return new Response(JSON.stringify({
            error: 'Access denied',
            message: 'You do not have access to these contacts'
          }), {
            status: 403,
            headers: { 'Content-Type': 'application/json' }
          });
        }
      }
    }
    
    // Group contacts by email/name and aggregate data
    const contactsMap = new Map<string, ContactData>();
    const inquiryTypes: { [key: string]: number } = {};
    const sentimentBreakdown: { [key: string]: number } = {};
    
    for (const record of callRecords || []) {
      // Create a unique key for each contact (prefer email, fallback to name)
      const contactKey = record.customer_email || record.customer_name || record.call_id;
      
      // Track inquiry types and sentiment for summary
      if (record.inquiry_type) {
        inquiryTypes[record.inquiry_type] = (inquiryTypes[record.inquiry_type] || 0) + 1;
      }
      if (record.sentiment) {
        sentimentBreakdown[record.sentiment] = (sentimentBreakdown[record.sentiment] || 0) + 1;
      }
      
      if (contactsMap.has(contactKey)) {
        // Update existing contact
        const existing = contactsMap.get(contactKey)!;
        existing.total_calls += 1;
        existing.total_duration += record.duration_seconds || 0;
        existing.last_contact_date = record.started_at > existing.last_contact_date 
          ? record.started_at 
          : existing.last_contact_date;
        
        // Update sentiment to most recent
        existing.sentiment = record.sentiment || existing.sentiment;
      } else {
        // Create new contact
        const contact: ContactData = {
          id: `contact_${contactKey.replace(/[^a-zA-Z0-9]/g, '_')}`,
          call_id: record.call_id,
          agent_id: record.agent_id,
          voice_agent_id: record.voice_agent_id,
          customer_name: record.customer_name,
          customer_email: record.customer_email,
          inquiry_type: record.inquiry_type,
          first_contact_date: record.started_at,
          last_contact_date: record.started_at,
          total_calls: 1,
          total_duration: record.duration_seconds || 0,
          sentiment: record.sentiment || 'unknown',
          status: 'new', // Default status for new contacts
          domain: record.voice_agents?.domain || '',
          voice_preference: record.voice_agents?.voice_preference || ''
        };
        
        contactsMap.set(contactKey, contact);
      }
    }
    
    // Convert map to array and sort by last contact date
    const contacts = Array.from(contactsMap.values())
      .sort((a, b) => new Date(b.last_contact_date).getTime() - new Date(a.last_contact_date).getTime())
      .slice(0, limit);
    
    // Calculate summary statistics
    const summary: ContactSummary = {
      totalContacts: contacts.length,
      newContacts: contacts.filter(c => c.status === 'new').length,
      inProgressQueries: contacts.filter(c => c.status === 'in-progress').length,
      resolvedQueries: contacts.filter(c => c.status === 'resolved').length,
      inquiryTypes,
      sentimentBreakdown
    };
    
    return new Response(JSON.stringify({
      contacts,
      summary,
      totalCount: contacts.length,
      totalCalls: totalCalls || 0,
      agentInfo: callRecords?.[0]?.voice_agents ? {
        domain: callRecords[0].voice_agents.domain,
        voicePreference: callRecords[0].voice_agents.voice_preference
      } : null
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
    
  } catch (error: any) {
    console.error('Contacts API error:', error);
    return new Response(JSON.stringify({
      error: 'Internal server error',
      message: error.message,
      contacts: [],
      summary: {
        totalContacts: 0,
        newContacts: 0,
        inProgressQueries: 0,
        resolvedQueries: 0,
        inquiryTypes: {},
        sentimentBreakdown: {}
      },
      totalCalls: 0
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
