-- Content Management System Migration
-- This creates tables for managing multiple content pieces, pages, and file uploads

-- Create content_pages table for organized content management
CREATE TABLE IF NOT EXISTS content_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Page identification and organization
  title TEXT NOT NULL,
  slug TEXT NOT NULL, -- URL-friendly identifier (e.g., "homepage", "about", "faq")
  path TEXT NOT NULL, -- Full URL path (e.g., "/", "/about", "/products/pricing")
  
  -- Content
  content TEXT NOT NULL, -- Main content (markdown/HTML)
  content_type TEXT NOT NULL DEFAULT 'text' CHECK (content_type IN ('text', 'markdown', 'html')),
  excerpt TEXT, -- Short description/summary
  
  -- Source tracking
  source_type TEXT NOT NULL DEFAULT 'manual' CHECK (source_type IN ('scraped', 'manual', 'uploaded', 'generated')),
  source_url TEXT, -- Original URL if scraped
  source_file_name TEXT, -- Original filename if uploaded
  
  -- Metadata
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'draft', 'archived')),
  is_primary BOOLEAN DEFAULT FALSE, -- Mark as primary/homepage content
  priority INTEGER DEFAULT 100, -- Display priority (lower = higher priority)
  
  -- Agent training
  include_in_training BOOLEAN DEFAULT TRUE, -- Whether to include in AI training
  training_weight DECIMAL(3,2) DEFAULT 1.0, -- Importance weight for AI training (0.1-3.0)
  
  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_accessed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Constraints
  UNIQUE(organization_id, slug),
  UNIQUE(organization_id, path)
);

-- Create content_files table for file uploads
CREATE TABLE IF NOT EXISTS content_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content_page_id UUID REFERENCES content_pages(id) ON DELETE CASCADE, -- Optional link to specific page
  
  -- File information
  file_name TEXT NOT NULL,
  original_name TEXT NOT NULL,
  file_type TEXT NOT NULL, -- MIME type
  file_size INTEGER NOT NULL, -- Size in bytes
  file_extension TEXT NOT NULL,
  
  -- Storage
  storage_path TEXT NOT NULL, -- Path in storage bucket
  storage_bucket TEXT NOT NULL DEFAULT 'content-files',
  
  -- Processing
  extracted_text TEXT, -- Text extracted from document files
  processing_status TEXT DEFAULT 'pending' CHECK (processing_status IN ('pending', 'processing', 'completed', 'failed')),
  processing_error TEXT,
  
  -- Content relationship
  content_type TEXT DEFAULT 'document' CHECK (content_type IN ('document', 'image', 'video', 'audio', 'other')),
  include_in_training BOOLEAN DEFAULT TRUE,
  
  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create content_versions table for version history
CREATE TABLE IF NOT EXISTS content_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_page_id UUID NOT NULL REFERENCES content_pages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Version data
  version_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  content_type TEXT NOT NULL,
  
  -- Change tracking
  change_summary TEXT, -- Brief description of changes
  change_type TEXT DEFAULT 'edit' CHECK (change_type IN ('create', 'edit', 'restore', 'import')),
  
  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Constraints
  UNIQUE(content_page_id, version_number)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_content_pages_organization ON content_pages(organization_id);
