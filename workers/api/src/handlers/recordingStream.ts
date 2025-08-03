import { createClient } from '@supabase/supabase-js';
import { Env } from '../types';

/**
 * Serves call recordings from our Supabase Storage instead of directing to VAPI URLs
 * This maintains our branding and provides secure access control
 */
export async function handleRecordingStream(request: Request, env: Env): Promise<Response> {
  try {
    // Parse URL to get call ID
    const url = new URL(request.url);
    const pathParts = url.pathname.split('/');
    const callId = pathParts[pathParts.length - 1]; // Last part of path should be call ID
    
    if (!callId) {
      return new Response(JSON.stringify({
        error: 'Missing call ID',
        message: 'Please provide a valid call ID'
      }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    
    // Get authorization token
    const authHeader = request.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({
        error: 'Unauthorized',
        message: 'Valid authentication token required'
      }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    
    const token = authHeader.slice(7);
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
    
    // Verify the token and get user info
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return new Response(JSON.stringify({
        error: 'Invalid token',
        message: 'Authentication failed'
      }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    
    // Get call record and verify user has access
    const { data: callRecord, error: callError } = await supabase
      .from('call_records')
      .select(`
        id,
        call_id,
        local_recording_path,
        recording_url,
        organization_id,
        voice_agents!call_records_voice_agent_id_fkey(id, domain)
      `)
      .eq('call_id', callId)
      .single();
    
    if (callError || !callRecord) {
      return new Response(JSON.stringify({
        error: 'Call not found',
        message: 'The requested call recording could not be found'
      }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    
    // Verify user belongs to the organization that owns this call
    if (callRecord.organization_id) {
      const { data: membership, error: memberError } = await supabase
        .from('organization_members')
        .select('id')
        .eq('organization_id', callRecord.organization_id)
        .eq('user_id', user.id)
        .single();
      
      if (memberError || !membership) {
        return new Response(JSON.stringify({
          error: 'Access denied',
          message: 'You do not have permission to access this recording'
        }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }
    
    // Check if we have a local recording stored
    if (callRecord.local_recording_path) {
      // Get signed URL for the recording from Supabase Storage
      const { data: signedUrlData, error: urlError } = await supabase.storage
        .from('call-recordings')
        .createSignedUrl(callRecord.local_recording_path, 3600); // Valid for 1 hour
      
      if (!urlError && signedUrlData?.signedUrl) {
        // Return a redirect to the signed URL
        return Response.redirect(signedUrlData.signedUrl, 302);
      }
      
      console.error('Error creating signed URL:', urlError);
      // Fall through to VAPI URL fallback
    }
    
    // Fallback to VAPI URL (either no local recording or signed URL failed)
    if (callRecord.recording_url) {
      return Response.redirect(callRecord.recording_url, 302);
    }
    
    // No recording available at all
    return new Response(JSON.stringify({
      error: 'Recording not available',
      message: 'No recording exists for this call'
    }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' }
    });
    
  } catch (error) {
    console.error('Error in handleRecordingStream:', error);
    
    return new Response(JSON.stringify({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred',
      details: 'Failed to access call recording'
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

/**
 * Generates a branded recording URL for a call
 * This replaces the direct VAPI URLs with our own branded URLs
 */
export function generateRecordingUrl(callId: string, baseUrl: string): string {
  return `${baseUrl}/api/recordings/${callId}`;
}