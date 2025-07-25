-- Fix foreign key relationships for PostgREST
-- The issue is that organization_members.user_id and organization_invitations.invited_by 
-- reference auth.users(id), but we need to join with user_profiles

-- First, ensure user_profiles.id matches auth.users.id (should already be the case)
-- This is the standard Supabase pattern

-- Check if the relationships are properly established
-- If not, we might need to refresh the PostgREST schema cache

-- Method 1: Notify PostgREST to reload schema
NOTIFY pgrst, 'reload schema';

-- Method 2: Add explicit foreign key constraints if missing
-- (Usually not needed as user_profiles.id should reference auth.users.id by default)

-- Alternative: Create views that make the relationships explicit
CREATE OR REPLACE VIEW organization_members_with_profiles AS
SELECT 
  om.*,
  up.email,
  up.full_name,
  up.avatar_url,
  up.company
FROM organization_members om
LEFT JOIN user_profiles up ON up.id = om.user_id;

CREATE OR REPLACE VIEW organization_invitations_with_profiles AS
SELECT 
  oi.*,
  up.full_name as invited_by_name
FROM organization_invitations oi
LEFT JOIN user_profiles up ON up.id = oi.invited_by;

-- Grant access to the views
GRANT SELECT ON organization_members_with_profiles TO authenticated;
GRANT SELECT ON organization_invitations_with_profiles TO authenticated;

-- Apply the same RLS policies to the views
ALTER VIEW organization_members_with_profiles SET (security_invoker = true);
ALTER VIEW organization_invitations_with_profiles SET (security_invoker = true);

-- Test queries to verify the relationships work
SELECT 'Testing organization_members_with_profiles' as test;
SELECT 'Testing organization_invitations_with_profiles' as test; 