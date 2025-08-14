import { SupabaseClient } from '@supabase/supabase-js';

interface UsageData {
  totalMinutes: number;
  minuteLimit: number;
  usagePercentage: number;
  subscriptionPlan: 'starter' | 'growth' | 'pro';
  // Credit system fields
  actualMinutes?: number;
  usageCredit?: number;
  netMinutes?: number;
  agentUsage?: Array<{
    agentId: string;
    agentName: string;
    minutesUsed: number;
  }>;
}

interface SubscriptionLimits {
  starter: 500;
  growth: 1600;
  pro: 2300;
}

const SUBSCRIPTION_LIMITS: SubscriptionLimits = {
  starter: 500,
  growth: 1600,
  pro: 2300
};

/**
 * Get current month usage for an organization
 */
export async function getOrganizationUsage(request: Request, env: any): Promise<Response> {
  try {
    if (request.method !== 'GET') {
      return new Response('Method not allowed', { status: 405 });
    }

    // Get authorization header
    const authHeader = request.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return new Response('Unauthorized', { status: 401 });
    }

    const token = authHeader.substring(7);

    // Initialize Supabase client
    const supabase = new SupabaseClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);

    // Verify the user token and get user info
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return new Response('Invalid token', { status: 401 });
    }

    // Get user's organization
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('current_organization_id')
      .eq('id', user.id)
      .single();

    if (!profile?.current_organization_id) {
      return new Response('No organization found', { status: 400 });
    }

    // Get current month usage
    const { data: usageData, error: usageError } = await supabase
      .rpc('get_organization_current_usage', { org_id: profile.current_organization_id });

    if (usageError) {
      console.error('Usage fetch error:', usageError);
      return new Response('Failed to fetch usage data', { status: 500 });
    }

    const usage = usageData?.[0] || {
      total_minutes: 0,
      minute_limit: 500,
      usage_percentage: 0,
      subscription_plan: 'starter',
      actual_minutes: 0,
      usage_credit: 0,
      net_minutes: 0
    };

    // Get agent-level usage
    const { data: agentUsage, error: agentError } = await supabase
      .from('agent_usage')
      .select(`
        total_minutes,
        voice_agents!agent_usage_voice_agent_id_fkey(id, domain)
      `)
      .eq('organization_id', profile.current_organization_id)
      .eq('month_year', new Date().toISOString().slice(0, 7)); // 'YYYY-MM'

    const response: UsageData = {
      totalMinutes: Number(usage.total_minutes || 0), // This is now net minutes
      minuteLimit: Number(usage.minute_limit || 500),
      usagePercentage: Number(usage.usage_percentage || 0), // Based on net minutes
      subscriptionPlan: usage.subscription_plan || 'starter',
      // Credit system fields
      actualMinutes: Number(usage.actual_minutes || 0),
      usageCredit: Number(usage.usage_credit || 0),
      netMinutes: Number(usage.net_minutes || 0),
      agentUsage: agentUsage?.map(item => ({
        agentId: (item as any).voice_agents?.id || '',
        agentName: (item as any).voice_agents?.domain || 'Unknown Agent',
        minutesUsed: Number(item.total_minutes || 0)
      })) || []
    };

    return new Response(JSON.stringify(response), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      }
    });

  } catch (error) {
    console.error('Usage tracking error:', error);
    return new Response('Internal server error', { status: 500 });
  }
}

/**
 * Update usage when a call ends (called from webhook)
 */
export async function updateUsageFromCall(
  organizationId: string, 
  voiceAgentId: string, 
  durationMinutes: number, 
  supabase: SupabaseClient
): Promise<void> {
  try {
    // Use the database function to handle upsert logic
    const { error: upsertError } = await supabase
      .rpc('upsert_agent_usage', {
        org_id: organizationId,
        voice_agent_uuid: voiceAgentId,
        call_minutes: durationMinutes
      });

    if (upsertError) {
      console.error('Agent usage upsert error:', upsertError);
      return;
    }

    console.log(`✅ Usage updated: ${durationMinutes} minutes for agent ${voiceAgentId}`);

  } catch (error) {
    console.error('Usage update error:', error);
  }
}

/**
 * Check if organization has exceeded usage and send notifications if needed
 */
