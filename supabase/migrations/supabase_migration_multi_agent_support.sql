-- Multi-Agent Support Migration
-- This enables multiple agents per organization with plan-based limits

BEGIN;

-- Step 1: Update subscription tier constraint to match pricing API
-- Current: 'basic', 'pro', 'enterprise'  
-- Target: 'starter', 'professional', 'business', 'enterprise'

-- First, update existing data to match new naming convention
UPDATE organizations SET 
  subscription_tier = CASE 
    WHEN subscription_tier = 'basic' THEN 'starter'
    WHEN subscription_tier = 'pro' THEN 'professional'
    ELSE subscription_tier
  END;

-- Drop the old constraint
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_subscription_tier_check;

-- Add new constraint with updated tier names
ALTER TABLE organizations ADD CONSTRAINT organizations_subscription_tier_check 
  CHECK (subscription_tier IN ('starter', 'professional', 'business', 'enterprise'));

-- Step 2: Update max_agents based on subscription tiers
UPDATE organizations SET 
  max_agents = CASE 
    WHEN subscription_tier = 'starter' THEN 1
    WHEN subscription_tier = 'professional' THEN 3  
    WHEN subscription_tier = 'business' THEN 5
    WHEN subscription_tier = 'enterprise' THEN -1  -- unlimited
    ELSE 1
  END;

-- Step 3: Add constraint to prevent duplicate domains within the same organization
-- This replaces any user-domain uniqueness with organization-domain uniqueness
ALTER TABLE voice_agents DROP CONSTRAINT IF EXISTS unique_user_domain;
ALTER TABLE voice_agents DROP CONSTRAINT IF EXISTS unique_org_domain;

-- Add the new organization-domain constraint
ALTER TABLE voice_agents ADD CONSTRAINT unique_org_domain 
  UNIQUE (organization_id, domain);

-- Step 4: Add helpful indexes for multi-agent queries
CREATE INDEX IF NOT EXISTS idx_voice_agents_org_status 
  ON voice_agents (organization_id, status);

CREATE INDEX IF NOT EXISTS idx_voice_agents_org_created 
  ON voice_agents (organization_id, created_at DESC);

-- Step 5: Create function to check agent limits
CREATE OR REPLACE FUNCTION check_agent_limit_before_insert()
RETURNS TRIGGER AS $$
DECLARE
  current_count INTEGER;
  max_allowed INTEGER;
  org_tier TEXT;
BEGIN
  -- Get organization info
  SELECT max_agents, subscription_tier 
  INTO max_allowed, org_tier
  FROM organizations 
  WHERE id = NEW.organization_id;

  -- If max_agents is -1, it's unlimited
  IF max_allowed = -1 THEN
    RETURN NEW;
  END IF;

  -- Count current active agents for this organization
  SELECT COUNT(*) 
  INTO current_count
  FROM voice_agents 
  WHERE organization_id = NEW.organization_id 
  AND status = 'active';

  -- Check if adding this agent would exceed the limit
  IF current_count >= max_allowed THEN
    RAISE EXCEPTION 'Agent limit exceeded. Your % plan allows up to % agents, but you already have %. Please upgrade your plan to create more agents.', 
      org_tier, max_allowed, current_count;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Step 6: Create trigger to enforce agent limits at database level
DROP TRIGGER IF EXISTS enforce_agent_limit ON voice_agents;
CREATE TRIGGER enforce_agent_limit
  BEFORE INSERT ON voice_agents
  FOR EACH ROW
  EXECUTE FUNCTION check_agent_limit_before_insert();

-- Step 7: Add comments for documentation
COMMENT ON COLUMN organizations.max_agents IS 'Maximum number of agents allowed for this organization. -1 means unlimited (enterprise plan)';
COMMENT ON CONSTRAINT unique_org_domain ON voice_agents IS 'Ensures one agent per domain per organization, allows same domain across different organizations';
COMMENT ON FUNCTION check_agent_limit_before_insert() IS 'Enforces agent limits based on organization subscription tier before creating new agents';

-- Step 8: Verify the migration worked
DO $$
DECLARE
  org_count INTEGER;
  starter_count INTEGER;
  professional_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO org_count FROM organizations;
  SELECT COUNT(*) INTO starter_count FROM organizations WHERE subscription_tier = 'starter';
  SELECT COUNT(*) INTO professional_count FROM organizations WHERE subscription_tier = 'professional';
  
  RAISE NOTICE 'Migration completed successfully!';
  RAISE NOTICE 'Total organizations: %', org_count;
  RAISE NOTICE 'Starter tier: %', starter_count;
  RAISE NOTICE 'Professional tier: %', professional_count;
  RAISE NOTICE 'Agent limits updated based on subscription tiers';
END $$;

COMMIT;