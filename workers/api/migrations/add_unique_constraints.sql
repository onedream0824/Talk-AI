-- Migration: Add unique constraints to prevent duplicate agents
-- This prevents race conditions at the database level

BEGIN;

-- 1. First, let's see if there are any existing duplicates
-- (Run this manually to check before applying constraints)

/*
SELECT 
  user_id, 
  domain, 
  COUNT(*) as agent_count,
  string_agg(agent_id, ', ') as agent_ids,
  string_agg(created_at::text, ', ') as created_dates
FROM voice_agents 
GROUP BY user_id, domain 
HAVING COUNT(*) > 1
ORDER BY agent_count DESC;
*/

-- 2. Clean up any existing duplicates (keep the oldest one)
-- Only run this if duplicates exist
WITH duplicates AS (
  SELECT 
    user_id, 
    domain,
    ROW_NUMBER() OVER (
      PARTITION BY user_id, domain 
      ORDER BY created_at ASC
    ) as rn,
    id
  FROM voice_agents
),
to_delete AS (
  SELECT id 
  FROM duplicates 
  WHERE rn > 1
)
DELETE FROM voice_agents 
WHERE id IN (SELECT id FROM to_delete);

-- 3. Add unique constraint to prevent future duplicates
-- This ensures only one agent per user-domain combination
ALTER TABLE voice_agents 
ADD CONSTRAINT unique_user_domain 
UNIQUE (user_id, domain);

-- 4. Add additional helpful constraints
-- Prevent duplicate agent_ids (should be globally unique)
ALTER TABLE voice_agents 
ADD CONSTRAINT unique_agent_id 
UNIQUE (agent_id);

-- 5. Add index for better performance on common queries
CREATE INDEX IF NOT EXISTS idx_voice_agents_user_domain 
ON voice_agents (user_id, domain);

CREATE INDEX IF NOT EXISTS idx_voice_agents_user_id 
ON voice_agents (user_id);

CREATE INDEX IF NOT EXISTS idx_voice_agents_domain 
ON voice_agents (domain);

-- 6. Add check constraint to ensure agent_id follows expected pattern
ALTER TABLE voice_agents 
ADD CONSTRAINT check_agent_id_format 
CHECK (agent_id ~ '^agent_[a-zA-Z0-9_]+_[0-9]+$');

-- 7. Create a function to safely create agents with retry logic
CREATE OR REPLACE FUNCTION create_agent_safely(
  p_user_id UUID,
  p_agent_id TEXT,
  p_vapi_assistant_id TEXT,
  p_domain TEXT,
  p_voice_preference TEXT DEFAULT 'female',
  p_plan TEXT DEFAULT 'starter',
  p_customer_name TEXT DEFAULT NULL,
  p_customer_email TEXT DEFAULT NULL,
  p_widget_code TEXT DEFAULT NULL,
  p_first_message TEXT DEFAULT NULL,
  p_scraped_content TEXT DEFAULT NULL,
  p_stripe_session_id TEXT DEFAULT NULL,
  p_status TEXT DEFAULT 'active',
  p_content_source TEXT DEFAULT 'scraping'
) RETURNS JSON AS $$
DECLARE
  result JSON;
  existing_agent RECORD;
