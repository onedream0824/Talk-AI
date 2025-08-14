-- Alternative Supabase Storage setup for profile avatars
-- If you get permission errors with the SQL approach, follow these steps:

-- OPTION 1: Use Supabase Dashboard (Recommended)
-- ==============================================

-- 1. Go to Storage > Buckets in your Supabase dashboard
-- 2. Click "Create Bucket"
-- 3. Set these values:
--    - Name: avatars
--    - Public bucket: true
--    - File size limit: 2097152 (2MB)
--    - Allowed MIME types: image/jpeg, image/jpg, image/png

-- 4. Go to Storage > Policies
-- 5. Create these policies for the "avatars" bucket:

-- Policy 1: "Users can upload avatars"
-- Operation: INSERT
-- Policy Definition: 
-- (bucket_id = 'avatars'::text) AND ((name LIKE (auth.uid()::text || '.%'::text)))

-- Policy 2: "Users can update avatars" 
-- Operation: UPDATE
-- Policy Definition:
-- (bucket_id = 'avatars'::text) AND ((name LIKE (auth.uid()::text || '.%'::text)))

-- Policy 3: "Users can delete avatars"
-- Operation: DELETE  
-- Policy Definition:
-- (bucket_id = 'avatars'::text) AND ((name LIKE (auth.uid()::text || '.%'::text)))

-- Policy 4: "Public avatar access"
-- Operation: SELECT
-- Policy Definition:
-- (bucket_id = 'avatars'::text)

-- OPTION 2: Simplified SQL (if you have service role key)
-- =======================================================

-- Only run this if you're using the service role key in SQL editor:

-- Create bucket only (policies via dashboard)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars', 
  true,
  2097152,
  ARRAY['image/jpeg', 'image/jpg', 'image/png']
)
ON CONFLICT (id) DO NOTHING; 