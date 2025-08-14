-- Team Management Migration
-- This adds multi-tenant support with organizations, roles, and invitations

-- Organizations table (teams/companies)
CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL, -- URL-friendly identifier
  billing_email TEXT,
  subscription_status TEXT DEFAULT 'trial' CHECK (subscription_status IN ('trial', 'active', 'past_due', 'canceled', 'unpaid')),
  subscription_tier TEXT DEFAULT 'basic' CHECK (subscription_tier IN ('basic', 'pro', 'enterprise')),
  stripe_customer_id TEXT UNIQUE,
  max_members INTEGER DEFAULT 5, -- Based on subscription tier
  max_agents INTEGER DEFAULT 1, -- Based on subscription tier
  settings JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- User roles within organizations
CREATE TYPE user_role AS ENUM ('owner', 'admin', 'member');

-- Organization memberships (many-to-many relationship)
CREATE TABLE organization_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role user_role NOT NULL DEFAULT 'member',
  invited_by UUID REFERENCES auth.users(id),
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_active TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  permissions JSONB DEFAULT '{}', -- Custom permissions override
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(organization_id, user_id)
);

-- Invitations system
CREATE TABLE organization_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'member',
  invited_by UUID NOT NULL REFERENCES auth.users(id),
  token TEXT NOT NULL UNIQUE, -- Secure invitation token
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  accepted_at TIMESTAMP WITH TIME ZONE,
  accepted_by UUID REFERENCES auth.users(id),
  revoked_at TIMESTAMP WITH TIME ZONE,
  revoked_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(organization_id, email) -- Prevent duplicate invitations
);

-- Update user_profiles to include organization context
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS current_organization_id UUID REFERENCES organizations(id);
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS timezone TEXT DEFAULT 'UTC';
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS phone_number TEXT;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS company TEXT;

-- Update voice_agents to be organization-scoped
ALTER TABLE voice_agents ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE voice_agents DROP CONSTRAINT IF EXISTS voice_agents_user_id_fkey;
ALTER TABLE voice_agents ADD CONSTRAINT voice_agents_user_id_fkey 
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

