-- Migration: Adapt existing agent_usage table for subscription usage tracking
-- Date: 2024-12-19

-- Add subscription plan enum if it doesn't exist
DO $$ BEGIN
    CREATE TYPE subscription_plan AS ENUM ('starter', 'growth', 'pro');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Add subscription_plan and minute_limit columns to organizations table if they don't exist
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'organizations' AND column_name = 'subscription_plan') THEN
    ALTER TABLE organizations ADD COLUMN subscription_plan subscription_plan DEFAULT 'starter';
  END IF;
END $$;

DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'organizations' AND column_name = 'minute_limit') THEN
    ALTER TABLE organizations ADD COLUMN minute_limit INTEGER DEFAULT 500;
  END IF;
END $$;

-- Add usage notification tracking to organizations
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'organizations' AND column_name = 'last_usage_notification') THEN
    ALTER TABLE organizations ADD COLUMN last_usage_notification TEXT; -- '50%', '75%', '90%' or NULL
  END IF;
END $$;

-- Add month_year column to agent_usage for monthly tracking
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'agent_usage' AND column_name = 'month_year') THEN
    ALTER TABLE agent_usage ADD COLUMN month_year TEXT; -- Format: 'YYYY-MM'
  END IF;
END $$;

-- Add agent suspension tracking table
CREATE TABLE IF NOT EXISTS agent_suspensions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  voice_agent_id UUID NOT NULL REFERENCES voice_agents(id) ON DELETE CASCADE,
  vapi_assistant_id TEXT NOT NULL, -- Original Vapi assistant ID
  saved_config JSONB NOT NULL, -- Saved agent configuration
  suspension_reason TEXT DEFAULT 'usage_exceeded',
  suspended_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  restored_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  UNIQUE(voice_agent_id) -- One suspension record per agent
);

-- Add RLS policy for agent_suspensions
ALTER TABLE agent_suspensions ENABLE ROW LEVEL SECURITY;
CREATE POLICY agent_suspensions_policy ON agent_suspensions
  FOR ALL USING (
    organization_id IN (
      SELECT organization_id FROM organization_members 
      WHERE user_id = auth.uid()
      AND role IN ('admin', 'owner')
    )
  );

-- Add subscription plan limits function
CREATE OR REPLACE FUNCTION get_minute_limit_for_plan(plan subscription_plan)
RETURNS INTEGER AS $$
BEGIN
  CASE plan
    WHEN 'starter' THEN RETURN 500;
    WHEN 'growth' THEN RETURN 1600;
    WHEN 'pro' THEN RETURN 2300;
    ELSE RETURN 500;
  END CASE;
END;
$$ LANGUAGE plpgsql;

-- Add function to get current month usage for organization
CREATE OR REPLACE FUNCTION get_organization_current_usage(org_id UUID)
RETURNS TABLE(
  total_minutes DECIMAL(10,2),
  minute_limit INTEGER,
  usage_percentage DECIMAL(5,2),
  subscription_plan subscription_plan
) AS $$
DECLARE
  current_month TEXT := TO_CHAR(NOW(), 'YYYY-MM');
  org_record RECORD;
  total_org_minutes DECIMAL(10,2) := 0;
BEGIN
  -- Get organization details
  SELECT o.subscription_plan, o.minute_limit
  INTO org_record
  FROM organizations o
  WHERE o.id = org_id;

  -- Calculate total minutes for current month
  SELECT COALESCE(SUM(au.total_minutes), 0)
  INTO total_org_minutes
  FROM agent_usage au
  WHERE au.organization_id = org_id
    AND au.month_year = current_month;

  -- If no organization record found, return defaults
  IF org_record IS NULL THEN
    RETURN QUERY SELECT 
      0::DECIMAL(10,2) as total_minutes,
      500 as minute_limit,
      0::DECIMAL(5,2) as usage_percentage,
      'starter'::subscription_plan as subscription_plan;
    RETURN;
  END IF;

  -- Calculate usage percentage
  RETURN QUERY SELECT 
    total_org_minutes,
    COALESCE(org_record.minute_limit, get_minute_limit_for_plan(COALESCE(org_record.subscription_plan, 'starter'))) as minute_limit,
    CASE 
      WHEN COALESCE(org_record.minute_limit, get_minute_limit_for_plan(COALESCE(org_record.subscription_plan, 'starter'))) > 0 
      THEN (total_org_minutes / COALESCE(org_record.minute_limit, get_minute_limit_for_plan(COALESCE(org_record.subscription_plan, 'starter'))) * 100)
      ELSE 0 
    END as usage_percentage,
    COALESCE(org_record.subscription_plan, 'starter') as subscription_plan;
END;
$$ LANGUAGE plpgsql;

-- Add function to update/upsert agent usage for current month
CREATE OR REPLACE FUNCTION upsert_agent_usage(
  org_id UUID,
  agent_id UUID,
  call_minutes DECIMAL(10,2)
)
RETURNS VOID AS $$
DECLARE
  current_month TEXT := TO_CHAR(NOW(), 'YYYY-MM');
  agent_text_id TEXT;
BEGIN
  -- Get the text agent_id from voice_agents table
  SELECT va.agent_id INTO agent_text_id
  FROM voice_agents va
  WHERE va.id = agent_id;

  -- Insert or update agent usage for current month
  INSERT INTO agent_usage (
    organization_id,
    voice_agent_id,
    agent_id,
    month_year,
    date,
    total_minutes,
    calls,
    seconds,
    created_at,
    last_updated
  )
  VALUES (
    org_id,
    agent_id,
    agent_text_id,
    current_month,
    CURRENT_DATE,
    call_minutes,
    1,
    ROUND(call_minutes * 60),
    NOW(),
    NOW()
  )
  ON CONFLICT (organization_id, voice_agent_id, month_year)
  DO UPDATE SET
    total_minutes = agent_usage.total_minutes + EXCLUDED.total_minutes,
    calls = agent_usage.calls + EXCLUDED.calls,
    seconds = agent_usage.seconds + EXCLUDED.seconds,
    last_updated = NOW();
END;
$$ LANGUAGE plpgsql;

-- Update month_year for existing records (one-time migration)
UPDATE agent_usage 
SET month_year = TO_CHAR(date, 'YYYY-MM')
WHERE month_year IS NULL;

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_agent_usage_org_month ON agent_usage(organization_id, month_year);
CREATE INDEX IF NOT EXISTS idx_agent_usage_voice_agent_month ON agent_usage(voice_agent_id, month_year);
CREATE INDEX IF NOT EXISTS idx_agent_suspensions_agent ON agent_suspensions(voice_agent_id);

COMMENT ON TABLE agent_suspensions IS 'Tracks suspended agents and their saved configurations';
COMMENT ON FUNCTION get_organization_current_usage(UUID) IS 'Gets current month usage statistics for an organization';
COMMENT ON FUNCTION upsert_agent_usage(UUID, UUID, DECIMAL) IS 'Updates agent usage for current month, handling aggregation';
