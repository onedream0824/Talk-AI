-- Debug why team members are not showing up
-- Run this to check if the migration worked correctly

-- 1. Check if the user exists in organization_members
SELECT 'Checking organization_members for current user:' as debug_step;
SELECT om.*, o.name as org_name 
FROM organization_members om
JOIN organizations o ON o.id = om.organization_id
WHERE om.user_id = 'd2162799-7bcf-4222-8f5a-d32e57be53cf';

-- 2. Check if the organization exists
SELECT 'Checking organizations:' as debug_step;
SELECT * FROM organizations 
WHERE id = '3fb153f9-efba-4ff4-9543-d3430802b650';

-- 3. Check the view that the frontend uses
SELECT 'Checking organization_members_with_profiles view:' as debug_step;
SELECT * FROM organization_members_with_profiles 
WHERE organization_id = '3fb153f9-efba-4ff4-9543-d3430802b650';

-- 4. Check if user_profiles exists for the user
SELECT 'Checking user_profiles:' as debug_step;
SELECT * FROM user_profiles 
WHERE id = 'd2162799-7bcf-4222-8f5a-d32e57be53cf';

-- 5. Check all organization memberships
SELECT 'All organization memberships:' as debug_step;
SELECT om.*, up.email, up.full_name, o.name as org_name
FROM organization_members om
LEFT JOIN user_profiles up ON up.id = om.user_id  
LEFT JOIN organizations o ON o.id = om.organization_id;

-- If no membership exists, create it manually
INSERT INTO organization_members (organization_id, user_id, role, joined_at)
SELECT '3fb153f9-efba-4ff4-9543-d3430802b650', 'd2162799-7bcf-4222-8f5a-d32e57be53cf', 'owner'::user_role, NOW()
WHERE NOT EXISTS (
    SELECT 1 FROM organization_members 
    WHERE organization_id = '3fb153f9-efba-4ff4-9543-d3430802b650' 
    AND user_id = 'd2162799-7bcf-4222-8f5a-d32e57be53cf'
);

-- Verify the fix
SELECT 'After manual insertion:' as debug_step;
SELECT * FROM organization_members_with_profiles 
WHERE organization_id = '3fb153f9-efba-4ff4-9543-d3430802b650'; 