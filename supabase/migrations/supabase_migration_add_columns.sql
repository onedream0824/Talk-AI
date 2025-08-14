-- Migration to add missing columns to voice_agents table
-- Run this in your Supabase SQL editor

ALTER TABLE voice_agents 
ADD COLUMN IF NOT EXISTS company_name TEXT,
ADD COLUMN IF NOT EXISTS monthly_visits INTEGER,
ADD COLUMN IF NOT EXISTS content_source TEXT,
ADD COLUMN IF NOT EXISTS customer_name TEXT,
ADD COLUMN IF NOT EXISTS customer_email TEXT,
ADD COLUMN IF NOT EXISTS stripe_session_id TEXT;

-- Add selected_plan as an alias for plan (for compatibility)
ALTER TABLE voice_agents 
ADD COLUMN IF NOT EXISTS selected_plan TEXT;

-- Update the plan column to allow nulls temporarily for migration
ALTER TABLE voice_agents 
ALTER COLUMN plan DROP NOT NULL;

-- Copy existing plan values to selected_plan for consistency
UPDATE voice_agents SET selected_plan = plan WHERE selected_plan IS NULL;

-- Make plan required again
ALTER TABLE voice_agents 
ALTER COLUMN plan SET NOT NULL; 

-- Migration to enhance usage tracking for call polling
-- Add call tracking table and enhance agent_usage

-- Create call_records table for detailed call tracking
CREATE TABLE IF NOT EXISTS call_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  call_id TEXT NOT NULL UNIQUE, -- VAPI call ID
  agent_id TEXT NOT NULL REFERENCES voice_agents(agent_id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  vapi_assistant_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unknown',
  call_type TEXT DEFAULT 'webCall', -- 'webCall', 'inboundPhoneCall', 'outboundPhoneCall'
  started_at TIMESTAMP WITH TIME ZONE,
  ended_at TIMESTAMP WITH TIME ZONE,
  duration_seconds INTEGER DEFAULT 0,
  cost_usd NUMERIC(10,4) DEFAULT 0.0000,
  cost_breakdown JSONB, -- Store VAPI cost breakdown
  transcript TEXT,
  summary TEXT,
  sentiment TEXT DEFAULT 'neutral',
  messages_count INTEGER DEFAULT 0,
  recording_url TEXT,
  processed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add indexes for call_records
CREATE INDEX IF NOT EXISTS idx_call_records_agent_id ON call_records(agent_id);
CREATE INDEX IF NOT EXISTS idx_call_records_user_id ON call_records(user_id);
CREATE INDEX IF NOT EXISTS idx_call_records_call_id ON call_records(call_id);
CREATE INDEX IF NOT EXISTS idx_call_records_started_at ON call_records(started_at);
CREATE INDEX IF NOT EXISTS idx_call_records_status ON call_records(status);

-- Add columns to agent_usage for better tracking
ALTER TABLE agent_usage ADD COLUMN IF NOT EXISTS last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW();
ALTER TABLE agent_usage ADD COLUMN IF NOT EXISTS total_minutes NUMERIC(10,2) DEFAULT 0.00;

-- Enable RLS for call_records
ALTER TABLE call_records ENABLE ROW LEVEL SECURITY;

-- RLS policies for call_records
CREATE POLICY "Users can view their call records" ON call_records
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Users can insert their call records" ON call_records
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update their call records" ON call_records
  FOR UPDATE USING (user_id = auth.uid()); 