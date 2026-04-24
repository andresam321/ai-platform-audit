import { v4 as uuidv4 } from 'uuid';
import { jobStore, idempotencyCache, planStore, userStore } from '../store';
import { Job, CreateJobRequest } from '../types';
import { incrementUsage } from './usageService';

// ---------------------------------------------------------------------------
// Job creation
// ---------------------------------------------------------------------------

export function createJob(userId: string, body: CreateJobRequest): Job {
  const { input, idempotencyKey } = body;

  // BUG 1 — Idempotency key lookup mismatch:
  // The check here looks up the raw idempotencyKey string.
  // But further down, the cache is populated using a compound key:
  //   `${userId}:${idempotencyKey}`
  // These two will never match, so this block is dead code.
  // Every request with the same idempotency key creates a brand-new job.
  if (idempotencyKey) {
    const cachedJobId = idempotencyCache.get(`${userId}:${idempotencyKey}`); // raw key — never found
    if (cachedJobId) {
      const existing = jobStore.get(cachedJobId);
      if (existing) return existing; // BUG 12: direct reference returned
    }
  }

  const user = userStore.get(userId);
  const plan = user ? planStore.get(user.planId) : undefined;
  const cost = plan?.costPerJob ?? 0.05;

  const job: Job = {
    id: uuidv4(),
    userId,
    status: 'pending',
    input,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    retryCount: 0,
    internalCost: cost,
    idempotencyKey,
  };

  jobStore.set(job.id, job);

  // BUG 3 — Part 1 of 2: Usage incremented here inside the service.
  // The route handler (routes/jobs.ts) also increments usage independently
  // before calling this function, resulting in every job creation counting twice.
  incrementUsage(userId);

  // BUG 1 — Store uses compound key, check above uses raw key.
  if (idempotencyKey) {
    idempotencyCache.set(`${userId}:${idempotencyKey}`, job.id);
  }

  return job; // BUG 12: caller receives the exact stored object reference
}

// ---------------------------------------------------------------------------
// Retrieval
// ---------------------------------------------------------------------------

export function getJobById(jobId: string): Job | undefined {
  // BUG 12: Returns stored object directly — mutations in callers affect stored state.
  // e.g. the route handler strips idempotencyKey from the returned object,
  // which removes it from the store too, permanently breaking idempotency for that job.
  return jobStore.get(jobId);
}

export function getJobsByUser(userId: string): Job[] {
  // BUG 12: Each element is a direct reference to a stored Job.
  return Array.from(jobStore.values()).filter(j => j.userId === userId);
}

// ---------------------------------------------------------------------------
// Dead code — superseded by worker.ts but never removed
// TODO: delete after confirming worker handles all status transitions
// ---------------------------------------------------------------------------
export function _legacyMarkJobComplete(jobId: string, result: string): void {
  const job = jobStore.get(jobId);
  if (!job) return;
  job.status = 'completed';
  job.result = result;
  job.updatedAt = Date.now();
}
