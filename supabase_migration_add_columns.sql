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