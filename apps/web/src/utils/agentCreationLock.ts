/**
 * Agent Creation Lock Utility
 * 
 * Prevents multiple simultaneous agent creation requests for the same user/domain
 * using a global in-memory lock with automatic cleanup.
 */

interface AgentCreationLock {
  userId?: string;
  domain: string;
  timestamp: number;
  promise: Promise<any>;
}

// Global lock storage
const activeLocks = new Map<string, AgentCreationLock>();

// Cleanup interval to prevent memory leaks
let cleanupInterval: NodeJS.Timeout | null = null;

/**
 * Generate a unique lock key for user/domain combination
 */
function getLockKey(userId: string | undefined, domain: string): string {
  return `${userId || 'anonymous'}_${domain}`;
}

/**
 * Check if an agent creation is already in progress for this user/domain
 */
export function isAgentCreationInProgress(userId: string | undefined, domain: string): boolean {
  const lockKey = getLockKey(userId, domain);
  const lock = activeLocks.get(lockKey);
  
  if (!lock) return false;
  
  // Check if lock is stale (older than 5 minutes)
  const LOCK_TIMEOUT = 5 * 60 * 1000; // 5 minutes
  if (Date.now() - lock.timestamp > LOCK_TIMEOUT) {
    activeLocks.delete(lockKey);
    return false;
  }
  
  return true;
}

/**
 * Acquire a lock for agent creation
 * Returns the existing promise if one is already in progress
 */
export function acquireAgentCreationLock<T>(
  userId: string | undefined,
  domain: string,
  creationFunction: () => Promise<T>
): Promise<T> {
  const lockKey = getLockKey(userId, domain);
  
  // Check if we already have a lock for this user/domain
  const existingLock = activeLocks.get(lockKey);
  if (existingLock) {
    console.log(`Agent creation already in progress for ${domain}, returning existing promise`);
    return existingLock.promise as Promise<T>;
  }
  
  // Create new lock
  const promise = creationFunction()
    .finally(() => {
      // Always clean up the lock when done
      activeLocks.delete(lockKey);
      console.log(`Released agent creation lock for ${domain}`);
    });
  
  const lock: AgentCreationLock = {
    userId,
    domain,
    timestamp: Date.now(),
    promise
  };
  
  activeLocks.set(lockKey, lock);
  console.log(`Acquired agent creation lock for ${domain}`);
  
  // Start cleanup interval if not already running
  if (!cleanupInterval) {
    startCleanupInterval();
  }
  
  return promise;
}

/**
 * Release a specific lock (useful for error cases)
 */
export function releaseAgentCreationLock(userId: string | undefined, domain: string): void {
  const lockKey = getLockKey(userId, domain);
  activeLocks.delete(lockKey);
  console.log(`Manually released agent creation lock for ${domain}`);
}

/**
 * Get information about active locks (for debugging)
 */
export function getActiveLocks(): Array<{ userId?: string; domain: string; timestamp: number; age: number }> {
  const now = Date.now();
  return Array.from(activeLocks.values()).map(lock => ({
    userId: lock.userId,
    domain: lock.domain,
    timestamp: lock.timestamp,
    age: now - lock.timestamp
  }));
}

/**
 * Start periodic cleanup of stale locks
 */
function startCleanupInterval(): void {
  cleanupInterval = setInterval(() => {
    const now = Date.now();
    const LOCK_TIMEOUT = 5 * 60 * 1000; // 5 minutes
    
    for (const [key, lock] of activeLocks.entries()) {
      if (now - lock.timestamp > LOCK_TIMEOUT) {
        activeLocks.delete(key);
        console.log(`Cleaned up stale agent creation lock for ${lock.domain}`);
      }
    }
    
    // Stop cleanup if no active locks
    if (activeLocks.size === 0) {
      clearInterval(cleanupInterval!);
      cleanupInterval = null;
    }
  }, 60000); // Check every minute
}

/**
 * Clear all locks (useful for testing or error recovery)
 */
export function clearAllAgentCreationLocks(): void {
  activeLocks.clear();
  if (cleanupInterval) {
    clearInterval(cleanupInterval);
    cleanupInterval = null;
  }
  console.log('Cleared all agent creation locks');
}

/**
 * Wrapper for agent creation API calls with automatic locking
 */
export async function createAgentSafely<T>(
  userId: string | undefined,
  domain: string,
  apiCall: () => Promise<T>
): Promise<T> {
  return acquireAgentCreationLock(userId, domain, apiCall);
}

// Debug utility for development
if (typeof window !== 'undefined') {
  (window as any).agentCreationDebug = {
    getActiveLocks,
    clearAllLocks: clearAllAgentCreationLocks,
    isInProgress: isAgentCreationInProgress
  };
} 