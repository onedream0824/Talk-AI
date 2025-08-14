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
  company_name TEXT, -- Company name extracted from domain
  monthly_visits INTEGER, -- Monthly website visits
  content_source TEXT, -- Source of content (scraping, file, manual)
  voice_preference TEXT NOT NULL,
  voice_tone TEXT DEFAULT 'professional' CHECK (voice_tone IN ('professional', 'friendly', 'casual')),
  speech_rate TEXT DEFAULT 'normal' CHECK (speech_rate IN ('slow', 'normal', 'fast')),
  language TEXT DEFAULT 'en-US',
  first_message TEXT NOT NULL,
  system_prompt TEXT,
  plan TEXT NOT NULL, -- Also support selected_plan for compatibility
  selected_plan TEXT, -- Alternative plan field name
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'error', 'disabled')),
  widget_code TEXT NOT NULL,
  scraped_content TEXT,
  customer_name TEXT, -- Customer name from onboarding
  customer_email TEXT, -- Customer email from onboarding
  stripe_session_id TEXT, -- Stripe payment session ID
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

-- Function to insert voice agent directly (for demo/development)
-- This bypasses normal auth flow and creates temporary users
CREATE OR REPLACE FUNCTION insert_voice_agent_direct(
  p_user_id UUID,
  p_agent_id TEXT,
  p_vapi_assistant_id TEXT,
  p_domain TEXT,
  p_voice_preference TEXT,
  p_first_message TEXT,
  p_plan TEXT,
  p_widget_code TEXT,
  p_scraped_content TEXT,
  p_user_email TEXT,
  p_user_name TEXT
) RETURNS UUID AS $$
DECLARE
  agent_uuid UUID;
BEGIN
  -- First, try to create a temporary auth user record
  -- This is a simplified approach for demo purposes
  BEGIN
    INSERT INTO auth.users (
      id,
      email,
      email_confirmed_at,
      created_at,
      updated_at,
      raw_user_meta_data
    ) VALUES (
      p_user_id,
      p_user_email,
      NOW(),
      NOW(),
      NOW(),
      jsonb_build_object('full_name', p_user_name)
    ) ON CONFLICT (email) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    -- If auth.users insertion fails, continue with temp user approach
    NULL;
  END;

  -- Create user profile
  INSERT INTO user_profiles (id, email, full_name)
  VALUES (p_user_id, p_user_email, p_user_name)
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = EXCLUDED.full_name,
    updated_at = NOW();

  -- Insert voice agent
  INSERT INTO voice_agents (
    user_id,
    agent_id,
    vapi_assistant_id,
    domain,
    voice_preference,
    first_message,
    plan,
    status,
    widget_code,
    scraped_content,
    customization
  ) VALUES (
    p_user_id,
    p_agent_id,
    p_vapi_assistant_id,
    p_domain,
    p_voice_preference,
    p_first_message,
    p_plan,
    'active',
    p_widget_code,
    p_scraped_content,
    jsonb_build_object('color', '#667eea', 'position', 'bottom-right', 'theme', 'modern')
  ) RETURNING id INTO agent_uuid;

  RETURN agent_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER; 