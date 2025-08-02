import { createClient } from '@supabase/supabase-js';

// Simplified content page interface matching frontend
export interface ContentPage {
  id: string;
  organization_id: string;
  user_id: string;
  title: string;
  slug: string;
  path: string;
  content: string;
  content_type: 'text' | 'markdown' | 'html';
  excerpt?: string;
  source_type: 'scraped' | 'manual' | 'uploaded' | 'generated';
  source_url?: string;
  source_file_name?: string;
  status: 'active' | 'draft' | 'archived';
  is_primary: boolean;
  created_at: string;
  updated_at: string;
  last_accessed_at: string;
}

// Helper function to get authenticated user and organization
async function getAuthenticatedContext(request: Request, env: any) {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    throw new Error('Missing or invalid Authorization header');
  }

  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
  const jwt = authHeader.substring(7);
  
  const { data: { user }, error: authError } = await supabase.auth.getUser(jwt);
  if (authError || !user) {
    throw new Error('Authentication failed');
  }

  // Get user's current organization
  const { data: profile, error: profileError } = await supabase
    .from('user_profiles')
    .select('current_organization_id')
    .eq('id', user.id)
    .single();

  if (profileError || !profile?.current_organization_id) {
    throw new Error('User organization not found');
  }

  return {
    user,
    organizationId: profile.current_organization_id,
    supabase
  };
}

// Get all content pages for organization
export async function getContentPages(request: Request, env: any): Promise<Response> {
  try {
    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const search = url.searchParams.get('search');
    const agentId = url.searchParams.get('agent_id'); // New: filter by specific agent

    const { organizationId, supabase } = await getAuthenticatedContext(request, env);

    let query = supabase
      .from('content_pages')
      .select(`
        *,
        voice_agents!inner(id, domain, status)
      `)
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    // Filter by specific agent if provided
    if (agentId) {
      query = query.eq('voice_agent_id', agentId);
    }

    // Apply other filters
    if (status) {
      query = query.eq('status', status);
    }
    if (search) {
      query = query.or(`title.ilike.%${search}%,content.ilike.%${search}%,excerpt.ilike.%${search}%`);
    }

    const { data: pages, error } = await query;

    if (error) {
      console.error('Error fetching content pages:', error);
      return Response.json({ error: 'Failed to fetch content pages' }, { status: 500 });
    }

    return Response.json({
      success: true,
      pages: pages || [],
      total: pages?.length || 0,
      agentFilter: agentId // Include which agent was filtered for frontend context
    });

  } catch (error: any) {
    console.error('Error in getContentPages:', error);
    return Response.json({ error: error.message }, { status: 401 });
  }
}

// Get single content page by ID
export async function getContentPage(request: Request, env: any): Promise<Response> {
  try {
    const url = new URL(request.url);
    const pageId = url.searchParams.get('id');

    if (!pageId) {
      return Response.json({ error: 'Page ID required' }, { status: 400 });
    }

    const { organizationId, supabase } = await getAuthenticatedContext(request, env);

    // Get the page with agent information
    const { data: page, error: pageError } = await supabase
      .from('content_pages')
      .select(`
        *,
        voice_agents!inner(id, domain, status)
      `)
      .eq('id', pageId)
      .eq('organization_id', organizationId)
      .single();

    if (pageError || !page) {
      return Response.json({ error: 'Content page not found' }, { status: 404 });
    }

    // Update last accessed
    await supabase
      .from('content_pages')
      .update({ last_accessed_at: new Date().toISOString() })
      .eq('id', pageId);

    return Response.json({
      success: true,
      page
    });

  } catch (error: any) {
    console.error('Error in getContentPage:', error);
    return Response.json({ error: error.message }, { status: 401 });
  }
}

