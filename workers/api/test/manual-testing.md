# Manual Testing Guide for Call Polling System

This guide provides step-by-step instructions for manually testing the call polling implementation.

## Prerequisites

1. **Environment Setup**:
   ```bash
   # Set up environment variables
   SUPABASE_URL=your_supabase_url
   SUPABASE_SERVICE_KEY=your_service_key
   VAPI_PROD_KEY=your_vapi_key
   WORKER_URL=your_worker_url
   ```

2. **Database Setup**:
   - Run the migration script: `supabase_migration_add_columns.sql`
   - Run the functions script: `supabase_functions.sql`
   - Verify tables exist: `voice_agents`, `call_records`, `agent_usage`

3. **Test Data**:
   - At least one active agent in `voice_agents` table
   - VAPI assistant with some call history

## Test Scenarios

### 1. Basic Call Polling Test

**Objective**: Verify that the system can poll VAPI and store call data.

**Steps**:
1. **Trigger Manual Poll**:
   ```bash
   curl -X POST "https://your-worker.com/api/calls/poll" \
     -H "Authorization: Bearer test-token" \
     -H "Content-Type: application/json"
   ```

2. **Expected Response**:
   ```json
   {
     "success": true,
     "totalNewCalls": 2,
     "totalUpdatedCalls": 0,
     "agentsProcessed": 1,
     "processedAt": "2024-01-02T10:30:00Z"
   }
   ```

3. **Verify Database**:
   ```sql
   -- Check that calls were inserted
   SELECT * FROM call_records ORDER BY created_at DESC LIMIT 10;
   
   -- Check daily usage was updated
   SELECT * FROM agent_usage WHERE date = CURRENT_DATE;
   ```

### 2. Authentication Test

**Objective**: Verify that the polling endpoint requires authentication.

**Steps**:
1. **Test Without Auth**:
   ```bash
   curl -X POST "https://your-worker.com/api/calls/poll"
   ```

2. **Expected Response**:
   ```json
   {
     "error": "Unauthorized"
   }
   ```
   Status: 401

3. **Test With Invalid Auth**:
   ```bash
   curl -X POST "https://your-worker.com/api/calls/poll" \
     -H "Authorization: Basic invalid"
   ```

4. **Expected Response**: Same as above (401)

### 3. Usage Statistics Test

**Objective**: Verify that usage statistics are calculated correctly.

**Steps**:
1. **Get User Stats**:
   ```bash
   curl "https://your-worker.com/api/usage/stats?userId=YOUR_USER_ID&daysBack=7" \
     -H "Content-Type: application/json"
   ```

2. **Expected Response**:
   ```json
   {
     "totalUsage": {
       "total_calls": 10,
       "total_seconds": 3600,
       "total_minutes": 60,
       "total_cost": 5.25,
       "avg_call_duration": 360
     },
     "recentCalls": [
       {
         "call_id": "call_123",
         "agent_domain": "example.com",
         "status": "completed",
         "started_at": "2024-01-02T10:00:00Z",
         "duration_seconds": 300,
         "cost_usd": 0.25
       }
     ],
     "dailyUsage": [
       {
         "date": "2024-01-02",
         "calls": 5,
         "total_minutes": 30,
         "cost_usd": 2.5
       }
     ],
     "period": {
       "daysBack": 7,
       "startDate": "2024-01-26",
       "endDate": "2024-01-02"
     }
   }
   ```

3. **Test Missing User ID**:
   ```bash
   curl "https://your-worker.com/api/usage/stats"
   ```

4. **Expected Response**:
   ```json
   {
     "error": "Missing userId parameter"
   }
   ```
   Status: 400

### 4. Error Handling Tests

**Objective**: Verify system handles various error conditions gracefully.

#### 4.1 VAPI API Down
1. **Simulate VAPI Outage**:
   - Temporarily use invalid VAPI key or URL
   - Run polling test

2. **Expected Behavior**:
   - System should continue processing other agents
   - Errors should be logged but not crash the system
   - Response should include error details

#### 4.2 Database Connection Issues
1. **Simulate DB Issues**:
   - Use invalid Supabase credentials
   - Run polling test

2. **Expected Behavior**:
   - Should return 500 error
   - Should not crash the worker

#### 4.3 Large Data Sets
1. **Test with Many Calls**:
   - Use agent with 100+ calls
   - Monitor performance and memory usage

2. **Expected Behavior**:
   - Should handle pagination correctly
   - Should complete within reasonable time (< 30 seconds)

### 5. Data Accuracy Tests

**Objective**: Verify that call data is processed and stored accurately.

**Steps**:
1. **Create Test Call in VAPI**:
   - Make a test call through your widget
   - Note the exact start/end times and content

2. **Run Polling**:
   ```bash
   curl -X POST "https://your-worker.com/api/calls/poll" \
     -H "Authorization: Bearer test-token"
   ```

