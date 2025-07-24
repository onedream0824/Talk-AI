-- Migration: Add DELETE policies for account deletion functionality
-- This fixes the account deletion issue in the profile page

-- Add DELETE policy for user_profiles table
DROP POLICY IF EXISTS "Users can delete own profile" ON user_profiles;
CREATE POLICY "Users can delete own profile" ON user_profiles
  FOR DELETE USING (auth.uid() = id);

-- Verify voice_agents already has FOR ALL policy which includes DELETE
-- If not, add explicit DELETE policy
DO $$ 
BEGIN
  -- Check if voice_agents has a policy that covers DELETE operations
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'voice_agents' 
    AND policyname = 'Users can manage their agents'
    AND cmd = 'ALL'
  ) THEN
    -- Create explicit DELETE policy if needed
    DROP POLICY IF EXISTS "Users can delete their agents" ON voice_agents;
    CREATE POLICY "Users can delete their agents" ON voice_agents
      FOR DELETE USING (auth.uid() = user_id);
  END IF;
END $$;

-- Add DELETE policy for agent_usage table (related data)
DROP POLICY IF EXISTS "Users can delete their agent usage" ON agent_usage;
CREATE POLICY "Users can delete their agent usage" ON agent_usage
  FOR DELETE USING (
    assistant_id IN (
      SELECT vapi_assistant_id FROM voice_agents WHERE user_id = auth.uid()
    )
  );

-- Add DELETE policy for call_records table (related data)
DROP POLICY IF EXISTS "Users can delete their call records" ON call_records;
CREATE POLICY "Users can delete their call records" ON call_records
  FOR DELETE USING (auth.uid() = user_id);

-- Create a function to properly delete user account and all related data
CREATE OR REPLACE FUNCTION public.delete_user_account(user_id_to_delete UUID)
RETURNS BOOLEAN AS $$
DECLARE
  current_user_id UUID;
BEGIN
  -- Get the current authenticated user
  current_user_id := auth.uid();
  
  -- Ensure user can only delete their own account
  IF current_user_id IS NULL OR current_user_id != user_id_to_delete THEN
    RAISE EXCEPTION 'Unauthorized: Cannot delete another user''s account';
  END IF;
  
  -- Delete related data in correct order (child tables first)
  DELETE FROM agent_usage WHERE assistant_id IN (
    SELECT vapi_assistant_id FROM voice_agents WHERE user_id = user_id_to_delete
  );
  
  DELETE FROM call_records WHERE user_id = user_id_to_delete;
  DELETE FROM voice_agents WHERE user_id = user_id_to_delete;
  DELETE FROM user_profiles WHERE id = user_id_to_delete;
  
  -- Note: auth.users will be handled by Supabase Auth API
  
  RETURN TRUE;
EXCEPTION
  WHEN OTHERS THEN
    RAISE EXCEPTION 'Failed to delete user account: %', SQLERRM;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION public.delete_user_account(UUID) TO authenticated; 