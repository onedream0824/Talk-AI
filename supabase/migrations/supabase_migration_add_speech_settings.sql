-- Migration: Add speech rate and language settings to voice_agents table
-- Date: 2024-01-XX
-- Description: Add support for speech rate and language configuration in voice agents

-- Add speech_rate column
ALTER TABLE voice_agents 
ADD COLUMN IF NOT EXISTS speech_rate TEXT DEFAULT 'normal' CHECK (speech_rate IN ('slow', 'normal', 'fast'));

-- Add language column  
ALTER TABLE voice_agents 
ADD COLUMN IF NOT EXISTS language TEXT DEFAULT 'en-US';

-- Add voice_tone column if it doesn't exist (for completeness)
ALTER TABLE voice_agents 
ADD COLUMN IF NOT EXISTS voice_tone TEXT DEFAULT 'professional' CHECK (voice_tone IN ('professional', 'friendly', 'casual'));

-- Add system_prompt column if it doesn't exist (for completeness)
ALTER TABLE voice_agents 
ADD COLUMN IF NOT EXISTS system_prompt TEXT;

-- Add comment to document the new columns
COMMENT ON COLUMN voice_agents.speech_rate IS 'Speech rate setting for voice synthesis (slow, normal, fast)';
COMMENT ON COLUMN voice_agents.language IS 'Language code for voice synthesis (e.g., en-US, en-GB)';
COMMENT ON COLUMN voice_agents.voice_tone IS 'Voice tone personality (professional, friendly, casual)';
COMMENT ON COLUMN voice_agents.system_prompt IS 'Custom system prompt for the AI assistant'; 