import { createClient } from '@supabase/supabase-js';

interface AcceptInvitationRequest {
  token: string;
}

export async function acceptInvitation(request: Request, env: any): Promise<Response> {
  try {
    const { token }: AcceptInvitationRequest = await request.json();

    console.log('Accepting invitation:', { token });

    // Validate required fields
    if (!token) {
      return Response.json({
        error: 'Missing invitation token'
      }, { status: 400 });
    }

    // Get authenticated user from JWT token
    const authHeader = request.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return Response.json({
        error: 'Missing or invalid Authorization header'
      }, { status: 401 });
    }

    // Initialize Supabase with service role
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

    // Verify the JWT token and get user
    const jwt = authHeader.substring(7);
    const { data: { user }, error: authError } = await supabase.auth.getUser(jwt);
    
    if (authError || !user) {
      console.error('Auth verification failed:', authError);
      return Response.json({
        error: 'Authentication failed'
      }, { status: 401 });
    }

    // Find and validate invitation
    const { data: invitation, error: invitationError } = await supabase
      .from('organization_invitations')
      .select(`
        *,
        organization:organizations(*)
      `)
      .eq('token', token)
      .single();

    if (invitationError || !invitation) {
      console.error('Invitation not found:', invitationError);
      return Response.json({
        error: 'Invitation not found or invalid'
      }, { status: 404 });
    }

    // Check if invitation is expired
    if (new Date(invitation.expires_at) < new Date()) {
      return Response.json({
        error: 'Invitation has expired'
      }, { status: 400 });
    }

    // Check if invitation is already accepted
    if (invitation.status === 'accepted') {
      return Response.json({
        error: 'Invitation has already been accepted'
      }, { status: 400 });
    }

    // Check if invitation is for the correct user
    if (invitation.email !== user.email) {
      return Response.json({
        error: 'Invitation email does not match your account'
      }, { status: 400 });
    }

    // Check if user is already a member of this organization
    const { data: existingMember } = await supabase
      .from('organization_members')
      .select('id')
      .eq('organization_id', invitation.organization_id)
      .eq('user_id', user.id)
      .single();

    if (existingMember) {
      // Update invitation status to accepted anyway
      await supabase
        .from('organization_invitations')
        .update({
          status: 'accepted',
          accepted_at: new Date().toISOString(),
          accepted_by: user.id
        })
        .eq('id', invitation.id);

      return Response.json({
        success: true,
        message: 'You are already a member of this organization',
        organization: invitation.organization
      });
    }

    // Start transaction: Update invitation and create membership
    const { error: updateError } = await supabase
      .from('organization_invitations')
      .update({
        status: 'accepted',
        accepted_at: new Date().toISOString(),
        accepted_by: user.id
      })
      .eq('id', invitation.id);

    if (updateError) {
      console.error('Failed to update invitation:', updateError);
      return Response.json({
        error: 'Failed to update invitation'
      }, { status: 500 });
    }

    // Add user to organization
    const { error: membershipError } = await supabase
      .from('organization_members')
      .insert({
        organization_id: invitation.organization_id,
        user_id: user.id,
        role: invitation.role,
        joined_at: new Date().toISOString()
      });

    if (membershipError) {
      console.error('Failed to create organization membership:', membershipError);
      
      // Rollback invitation update
      await supabase
        .from('organization_invitations')
        .update({
          status: 'pending',
          accepted_at: null,
          accepted_by: null
        })
        .eq('id', invitation.id);

      return Response.json({
        error: 'Failed to add you to the organization'
      }, { status: 500 });
    }

    console.log('Invitation accepted successfully:', {
      userId: user.id,
      organizationId: invitation.organization_id,
      role: invitation.role
    });

    return Response.json({
      success: true,
      message: 'Invitation accepted successfully',
      organization: invitation.organization,
      role: invitation.role
    });

  } catch (error: any) {
    console.error('Error accepting invitation:', error);
    
    return Response.json({
      error: 'Failed to accept invitation',
      message: error.message
    }, { status: 500 });
  }
} 