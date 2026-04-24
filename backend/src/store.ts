import { Job, Plan, UsageRecord, User } from './types';

// ---------------------------------------------------------------------------
// In-memory data stores
// WARNING: Objects stored here are returned by reference in several service
// functions. Callers should not mutate returned values directly.
// ---------------------------------------------------------------------------

export const jobStore: Map<string, Job> = new Map();
export const userStore: Map<string, User> = new Map();
export const planStore: Map<string, Plan> = new Map();
export const usageStore: Map<string, UsageRecord> = new Map();

// Idempotency key cache.
// Original intent: map raw idempotency key -> jobId
// Actual usage in jobService: stored as compound key `${userId}:${idempotencyKey}`
// See jobService.ts for the mismatch.
export const idempotencyCache: Map<string, string> = new Map();

// ---- Seed plans ----

planStore.set('plan_basic', {
  id: 'plan_basic',
  name: 'Basic',
  monthlyJobLimit: 10,
  costPerJob: 0.05,
});

planStore.set('plan_pro', {
  id: 'plan_pro',
  name: 'Pro',
  monthlyJobLimit: 100,
  costPerJob: 0.02,
});

// ---- Seed users ----

userStore.set('user_alice', {
  id: 'user_alice',
  name: 'Alice',
  email: 'alice@example.com',
  planId: 'plan_basic',
  apiKey: 'key_alice_001',
});

userStore.set('user_bob', {
  id: 'user_bob',
  name: 'Bob',
  email: 'bob@example.com',
  planId: 'plan_pro',
  apiKey: 'key_bob_001',
});

// ---- Seed usage records ----

usageStore.set('user_alice', {
  userId: 'user_alice',
  jobsUsed: 0,
  periodStart: Date.now(),
});

usageStore.set('user_bob', {
  userId: 'user_bob',
  jobsUsed: 0,
  periodStart: Date.now(),
});

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

export function resetStore(): void {
  jobStore.clear();
  idempotencyCache.clear();
  usageStore.set('user_alice', { userId: 'user_alice', jobsUsed: 0, periodStart: Date.now() });
  usageStore.set('user_bob', { userId: 'user_bob', jobsUsed: 0, periodStart: Date.now() });
}
