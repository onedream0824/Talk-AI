#!/usr/bin/env node

/**
 * Duplicate Agent Creation Test
 * 
 * This script tests the race condition that causes multiple agents 
 * to be created for the same user/domain combination.
 */

const { createClient } = require('@supabase/supabase-js');

// Test configuration
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://nareubojkuivflqutwxf.supabase.co';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;
const WORKER_URL = process.env.WORKER_URL || 'http://localhost:8787';

const TEST_DOMAIN = 'test-duplicate-prevention.com';
const TEST_USER_EMAIL = 'duplicate-test@example.com';

async function simulateRaceCondition() {
  console.log('🧪 Testing Race Condition for Duplicate Agent Creation');
  console.log('================================================');
  
  if (!SUPABASE_SERVICE_KEY) {
    console.error('❌ SUPABASE_SERVICE_KEY environment variable is required');
    process.exit(1);
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

  // Step 1: Clean up any existing test data
  console.log('🧹 Cleaning up existing test data...');
  await supabase
    .from('voice_agents')
    .delete()
    .eq('domain', TEST_DOMAIN);

  await supabase
    .from('user_profiles')
    .delete()
    .eq('email', TEST_USER_EMAIL);

  // Step 2: Create a test user
  console.log('👤 Creating test user...');
  const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
    email: TEST_USER_EMAIL,
    password: 'test-password-123',
    email_confirm: true
  });

  if (authError) {
    console.error('❌ Failed to create auth user:', authError);
    return;
  }

  const userId = authUser.user.id;
  console.log(`✅ Created test user: ${userId}`);

  // Step 3: Get auth token for API calls
  const { data: { session }, error: sessionError } = await supabase.auth.admin.generateLink({
    type: 'magiclink',
    email: TEST_USER_EMAIL
  });

  if (sessionError) {
    console.error('❌ Failed to generate session:', sessionError);
    return;
  }

  // For testing, we'll manually create a JWT token
  // In real scenario, this would come from the client
  const mockJWT = 'mock-jwt-token'; // We'll use service key for testing

  // Step 4: Create multiple simultaneous agent creation requests
  console.log('🏃‍♂️ Creating 5 simultaneous agent creation requests...');
  
  const agentCreationPromises = [];
  const requestData = {
    onboardingSessionId: 'test-session-123',
    domain: TEST_DOMAIN,
    voicePreference: 'female',
    plan: 'starter',
    paymentEmail: TEST_USER_EMAIL,
    paymentName: 'Test User',
    stripeSessionId: 'cs_test_123'
  };

  // Create 5 simultaneous requests
  for (let i = 0; i < 5; i++) {
    const promise = fetch(`${WORKER_URL}/api/create-agent-for-auth-user`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}` // Using service key for testing
      },
      body: JSON.stringify({
        ...requestData,
        testUserId: userId // Add this for our test
      })
    }).then(response => {
      return response.json().then(data => ({
        status: response.status,
        data,
        requestIndex: i
      }));
    }).catch(error => ({
      status: 'error',
      error: error.message,
      requestIndex: i
    }));

    agentCreationPromises.push(promise);
  }

  // Wait for all requests to complete
  const results = await Promise.all(agentCreationPromises);

  console.log('📊 Results:');
  console.log('===========');
  
  let successCount = 0;
  let errorCount = 0;
  let duplicateErrorCount = 0;

  results.forEach((result, index) => {
    console.log(`Request ${index + 1}:`, {
      status: result.status,
      success: result.data?.success,
      agentId: result.data?.agentId,
      error: result.data?.error || result.error
    });

    if (result.status === 200 && result.data?.success) {
      successCount++;
    } else if (result.status === 409) {
      duplicateErrorCount++;
    } else {
      errorCount++;
    }
  });

  console.log('\n📈 Summary:');
  console.log(`✅ Successful creations: ${successCount}`);
  console.log(`🚫 Duplicate prevention: ${duplicateErrorCount}`);
  console.log(`❌ Other errors: ${errorCount}`);

  // Step 5: Check database for actual agent count
  const { data: agents, error: queryError } = await supabase
    .from('voice_agents')
    .select('*')
    .eq('domain', TEST_DOMAIN)
    .eq('user_id', userId);

  if (queryError) {
    console.error('❌ Failed to query agents:', queryError);
    return;
  }

  console.log(`\n🗄️ Agents in database: ${agents?.length || 0}`);
  
  if (agents && agents.length > 0) {
    console.log('Agents created:');
    agents.forEach((agent, index) => {
      console.log(`  ${index + 1}. ID: ${agent.agent_id}, Created: ${agent.created_at}`);
    });
  }

  // Step 6: Test conclusion
  console.log('\n🔍 Test Analysis:');
  if (agents && agents.length > 1) {
    console.log('❌ RACE CONDITION DETECTED: Multiple agents created for same user/domain');
    console.log('🛠️ Solution needed: Add database-level constraints or better locking');
  } else if (agents && agents.length === 1) {
    console.log('✅ DUPLICATE PREVENTION WORKING: Only one agent created');
  } else {
    console.log('⚠️ NO AGENTS CREATED: Check API errors above');
  }

  // Cleanup
  console.log('\n🧹 Cleaning up test data...');
  await supabase
    .from('voice_agents')
    .delete()
    .eq('domain', TEST_DOMAIN);

  await supabase.auth.admin.deleteUser(userId);
  
  console.log('✅ Test complete!');
}

// Alternative test: Frontend Event Race Condition
async function testFrontendEventRace() {
  console.log('\n🎭 Testing Frontend Event Race Condition');
  console.log('==========================================');
  
  // Simulate the frontend event scenario
  const events = [
    { name: 'Payment Success', triggers: 'createAgentAfterPayment' },
    { name: 'OAuth Signin', triggers: 'createAgentForAuthUser' },
    { name: 'AgentDataReady Event', triggers: 'AuthProvider listener' },
    { name: 'Dashboard Load', triggers: 'URL parameter processing' }
  ];

  console.log('Frontend events that can trigger agent creation:');
  events.forEach((event, index) => {
    console.log(`${index + 1}. ${event.name} → ${event.triggers}`);
  });

  console.log('\n⚠️ The issue: These events can fire simultaneously during onboarding');
  console.log('💡 Solution: Add frontend-level deduplication or use a single agent creation endpoint');
}

// Run tests
async function runTests() {
  console.log('🚀 Starting Duplicate Agent Creation Tests\n');
  
  try {
    await simulateRaceCondition();
    await testFrontendEventRace();
  } catch (error) {
    console.error('❌ Test failed:', error);
  }
}

if (require.main === module) {
  runTests();
}

module.exports = { simulateRaceCondition, testFrontendEventRace }; 