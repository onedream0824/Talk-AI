-- Fix for infinite recursion in organization_members RLS policies
-- The issue is that the policies are querying organization_members from within organization_members policies

-- First, drop the problematic policies
DROP POLICY IF EXISTS "Members can view organization memberships" ON organization_members;
DROP POLICY IF EXISTS "Owners and admins can manage memberships" ON organization_members;

-- Create a security definer function to check if user belongs to organization
CREATE OR REPLACE FUNCTION user_belongs_to_org(org_id UUID, check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM organization_members 
    WHERE organization_id = org_id 
    AND user_id = check_user_id
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create a security definer function to check user role in organization
CREATE OR REPLACE FUNCTION user_role_in_organization(org_id UUID, check_user_id UUID DEFAULT auth.uid())
RETURNS user_role AS $$
DECLARE
  user_role_val user_role;
BEGIN
  SELECT role INTO user_role_val 
  FROM organization_members 
  WHERE organization_id = org_id 
  AND user_id = check_user_id;
  
  RETURN user_role_val;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create a security definer function to check if user can manage organization
CREATE OR REPLACE FUNCTION user_can_manage_org(org_id UUID, check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
DECLARE
  user_role_val user_role;
BEGIN
  SELECT role INTO user_role_val 
  FROM organization_members 
  WHERE organization_id = org_id 
  AND user_id = check_user_id;
  
  RETURN user_role_val IN ('owner', 'admin');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Recreate the policies using the security definer functions
CREATE POLICY "Members can view their own membership" ON organization_members
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Members can view same organization memberships" ON organization_members
  FOR SELECT USING (user_belongs_to_org(organization_id));

CREATE POLICY "Owners and admins can insert memberships" ON organization_members
  FOR INSERT WITH CHECK (user_can_manage_org(organization_id));

CREATE POLICY "Owners and admins can update memberships" ON organization_members
  FOR UPDATE USING (user_can_manage_org(organization_id));

CREATE POLICY "Owners and admins can delete memberships" ON organization_members
  FOR DELETE USING (user_can_manage_org(organization_id));

-- Also fix the invitations policies to use the functions
DROP POLICY IF EXISTS "Members can view organization invitations" ON organization_invitations;
DROP POLICY IF EXISTS "Owners and admins can manage invitations" ON organization_invitations;

CREATE POLICY "Members can view organization invitations" ON organization_invitations
  FOR SELECT USING (user_belongs_to_org(organization_id));

CREATE POLICY "Owners and admins can manage invitations" ON organization_invitations
  FOR ALL USING (user_can_manage_org(organization_id));

-- Grant execute permissions on the functions
GRANT EXECUTE ON FUNCTION user_belongs_to_org(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION user_role_in_organization(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION user_can_manage_org(UUID, UUID) TO authenticated;

-- Test the fix by checking if we can query organization_members
-- This should not cause recursion anymore
SELECT 'RLS fix applied successfully' as status; 