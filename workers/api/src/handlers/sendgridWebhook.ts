import { createClient } from '@supabase/supabase-js';

interface SendGridEvent {
  event: string; // delivered, bounced, clicked, opened, dropped, etc.
  email: string;
  timestamp: number;
  sg_message_id: string;
  invitation_id?: string; // From custom_args
  organization_id?: string; // From custom_args
  bounce_classification?: string;
  reason?: string;
  url?: string; // For click events
}

export async function handleSendGridWebhook(request: Request, env: any): Promise<Response> {
  try {
    console.log('Received SendGrid webhook');

    // Parse the webhook payload
    const events: SendGridEvent[] = await request.json();
    
    if (!Array.isArray(events)) {
      console.error('Invalid webhook payload format');
      return Response.json({ error: 'Invalid payload format' }, { status: 400 });
    }

    console.log(`Processing ${events.length} SendGrid events`);

    // Initialize Supabase with service role
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

    // Process each event
    for (const event of events) {
      try {
        await processWebhookEvent(event, supabase);
      } catch (eventError) {
        console.error('Error processing individual event:', eventError, event);
        // Continue processing other events even if one fails
      }
    }

    return Response.json({ 
      success: true, 
      message: `Processed ${events.length} events` 
    });

  } catch (error: any) {
    console.error('Error handling SendGrid webhook:', error);
    return Response.json({
      error: 'Failed to process webhook',
      message: error.message
    }, { status: 500 });
  }
}

async function processWebhookEvent(event: SendGridEvent, supabase: any) {
  console.log('Processing event:', {
    type: event.event,
    email: event.email,
    messageId: event.sg_message_id,
    invitationId: event.invitation_id
  });

  // Skip events we don't care about
  const relevantEvents = ['delivered', 'bounced', 'clicked', 'opened', 'dropped', 'spam_report'];
  if (!relevantEvents.includes(event.event)) {
    console.log(`Skipping irrelevant event: ${event.event}`);
    return;
  }

  // Find invitation by message ID or custom args
  let invitation = null;
  
  // Try to find by invitation_id from custom_args first
  if (event.invitation_id) {
    const { data } = await supabase
      .from('organization_invitations')
      .select('*')
      .eq('id', event.invitation_id)
      .single();
    invitation = data;
  }
  
  // If not found, try to find by SendGrid message ID
  if (!invitation && event.sg_message_id) {
    const { data } = await supabase
      .from('organization_invitations')
      .select('*')
      .eq('sendgrid_message_id', event.sg_message_id)
      .single();
    invitation = data;
  }

  // If still not found, try to find by email address (less reliable)
  if (!invitation && event.email) {
    const { data } = await supabase
      .from('organization_invitations')
      .select('*')
      .eq('email', event.email)
      .eq('status', 'pending') // Only pending invitations
      .order('created_at', { ascending: false })
      .limit(1)
      .single();
    invitation = data;
  }

  if (!invitation) {
    console.log('No matching invitation found for event:', {
      email: event.email,
      messageId: event.sg_message_id,
      invitationId: event.invitation_id
    });
    return;
  }

  console.log(`Found invitation ${invitation.id} for ${event.event} event`);

  // Prepare update data based on event type
  const updateData: any = {
    email_status: event.event,
    updated_at: new Date().toISOString()
  };

  // Add specific timestamps and data based on event type
  switch (event.event) {
    case 'delivered':
      updateData.email_delivered_at = new Date(event.timestamp * 1000).toISOString();
      break;
      
    case 'opened':
      updateData.email_opened_at = new Date(event.timestamp * 1000).toISOString();
      // Don't change status if already clicked (clicked is "higher" than opened)
      if (invitation.email_status === 'clicked') {
        delete updateData.email_status;
      }
      break;
      
    case 'clicked':
      updateData.email_clicked_at = new Date(event.timestamp * 1000).toISOString();
      updateData.email_status = 'clicked'; // Always update to clicked
      console.log('Invitation link clicked:', {
        invitationId: invitation.id,
        email: event.email,
        url: event.url
      });
      break;
      
    case 'bounced':
    case 'dropped':
      updateData.email_bounced_at = new Date(event.timestamp * 1000).toISOString();
      updateData.bounce_reason = event.reason || event.bounce_classification || 'Unknown';
      updateData.email_status = 'bounced';
      console.log('Email bounced/dropped:', {
        invitationId: invitation.id,
        email: event.email,
        reason: updateData.bounce_reason
      });
      break;
      
    case 'spam_report':
      updateData.email_status = 'spam_reported';
      console.log('Email marked as spam:', {
        invitationId: invitation.id,
        email: event.email
      });
      break;
  }

  // Update the invitation record
  const { error: updateError } = await supabase
    .from('organization_invitations')
    .update(updateData)
    .eq('id', invitation.id);

  if (updateError) {
    console.error('Failed to update invitation:', updateError);
    throw updateError;
  }

  console.log(`Successfully updated invitation ${invitation.id} for ${event.event} event`);
} 