-- Add invitation acceptance tracking columns
ALTER TABLE organization_invitations 
  ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS accepted_by UUID REFERENCES auth.users(id);

-- Add check constraint for status values
DO $$ 
BEGIN
  -- Try to add check constraint for status if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.check_constraints 
    WHERE constraint_name = 'organization_invitations_status_check'
  ) THEN
    ALTER TABLE organization_invitations 
    ADD CONSTRAINT organization_invitations_status_check 
    CHECK (status IN ('pending', 'accepted', 'expired', 'revoked'));
  END IF;
END $$;

-- Add index for better query performance
CREATE INDEX IF NOT EXISTS idx_invitations_status ON organization_invitations(status);
CREATE INDEX IF NOT EXISTS idx_invitations_accepted_by ON organization_invitations(accepted_by);
CREATE INDEX IF NOT EXISTS idx_invitations_accepted_at ON organization_invitations(accepted_at);

-- Add comments for documentation
COMMENT ON COLUMN organization_invitations.status IS 'Invitation status: pending, accepted, expired, revoked';
COMMENT ON COLUMN organization_invitations.accepted_at IS 'Timestamp when the invitation was accepted';
COMMENT ON COLUMN organization_invitations.accepted_by IS 'User ID of the person who accepted the invitation'; 