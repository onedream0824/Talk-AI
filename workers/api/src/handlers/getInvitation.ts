import { createClient } from '@supabase/supabase-js';

export async function getInvitation(request: Request, env: any): Promise<Response> {
  try {
    const url = new URL(request.url);
    const token = url.searchParams.get('token');

    console.log('Getting invitation details for token:', token);

    // Validate required fields
    if (!token) {
      return Response.json({
        error: 'Missing invitation token'
      }, { status: 400 });
    }

    // Initialize Supabase with service role (no auth required for viewing invitation details)
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

    // Find invitation with organization details
    const { data: invitation, error: invitationError } = await supabase
      .from('organization_invitations')
      .select(`
        id,
        email,
        role,
        expires_at,
        status,
        invited_by,
        organization:organizations(
          id,
          name,
          slug
        )
      `)
      .eq('token', token)
      .single();

    if (invitationError || !invitation) {
      console.error('Invitation not found:', invitationError);
      return Response.json({
        error: 'Invitation not found'
      }, { status: 404 });
    }

    // Get inviter details separately
    let inviterDetails = null;
    if (invitation.invited_by) {
      const { data: inviter } = await supabase
        .from('user_profiles')
        .select('full_name, email')
        .eq('id', invitation.invited_by)
        .single();
      
      inviterDetails = inviter;
    }

    // Check if invitation is expired
    const isExpired = new Date(invitation.expires_at) < new Date();
    
    // Return invitation details (even if expired, so frontend can show appropriate message)
    return Response.json({
      success: true,
      invitation: {
        id: invitation.id,
        email: invitation.email,
        role: invitation.role,
        expires_at: invitation.expires_at,
        status: isExpired ? 'expired' : invitation.status,
        organization: invitation.organization,
        invited_by: inviterDetails || { full_name: 'Unknown', email: 'Unknown' }
      }
    });

  } catch (error: any) {
    console.error('Error getting invitation details:', error);
    
    return Response.json({
      error: 'Failed to get invitation details',
      message: error.message
    }, { status: 500 });
  }
} 