3. **Verify Data Accuracy**:
   ```sql
   SELECT 
     call_id,
     status,
     duration_seconds,
     cost_usd,
     sentiment,
     messages_count,
     transcript
   FROM call_records 
   WHERE call_id = 'YOUR_TEST_CALL_ID';
   ```

4. **Check Calculations**:
   - Duration should match actual call length
   - Cost should match VAPI billing
   - Sentiment should reflect conversation tone
   - Message count should be accurate

### 6. Pagination Test

**Objective**: Verify that the system handles VAPI pagination correctly.

**Steps**:
1. **Use Agent with Many Calls**:
   - Find or create agent with 150+ calls
   - This should trigger pagination (VAPI limit is 100)

2. **Monitor Logs**:
   - Check worker logs for pagination messages
   - Should see multiple VAPI API calls

3. **Verify All Calls Processed**:
   ```sql
   SELECT COUNT(*) FROM call_records 
   WHERE agent_id = 'YOUR_AGENT_ID' 
   AND created_at > NOW() - INTERVAL '1 hour';
   ```

### 7. Incremental Updates Test

**Objective**: Verify that only new/updated calls are processed.

**Steps**:
1. **First Poll**:
   ```bash
   curl -X POST "https://your-worker.com/api/calls/poll" \
     -H "Authorization: Bearer test-token"
   ```
   Note the `totalNewCalls` count.

2. **Immediate Second Poll**:
   ```bash
   curl -X POST "https://your-worker.com/api/calls/poll" \
     -H "Authorization: Bearer test-token"
   ```

3. **Expected Behavior**:
   - Second poll should show `totalNewCalls: 0`
   - Should not duplicate existing calls

4. **Make New Call and Poll Again**:
   - Create a new test call
   - Run polling again
   - Should only process the new call

### 8. Analytics Integration Test

**Objective**: Verify that call data integrates with analytics systems.

**Steps**:
1. **Check Widget Analytics**:
   ```bash
   curl -X POST "https://your-worker.com/api/analytics" \
     -H "Content-Type: application/json" \
     -d '{
       "type": "session_started",
       "data": {
         "agentId": "your_agent_id",
         "sessionId": "test_session"
       }
     }'
   ```

2. **Verify Cross-Reference**:
   - Widget analytics should correlate with call records
   - Session IDs should match where applicable

## Performance Benchmarks

### Expected Performance Metrics

1. **Small Agent (< 10 calls)**: < 2 seconds
2. **Medium Agent (10-100 calls)**: < 10 seconds  
3. **Large Agent (100+ calls)**: < 30 seconds

### Memory Usage
- Should not exceed 100MB during processing
- Memory should be released after processing

### Error Rates
- < 1% error rate under normal conditions
- 100% error handling (no unhandled exceptions)

## Troubleshooting

### Common Issues

1. **"No active agents found"**:
   - Check `voice_agents` table has records with `status = 'active'`

2. **"VAPI API error: 401"**:
   - Verify `VAPI_PROD_KEY` is correct
   - Check VAPI dashboard for API key status

3. **Database connection errors**:
   - Verify Supabase credentials
   - Check network connectivity

4. **Slow performance**:
   - Check database indexes are created
   - Monitor VAPI API response times
   - Consider implementing caching

### Debug Commands

```sql
-- Check recent polling activity
SELECT * FROM call_records 
WHERE processed_at > NOW() - INTERVAL '1 hour'
ORDER BY processed_at DESC;

-- Check agent status
SELECT agent_id, domain, status, created_at 
FROM voice_agents 
WHERE status = 'active';

-- Check daily usage aggregation
SELECT * FROM agent_usage 
WHERE date >= CURRENT_DATE - INTERVAL '7 days'
ORDER BY date DESC;

-- Check for errors in call processing
SELECT call_id, status, error_details 
FROM call_records 
WHERE status IN ('failed', 'error')
ORDER BY created_at DESC;
```

## Automated Testing Setup

For continuous testing, set up a cron job or scheduled task:

```bash
# Add to crontab for every 10 minutes
*/10 * * * * curl -X POST "https://your-worker.com/api/calls/poll" -H "Authorization: Bearer $POLLING_TOKEN" >> /var/log/call-polling.log 2>&1
```

## Success Criteria

The call polling system passes manual testing when:

1. ✅ All API endpoints respond correctly
2. ✅ Authentication is properly enforced
3. ✅ Call data is accurately stored and processed
4. ✅ Usage statistics are calculated correctly
5. ✅ Error conditions are handled gracefully
6. ✅ Performance meets benchmarks
7. ✅ Pagination works for large datasets
8. ✅ Incremental updates prevent duplicates
9. ✅ Analytics integration functions properly
10. ✅ Database schema supports all operations

END 