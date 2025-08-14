import { createClient } from '@supabase/supabase-js';

interface Env {
  ADMIN_KEY: string;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_KEY: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    
    // CORS headers - restrictive for admin panel
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*', // In production, set to admin domain only
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Key',
    };

    // Handle preflight requests
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    // Verify admin key on every request (except verify endpoint)
    const adminKey = request.headers.get('X-Admin-Key');
    
    // Route: Verify admin key
    if (url.pathname === '/api/admin/verify' && request.method === 'POST') {
      // For now, use a simple hardcoded key. In production, use env.ADMIN_KEY
      const validKey = env.ADMIN_KEY || 'admin-dev-key-2024';
      
      if (adminKey === validKey) {
        return new Response(JSON.stringify({ success: true }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      } else {
        return new Response(JSON.stringify({ error: 'Invalid admin key' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
    }

    // For all other routes, verify admin key
    const validKey = env.ADMIN_KEY || 'admin-dev-key-2024';
    if (adminKey !== validKey) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Initialize Supabase client
    const supabase = createClient(
      env.SUPABASE_URL,
      env.SUPABASE_SERVICE_KEY,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false
        }
      }
    );

    // Route: Create demo account
    if (url.pathname === '/api/admin/create-demo-account' && request.method === 'POST') {
      try {
        const body = await request.json() as {
          email: string;
          fullName: string;
          companyName: string;
          subscriptionTier: 'basic' | 'pro' | 'enterprise';
        };

        const { email, fullName, companyName, subscriptionTier } = body;

        // Create auth user
        const { data: authData, error: authError } = await supabase.auth.admin.createUser({
          email,
          email_confirm: true,
          user_metadata: {
            full_name: fullName,
            demo_account: true
          }
        });

        if (authError) {
          throw new Error(`Failed to create auth user: ${authError.message}`);
        }

        const userId = authData.user.id;

        // Create user profile
        const { error: profileError } = await supabase
          .from('user_profiles')
          .insert({
            id: userId,
            email,
            full_name: fullName,
            company: companyName
          });

        if (profileError) {
          throw new Error(`Failed to create user profile: ${profileError.message}`);
        }

        // Create organization
        const { data: orgData, error: orgError } = await supabase
          .from('organizations')
          .insert({
            name: companyName || `${fullName}'s Organization`,
            slug: `demo-${email.replace(/[@.]/g, '-').toLowerCase()}`,
            billing_email: email,
            subscription_tier: subscriptionTier,
            subscription_status: 'active',
            max_members: subscriptionTier === 'enterprise' ? 50 : subscriptionTier === 'pro' ? 10 : 5,
            max_agents: subscriptionTier === 'enterprise' ? 10 : subscriptionTier === 'pro' ? 3 : 1,
            settings: { demo_account: true }
          })
          .select()
          .single();

        if (orgError) {
          throw new Error(`Failed to create organization: ${orgError.message}`);
        }

        // Add user as organization owner
        const { error: memberError } = await supabase
          .from('organization_members')
          .insert({
            organization_id: orgData.id,
            user_id: userId,
            role: 'owner'
          });

        if (memberError) {
          throw new Error(`Failed to add organization member: ${memberError.message}`);
        }

        // Update user profile with organization
        const { error: updateError } = await supabase
          .from('user_profiles')
          .update({ current_organization_id: orgData.id })
          .eq('id', userId);

        if (updateError) {
          throw new Error(`Failed to update user profile: ${updateError.message}`);
        }

        return new Response(JSON.stringify({
          success: true,
          user: {
            id: userId,
            email,
            full_name: fullName,
            organization_id: orgData.id
          }
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      } catch (error) {
        console.error('Error creating demo account:', error);
        return new Response(JSON.stringify({
          error: error instanceof Error ? error.message : 'Failed to create demo account'
        }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
    }

    // Route: Reset user usage
    if (url.pathname === '/api/admin/reset-usage' && request.method === 'POST') {
      try {
        const { userId, organizationId } = await request.json() as {
          userId: string;
          organizationId: string;
        };

        const { error } = await supabase
          .from('agent_usage')
          .delete()
          .eq('organization_id', organizationId);

        if (error) {
          throw new Error(`Failed to reset usage: ${error.message}`);
        }

        return new Response(JSON.stringify({ success: true }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      } catch (error) {
        console.error('Error resetting usage:', error);
        return new Response(JSON.stringify({
          error: error instanceof Error ? error.message : 'Failed to reset usage'
        }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
    }

    // Route: Delete user
    if (url.pathname === '/api/admin/delete-user' && request.method === 'DELETE') {
      try {
        const { userId } = await request.json() as { userId: string };

        // Get user's organization
        const { data: profile } = await supabase
          .from('user_profiles')
          .select('current_organization_id')
          .eq('id', userId)
          .single();

        // Delete organization (will cascade delete related data)
        if (profile?.current_organization_id) {
          await supabase
            .from('organizations')
            .delete()
            .eq('id', profile.current_organization_id);
        }

        // Delete auth user
        const { error: authError } = await supabase.auth.admin.deleteUser(userId);

        if (authError) {
          throw new Error(`Failed to delete auth user: ${authError.message}`);
        }

        return new Response(JSON.stringify({ success: true }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      } catch (error) {
        console.error('Error deleting user:', error);
        return new Response(JSON.stringify({
          error: error instanceof Error ? error.message : 'Failed to delete user'
        }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
    }

    // 404 for unmatched routes
    return new Response('Not Found', {
      status: 404,
      headers: corsHeaders
    });
  }
};
