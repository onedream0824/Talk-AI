-- Drop all existing versions of the add_usage_credit function
DROP FUNCTION IF EXISTS add_usage_credit(UUID, INTEGER, TEXT, UUID);
DROP FUNCTION IF EXISTS add_usage_credit(UUID, INTEGER, TEXT, TEXT);

-- Create the correct version with TEXT admin_id
CREATE OR REPLACE FUNCTION add_usage_credit(
  p_organization_id UUID,
  p_credit_amount INTEGER,
  p_reason TEXT DEFAULT 'Admin adjustment',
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
  WHERE id = p_organization_id;
  
  -- Get the new credit total
  SELECT COALESCE(usage_credit, 0) INTO v_new_credit
  FROM organizations
  WHERE id = p_organization_id;
  
  -- Return the new credit total and the event
  RETURN jsonb_build_object(
    'new_credit_total', v_new_credit,
    'credit_event', v_credit_event
  );
END;
$$ LANGUAGE plpgsql;

-- Grant permissions
GRANT EXECUTE ON FUNCTION add_usage_credit(UUID, INTEGER, TEXT, TEXT) TO service_role;
