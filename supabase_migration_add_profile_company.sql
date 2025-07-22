-- Migration to add company field to user_profiles table
-- Run this in your Supabase SQL editor

ALTER TABLE user_profiles 
ADD COLUMN IF NOT EXISTS company TEXT;

-- Update the handle_new_user function to include company from metadata if provided
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.user_profiles (id, email, full_name, company)
  VALUES (
    new.id, 
    new.email, 
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'company'
  );
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Update the trigger description
COMMENT ON FUNCTION public.handle_new_user() IS 'Creates user profile on signup with full_name and company from metadata'; 