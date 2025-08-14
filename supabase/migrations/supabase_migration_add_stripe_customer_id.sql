-- Migration: Add stripe_customer_id column to voice_agents table
-- This enables proper Stripe Customer Portal integration

ALTER TABLE voice_agents 
ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT;

-- Add index for performance on customer lookups
CREATE INDEX IF NOT EXISTS idx_voice_agents_stripe_customer_id 
ON voice_agents (stripe_customer_id);

-- Add comment for documentation
COMMENT ON COLUMN voice_agents.stripe_customer_id IS 'Stripe customer ID for billing portal access'; 