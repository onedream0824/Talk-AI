import { createClient } from '@supabase/supabase-js';

interface SendInvitationEmailRequest {
  invitationId: string;
  organizationName: string;
  inviterName: string;
  inviterEmail: string;
  recipientEmail: string;
  recipientRole: string;
  invitationToken: string;
}

interface SendGridResponse {
  messageId: string;
}

export async function sendInvitationEmail(request: Request, env: any): Promise<Response> {
  try {
    const {
      invitationId,
      organizationName,
      inviterName,
      inviterEmail,
      recipientEmail,
      recipientRole,
      invitationToken
    }: SendInvitationEmailRequest = await request.json();

    console.log('Sending invitation email:', {
      invitationId,
      organizationName,
      recipientEmail,
      recipientRole
    });

    // Validate required fields
    if (!invitationId || !organizationName || !recipientEmail || !invitationToken) {
      return Response.json({
        error: 'Missing required fields',
        required: ['invitationId', 'organizationName', 'recipientEmail', 'invitationToken']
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

    // Verify invitation exists and user has permission to send it
    const { data: invitation, error: invitationError } = await supabase
      .from('organization_invitations')
      .select(`
        *,
        organization:organizations(*)
      `)
      .eq('id', invitationId)
      .single();

    if (invitationError || !invitation) {
      console.error('Invitation not found:', invitationError);
      return Response.json({
        error: 'Invitation not found'
      }, { status: 404 });
    }

    // Check if user has permission to send invitations for this organization
    const { data: membership } = await supabase
      .from('organization_members')
      .select('role')
      .eq('organization_id', invitation.organization_id)
      .eq('user_id', user.id)
      .single();

    if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
      return Response.json({
        error: 'Insufficient permissions to send invitations'
      }, { status: 403 });
    }

    // Create invitation acceptance URL
    const invitationUrl = `${env.FRONTEND_URL || 'https://localhost:5173'}/invite/${invitationToken}`;

    // Format role for display
    const formatRole = (role: string) => {
      switch (role) {
        case 'admin': return 'Administrator';
        case 'member': return 'Member';
        case 'owner': return 'Owner';
        default: return role;
      }
    };

    // Create HTML email content
    const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Team Invitation - ${organizationName}</title>
        <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f6f9fc; }
            .container { max-width: 600px; margin: 0 auto; background-color: #ffffff; }
            .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 40px 30px; text-align: center; }
            .header h1 { color: #ffffff; margin: 0; font-size: 28px; font-weight: 600; }
            .content { padding: 40px 30px; }
            .invitation-box { background-color: #f8f9fa; border-radius: 12px; padding: 30px; margin: 30px 0; border-left: 4px solid #667eea; }
            .organization-name { font-size: 24px; font-weight: 600; color: #2d3748; margin-bottom: 10px; }
            .role-badge { display: inline-block; background-color: #e6f3ff; color: #0066cc; padding: 6px 12px; border-radius: 20px; font-size: 14px; font-weight: 500; margin-bottom: 20px; }
            .inviter-info { color: #666; margin-bottom: 20px; }
            .cta-button { display: inline-block; background: linear-gradient(135deg,rgb(255, 255, 255) 0%, #764ba2 100%); color: #ffffff; text-decoration: none; padding: 16px 32px; border-radius: 8px; font-weight: 600; font-size: 16px; margin: 20px 0; }
            .cta-button:hover { opacity: 0.9; }
            .footer { background-color: #f8f9fa; padding: 30px; text-align: center; color: #666; font-size: 14px; }
            .footer a { color: #667eea; text-decoration: none; }
            .divider { height: 1px; background-color: #e2e8f0; margin: 30px 0; }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>🎉 You're Invited!</h1>
            </div>
            
            <div class="content">
                <p>Hi there!</p>
                
                <p><strong>${inviterName || inviterEmail}</strong> has invited you to join their team on <strong>Talk AI</strong>.</p>
                
                <div class="invitation-box">
                    <div class="organization-name">${organizationName}</div>
                    <div class="role-badge">${formatRole(recipientRole)}</div>
                    <div class="inviter-info">Invited by ${inviterName || inviterEmail}</div>
                    
                    <p>You'll be able to collaborate on voice agents, manage team settings, and help grow your organization's AI capabilities.</p>
                    
                    <div style="text-align: center; margin: 30px 0;">
                        <a href="${invitationUrl}" class="cta-button">Accept Invitation</a>
                    </div>
                    
                    <p style="font-size: 14px; color: #666; text-align: center;">
                        Or copy and paste this link into your browser:<br>
                        <a href="${invitationUrl}" style="color: #667eea; word-break: break-all;">${invitationUrl}</a>
                    </p>
                </div>
                
                <div class="divider"></div>
                
                <p style="font-size: 14px; color: #666;">
                    This invitation will expire in 7 days. If you have any questions, please reply to this email or contact the person who invited you.
                </p>
                
                <p style="font-size: 14px; color: #666;">
                    If you weren't expecting this invitation, you can safely ignore this email.
                </p>
            </div>
            
            <div class="footer">
                <p>
                    © ${new Date().getFullYear()} Talk AI. <br>
                    <a href="https://talkai.com.au">Visit our website</a> | 
                    <a href="mailto:support@talkai.com.au">Support</a>
                </p>
            </div>
        </div>
    </body>
    </html>`;

    // Create plain text version
    const textContent = `
You're Invited to Join ${organizationName}!

${inviterName || inviterEmail} has invited you to join their team on Talk AI as a ${formatRole(recipientRole)}.

You'll be able to collaborate on voice agents, manage team settings, and help grow your organization's AI capabilities.

To accept this invitation, click here or copy the link into your browser:
${invitationUrl}

This invitation will expire in 7 days. If you have any questions, please reply to this email or contact the person who invited you.

If you weren't expecting this invitation, you can safely ignore this email.

© ${new Date().getFullYear()} Talk AI
https://talkai.com.au
    `;

    // Prepare email content (without template)
    const emailData = {
      personalizations: [
        {
          to: [{ email: recipientEmail }]
        }
      ],
      from: {
        email: env.SENDGRID_FROM_EMAIL,
        name: env.SENDGRID_FROM_NAME
      },
      reply_to: {
        email: inviterEmail || env.SENDGRID_FROM_EMAIL,
        name: inviterName || env.SENDGRID_FROM_NAME
      },
      subject: `You're invited to join ${organizationName} on Talk AI`,
      content: [
        {
          type: 'text/plain',
          value: textContent
        },
        {
          type: 'text/html',
          value: htmlContent
        }
      ],
      // Tracking settings
      tracking_settings: {
        click_tracking: { enable: true },
        open_tracking: { enable: true }
      },
      // Custom args for webhook tracking
      custom_args: {
        invitation_id: invitationId,
        organization_id: invitation.organization_id
      }
    };

    // Send email via SendGrid
    console.log('Sending email via SendGrid...');

    if (!env.SENDGRID_API_KEY) {
      throw new Error('SENDGRID_API_KEY environment variable is not set');
    }

    const sendGridResponse = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.SENDGRID_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(emailData)
    });

    if (!sendGridResponse.ok) {
      const errorText = await sendGridResponse.text();
      console.error('SendGrid API error:', {
        status: sendGridResponse.status,
        error: errorText
      });
      
      throw new Error(`SendGrid API error: ${sendGridResponse.status} - ${errorText}`);
    }

    // Get message ID from response headers
    const messageId = sendGridResponse.headers.get('X-Message-Id');
    
    console.log('Email sent successfully:', {
      messageId,
      recipientEmail,
      invitationId
    });

    // Update invitation record with email tracking info
    const { error: updateError } = await supabase
      .from('organization_invitations')
      .update({
        email_status: 'sent',
        email_sent_at: new Date().toISOString(),
        sendgrid_message_id: messageId
      })
      .eq('id', invitationId);

    if (updateError) {
      console.error('Failed to update invitation email status:', updateError);
      // Don't fail the request since email was sent successfully
    }

    return Response.json({
      success: true,
      messageId,
      message: 'Invitation email sent successfully'
    });

  } catch (error: any) {
    console.error('Error sending invitation email:', error);
    
    return Response.json({
      error: 'Failed to send invitation email',
      message: error.message
    }, { status: 500 });
  }
} 