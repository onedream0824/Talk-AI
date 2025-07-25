-- Verification Script for Team Management Migration
-- Run this after executing supabase_migration_team_management.sql

-- Check if new tables were created
SELECT 'organizations' as table_name, COUNT(*) as row_count FROM organizations
UNION ALL
SELECT 'organization_members', COUNT(*) FROM organization_members
UNION ALL
SELECT 'organization_invitations', COUNT(*) FROM organization_invitations;

-- Check if new columns were added to existing tables
SELECT 
  column_name, 
  data_type, 
  is_nullable,
  column_default
FROM information_schema.columns 
WHERE table_name = 'user_profiles' 
  AND column_name IN ('current_organization_id', 'timezone', 'avatar_url', 'phone_number', 'company')
ORDER BY column_name;

-- Check if voice_agents has organization_id column
SELECT 
  column_name, 
  data_type, 
  is_nullable
FROM information_schema.columns 
WHERE table_name = 'voice_agents' 
  AND column_name = 'organization_id';

-- Check data migration results
SELECT 
  'Personal Organizations Created' as description,
  COUNT(*) as count
FROM organizations 
WHERE slug LIKE 'personal-%'
UNION ALL
SELECT 
  'Users with Organization Membership',
  COUNT(DISTINCT user_id)
FROM organization_members
UNION ALL
SELECT 
  'Voice Agents with Organization',
  COUNT(*)
FROM voice_agents 
WHERE organization_id IS NOT NULL;

-- Check RLS policies are in place
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd
FROM pg_policies 
WHERE tablename IN ('organizations', 'organization_members', 'organization_invitations')
ORDER BY tablename, policyname;

-- Check user role enum was created
SELECT 
  enumlabel 
FROM pg_enum 
WHERE enumtypid = (
  SELECT oid FROM pg_type WHERE typname = 'user_role'
);

-- Sample data check - show first organization with its members
SELECT 
  o.name as org_name,
  o.slug,
  om.role,
  up.email,
  up.full_name
FROM organizations o
JOIN organization_members om ON o.id = om.organization_id
LEFT JOIN user_profiles up ON om.user_id = up.id
ORDER BY o.created_at
LIMIT 5; 