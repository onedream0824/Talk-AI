-- ============================================
-- SAFE DATABASE CLEANUP SCRIPT
-- This script safely removes all data while preserving:
-- 1. Database structure (tables, columns)
-- 2. RLS policies
-- 3. Indexes and constraints
-- 4. Functions and triggers
-- ============================================

-- Start transaction for safety (can rollback if needed)
BEGIN;

-- ============================================
-- STEP 1: Disable RLS temporarily for cleanup
-- ============================================
ALTER TABLE IF EXISTS voice_agents DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS call_records DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS assistants DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS sites DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS user_profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS content_pages DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS content_files DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS team_members DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS team_invitations DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS organizations DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS user_usage DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS subscriptions DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS email_events DISABLE ROW LEVEL SECURITY;

-- ============================================
-- STEP 2: Delete data in correct order (respecting foreign keys)
-- ============================================

-- Delete call records first (references voice_agents)
DELETE FROM call_records;
RAISE NOTICE 'Deleted % rows from call_records', ROW_COUNT;

-- Delete content management data
DELETE FROM content_files;
RAISE NOTICE 'Deleted % rows from content_files', ROW_COUNT;

DELETE FROM content_pages;
RAISE NOTICE 'Deleted % rows from content_pages', ROW_COUNT;

-- Delete voice agents (references assistants)
DELETE FROM voice_agents;
RAISE NOTICE 'Deleted % rows from voice_agents', ROW_COUNT;

-- Delete assistants (references sites)
DELETE FROM assistants;
RAISE NOTICE 'Deleted % rows from assistants', ROW_COUNT;

-- Delete sites (references user_profiles)
DELETE FROM sites;
RAISE NOTICE 'Deleted % rows from sites', ROW_COUNT;

-- Delete team-related data
DELETE FROM team_invitations;
RAISE NOTICE 'Deleted % rows from team_invitations', ROW_COUNT;

DELETE FROM team_members;
RAISE NOTICE 'Deleted % rows from team_members', ROW_COUNT;

-- Delete usage and subscription data
DELETE FROM user_usage;
RAISE NOTICE 'Deleted % rows from user_usage', ROW_COUNT;

DELETE FROM subscriptions;
RAISE NOTICE 'Deleted % rows from subscriptions', ROW_COUNT;

-- Delete email events
DELETE FROM email_events;
RAISE NOTICE 'Deleted % rows from email_events', ROW_COUNT;

-- Delete organizations (before user_profiles as profiles reference organizations)
DELETE FROM organizations;
RAISE NOTICE 'Deleted % rows from organizations', ROW_COUNT;

-- Delete user profiles (keep this if you want to preserve auth users)
-- Comment out the next line if you want to keep user profiles
DELETE FROM user_profiles;
RAISE NOTICE 'Deleted % rows from user_profiles', ROW_COUNT;

-- ============================================
-- STEP 3: Delete Auth Users (OPTIONAL - UNCOMMENT IF NEEDED)
-- ============================================
-- WARNING: This will remove all authentication data!
-- Users will need to sign up again

-- Uncomment the following lines to delete auth users:
/*
DELETE FROM auth.identities;
RAISE NOTICE 'Deleted % rows from auth.identities', ROW_COUNT;

DELETE FROM auth.users;
RAISE NOTICE 'Deleted % rows from auth.users', ROW_COUNT;
*/

-- ============================================
-- STEP 4: Reset sequences (auto-increment counters)
-- ============================================
-- This ensures new records start from 1

-- Reset any sequences if they exist
DO $$
DECLARE
    seq RECORD;
BEGIN
    FOR seq IN 
        SELECT sequence_name 
        FROM information_schema.sequences 
        WHERE sequence_schema = 'public'
    LOOP
        EXECUTE format('ALTER SEQUENCE %I RESTART WITH 1', seq.sequence_name);
        RAISE NOTICE 'Reset sequence: %', seq.sequence_name;
    END LOOP;
END $$;

-- ============================================
-- STEP 5: Re-enable RLS
-- ============================================
ALTER TABLE IF EXISTS voice_agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS call_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS assistants ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS content_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS content_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS team_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS user_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS email_events ENABLE ROW LEVEL SECURITY;

-- ============================================
-- STEP 6: Verify cleanup
-- ============================================
DO $$
DECLARE
    tbl RECORD;
    row_count INTEGER;
BEGIN
    RAISE NOTICE '=== Table Row Counts After Cleanup ===';
    
    FOR tbl IN 
        SELECT tablename 
        FROM pg_tables 
        WHERE schemaname = 'public'
        ORDER BY tablename
    LOOP
        EXECUTE format('SELECT COUNT(*) FROM %I', tbl.tablename) INTO row_count;
        RAISE NOTICE 'Table %: % rows', tbl.tablename, row_count;
    END LOOP;
END $$;

-- ============================================
-- COMMIT or ROLLBACK
-- ============================================
-- If everything looks good, the transaction will commit
-- If there's an error, it will automatically rollback

COMMIT;

-- ============================================
-- SUCCESS MESSAGE
-- ============================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'DATABASE CLEANUP COMPLETED SUCCESSFULLY';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'All data has been removed while preserving:';
    RAISE NOTICE '- Table structures';
    RAISE NOTICE '- RLS policies';
    RAISE NOTICE '- Indexes and constraints';
    RAISE NOTICE '- Functions and triggers';
    RAISE NOTICE '';
    RAISE NOTICE 'To also delete auth users, uncomment the auth section';
    RAISE NOTICE '========================================';
END $$;
