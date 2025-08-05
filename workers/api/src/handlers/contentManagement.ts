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
  console.log('🔐 Starting authentication...');
  
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    console.log('❌ Missing or invalid Authorization header');
    throw new Error('Missing or invalid Authorization header');
  }

  console.log('✅ Authorization header found, token length:', authHeader.length);

  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
  const jwt = authHeader.substring(7);
  
  console.log('🔍 Verifying JWT token...');
  const { data: { user }, error: authError } = await supabase.auth.getUser(jwt);
  if (authError || !user) {
    console.log('❌ JWT verification failed:', authError?.message || 'No user returned');
    throw new Error('Authentication failed');
  }

  console.log('✅ JWT verified, user:', user.email);

  // Get user's current organization
  console.log('🏢 Looking up user organization...');
  const { data: profile, error: profileError } = await supabase
    .from('user_profiles')
    .select('current_organization_id')
    .eq('id', user.id)
    .single();

  if (profileError || !profile?.current_organization_id) {
    console.log('❌ Organization lookup failed:', profileError?.message || 'No organization ID');
    throw new Error('User organization not found');
  }

  console.log('✅ Authentication complete. User:', user.email, 'Org:', profile.current_organization_id);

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

    // Sync new content to VAPI assistant by APPENDING to existing content
    if (voice_agent_id && newPage) {
      try {
        console.log(`➕ Syncing NEW content to VAPI assistant for agent: ${voice_agent_id}`);
        
        // Get agent's VAPI assistant ID
        const { data: voiceAgent } = await supabase
          .from('voice_agents')
          .select('id, vapi_assistant_id, domain')
          .eq('id', voice_agent_id)
          .single();

        if (voiceAgent?.vapi_assistant_id) {
          // Get current VAPI assistant content
          const getCurrentResponse = await fetch(`https://api.vapi.ai/assistant/${voiceAgent.vapi_assistant_id}`, {
            method: 'GET',
            headers: {
              'Authorization': `Bearer ${env.VAPI_PROD_KEY}`,
              'Content-Type': 'application/json',
            },
          });

          if (getCurrentResponse.ok) {
            const currentAssistant = await getCurrentResponse.json() as any;
            const currentSystemPrompt = currentAssistant.model?.messages?.[0]?.content || '';
            
            // Find the Knowledge Source section
            const knowledgeStartMarker = "Do not guess or fabricate information beyond what is provided here.";
            const knowledgeEndMarker = "If the visitor's question cannot be answered with the above website content or the main knowledge base, proceed immediately to the Contact-Capture sequence";
            
            const startIndex = currentSystemPrompt.indexOf(knowledgeStartMarker);
            const endIndex = currentSystemPrompt.indexOf(knowledgeEndMarker);
            
            if (startIndex !== -1 && endIndex !== -1) {
              // Extract current knowledge content
              const currentKnowledgeContent = currentSystemPrompt.substring(startIndex + knowledgeStartMarker.length, endIndex).trim();
              
              // Append new content to existing content
              const updatedKnowledgeContent = currentKnowledgeContent + '\n\n' + content;
              
              // Rebuild system prompt with appended content
              const beforeContent = currentSystemPrompt.substring(0, startIndex + knowledgeStartMarker.length);
              const afterContent = currentSystemPrompt.substring(endIndex);
              const updatedSystemPrompt = beforeContent + ' ' + updatedKnowledgeContent + ' ' + afterContent;
              
              console.log(`📝 Appending new content to existing knowledge (${content.length} chars)`);
              
              // Update VAPI assistant
              const vapiUpdateResponse = await fetch(`https://api.vapi.ai/assistant/${voiceAgent.vapi_assistant_id}`, {
                method: 'PATCH',
                headers: {
                  'Authorization': `Bearer ${env.VAPI_PROD_KEY}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  model: {
                    ...(currentAssistant as any).model,
                    messages: [
                      {
                        role: "system",
                        content: updatedSystemPrompt
                      }
                    ]
                  }
                })
              });

              if (vapiUpdateResponse.ok) {
                console.log(`✅ Successfully appended new content to VAPI assistant`);
              } else {
                const errorText = await vapiUpdateResponse.text();
                console.warn(`⚠️ Failed to sync new content to VAPI: ${vapiUpdateResponse.status} - ${errorText}`);
              }
            } else {
              console.warn(`⚠️ Knowledge Source markers not found, skipping VAPI sync for new content`);
            }
          }
        }
      } catch (syncError) {
        console.warn('❌ Failed to sync new content to VAPI assistant:', syncError);
        // Don't fail the content creation if VAPI sync fails
      }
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
      .select('*')
      .single();

    if (error) {
      console.error('Error updating content page:', error);
      return Response.json({ error: 'Failed to update content page' }, { status: 500 });
    }

    // Get the associated voice agent data separately to ensure we have it
    let voiceAgent = null;
    if (updatedPage.voice_agent_id) {
      const { data: agentData } = await supabase
        .from('voice_agents')
        .select('id, vapi_assistant_id, domain')
        .eq('id', updatedPage.voice_agent_id)
        .single();
      voiceAgent = agentData;
    }

    // Debug: Log the updated page structure
    console.log('🔍 Debug updatedPage structure:', {
      voice_agent_id: updatedPage.voice_agent_id,
      voice_agent_data: voiceAgent,
      vapi_assistant_id: voiceAgent?.vapi_assistant_id
    });

    // Sync content changes to VAPI assistant if this is linked to an agent
    if (updatedPage.voice_agent_id && voiceAgent?.vapi_assistant_id) {
                  try {
              console.log(`🔄 Syncing content changes to VAPI assistant: ${voiceAgent.vapi_assistant_id}`);
              console.log(`🎯 Assistant URL: https://api.vapi.ai/assistant/${voiceAgent.vapi_assistant_id}`);

        // Get all content for this agent to build updated content section
        const { data: allContent } = await supabase
          .from('content_pages')
          .select('content, title, source_type')
          .eq('voice_agent_id', updatedPage.voice_agent_id)
          .eq('status', 'active')
          .eq('include_in_training', true)
          .order('priority', { ascending: true });

                        if (allContent && allContent.length > 0) {
                  const combinedContent = allContent.map(page => page.content).join('\n\n');

                  console.log(`📄 Combined content length: ${combinedContent.length} chars`);
                  console.log(`📝 ACTUAL CONTENT BEING SYNCED:\n${combinedContent}\n--- END CONTENT ---`);

          // First, get the current VAPI assistant to preserve existing system prompt structure
          const getCurrentResponse = await fetch(`https://api.vapi.ai/assistant/${voiceAgent.vapi_assistant_id}`, {
            method: 'GET',
            headers: {
              'Authorization': `Bearer ${env.VAPI_PROD_KEY}`,
              'Content-Type': 'application/json',
            },
          });

          if (!getCurrentResponse.ok) {
            console.warn(`⚠️ Failed to fetch current VAPI assistant: ${getCurrentResponse.status}`);
            return Response.json(updatedPage);
          }

          const currentAssistant = await getCurrentResponse.json() as any;
          const currentSystemPrompt = currentAssistant.model?.messages?.[0]?.content || '';

          console.log(`📋 Current system prompt length: ${currentSystemPrompt.length} chars`);

                            // Replace content in the #Knowledge Source section
                  let updatedSystemPrompt = currentSystemPrompt;

                  // Find the Knowledge Source section markers
                  const knowledgeStartMarker = "Do not guess or fabricate information beyond what is provided here.";
                  const knowledgeEndMarker = "If the visitor's question cannot be answered with the above website content or the main knowledge base, proceed immediately to the Contact-Capture sequence";
                  
                  const startIndex = currentSystemPrompt.indexOf(knowledgeStartMarker);
                  const endIndex = currentSystemPrompt.indexOf(knowledgeEndMarker);
                  
                  if (startIndex !== -1 && endIndex !== -1) {
                    // Replace the content between the markers
                    const beforeContent = currentSystemPrompt.substring(0, startIndex + knowledgeStartMarker.length);
                    const afterContent = currentSystemPrompt.substring(endIndex);
                    updatedSystemPrompt = beforeContent + ' ' + combinedContent + ' ' + afterContent;
                    console.log(`✅ Replaced content in #Knowledge Source section`);
                  } else {
                    console.warn(`⚠️ Knowledge Source markers not found, content not updated`);
                    return Response.json(updatedPage); // Don't update if we can't find the right section
                  }

          console.log(`📝 Final system prompt length: ${updatedSystemPrompt.length} chars`);

          // Update VAPI assistant with the preserved structure
          console.log(`🚀 Making VAPI PATCH request to: https://api.vapi.ai/assistant/${voiceAgent.vapi_assistant_id}`);
          const vapiUpdateResponse = await fetch(`https://api.vapi.ai/assistant/${voiceAgent.vapi_assistant_id}`, {
            method: 'PATCH',
            headers: {
              'Authorization': `Bearer ${env.VAPI_PROD_KEY}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: {
                ...(currentAssistant as any).model,
                messages: [
                  {
                    role: "system",
                    content: updatedSystemPrompt
                  }
                ]
              }
            })
          });

          if (vapiUpdateResponse.ok) {
            const responseData = await vapiUpdateResponse.text();
            console.log(`✅ Successfully synced content to VAPI assistant`);
            console.log(`🔍 VAPI Response: ${responseData}`);
          } else {
            const errorText = await vapiUpdateResponse.text();
            console.error(`❌ VAPI PATCH FAILED:`);
            console.error(`📍 Status: ${vapiUpdateResponse.status}`);
            console.error(`📍 Error: ${errorText}`);
            console.error(`📍 Request URL: https://api.vapi.ai/assistant/${voiceAgent.vapi_assistant_id}`);
            console.error(`📍 Request Headers: Authorization: Bearer ${env.VAPI_PROD_KEY?.substring(0, 8)}...`);
            console.error(`📍 Request Body:`, JSON.stringify({
              model: {
                ...(currentAssistant as any).model,
                messages: [{ role: "system", content: updatedSystemPrompt.substring(0, 200) + "..." }]
              }
            }, null, 2));
          }
        } else {
          console.log(`ℹ️ No content found for agent, skipping VAPI sync`);
        }
      } catch (syncError) {
        console.warn('❌ Failed to sync content to VAPI assistant:', syncError);
        // Don't fail the content update if VAPI sync fails
      }
    } else {
      console.log(`ℹ️ No VAPI assistant linked to this content page, skipping sync. Conditions:`, {
        has_voice_agent_id: !!updatedPage.voice_agent_id,
        has_vapi_assistant_id: !!voiceAgent?.vapi_assistant_id,
        voice_agent_data: voiceAgent
      });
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

    // Verify page exists and user has access, get agent info for VAPI sync
    const { data: existingPage } = await supabase
      .from('content_pages')
      .select('id, title, voice_agent_id, content')
      .eq('id', pageId)
      .eq('organization_id', organizationId)
      .single();

    if (!existingPage) {
      return Response.json({ error: 'Content page not found' }, { status: 404 });
    }

    // Get associated voice agent for VAPI sync
    let voiceAgent = null;
    if (existingPage.voice_agent_id) {
      const { data: agentData } = await supabase
        .from('voice_agents')
        .select('id, vapi_assistant_id, domain')
        .eq('id', existingPage.voice_agent_id)
        .single();
      voiceAgent = agentData;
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

    // Sync content deletion to VAPI assistant
    if (voiceAgent?.vapi_assistant_id && existingPage.voice_agent_id) {
      try {
        console.log(`🗑️ Syncing content deletion to VAPI assistant: ${voiceAgent.vapi_assistant_id}`);
        console.log(`📄 Deleted content: "${existingPage.title}" (${existingPage.content?.length || 0} chars)`);

        // Get remaining content for this agent after deletion
        const { data: remainingContent } = await supabase
          .from('content_pages')
          .select('content, title, source_type')
          .eq('voice_agent_id', existingPage.voice_agent_id)
          .eq('status', 'active')
          .eq('include_in_training', true)
          .order('priority', { ascending: true });

        // Get current VAPI assistant to preserve system prompt structure
        const getCurrentResponse = await fetch(`https://api.vapi.ai/assistant/${voiceAgent.vapi_assistant_id}`, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${env.VAPI_PROD_KEY}`,
            'Content-Type': 'application/json',
          },
        });

        if (getCurrentResponse.ok) {
          const currentAssistant = await getCurrentResponse.json() as any;
          const currentSystemPrompt = currentAssistant.model?.messages?.[0]?.content || '';
          
          // Find the Knowledge Source section markers
          const knowledgeStartMarker = "Do not guess or fabricate information beyond what is provided here.";
          const knowledgeEndMarker = "If the visitor's question cannot be answered with the above website content or the main knowledge base, proceed immediately to the Contact-Capture sequence";
          
          const startIndex = currentSystemPrompt.indexOf(knowledgeStartMarker);
          const endIndex = currentSystemPrompt.indexOf(knowledgeEndMarker);
          
          if (startIndex !== -1 && endIndex !== -1) {
            // Build updated content from remaining pages
            const updatedKnowledgeContent = remainingContent && remainingContent.length > 0 
              ? remainingContent.map(page => page.content).join('\n\n')
              : 'No specific content available.'; // Fallback when no content remains
            
            // Rebuild system prompt with updated content
            const beforeContent = currentSystemPrompt.substring(0, startIndex + knowledgeStartMarker.length);
            const afterContent = currentSystemPrompt.substring(endIndex);
            const updatedSystemPrompt = beforeContent + ' ' + updatedKnowledgeContent + ' ' + afterContent;
            
            console.log(`📝 Updated knowledge section after deletion (${updatedKnowledgeContent.length} chars remaining)`);
            
            // Update VAPI assistant
            const vapiUpdateResponse = await fetch(`https://api.vapi.ai/assistant/${voiceAgent.vapi_assistant_id}`, {
              method: 'PATCH',
              headers: {
                'Authorization': `Bearer ${env.VAPI_PROD_KEY}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                model: {
                  ...(currentAssistant as any).model,
                  messages: [
                    {
                      role: "system",
                      content: updatedSystemPrompt
                    }
                  ]
                }
              })
            });

            if (vapiUpdateResponse.ok) {
              console.log(`✅ Successfully synced content deletion to VAPI assistant`);
            } else {
              const errorText = await vapiUpdateResponse.text();
              console.warn(`⚠️ Failed to sync deletion to VAPI: ${vapiUpdateResponse.status} - ${errorText}`);
            }
          } else {
            console.warn(`⚠️ Knowledge Source markers not found, skipping VAPI sync for deletion`);
          }
        }
      } catch (syncError) {
        console.warn('❌ Failed to sync content deletion to VAPI assistant:', syncError);
        // Don't fail the deletion if VAPI sync fails
      }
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