// Create new content page
export async function createContentPage(request: Request, env: any): Promise<Response> {
  try {
    const { user, organizationId, supabase } = await getAuthenticatedContext(request, env);
    const body = await request.json();

    const {
      title,
      slug,
      path,
      content,
      content_type = 'text',
      excerpt,
      status = 'active',
      voice_agent_id // New: require agent ID for content creation
    } = body;

    // Validation
    if (!title || !path || !content) {
      return Response.json({ 
        error: 'Missing required fields: title, path, content' 
      }, { status: 400 });
    }

    if (!voice_agent_id) {
      return Response.json({ 
        error: 'Missing required field: voice_agent_id. Content must be linked to a specific agent.' 
      }, { status: 400 });
    }

    // Verify the agent belongs to the user's organization
    const { data: agent, error: agentError } = await supabase
      .from('voice_agents')
      .select('id, domain')
      .eq('id', voice_agent_id)
      .eq('organization_id', organizationId)
      .single();

    if (agentError || !agent) {
      return Response.json({ 
        error: 'Invalid agent ID or agent does not belong to your organization' 
      }, { status: 400 });
    }

    // Generate slug from title if not provided
    const finalSlug = slug || title
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .trim();

    // Generate unique slug if conflict (check within same agent)
    let uniqueSlug = finalSlug;
    let counter = 1;
    while (true) {
      const { data: existing } = await supabase
        .from('content_pages')
        .select('id')
        .eq('voice_agent_id', voice_agent_id)
        .eq('slug', uniqueSlug)
        .single();
      
      if (!existing) break;
      uniqueSlug = `${finalSlug}-${counter}`;
      counter++;
    }

    // Create the page with agent relationship
    const { data: newPage, error } = await supabase
      .from('content_pages')
      .insert({
        voice_agent_id,
        organization_id: organizationId,
        user_id: user.id,
        title,
        slug: uniqueSlug,
        path,
        content,
        content_type,
        excerpt,
        source_type: 'manual',
        status,
        is_primary: path === '/', // Auto-detect homepage
        priority: 100, // Default priority
        include_in_training: true, // Default to included
        training_weight: 1.0 // Default weight
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating content page:', error);
      return Response.json({ error: 'Failed to create content page' }, { status: 500 });
    }

    return Response.json({
      success: true,
      page: newPage,
      message: 'Content page created successfully'
    });

  } catch (error: any) {
    console.error('Error in createContentPage:', error);
    return Response.json({ error: error.message }, { status: 401 });
  }
}

// Update content page
export async function updateContentPage(request: Request, env: any): Promise<Response> {
  try {
    const { user, organizationId, supabase } = await getAuthenticatedContext(request, env);
    const body = await request.json();
    const { id, ...updates } = body;

    if (!id) {
      return Response.json({ error: 'Page ID required' }, { status: 400 });
    }

    // Verify page exists and user has access
    const { data: existingPage, error: checkError } = await supabase
      .from('content_pages')
      .select('*')
      .eq('id', id)
      .eq('organization_id', organizationId)
      .single();

    if (checkError || !existingPage) {
      return Response.json({ error: 'Content page not found' }, { status: 404 });
    }

    // Auto-detect homepage
    if (updates.path === '/') {
      updates.is_primary = true;
    }

    // Update the page
    const { data: updatedPage, error } = await supabase
      .from('content_pages')
      .update(updates)
      .eq('id', id)
      .eq('organization_id', organizationId)
      .select()
      .single();

    if (error) {
      console.error('Error updating content page:', error);
      return Response.json({ error: 'Failed to update content page' }, { status: 500 });
    }

    return Response.json({
      success: true,
      page: updatedPage,
      message: 'Content page updated successfully'
    });

  } catch (error: any) {
    console.error('Error in updateContentPage:', error);
    return Response.json({ error: error.message }, { status: 401 });
  }
}

// Delete content page
export async function deleteContentPage(request: Request, env: any): Promise<Response> {
  try {
    const { organizationId, supabase } = await getAuthenticatedContext(request, env);
    const url = new URL(request.url);
    const pageId = url.searchParams.get('id');

    if (!pageId) {
      return Response.json({ error: 'Page ID required' }, { status: 400 });
    }

    // Verify page exists and user has access
    const { data: existingPage } = await supabase
      .from('content_pages')
      .select('id, title')
      .eq('id', pageId)
      .eq('organization_id', organizationId)
      .single();

    if (!existingPage) {
      return Response.json({ error: 'Content page not found' }, { status: 404 });
    }

    // Delete the page (cascades to versions and files)
    const { error } = await supabase
      .from('content_pages')
      .delete()
      .eq('id', pageId)
      .eq('organization_id', organizationId);

    if (error) {
      console.error('Error deleting content page:', error);
      return Response.json({ error: 'Failed to delete content page' }, { status: 500 });
    }

    return Response.json({
      success: true,
      message: `Content page "${existingPage.title}" deleted successfully`
    });

  } catch (error: any) {
    console.error('Error in deleteContentPage:', error);
    return Response.json({ error: error.message }, { status: 401 });
  }
}

// Get all content files for organization
export async function getContentFiles(request: Request, env: any): Promise<Response> {
  try {
    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const search = url.searchParams.get('search');
    const agentId = url.searchParams.get('agent_id'); // Filter by specific agent

    const { organizationId, supabase } = await getAuthenticatedContext(request, env);

    let query = supabase
      .from('content_files')
      .select(`
        *,
        voice_agents!inner(id, domain, status)
      `)
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    // Filter by specific agent if provided
    if (agentId) {
      query = query.eq('voice_agent_id', agentId);
    }

    // Filter by status if provided
    if (status && status !== 'all') {
      query = query.eq('status', status);
    }

    // Search in title and filename if provided
    if (search) {
      query = query.or(`title.ilike.%${search}%,filename.ilike.%${search}%`);
    }

    const { data: files, error } = await query;

    if (error) {
      console.error('Error fetching content files:', error);
      return Response.json({ error: 'Failed to fetch content files' }, { status: 500 });
    }

    return Response.json({
      success: true,
      files: files || [],
      total: files?.length || 0,
      agentFilter: agentId // Include agent filter context
    });

  } catch (error: any) {
    console.error('Error in getContentFiles:', error);
    return Response.json({ error: error.message }, { status: 401 });
  }
} 