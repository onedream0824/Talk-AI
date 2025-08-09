-- ============================================
-- CLEAR AUTH USERS SCRIPT
-- WARNING: This will remove ALL authentication data!
-- Users will need to sign up again after running this
-- ============================================

-- Start transaction for safety
BEGIN;

-- ============================================
-- STEP 1: Show current auth user count
-- ============================================
DO $$
DECLARE
    user_count INTEGER;
    identity_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO user_count FROM auth.users;
    SELECT COUNT(*) INTO identity_count FROM auth.identities;
    
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Current Auth Status:';
    RAISE NOTICE 'Users: %', user_count;
    RAISE NOTICE 'Identities: %', identity_count;
    RAISE NOTICE '========================================';
END $$;

-- ============================================
-- STEP 2: Delete all auth data
-- ============================================

-- Delete user profiles first (if they exist and reference auth.users)
DELETE FROM public.user_profiles;
RAISE NOTICE 'Deleted % user profiles', ROW_COUNT;

-- Delete auth identities (OAuth connections)
DELETE FROM auth.identities;
RAISE NOTICE 'Deleted % auth identities', ROW_COUNT;

-- Delete auth sessions
DELETE FROM auth.sessions;
RAISE NOTICE 'Deleted % auth sessions', ROW_COUNT;

-- Delete auth refresh tokens
DELETE FROM auth.refresh_tokens;
RAISE NOTICE 'Deleted % refresh tokens', ROW_COUNT;

-- Delete auth audit log entries (optional - keeps audit trail)
-- DELETE FROM auth.audit_log_entries;
-- RAISE NOTICE 'Deleted % audit log entries', ROW_COUNT;

-- Delete auth users (main user records)
DELETE FROM auth.users;
RAISE NOTICE 'Deleted % auth users', ROW_COUNT;

-- ============================================
-- STEP 3: Verify cleanup
-- ============================================
DO $$
DECLARE
    user_count INTEGER;
    identity_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO user_count FROM auth.users;
    SELECT COUNT(*) INTO identity_count FROM auth.identities;
    
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Auth Cleanup Complete:';
    RAISE NOTICE 'Users remaining: %', user_count;
    RAISE NOTICE 'Identities remaining: %', identity_count;
    RAISE NOTICE '========================================';
    
    IF user_count = 0 AND identity_count = 0 THEN
        RAISE NOTICE '✅ All auth users successfully removed';
    ELSE
        RAISE WARNING '⚠️ Some auth records may still remain';
    END IF;
END $$;

-- Commit the transaction
COMMIT;

-- ============================================
-- POST-CLEANUP MESSAGE
-- ============================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'AUTH CLEANUP COMPLETED';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'All authentication data has been removed.';
    RAISE NOTICE 'Users will need to:';
    RAISE NOTICE '1. Sign up again with their email';
    RAISE NOTICE '2. Go through onboarding flow';
    RAISE NOTICE '3. Recreate their agents';
    RAISE NOTICE '========================================';
END $$;
