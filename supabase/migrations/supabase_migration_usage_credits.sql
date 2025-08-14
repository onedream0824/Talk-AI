-- Add usage credit system to organizations
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS usage_credit INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS last_credit_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS credit_history JSONB DEFAULT '[]'::jsonb;

-- Add comment for clarity
COMMENT ON COLUMN organizations.usage_credit IS 'Minutes to subtract from actual usage for display purposes. Does not affect billing.';
COMMENT ON COLUMN organizations.credit_history IS 'Array of credit events: [{amount, reason, admin_id, created_at}]';

-- First drop the existing function to avoid conflicts
DROP FUNCTION IF EXISTS get_organization_current_usage(UUID);

-- Update the get_organization_current_usage function to handle credits
-- This maintains the same signature as before but adds credit support
CREATE OR REPLACE FUNCTION get_organization_current_usage(org_id UUID)
RETURNS TABLE(
  total_minutes DECIMAL(10,2),
  minute_limit INTEGER,
  usage_percentage DECIMAL(5,2),
  subscription_plan subscription_plan,
  actual_minutes DECIMAL(10,2),
  usage_credit INTEGER,
  net_minutes DECIMAL(10,2)
) AS $$
DECLARE
  current_month TEXT := TO_CHAR(NOW(), 'YYYY-MM');
  org_record RECORD;
  total_org_minutes DECIMAL(10,2) := 0;
  org_usage_credit INTEGER := 0;
  net_org_minutes DECIMAL(10,2) := 0;
BEGIN
  -- Get organization details including usage credit
  SELECT o.minute_limit, o.subscription_plan, COALESCE(o.usage_credit, 0) as usage_credit
  INTO org_record
  FROM organizations o
  WHERE o.id = org_id;

  -- If organization not found, return zeros
  IF org_record IS NULL THEN
    RETURN QUERY SELECT 
      0::DECIMAL(10,2), 
      0::INTEGER, 
      0::DECIMAL(5,2), 
      'starter'::subscription_plan,
      0::DECIMAL(10,2),
      0::INTEGER,
      0::DECIMAL(10,2);
    RETURN;
  END IF;

  org_usage_credit := org_record.usage_credit;

  -- Get current month total minutes for all agents in the organization
  SELECT COALESCE(SUM(au.total_minutes), 0)
  INTO total_org_minutes
  FROM agent_usage au
  JOIN voice_agents va ON au.agent_id = va.agent_id
  WHERE va.organization_id = org_id
    AND au.month_year = current_month;

  -- Calculate net minutes (actual minus credits, cannot go below 0)
  net_org_minutes := GREATEST(0, total_org_minutes - org_usage_credit);

  -- Return the results with both actual and net usage
  RETURN QUERY SELECT 
    net_org_minutes as total_minutes,  -- Keep this as net for backward compatibility
    org_record.minute_limit,
    CASE 
      WHEN org_record.minute_limit > 0 THEN 
        ROUND((net_org_minutes / org_record.minute_limit) * 100, 2)
      ELSE 0
    END::DECIMAL(5,2) as usage_percentage,
    org_record.subscription_plan,
    total_org_minutes as actual_minutes,
    org_usage_credit as usage_credit,
    net_org_minutes as net_minutes;
END;
$$ LANGUAGE plpgsql;

-- Create function to add usage credits
CREATE OR REPLACE FUNCTION add_usage_credit(
  p_organization_id UUID,
  p_credit_amount INTEGER,
  p_reason TEXT,
  p_admin_id TEXT DEFAULT 'system'
)
RETURNS JSONB AS $$
DECLARE
  v_credit_event JSONB;
  v_new_credit INTEGER;
BEGIN
  -- Create credit event record
  v_credit_event := jsonb_build_object(
    'amount', p_credit_amount,
    'reason', p_reason,
    'admin_id', p_admin_id,
    'created_at', NOW()
  );
  
  -- Update organization with new credit and append to history
  UPDATE organizations
  SET 
    usage_credit = COALESCE(usage_credit, 0) + p_credit_amount,
    last_credit_at = NOW(),
    credit_history = COALESCE(credit_history, '[]'::jsonb) || v_credit_event
  WHERE id = p_organization_id
  RETURNING usage_credit INTO v_new_credit;
  
  -- Return the credit event with new total
  RETURN jsonb_build_object(
    'success', true,
    'new_credit_total', v_new_credit,
    'credit_event', v_credit_event
  );
END;
$$ LANGUAGE plpgsql;

-- Create function to reset credits at month start (optional - for automatic resets)
CREATE OR REPLACE FUNCTION reset_monthly_credits()
RETURNS void AS $$
BEGIN
  -- Reset usage credits to 0 for all organizations
  -- This would typically be called by a scheduled job at month start
  UPDATE organizations
  SET 
    usage_credit = 0,
    credit_history = credit_history || jsonb_build_object(
      'amount', -usage_credit,
      'reason', 'Monthly reset',
      'admin_id', NULL,
      'created_at', NOW()
    )
  WHERE usage_credit > 0;
END;
$$ LANGUAGE plpgsql;

-- Grant permissions
GRANT EXECUTE ON FUNCTION get_organization_current_usage(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION add_usage_credit(UUID, INTEGER, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION reset_monthly_credits() TO service_role;

-- Add comment for the updated function
COMMENT ON FUNCTION get_organization_current_usage(UUID) IS 'Gets current month usage statistics for an organization with credit support. Returns both actual and net usage.';