-- Migration: Create personal organizations for existing users
INSERT INTO organizations (id, name, slug, billing_email)
SELECT 
  gen_random_uuid(),
  COALESCE(up.full_name || '''s Organization', 'Personal Organization'),
  'personal-' || LOWER(REPLACE(REPLACE(up.email, '@', '-'), '.', '-')),
  up.email
FROM user_profiles up
WHERE NOT EXISTS (SELECT 1 FROM organizations WHERE billing_email = up.email);

-- Migration: Add users as owners of their personal organizations
INSERT INTO organization_members (organization_id, user_id, role)
SELECT o.id, up.id, 'owner'::user_role
FROM user_profiles up
JOIN organizations o ON o.billing_email = up.email
WHERE NOT EXISTS (
  SELECT 1 FROM organization_members om 
  WHERE om.organization_id = o.id AND om.user_id = up.id
);

-- Migration: Update user profiles with current organization
UPDATE user_profiles 
SET current_organization_id = (
  SELECT om.organization_id 
  FROM organization_members om 
  WHERE om.user_id = user_profiles.id 
  AND om.role = 'owner'::user_role 
  LIMIT 1
);

-- Migration: Update voice agents with organization context
UPDATE voice_agents 
SET organization_id = (
  SELECT up.current_organization_id 
  FROM user_profiles up 
  WHERE up.id = voice_agents.user_id
);

-- Indexes for performance
CREATE INDEX idx_organizations_slug ON organizations(slug);
CREATE INDEX idx_organization_members_org_id ON organization_members(organization_id);
CREATE INDEX idx_organization_members_user_id ON organization_members(user_id);
CREATE INDEX idx_organization_invitations_token ON organization_invitations(token);
CREATE INDEX idx_organization_invitations_email ON organization_invitations(email);
CREATE INDEX idx_voice_agents_org_id ON voice_agents(organization_id);

-- RLS Policies
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_invitations ENABLE ROW LEVEL SECURITY;

-- Organizations policies
CREATE POLICY "Members can view their organizations" ON organizations
  FOR SELECT USING (
    id IN (
      SELECT organization_id FROM organization_members 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Owners and admins can update organizations" ON organizations
  FOR UPDATE USING (
    id IN (
      SELECT organization_id FROM organization_members 
      WHERE user_id = auth.uid() 
      AND role IN ('owner', 'admin')
    )
  );

-- Organization members policies
CREATE POLICY "Members can view organization memberships" ON organization_members
  FOR SELECT USING (
    organization_id IN (
      SELECT organization_id FROM organization_members 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Owners and admins can manage memberships" ON organization_members
  FOR ALL USING (
    organization_id IN (
      SELECT organization_id FROM organization_members 
      WHERE user_id = auth.uid() 
      AND role IN ('owner', 'admin')
    )
  );

-- Invitation policies
CREATE POLICY "Members can view organization invitations" ON organization_invitations
  FOR SELECT USING (
    organization_id IN (
      SELECT organization_id FROM organization_members 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Owners and admins can manage invitations" ON organization_invitations
  FOR INSERT WITH CHECK (
    organization_id IN (
      SELECT organization_id FROM organization_members 
      WHERE user_id = auth.uid() 
      AND role IN ('owner', 'admin')
    )
  );

-- Update voice agents policies to be organization-scoped
DROP POLICY IF EXISTS "Users can manage their agents" ON voice_agents;
CREATE POLICY "Organization members can view agents" ON voice_agents
  FOR SELECT USING (
    organization_id IN (
      SELECT organization_id FROM organization_members 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Owners and admins can manage agents" ON voice_agents
  FOR ALL USING (
    organization_id IN (
      SELECT organization_id FROM organization_members 
      WHERE user_id = auth.uid() 
      AND role IN ('owner', 'admin')
    )
  );

CREATE POLICY "Members can update agents they created" ON voice_agents
  FOR UPDATE USING (
    user_id = auth.uid() 
    AND organization_id IN (
      SELECT organization_id FROM organization_members 
      WHERE user_id = auth.uid()
    )
  );

-- Utility functions

-- Function to check user role in organization
CREATE OR REPLACE FUNCTION user_role_in_org(org_id UUID, user_id UUID DEFAULT auth.uid())
RETURNS user_role AS $$
  SELECT role FROM organization_members 
  WHERE organization_id = org_id AND organization_members.user_id = user_role_in_org.user_id;
$$ LANGUAGE SQL SECURITY DEFINER;

-- Function to check if user can perform action
CREATE OR REPLACE FUNCTION can_user_perform_action(
  org_id UUID, 
  required_role user_role, 
  user_id UUID DEFAULT auth.uid()
)
RETURNS BOOLEAN AS $$
DECLARE
  user_role_val user_role;
BEGIN
  SELECT role INTO user_role_val 
  FROM organization_members 
  WHERE organization_id = org_id AND organization_members.user_id = can_user_perform_action.user_id;
  
  IF user_role_val IS NULL THEN
    RETURN FALSE;
  END IF;
  
  -- Role hierarchy: owner > admin > member
  CASE required_role
    WHEN 'member' THEN RETURN user_role_val IN ('owner', 'admin', 'member');
    WHEN 'admin' THEN RETURN user_role_val IN ('owner', 'admin');
    WHEN 'owner' THEN RETURN user_role_val = 'owner';
    ELSE RETURN FALSE;
  END CASE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to generate invitation token
CREATE OR REPLACE FUNCTION generate_invitation_token()
RETURNS TEXT AS $$
BEGIN
  RETURN encode(gen_random_bytes(32), 'base64url');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to handle organization member deletion cascades
CREATE OR REPLACE FUNCTION handle_member_deletion()
RETURNS TRIGGER AS $$
DECLARE
  remaining_owners INTEGER;
  org_id UUID;
BEGIN
  org_id := OLD.organization_id;
  
  -- If deleting an owner, check if there are other owners
  IF OLD.role = 'owner' THEN
    SELECT COUNT(*) INTO remaining_owners
    FROM organization_members 
    WHERE organization_id = org_id 
    AND role = 'owner' 
    AND id != OLD.id;
    
    -- If this is the last owner, prevent deletion or handle transfer
    IF remaining_owners = 0 THEN
      RAISE EXCEPTION 'Cannot remove the last owner from organization. Transfer ownership first.';
    END IF;
  END IF;
  
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

-- Trigger to prevent removing last owner
CREATE TRIGGER prevent_last_owner_deletion
  BEFORE DELETE ON organization_members
  FOR EACH ROW
  EXECUTE FUNCTION handle_member_deletion();

-- Function to clean up expired invitations
CREATE OR REPLACE FUNCTION cleanup_expired_invitations()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM organization_invitations 
  WHERE expires_at < NOW() 
  AND accepted_at IS NULL 
  AND revoked_at IS NULL;
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER; 