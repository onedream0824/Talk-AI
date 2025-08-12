import { SupabaseClient } from '@supabase/supabase-js';

export async function handleUpdateContact(request: Request, env: any): Promise<Response> {
  try {
    // Only allow PUT method
    if (request.method !== 'PUT') {
      return new Response('Method not allowed', { status: 405 });
    }

    // Get contact ID from URL path
    const url = new URL(request.url);
    const pathParts = url.pathname.split('/');
    const contactId = pathParts[pathParts.length - 1];

    if (!contactId || contactId === 'contacts') {
      return new Response('Contact ID is required', { status: 400 });
    }

    // Parse request body
    const body = await request.json();
    const { customer_name, customer_email, lead_quality_notes } = body;

    // Get authorization header
    const authHeader = request.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return new Response('Unauthorized', { status: 401 });
    }

    const token = authHeader.substring(7);

    // Initialize Supabase client
    const supabase = new SupabaseClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

    // Verify the user token and get user info
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return new Response('Invalid token', { status: 401 });
    }

    // Get user's organization
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('current_organization_id')
      .eq('id', user.id)
      .single();

    if (!profile?.current_organization_id) {
      return new Response('No organization found', { status: 400 });
    }

    // First, get all call records for this organization to find the matching contact
    const { data: allCallRecords, error: fetchError } = await supabase
      .from('call_records')
      .select(`
        id, 
        customer_name, 
        customer_email, 
        call_id,
        voice_agent_id,
        voice_agents!call_records_voice_agent_id_fkey(organization_id)
      `)
      .eq('voice_agents.organization_id', profile.current_organization_id);

    if (fetchError || !allCallRecords) {
      console.error('Call records fetch error:', fetchError);
      return new Response('Failed to fetch call records', { status: 500 });
    }

    // Find records that match this contact ID by recreating the contact grouping logic
    const matchingRecords = [];
    for (const record of allCallRecords) {
      // Recreate the same contact key logic as in contacts.ts
      const contactKey = record.customer_email || record.customer_name || record.call_id;
      const generatedId = `contact_${contactKey.replace(/[^a-zA-Z0-9]/g, '_')}`;
      
      if (generatedId === contactId) {
        matchingRecords.push(record);
      }
    }

    if (matchingRecords.length === 0) {
      return new Response('Contact not found', { status: 404 });
    }

    // Update all matching call records with the new contact information
    const updateData: any = {
      updated_at: new Date().toISOString()
    };

    // Only update fields that are provided
    if (customer_name !== undefined) {
      updateData.customer_name = customer_name;
    }
    if (customer_email !== undefined) {
      updateData.customer_email = customer_email;
    }

    // Update all call records that belong to this contact
    const recordIds = matchingRecords.map(record => record.id);
    
    const { data: updatedRecords, error: updateError } = await supabase
      .from('call_records')
      .update(updateData)
      .in('id', recordIds)
      .select()
      .order('started_at', { ascending: false });

    if (updateError) {
      console.error('Call records update error:', updateError);
      return new Response(`Failed to update contact: ${updateError.message}`, { status: 500 });
    }

    // Calculate the new contact ID based on updated information
    const updatedContactKey = customer_email || customer_name || matchingRecords[0]?.call_id;
    const newContactId = `contact_${updatedContactKey.replace(/[^a-zA-Z0-9]/g, '_')}`;

    // Return the updated contact information in the expected format
    const updatedContact = {
      id: newContactId, // Return the new contact ID
      old_id: contactId, // Include old ID for frontend reference
      customer_name: customer_name,
      customer_email: customer_email,
      updated_records: updatedRecords?.length || 0
    };

    return new Response(JSON.stringify(updatedContact), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'PUT, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      }
    });

  } catch (error) {
    console.error('Update contact error:', error);
    return new Response('Internal server error', { status: 500 });
  }
}
