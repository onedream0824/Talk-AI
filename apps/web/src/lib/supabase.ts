import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://your-project.supabase.co'
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'your-anon-key'

// Debug logging to see what's actually loaded
console.log('🔍 Supabase Client Debug:', {
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
  VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY ? 'SET' : 'NOT SET',
  supabaseUrl,
  supabaseAnonKey: supabaseAnonKey ? 'SET' : 'NOT SET',
  hasPlaceholders: supabaseUrl.includes('your-project') || supabaseAnonKey.includes('your-anon-key')
});

if (!supabaseUrl || !supabaseAnonKey || supabaseUrl.includes('your-project') || supabaseAnonKey.includes('your-anon-key')) {
  console.error('❌ Missing or invalid Supabase environment variables. Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY');
  console.error('Current values:', { supabaseUrl, supabaseAnonKey: supabaseAnonKey.substring(0, 20) + '...' });
} else {
  console.log('✅ Supabase environment variables loaded successfully');
}

// Create a single instance to avoid multiple client warnings
let supabaseInstance: any = null;

const createSupabaseClient = () => {
  if (supabaseInstance) {
    return supabaseInstance;
  }
  
  supabaseInstance = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
      storage: window.localStorage,
      flowType: 'pkce'
    }
  });
  
  return supabaseInstance;
};

// Export singleton instance
export const supabase = createSupabaseClient(); 