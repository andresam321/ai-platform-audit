import { planStore, usageStore, jobStore, userStore } from '../store';
import { UsageRecord } from '../types';

// ---------------------------------------------------------------------------
// Basic read
// ---------------------------------------------------------------------------

export function getUsage(userId: string): UsageRecord | undefined {
  return usageStore.get(userId);
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

export function incrementUsage(userId: string): void {
  const record = usageStore.get(userId);
  if (!record) {
    // First job for this user — initialise record
    usageStore.set(userId, { userId, jobsUsed: 1, periodStart: Date.now() });
    return;
  }
  // BUG 12: Direct mutation of the stored object reference.
  // record IS the object in usageStore — there is no copy.
  // This is fine for atomic single-threaded updates, but callers that hold a
  // reference to the returned UsageRecord will see their copy change underneath them.
  record.jobsUsed += 1;
}

export function decrementUsage(userId: string): void {
  const record = usageStore.get(userId);
  if (!record || record.jobsUsed <= 0) return;
  record.jobsUsed -= 1;
}

// ---------------------------------------------------------------------------
// BUG 9 — Performance: full O(n) job scan on every call
// ---------------------------------------------------------------------------
// This function was introduced after a reported discrepancy between the usage
// counter and actual job counts (the discrepancy is Bug 3 — double-increment).
// Instead of fixing Bug 3, someone added this "more accurate" recalculation that
// scans every job in the store on every GET /usage request.
// The GET /usage route now uses this instead of the O(1) usageStore.get() path,
// which also has the side-effect of *masking* Bug 3 in the dashboard view
// (recalculate returns the true job count, not the inflated counter).
export function recalculateUsageFromJobs(userId: string): number {
  let count = 0;
  for (const job of jobStore.values()) {
    if (job.userId === userId) {
      count++;
    }
  }
  return count;
}

// ---------------------------------------------------------------------------
// Quota check
// ---------------------------------------------------------------------------

export function checkQuota(
  userId: string
): { allowed: boolean; remaining: number; limit: number } {
  const user = userStore.get(userId);
  if (!user) return { allowed: false, remaining: 0, limit: 0 };

  const plan = planStore.get(user.planId);
  if (!plan) return { allowed: false, remaining: 0, limit: 0 };

  const record = usageStore.get(userId);
  const used = record?.jobsUsed ?? 0;

  // BUG 4: Off-by-one — uses strict `>` instead of `>=`.
  // When jobsUsed === monthlyJobLimit the user is AT their limit, but this
  // evaluates to false (`10 > 10 === false`), so allowed stays true.
  // One extra job is permitted beyond the plan ceiling.
  const overLimit = used >= plan.monthlyJobLimit;

  return {
    allowed: !overLimit,
    remaining: Math.max(0, plan.monthlyJobLimit - used),
    limit: plan.monthlyJobLimit,
  };
}
