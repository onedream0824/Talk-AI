-- Migration: Add Agent Relationships to Content Management Tables
-- This enables agent-specific content management where Content → Agent → Organization

BEGIN;

-- Step 1: Add voice_agent_id column to content_pages table
ALTER TABLE content_pages 
ADD COLUMN IF NOT EXISTS voice_agent_id UUID REFERENCES voice_agents(id) ON DELETE CASCADE;

-- Step 2: Add voice_agent_id column to content_files table  
ALTER TABLE content_files
ADD COLUMN IF NOT EXISTS voice_agent_id UUID REFERENCES voice_agents(id) ON DELETE CASCADE;

-- Step 3: Create indexes for performance on agent-based queries
CREATE INDEX IF NOT EXISTS idx_content_pages_voice_agent 
ON content_pages(voice_agent_id);

CREATE INDEX IF NOT EXISTS idx_content_files_voice_agent 
ON content_files(voice_agent_id);

-- Step 4: Update RLS policies to work with agent relationships

-- Drop existing content_pages policies
DROP POLICY IF EXISTS "Users can view content pages in their organization" ON content_pages;
DROP POLICY IF EXISTS "Users can manage content pages in their organization" ON content_pages;

-- Create new agent-aware policies for content_pages
CREATE POLICY "Users can view content pages for their organization agents" ON content_pages
  FOR SELECT USING (
    voice_agent_id IN (
      SELECT va.id FROM voice_agents va
      JOIN organization_members om ON va.organization_id = om.organization_id
      WHERE om.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage content pages for their organization agents" ON content_pages
  FOR ALL USING (
    voice_agent_id IN (
      SELECT va.id FROM voice_agents va
      JOIN organization_members om ON va.organization_id = om.organization_id
      WHERE om.user_id = auth.uid()
    )
  );

-- Drop existing content_files policies
DROP POLICY IF EXISTS "Users can view content files in their organization" ON content_files;
DROP POLICY IF EXISTS "Users can manage content files in their organization" ON content_files;

-- Create new agent-aware policies for content_files
CREATE POLICY "Users can view content files for their organization agents" ON content_files
  FOR SELECT USING (
    voice_agent_id IN (
      SELECT va.id FROM voice_agents va
      JOIN organization_members om ON va.organization_id = om.organization_id
      WHERE om.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage content files for their organization agents" ON content_files
  FOR ALL USING (
    voice_agent_id IN (
      SELECT va.id FROM voice_agents va
      JOIN organization_members om ON va.organization_id = om.organization_id
      WHERE om.user_id = auth.uid()
    )
  );

-- Step 5: Add helpful constraints and comments
COMMENT ON COLUMN content_pages.voice_agent_id IS 'Links content to specific voice agent for agent-specific content management';
COMMENT ON COLUMN content_files.voice_agent_id IS 'Links files to specific voice agent for agent-specific file management';

-- Step 6: Create function to migrate existing scraped content to content_pages
CREATE OR REPLACE FUNCTION migrate_scraped_content_to_pages()
RETURNS TABLE (
  migrated_agents INTEGER,
  created_pages INTEGER,
  skipped_agents INTEGER
) AS $$
DECLARE
  agent_record RECORD;
  page_id UUID;
  migrated_count INTEGER := 0;
  created_count INTEGER := 0;
  skipped_count INTEGER := 0;
BEGIN
  -- Loop through all voice agents with scraped content
  FOR agent_record IN 
    SELECT 
      id,
      domain,
      scraped_content,
      organization_id,
      user_id,
      created_at
    FROM voice_agents 
    WHERE scraped_content IS NOT NULL 
    AND scraped_content != ''
    AND LENGTH(TRIM(scraped_content)) > 0
  LOOP
    -- Check if content page already exists for this agent
    IF NOT EXISTS (
      SELECT 1 FROM content_pages 
      WHERE voice_agent_id = agent_record.id
    ) THEN
      -- Create content page from scraped content
      INSERT INTO content_pages (
        voice_agent_id,
        organization_id,
        user_id,
        title,
        slug,
        path,
        content,
        content_type,
        source_type,
        status,
        is_primary,
        include_in_training,
        created_at,
        updated_at
      ) VALUES (
        agent_record.id,
        agent_record.organization_id,
        agent_record.user_id,
        'Website Content for ' || agent_record.domain,
        'homepage-' || REPLACE(agent_record.domain, '.', '-'),
        '/',
        agent_record.scraped_content,
        'text',
        'scraped',
        'active',
        true,
        true,
        agent_record.created_at,
        NOW()
      ) RETURNING id INTO page_id;
      
      created_count := created_count + 1;
      
      -- Create initial version
      INSERT INTO content_versions (
        content_page_id,
        user_id,
        version_number,
        title,
        content,
        content_type,
        change_summary,
        change_type
      ) VALUES (
        page_id,
        agent_record.user_id,
        1,
        'Website Content for ' || agent_record.domain,
        agent_record.scraped_content,
        'text',
        'Initial content from scraped data',
        'import'
      );
      
      migrated_count := migrated_count + 1;
    ELSE
      skipped_count := skipped_count + 1;
    END IF;
  END LOOP;
  
  RETURN QUERY SELECT migrated_count, created_count, skipped_count;
END;
$$ LANGUAGE plpgsql;

-- Step 7: Add validation constraints
-- Ensure content_pages have either organization_id OR voice_agent_id (transitional period)
ALTER TABLE content_pages 
ADD CONSTRAINT content_pages_relationship_check 
CHECK (
  (organization_id IS NOT NULL AND voice_agent_id IS NULL) OR
  (organization_id IS NOT NULL AND voice_agent_id IS NOT NULL)
);

-- Ensure content_files have either organization_id OR voice_agent_id (transitional period)  
ALTER TABLE content_files
ADD CONSTRAINT content_files_relationship_check
CHECK (
  (organization_id IS NOT NULL AND voice_agent_id IS NULL) OR
  (organization_id IS NOT NULL AND voice_agent_id IS NOT NULL)
);

-- Step 8: Verification query template
DO $$
DECLARE
  agents_with_content INTEGER;
  total_agents INTEGER;
BEGIN
  SELECT COUNT(*) INTO total_agents FROM voice_agents;
  SELECT COUNT(*) INTO agents_with_content 
  FROM voice_agents 
  WHERE scraped_content IS NOT NULL 
  AND scraped_content != '' 
  AND LENGTH(TRIM(scraped_content)) > 0;
  
  RAISE NOTICE 'Migration setup completed successfully!';
  RAISE NOTICE 'Total voice agents: %', total_agents;
  RAISE NOTICE 'Agents with scraped content ready for migration: %', agents_with_content;
  RAISE NOTICE 'Run "SELECT * FROM migrate_scraped_content_to_pages();" to migrate existing content';
END $$;

COMMIT;