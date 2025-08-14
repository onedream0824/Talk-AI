-- Add voice_tone column to voice_agents table
-- This allows storing the voice tone preference (professional, friendly, casual)

ALTER TABLE voice_agents 
ADD COLUMN voice_tone VARCHAR(20) DEFAULT 'professional' CHECK (voice_tone IN ('professional', 'friendly', 'casual'));

-- Add comment for documentation
COMMENT ON COLUMN voice_agents.voice_tone IS 'Voice tone preference for the assistant (professional, friendly, casual)';

-- Add system_prompt column to store the generated system prompt
ALTER TABLE voice_agents 
ADD COLUMN system_prompt TEXT;

-- Add comment for documentation
COMMENT ON COLUMN voice_agents.system_prompt IS 'Generated system prompt for the VAPI assistant based on tone and content';

-- Update existing records to have the default value
UPDATE voice_agents 
SET voice_tone = 'professional' 
WHERE voice_tone IS NULL; 