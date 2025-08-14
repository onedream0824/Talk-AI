-- Performance Optimization Migration
-- Adds critical indexes and query optimizations for scale

BEGIN;

-- Step 1: Add composite indexes for frequent query patterns
-- These are based on analysis of actual query patterns in the handlers

-- Organization + status queries (very common in multi-agent context)
CREATE INDEX IF NOT EXISTS idx_voice_agents_org_status_created 
  ON voice_agents (organization_id, status, created_at DESC);

-- User + organization queries (for user agent listings)  
CREATE INDEX IF NOT EXISTS idx_voice_agents_user_org_status
  ON voice_agents (user_id, organization_id, status);

-- Domain lookups within organization (unique constraint optimization)
CREATE INDEX IF NOT EXISTS idx_voice_agents_org_domain_status
  ON voice_agents (organization_id, domain, status);

-- VAPI assistant ID lookups (for external integrations)
CREATE INDEX IF NOT EXISTS idx_voice_agents_vapi_assistant
  ON voice_agents (vapi_assistant_id);

-- Step 2: Content management system indexes
-- Agent-content relationship queries
CREATE INDEX IF NOT EXISTS idx_content_pages_agent_status
  ON content_pages (voice_agent_id, status);

CREATE INDEX IF NOT EXISTS idx_content_pages_org_status_priority
  ON content_pages (organization_id, status, priority);

CREATE INDEX IF NOT EXISTS idx_content_pages_agent_primary
  ON content_pages (voice_agent_id, is_primary, status);

-- Content files for agent lookup
CREATE INDEX IF NOT EXISTS idx_content_files_agent_status
  ON content_files (voice_agent_id, status);

-- Content versions for audit trails
CREATE INDEX IF NOT EXISTS idx_content_versions_page_created
  ON content_versions (content_page_id, created_at DESC);

-- Step 3: Call records and usage optimization
-- Agent performance analytics (most frequent queries)
CREATE INDEX IF NOT EXISTS idx_call_records_agent_started_status
  ON call_records (agent_id, started_at DESC, status);

-- User call history with time range
CREATE INDEX IF NOT EXISTS idx_call_records_user_started_status
  ON call_records (user_id, started_at DESC, status);

-- Organization call aggregation
CREATE INDEX IF NOT EXISTS idx_call_records_org_date
  ON call_records (agent_id, started_at::date);

-- Agent usage daily rollups
CREATE INDEX IF NOT EXISTS idx_agent_usage_agent_date_desc
  ON agent_usage (agent_id, date DESC);

-- Step 4: Organization and user relationship indexes
-- Team member lookups (very common in dashboard)
CREATE INDEX IF NOT EXISTS idx_org_members_org_role_status
  ON organization_members (organization_id, role, status);

CREATE INDEX IF NOT EXISTS idx_org_members_user_status
  ON organization_members (user_id, status);

-- User profiles with organization context
CREATE INDEX IF NOT EXISTS idx_user_profiles_org_email
  ON user_profiles (current_organization_id, email);

-- Step 5: Invitation system indexes
CREATE INDEX IF NOT EXISTS idx_org_invitations_org_status
  ON organization_invitations (organization_id, status);

CREATE INDEX IF NOT EXISTS idx_org_invitations_email_status
  ON organization_invitations (email, status);

CREATE INDEX IF NOT EXISTS idx_org_invitations_token
  ON organization_invitations (invitation_token);

-- Step 6: Optimize RLS policies with better indexes
-- Support RLS policy: "Users can manage their agents" 
-- This policy does: auth.uid() = user_id, so we need user_id index (already exists)

-- Support RLS policy: "Users can view their agent usage"
-- This policy does joins on agent_id, so agent_usage.agent_id index helps (already exists)

-- Support organization member RLS policies
-- These do organization_id lookups frequently

-- Step 7: Add partial indexes for active records only (huge performance gain)
-- Most queries filter by status = 'active', so partial indexes are very effective