BEGIN
  -- Check if agent already exists for this user/domain
  SELECT * INTO existing_agent 
  FROM voice_agents 
  WHERE user_id = p_user_id AND domain = p_domain;
  
  IF existing_agent IS NOT NULL THEN
    -- Return existing agent info
    result := json_build_object(
      'success', false,
      'error', 'Agent already exists for this domain',
      'existing_agent_id', existing_agent.agent_id,
      'existing_assistant_id', existing_agent.vapi_assistant_id,
      'created_at', existing_agent.created_at
    );
    RETURN result;
  END IF;
  
  -- Try to insert new agent
  BEGIN
    INSERT INTO voice_agents (
      user_id, agent_id, vapi_assistant_id, domain, voice_preference,
      plan, customer_name, customer_email, widget_code, first_message,
      scraped_content, stripe_session_id, status, content_source
    ) VALUES (
      p_user_id, p_agent_id, p_vapi_assistant_id, p_domain, p_voice_preference,
      p_plan, p_customer_name, p_customer_email, p_widget_code, p_first_message,
      p_scraped_content, p_stripe_session_id, p_status, p_content_source
    );
    
    result := json_build_object(
      'success', true,
      'agent_id', p_agent_id,
      'assistant_id', p_vapi_assistant_id,
      'domain', p_domain,
      'message', 'Agent created successfully'
    );
    
  EXCEPTION 
    WHEN unique_violation THEN
      -- Handle race condition - another process created the agent
      SELECT * INTO existing_agent 
      FROM voice_agents 
      WHERE user_id = p_user_id AND domain = p_domain;
      
      result := json_build_object(
        'success', false,
        'error', 'Agent already exists (created during this request)',
        'existing_agent_id', existing_agent.agent_id,
        'existing_assistant_id', existing_agent.vapi_assistant_id,
        'created_at', existing_agent.created_at
      );
  END;
  
  RETURN result;
END;
$$ LANGUAGE plpgsql;

-- 8. Create function to get agent by user and domain
CREATE OR REPLACE FUNCTION get_agent_by_user_domain(
  p_user_id UUID,
  p_domain TEXT
) RETURNS TABLE (
  agent_id TEXT,
  vapi_assistant_id TEXT,
  domain TEXT,
  voice_preference TEXT,
  plan TEXT,
  status TEXT,
  widget_code TEXT,
  first_message TEXT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    va.agent_id,
    va.vapi_assistant_id,
    va.domain,
    va.voice_preference,
    va.plan,
    va.status,
    va.widget_code,
    va.first_message,
    va.created_at,
    va.updated_at
  FROM voice_agents va
  WHERE va.user_id = p_user_id AND va.domain = p_domain;
END;
$$ LANGUAGE plpgsql;

-- 9. Add audit logging for agent creation
CREATE TABLE IF NOT EXISTS agent_creation_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,
  domain TEXT,
  agent_id TEXT,
  attempt_result TEXT, -- 'success', 'duplicate', 'error'
  error_message TEXT,
  request_fingerprint TEXT, -- Hash of request data to identify duplicates
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_agent_creation_attempts_user_domain 
ON agent_creation_attempts (user_id, domain, created_at);

-- 10. Create function to log creation attempts
CREATE OR REPLACE FUNCTION log_agent_creation_attempt(
  p_user_id UUID,
  p_domain TEXT,
  p_agent_id TEXT,
  p_result TEXT,
  p_error_message TEXT DEFAULT NULL,
  p_request_fingerprint TEXT DEFAULT NULL
) RETURNS VOID AS $$
BEGIN
  INSERT INTO agent_creation_attempts (
    user_id, domain, agent_id, attempt_result, 
    error_message, request_fingerprint
  ) VALUES (
    p_user_id, p_domain, p_agent_id, p_result,
    p_error_message, p_request_fingerprint
  );
END;
$$ LANGUAGE plpgsql;

COMMIT;

-- Usage Examples:
/*
-- 1. Safely create an agent (handles duplicates automatically)
SELECT create_agent_safely(
  'user-uuid-here'::UUID,
  'agent_example_com_1673123456789',
  'vapi-assistant-id',
  'example.com',
  'female',
  'starter',
  'John Doe',
  'john@example.com'
);

-- 2. Get existing agent for user/domain
SELECT * FROM get_agent_by_user_domain(
  'user-uuid-here'::UUID,
  'example.com'
);

-- 3. Check for recent duplicate attempts
SELECT * FROM agent_creation_attempts 
WHERE user_id = 'user-uuid-here'::UUID 
  AND domain = 'example.com'
  AND created_at > NOW() - INTERVAL '1 hour'
ORDER BY created_at DESC;
*/ 