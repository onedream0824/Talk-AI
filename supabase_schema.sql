-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- User profiles table (extends auth.users)
CREATE TABLE user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Voice agents table for managing user's VAPI assistants
CREATE TABLE voice_agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  agent_id TEXT NOT NULL UNIQUE, -- Our internal agent ID
  vapi_assistant_id TEXT NOT NULL, -- VAPI assistant ID
  domain TEXT NOT NULL,
  voice_preference TEXT NOT NULL,
  first_message TEXT NOT NULL,
  plan TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'error', 'disabled')),
  widget_code TEXT NOT NULL,
  scraped_content TEXT,
  customization JSONB DEFAULT '{"color": "#667eea", "position": "bottom-right", "theme": "modern"}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Agent usage tracking for billing
CREATE TABLE agent_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id TEXT NOT NULL REFERENCES voice_agents(agent_id) ON DELETE CASCADE,
  date DATE NOT NULL,
  seconds INTEGER DEFAULT 0,
  calls INTEGER DEFAULT 0,
  cost_usd NUMERIC(10,2) DEFAULT 0.00,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(agent_id, date)
);

-- Indexes for performance
CREATE INDEX idx_voice_agents_user_id ON voice_agents(user_id);
CREATE INDEX idx_voice_agents_agent_id ON voice_agents(agent_id);
CREATE INDEX idx_voice_agents_status ON voice_agents(status);
CREATE INDEX idx_agent_usage_agent_id ON agent_usage(agent_id);
CREATE INDEX idx_agent_usage_date ON agent_usage(date);

-- RLS policies
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE voice_agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_usage ENABLE ROW LEVEL SECURITY;

-- User profiles policies
CREATE POLICY "Users can view own profile" ON user_profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON user_profiles
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile" ON user_profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

-- Voice agents policies
CREATE POLICY "Users can manage their agents" ON voice_agents
  FOR ALL USING (auth.uid() = user_id);

-- Agent usage policies
CREATE POLICY "Users can view their agent usage" ON agent_usage
  FOR SELECT USING (
    agent_id IN (
      SELECT agent_id FROM voice_agents WHERE user_id = auth.uid()
    )
  );

-- Function to create user profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.user_profiles (id, email, full_name)
  VALUES (new.id, new.email, new.raw_user_meta_data->>'full_name');
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to create profile on user signup
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- Function to get user's agents with full details
CREATE OR REPLACE FUNCTION get_user_agents(user_uuid UUID)
RETURNS TABLE (
  id UUID,
  agent_id TEXT,
  vapi_assistant_id TEXT,
  domain TEXT,
  voice_preference TEXT,
  first_message TEXT,
  plan TEXT,
  status TEXT,
  widget_code TEXT,
  customization JSONB,
  created_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    va.id,
    va.agent_id,
    va.vapi_assistant_id,
    va.domain,
    va.voice_preference,
    va.first_message,
    va.plan,
    va.status,
    va.widget_code,
    va.customization,
    va.created_at,
    va.updated_at
  FROM voice_agents va
  WHERE va.user_id = user_uuid
  ORDER BY va.updated_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER; 