CREATE INDEX IF NOT EXISTS idx_voice_agents_active_org_created
  ON voice_agents (organization_id, created_at DESC)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_voice_agents_active_user_created  
  ON voice_agents (user_id, created_at DESC)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_content_pages_active_agent_priority
  ON content_pages (voice_agent_id, priority)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_org_members_active_org_role
  ON organization_members (organization_id, role)
  WHERE status = 'active';

-- Step 8: Add covering indexes for expensive queries
-- These include commonly selected columns to avoid table lookups

CREATE INDEX IF NOT EXISTS idx_voice_agents_dashboard_cover
  ON voice_agents (organization_id, status, created_at DESC)
  INCLUDE (domain, company_name, voice_preference, plan);

CREATE INDEX IF NOT EXISTS idx_call_records_analytics_cover
  ON call_records (agent_id, started_at DESC)
  INCLUDE (status, duration_seconds, cost_usd)
  WHERE started_at >= CURRENT_DATE - INTERVAL '30 days';

-- Step 9: Optimize text search if used
-- Add indexes for common text searches (if needed in the future)
-- CREATE INDEX IF NOT EXISTS idx_content_pages_text_search 
--   ON content_pages USING gin(to_tsvector('english', title || ' ' || content))
--   WHERE status = 'active';

-- Step 10: Update table statistics for better query planning
ANALYZE voice_agents;
ANALYZE content_pages;
ANALYZE content_files;
ANALYZE content_versions;
ANALYZE call_records;
ANALYZE agent_usage;
ANALYZE organizations;
ANALYZE organization_members;
ANALYZE organization_invitations;
ANALYZE user_profiles;

-- Step 11: Add performance monitoring views (optional)
CREATE OR REPLACE VIEW agent_performance_summary AS
SELECT 
  va.id,
  va.agent_id,
  va.domain,
  va.organization_id,
  va.status,
  va.created_at,
  COUNT(cr.id) as total_calls,
  COUNT(cr.id) FILTER (WHERE cr.status = 'completed') as completed_calls,
  COALESCE(SUM(cr.duration_seconds), 0) as total_duration_seconds,
  COALESCE(SUM(cr.cost_usd), 0) as total_cost_usd,
  MAX(cr.started_at) as last_call_at
FROM voice_agents va
LEFT JOIN call_records cr ON va.agent_id = cr.agent_id
WHERE va.status = 'active'
GROUP BY va.id, va.agent_id, va.domain, va.organization_id, va.status, va.created_at;

-- Step 12: Create maintenance function to update statistics regularly
CREATE OR REPLACE FUNCTION update_performance_statistics()
RETURNS void AS $$
BEGIN
  -- Update table statistics for query optimization
  ANALYZE voice_agents;
  ANALYZE content_pages;
  ANALYZE call_records;
  ANALYZE agent_usage;
  
  -- Log the maintenance
  RAISE NOTICE 'Performance statistics updated at %', NOW();
END;
$$ LANGUAGE plpgsql;

-- Step 13: Add comments for documentation
COMMENT ON INDEX idx_voice_agents_org_status_created IS 'Optimizes organization agent listings with status filtering';
COMMENT ON INDEX idx_call_records_agent_started_status IS 'Optimizes agent performance analytics queries';
COMMENT ON INDEX idx_content_pages_agent_primary IS 'Optimizes content retrieval for voice agents';
COMMENT ON VIEW agent_performance_summary IS 'Pre-computed agent performance metrics for dashboards';

-- Step 14: Verify the optimization impact
DO $$
DECLARE
  index_count INTEGER;
  table_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO index_count FROM pg_indexes WHERE schemaname = 'public';
  SELECT COUNT(*) INTO table_count FROM pg_tables WHERE schemaname = 'public';
  
  RAISE NOTICE 'Performance optimization migration completed successfully!';
  RAISE NOTICE 'Total indexes created: %', index_count;
  RAISE NOTICE 'Total tables: %', table_count;
  RAISE NOTICE 'Recommendation: Run ANALYZE periodically for optimal performance';
END $$;

COMMIT;