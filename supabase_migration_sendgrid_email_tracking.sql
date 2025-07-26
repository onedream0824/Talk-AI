-- Add email tracking columns to organization_invitations
ALTER TABLE organization_invitations 
  ADD COLUMN IF NOT EXISTS email_status VARCHAR(50) DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS email_sent_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS email_delivered_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS email_opened_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS email_clicked_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS email_bounced_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS bounce_reason TEXT,
  ADD COLUMN IF NOT EXISTS sendgrid_message_id TEXT;

-- Add index for email status queries
CREATE INDEX IF NOT EXISTS idx_invitations_email_status ON organization_invitations(email_status);
CREATE INDEX IF NOT EXISTS idx_invitations_sendgrid_message_id ON organization_invitations(sendgrid_message_id);

-- Update existing invitations to have 'manual' email status (since they were sent without email)
UPDATE organization_invitations 
SET email_status = 'manual' 
WHERE email_status = 'pending' AND created_at < NOW();

COMMENT ON COLUMN organization_invitations.email_status IS 'Email delivery status: pending, sent, delivered, opened, clicked, bounced, failed';
COMMENT ON COLUMN organization_invitations.sendgrid_message_id IS 'SendGrid message ID for webhook tracking'; 