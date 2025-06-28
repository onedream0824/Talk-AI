-- Assistants table for managing VAPI agent instances
CREATE TABLE assistants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  assistant_id TEXT NOT NULL UNIQUE, -- VAPI assistant ID
  schema_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'error', 'disabled')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  monthly_seconds_used INTEGER DEFAULT 0
);

-- Agent usage tracking for billing
CREATE TABLE agent_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assistant_id TEXT NOT NULL REFERENCES assistants(assistant_id) ON DELETE CASCADE,
  date DATE NOT NULL,
  seconds INTEGER DEFAULT 0,
  calls INTEGER DEFAULT 0,
  cost_usd NUMERIC(10,2) DEFAULT 0.00,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(assistant_id, date)
);

-- Indexes for performance
CREATE INDEX idx_assistants_site_id ON assistants(site_id);
CREATE INDEX idx_assistants_status ON assistants(status);
CREATE INDEX idx_agent_usage_assistant_id ON agent_usage(assistant_id);
CREATE INDEX idx_agent_usage_date ON agent_usage(date);

-- RLS policies
ALTER TABLE assistants ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_usage ENABLE ROW LEVEL SECURITY;

-- Users can only access assistants for sites they own
CREATE POLICY "Users can manage their assistants" ON assistants
  FOR ALL USING (
    site_id IN (
      SELECT id FROM sites WHERE user_id = auth.uid()
    )
  );

-- Users can only view usage for their assistants
CREATE POLICY "Users can view their agent usage" ON agent_usage
  FOR SELECT USING (
    assistant_id IN (
      SELECT assistant_id FROM assistants a
      JOIN sites s ON a.site_id = s.id
      WHERE s.user_id = auth.uid()
    )
  );

-- Function to get user's agents with site info
CREATE OR REPLACE FUNCTION get_agents(user_id UUID)
RETURNS TABLE (
  id UUID,
  site_id UUID,
  domain TEXT,
  assistant_id TEXT,
  status TEXT,
  created_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE,
  monthly_seconds_used INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    a.id,
    a.site_id,
    s.domain,
    a.assistant_id,
    a.status,
    a.created_at,
    a.updated_at,
    a.monthly_seconds_used
  FROM assistants a
  JOIN sites s ON a.site_id = s.id
  WHERE s.user_id = get_agents.user_id
  ORDER BY a.updated_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER; 