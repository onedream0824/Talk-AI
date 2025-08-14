-- SQL Functions for Call Polling and Usage Tracking
-- Run these in your Supabase SQL editor

-- Function to update daily usage from call records
CREATE OR REPLACE FUNCTION update_daily_usage_from_calls()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  -- Insert or update daily usage aggregates from call_records
  INSERT INTO agent_usage (
    agent_id,
    date,
    calls,
    seconds,
    total_minutes,
    cost_usd
  )
  SELECT 
    cr.agent_id,
    DATE(cr.started_at) as date,
    COUNT(*) as calls,
    COALESCE(SUM(cr.duration_seconds), 0) as seconds,
    ROUND(COALESCE(SUM(cr.duration_seconds), 0) / 60.0, 2) as total_minutes,
    COALESCE(SUM(cr.cost_usd), 0) as cost_usd
  FROM call_records cr
  WHERE cr.started_at >= CURRENT_DATE - INTERVAL '7 days'
    AND cr.status IN ('completed', 'ended')
  GROUP BY cr.agent_id, DATE(cr.started_at)
  ON CONFLICT (agent_id, date) 
  DO UPDATE SET
    calls = EXCLUDED.calls,
    seconds = EXCLUDED.seconds,
    total_minutes = EXCLUDED.total_minutes,
    cost_usd = EXCLUDED.cost_usd,
    updated_at = NOW();
END;
$$;

-- Function to get user total usage stats
CREATE OR REPLACE FUNCTION get_user_total_usage(
  user_uuid UUID,
  days_back INTEGER DEFAULT 30
)
RETURNS TABLE (
  total_calls BIGINT,
  total_seconds BIGINT,
  total_minutes NUMERIC,
  total_cost NUMERIC,
  avg_call_duration NUMERIC
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COALESCE(SUM(cr.calls_count), 0) as total_calls,
    COALESCE(SUM(cr.duration_seconds), 0) as total_seconds,
    ROUND(COALESCE(SUM(cr.duration_seconds), 0) / 60.0, 2) as total_minutes,
    COALESCE(SUM(cr.cost_usd), 0) as total_cost,
    CASE 
      WHEN COALESCE(SUM(cr.calls_count), 0) > 0 
      THEN ROUND(COALESCE(SUM(cr.duration_seconds), 0) / COALESCE(SUM(cr.calls_count), 1), 2)
      ELSE 0
    END as avg_call_duration
  FROM (
    SELECT 
      COUNT(*) as calls_count,
      SUM(duration_seconds) as duration_seconds,
      SUM(cost_usd) as cost_usd
    FROM call_records cr
    JOIN voice_agents va ON cr.agent_id = va.agent_id
    WHERE va.user_id = user_uuid
      AND cr.started_at >= CURRENT_DATE - INTERVAL '1 day' * days_back
      AND cr.status IN ('completed', 'ended')
  ) cr;
END;
$$;

-- Function to get user recent calls
CREATE OR REPLACE FUNCTION get_user_recent_calls(
  user_uuid UUID,
  limit_count INTEGER DEFAULT 10
)
RETURNS TABLE (
  call_id TEXT,
  agent_domain TEXT,
  status TEXT,
  call_type TEXT,
  started_at TIMESTAMP WITH TIME ZONE,
  ended_at TIMESTAMP WITH TIME ZONE,
  duration_seconds INTEGER,
  cost_usd NUMERIC,
  sentiment TEXT
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    cr.call_id,
    va.domain as agent_domain,
    cr.status,
    cr.call_type,
    cr.started_at,
    cr.ended_at,
    cr.duration_seconds,
    cr.cost_usd,
    cr.sentiment
  FROM call_records cr
  JOIN voice_agents va ON cr.agent_id = va.agent_id
  WHERE va.user_id = user_uuid
    AND cr.started_at IS NOT NULL
  ORDER BY cr.started_at DESC
  LIMIT limit_count;
END;
$$;

-- Function to get agent call summary
CREATE OR REPLACE FUNCTION get_agent_call_summary(
  agent_id_param TEXT,
  days_back INTEGER DEFAULT 7
)
RETURNS TABLE (
  total_calls BIGINT,
  completed_calls BIGINT,
  failed_calls BIGINT,
  total_duration_minutes NUMERIC,
  total_cost NUMERIC,
  avg_duration_seconds NUMERIC,
  last_call_at TIMESTAMP WITH TIME ZONE
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*) as total_calls,
    COUNT(*) FILTER (WHERE status IN ('completed', 'ended')) as completed_calls,
    COUNT(*) FILTER (WHERE status IN ('failed', 'busy', 'no-answer', 'canceled')) as failed_calls,
    ROUND(COALESCE(SUM(duration_seconds), 0) / 60.0, 2) as total_duration_minutes,
    COALESCE(SUM(cost_usd), 0) as total_cost,
    ROUND(COALESCE(AVG(duration_seconds), 0), 2) as avg_duration_seconds,
    MAX(started_at) as last_call_at
  FROM call_records
  WHERE agent_id = agent_id_param
    AND started_at >= CURRENT_DATE - INTERVAL '1 day' * days_back;
END;
$$;

-- Function to clean up old call records (optional - for maintenance)
CREATE OR REPLACE FUNCTION cleanup_old_call_records(
  days_to_keep INTEGER DEFAULT 90
)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM call_records 
  WHERE started_at < CURRENT_DATE - INTERVAL '1 day' * days_to_keep;
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_call_records_agent_started 
ON call_records(agent_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_call_records_user_started 
ON call_records(user_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_call_records_status 
ON call_records(status);

CREATE INDEX IF NOT EXISTS idx_call_records_vapi_assistant 
ON call_records(vapi_assistant_id);

CREATE INDEX IF NOT EXISTS idx_agent_usage_agent_date 
ON agent_usage(agent_id, date DESC);

-- Grant permissions (adjust as needed for your setup)
GRANT EXECUTE ON FUNCTION update_daily_usage_from_calls() TO service_role;
GRANT EXECUTE ON FUNCTION get_user_total_usage(UUID, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION get_user_recent_calls(UUID, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION get_agent_call_summary(TEXT, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION cleanup_old_call_records(INTEGER) TO service_role; 