CREATE INDEX IF NOT EXISTS idx_content_pages_status ON content_pages(status);
CREATE INDEX IF NOT EXISTS idx_content_pages_priority ON content_pages(priority);
CREATE INDEX IF NOT EXISTS idx_content_pages_training ON content_pages(include_in_training);
CREATE INDEX IF NOT EXISTS idx_content_pages_updated ON content_pages(updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_content_files_organization ON content_files(organization_id);
CREATE INDEX IF NOT EXISTS idx_content_files_page ON content_files(content_page_id);
CREATE INDEX IF NOT EXISTS idx_content_files_type ON content_files(content_type);
CREATE INDEX IF NOT EXISTS idx_content_files_processing ON content_files(processing_status);

CREATE INDEX IF NOT EXISTS idx_content_versions_page ON content_versions(content_page_id);
CREATE INDEX IF NOT EXISTS idx_content_versions_created ON content_versions(created_at DESC);

-- Create RLS policies
ALTER TABLE content_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE content_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE content_versions ENABLE ROW LEVEL SECURITY;

-- Content pages policies
CREATE POLICY "Users can view content pages in their organization" ON content_pages
  FOR SELECT USING (
    organization_id IN (
      SELECT organization_id FROM organization_members 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage content pages in their organization" ON content_pages
  FOR ALL USING (
    organization_id IN (
      SELECT organization_id FROM organization_members 
      WHERE user_id = auth.uid()
    )
  );

-- Content files policies
CREATE POLICY "Users can view content files in their organization" ON content_files
  FOR SELECT USING (
    organization_id IN (
      SELECT organization_id FROM organization_members 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage content files in their organization" ON content_files
  FOR ALL USING (
    organization_id IN (
      SELECT organization_id FROM organization_members 
      WHERE user_id = auth.uid()
    )
  );

-- Content versions policies  
CREATE POLICY "Users can view content versions in their organization" ON content_versions
  FOR SELECT USING (
    content_page_id IN (
      SELECT id FROM content_pages cp 
      WHERE cp.organization_id IN (
        SELECT organization_id FROM organization_members 
        WHERE user_id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can create content versions in their organization" ON content_versions
  FOR INSERT WITH CHECK (
    content_page_id IN (
      SELECT id FROM content_pages cp 
      WHERE cp.organization_id IN (
        SELECT organization_id FROM organization_members 
        WHERE user_id = auth.uid()
      )
    )
  );

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_content_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create triggers for updated_at
CREATE TRIGGER update_content_pages_updated_at
  BEFORE UPDATE ON content_pages
  FOR EACH ROW EXECUTE FUNCTION update_content_updated_at();

CREATE TRIGGER update_content_files_updated_at
  BEFORE UPDATE ON content_files
  FOR EACH ROW EXECUTE FUNCTION update_content_updated_at();

-- Create function to automatically create version on content changes
CREATE OR REPLACE FUNCTION create_content_version()
RETURNS TRIGGER AS $$
BEGIN
  -- Only create version if content actually changed
  IF TG_OP = 'UPDATE' AND (
    OLD.title != NEW.title OR 
    OLD.content != NEW.content OR 
    OLD.content_type != NEW.content_type
  ) THEN
    INSERT INTO content_versions (
      content_page_id, 
      user_id, 
      version_number, 
      title, 
      content, 
      content_type,
      change_type
    ) VALUES (
      NEW.id,
      auth.uid(),
      COALESCE((
        SELECT MAX(version_number) + 1 
        FROM content_versions 
        WHERE content_page_id = NEW.id
      ), 1),
      NEW.title,
      NEW.content,
      NEW.content_type,
      'edit'
    );
  ELSIF TG_OP = 'INSERT' THEN
    INSERT INTO content_versions (
      content_page_id, 
      user_id, 
      version_number, 
      title, 
      content, 
      content_type,
      change_type
    ) VALUES (
      NEW.id,
      auth.uid(),
      1,
      NEW.title,
      NEW.content,
      NEW.content_type,
      'create'
    );
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for automatic versioning
CREATE TRIGGER create_content_version_trigger
  AFTER INSERT OR UPDATE ON content_pages
  FOR EACH ROW EXECUTE FUNCTION create_content_version();

-- Create function to migrate existing scraped content
CREATE OR REPLACE FUNCTION migrate_existing_scraped_content()
RETURNS VOID AS $$
DECLARE
  agent_record RECORD;
  user_org_id UUID;
BEGIN
  -- Migrate existing scraped content from voice_agents table
  FOR agent_record IN 
    SELECT 
      va.user_id,
      va.domain,
      va.company_name,
      va.scraped_content,
      va.created_at,
      up.current_organization_id
    FROM voice_agents va
    JOIN user_profiles up ON va.user_id = up.id
    WHERE va.scraped_content IS NOT NULL 
      AND va.scraped_content != ''
      AND up.current_organization_id IS NOT NULL
  LOOP
    -- Insert as homepage content
    INSERT INTO content_pages (
      organization_id,
      user_id,
      title,
      slug,
      path,
      content,
      content_type,
      source_type,
      source_url,
      status,
      is_primary,
      priority,
      include_in_training,
      created_at,
      updated_at
    ) VALUES (
      agent_record.current_organization_id,
      agent_record.user_id,
      COALESCE(agent_record.company_name, 'Homepage Content'),
      'homepage',
      '/',
      agent_record.scraped_content,
      'text',
      'scraped',
      'https://' || agent_record.domain,
      'active',
      TRUE,
      1,
      TRUE,
      agent_record.created_at,
      agent_record.created_at
    ) ON CONFLICT (organization_id, slug) DO UPDATE SET
      content = EXCLUDED.content,
      source_url = EXCLUDED.source_url,
      updated_at = EXCLUDED.updated_at;
  END LOOP;
  
  RAISE NOTICE 'Migrated scraped content for all agents with organizations';
END;
$$ LANGUAGE plpgsql;

-- Run the migration (comment out after first run)
-- SELECT migrate_existing_scraped_content();

COMMENT ON TABLE content_pages IS 'Stores organized content pages for AI agent training and knowledge base';
COMMENT ON TABLE content_files IS 'Stores uploaded files and documents with text extraction';
COMMENT ON TABLE content_versions IS 'Version history for content pages'; 