export async function checkUsageNotifications(
  organizationId: string, 
  supabase: SupabaseClient, 
  env: any
): Promise<void> {
  try {
    const { data: usageData } = await supabase
      .rpc('get_organization_current_usage', { org_id: organizationId });

    const usage = usageData?.[0];
    if (!usage) return;

    const usagePercentage = Number(usage.usage_percentage || 0);
    const currentMonth = new Date().toISOString().slice(0, 7);

    // Get organization admin and owner emails - manual join approach
    const { data: memberIds } = await supabase
      .from('organization_members')
      .select('user_id')
      .eq('organization_id', organizationId)
      .in('role', ['admin', 'owner']);

    if (!memberIds?.length) return;

    // Get emails for these user IDs
    const userIds = memberIds.map(m => m.user_id);
    const { data: admins } = await supabase
      .from('user_profiles')
      .select('email')
      .in('id', userIds);

    if (!admins?.length) return;

    // Determine notification threshold
    let notificationLevel = '';
    if (usagePercentage >= 90) {
      notificationLevel = '90%';
    } else if (usagePercentage >= 75) {
      notificationLevel = '75%';
    } else if (usagePercentage >= 50) {
      notificationLevel = '50%';
    }

    if (!notificationLevel) return;

    // Check if notification already sent for this level
    const { data: currentOrg } = await supabase
      .from('organizations')
      .select('last_usage_notification')
      .eq('id', organizationId)
      .single();

    if (currentOrg?.last_usage_notification === notificationLevel) {
      return; // Already sent this notification level
    }

    // Send notification email to admins
    for (const admin of admins) {
      if (admin.email) {
        await sendUsageNotificationEmail(
          admin.email,
          notificationLevel,
          Math.round(usage.total_minutes), // This is net minutes
          usage.minute_limit,
          usage.subscription_plan,
          env,
          Math.round(usage.actual_minutes || 0),
          usage.usage_credit || 0
        );
      }
    }

    // Update notification sent status
    await supabase
      .from('organizations')
      .update({
        last_usage_notification: notificationLevel,
        updated_at: new Date().toISOString()
      })
      .eq('id', organizationId);

    console.log(`📧 Usage notification sent: ${notificationLevel} for org ${organizationId}`);

  } catch (error) {
    console.error('Notification check error:', error);
  }
}

/**
 * Send usage notification email via SendGrid
 */
async function sendUsageNotificationEmail(
  adminEmail: string,
  percentage: string,
  minutesUsed: number,
  minuteLimit: number,
  plan: string,
  env: any,
  actualMinutes?: number,
  usageCredit?: number
): Promise<void> {
  try {
    const emailContent = {
      personalizations: [{
        to: [{ email: adminEmail }],
        subject: `⚠️ Voice Agent Usage Alert - ${percentage} Limit Reached`
      }],
      from: {
        email: env.SENDGRID_FROM_EMAIL,
        name: env.SENDGRID_FROM_NAME
      },
      content: [{
        type: 'text/html',
        value: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #f59e0b;">Usage Alert - ${percentage} Limit Reached</h2>
            
            <p>Your Talk AI organization has reached <strong>${percentage}</strong> of your monthly voice minute limit.</p>
            
            <div style="background: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
              <h3 style="margin-top: 0; color: #374151;">Current Usage</h3>
              <p style="margin: 5px 0;"><strong>Usage:</strong> ${minutesUsed} / ${minuteLimit} minutes (${percentage})</p>
              ${usageCredit && usageCredit > 0 ? `
                <p style="margin: 5px 0; color: #059669;"><strong>Credit Applied:</strong> ${usageCredit} minutes</p>
                <p style="margin: 5px 0; color: #6b7280;"><strong>Actual Usage:</strong> ${actualMinutes || 0} minutes</p>
              ` : ''}
              <p style="margin: 5px 0;"><strong>Plan:</strong> ${plan.charAt(0).toUpperCase() + plan.slice(1)}</p>
            </div>
            
            ${percentage === '90%' ? `
              <div style="background: #fef2f2; border-left: 4px solid #ef4444; padding: 15px; margin: 20px 0;">
                <p style="color: #dc2626; margin: 0;">
                  <strong>⚠️ Critical Alert:</strong> You're approaching your monthly limit. 
                  Your agents will be automatically disabled when you reach 100% usage.
                </p>
              </div>
            ` : ''}
            
            <p>To avoid service interruption, consider:</p>
            <ul>
              <li>Upgrading your plan for more minutes</li>
              <li>Monitoring your agent usage more closely</li>
              <li>Optimizing your voice agent conversations</li>
            </ul>
            
            <p style="margin-top: 30px;">
              <a href="${env.FRONTEND_URL}/dashboard/settings" 
                 style="background: #7c3aed; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px;">
                Manage Subscription
              </a>
            </p>
            
            <hr style="margin: 30px 0; border: none; border-top: 1px solid #e5e7eb;">
            <p style="color: #6b7280; font-size: 14px;">
              This is an automated notification. If you need assistance, please contact our support team.
            </p>
          </div>
        `
      }]
    };

    const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.SENDGRID_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(emailContent)
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`SendGrid API error: ${response.status} - ${errorBody}`);
    }

    console.log(`📧 Usage notification email sent to ${adminEmail}`);

  } catch (error) {
    console.error('Email send error:', error);
  }
}
