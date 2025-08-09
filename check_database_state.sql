-- ============================================
-- DATABASE STATE CHECK SCRIPT
-- Run this BEFORE cleanup to see what will be deleted
-- ============================================

-- ============================================
-- STEP 1: Show row counts for all tables
-- ============================================
DO $$
DECLARE
    tbl RECORD;
    row_count INTEGER;
    total_rows INTEGER := 0;
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'CURRENT DATABASE STATE';
    RAISE NOTICE '========================================';
    RAISE NOTICE '';
    RAISE NOTICE '📊 Public Tables:';
    RAISE NOTICE '----------------------------------------';
    
    FOR tbl IN 
        SELECT tablename 
        FROM pg_tables 
        WHERE schemaname = 'public'
        ORDER BY tablename
    LOOP
        EXECUTE format('SELECT COUNT(*) FROM public.%I', tbl.tablename) INTO row_count;
        IF row_count > 0 THEN
            RAISE NOTICE '  %-30s: % rows', tbl.tablename, row_count;
            total_rows := total_rows + row_count;
        END IF;
    END LOOP;
    
    RAISE NOTICE '----------------------------------------';
    RAISE NOTICE 'Total rows in public schema: %', total_rows;
END $$;

-- ============================================
-- STEP 2: Show auth user information
-- ============================================
DO $$
DECLARE
    user_count INTEGER;
    identity_count INTEGER;
    session_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO user_count FROM auth.users;
    SELECT COUNT(*) INTO identity_count FROM auth.identities;
    SELECT COUNT(*) INTO session_count FROM auth.sessions;
    
    RAISE NOTICE '';
    RAISE NOTICE '🔐 Auth Tables:';
    RAISE NOTICE '----------------------------------------';
    RAISE NOTICE '  Users:                        % users', user_count;
    RAISE NOTICE '  Identities (OAuth):           % connections', identity_count;
    RAISE NOTICE '  Active Sessions:              % sessions', session_count;
    RAISE NOTICE '----------------------------------------';
END $$;

-- ============================================
-- STEP 3: Show sample user data (first 5)
-- ============================================
DO $$
DECLARE
    usr RECORD;
    counter INTEGER := 0;
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '👤 Sample Users (first 5):';
    RAISE NOTICE '----------------------------------------';
    
    FOR usr IN 
        SELECT 
            u.email,
            u.created_at::date as signup_date,
            p.full_name,
            o.name as organization
        FROM auth.users u
        LEFT JOIN public.user_profiles p ON p.id = u.id
        LEFT JOIN public.organizations o ON o.id = p.organization_id
        ORDER BY u.created_at DESC
        LIMIT 5
    LOOP
        counter := counter + 1;
        RAISE NOTICE '  %: % (%) - Org: %', 
            counter, 
            COALESCE(usr.email, 'N/A'), 
            COALESCE(usr.full_name, 'No profile'),
            COALESCE(usr.organization, 'None');
    END LOOP;
    
    IF counter = 0 THEN
        RAISE NOTICE '  No users found';
    END IF;
END $$;

-- ============================================
-- STEP 4: Show agent and call statistics
-- ============================================
DO $$
DECLARE
    agent_count INTEGER;
    call_count INTEGER;
    total_duration INTEGER;
    total_cost NUMERIC;
BEGIN
    SELECT COUNT(*) INTO agent_count FROM public.voice_agents;
    SELECT 
        COUNT(*),
        COALESCE(SUM(call_duration), 0),
        COALESCE(SUM(call_cost), 0)
    INTO call_count, total_duration, total_cost
    FROM public.call_records;
    
    RAISE NOTICE '';
    RAISE NOTICE '📞 Voice Agent Statistics:';
    RAISE NOTICE '----------------------------------------';
    RAISE NOTICE '  Voice Agents:                 % agents', agent_count;
    RAISE NOTICE '  Total Calls:                  % calls', call_count;
    RAISE NOTICE '  Total Duration:               % seconds', total_duration;
    RAISE NOTICE '  Total Cost:                   $%', ROUND(total_cost, 2);
    RAISE NOTICE '----------------------------------------';
END $$;

-- ============================================
-- STEP 5: Check for webhook configurations
-- ============================================
DO $$
DECLARE
    webhook_count INTEGER;
BEGIN
    SELECT COUNT(*) 
    INTO webhook_count 
    FROM public.assistants 
    WHERE webhook_secret IS NOT NULL;
    
    RAISE NOTICE '';
    RAISE NOTICE '🔗 Webhook Configuration:';
    RAISE NOTICE '----------------------------------------';
    RAISE NOTICE '  Agents with webhooks:         % agents', webhook_count;
    RAISE NOTICE '----------------------------------------';
END $$;

-- ============================================
-- STEP 6: Show foreign key relationships
-- ============================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '🔗 Important Relationships:';
    RAISE NOTICE '----------------------------------------';
    RAISE NOTICE '  call_records → voice_agents';
    RAISE NOTICE '  voice_agents → user_profiles';
    RAISE NOTICE '  assistants → sites';
    RAISE NOTICE '  sites → user_profiles';
    RAISE NOTICE '  team_members → organizations';
    RAISE NOTICE '  user_profiles → organizations';
    RAISE NOTICE '----------------------------------------';
    RAISE NOTICE '';
    RAISE NOTICE '⚠️  Data will be deleted in order to respect these relationships';
END $$;

-- ============================================
-- FINAL SUMMARY
-- ============================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'CLEANUP RECOMMENDATIONS';
    RAISE NOTICE '========================================';
    RAISE NOTICE '1. Run clear_database_safely.sql to remove all data';
    RAISE NOTICE '2. Run clear_auth_users.sql to also remove auth users';
    RAISE NOTICE '3. Both scripts use transactions (can be rolled back)';
    RAISE NOTICE '4. Database structure will be preserved';
    RAISE NOTICE '========================================';
END $$;
