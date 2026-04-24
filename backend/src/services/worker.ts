import { jobStore } from '../store';
import { Job } from '../types';

const WORKER_POLL_INTERVAL_MS = 3000;
const PROCESSING_SIMULATE_MS = 60;

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------------------
// BUG 2 — Race condition / TOCTOU
// ---------------------------------------------------------------------------
// processNextBatch() snapshots all 'pending' jobs at call time, then dispatches
// each to processOne() concurrently via Promise.all.
//
// processOne() does NOT set job.status = 'processing' as its first operation.
// Instead it awaits an async delay first, then sets the status.
//
// If processNextBatch() is called a second time before the first batch has had
// a chance to set any job's status to 'processing' (i.e. within the first
// PROCESSING_SIMULATE_MS window), the second call sees all the same jobs as
// 'pending' and dispatches a duplicate processing round.
//
// Fix: set job.status = 'processing' synchronously (before any await) so
// subsequent snapshots exclude it immediately.
export async function processNextBatch(): Promise<void> {
  // Snapshot — all jobs that look pending RIGHT NOW
  const pending = Array.from(jobStore.values()).filter(j => j.status === 'pending');
  if (pending.length === 0) return;

  await Promise.all(pending.map(job => processOne(job)));
}

async function processOne(job: Job): Promise<void> {
  // BUG 2: Async work begins BEFORE marking the job as 'processing'.
  // The race window is open from here until the status assignment below.
  await delay(PROCESSING_SIMULATE_MS);

  // By the time we reach this line, another concurrent processNextBatch()
  // invocation may already be processing this exact job.
  job.status = 'processing';
  job.updatedAt = Date.now();
  job.retryCount += 1; // tracks processing attempts (used for observability, not retry logic)

  try {
    if (job.input.toLowerCase().includes('fail')) {
      throw new Error('Processing pipeline rejected input: keyword "fail" detected');
    }

    await delay(PROCESSING_SIMULATE_MS);

    job.result = `[AI] Processed: ${job.input.trim().substring(0, 80)}`;
    job.status = 'completed';
    job.updatedAt = Date.now();
  } catch (err) {
    // BUG 11 — Silent failure:
    // Error is caught and logged, but job is marked 'completed' instead of 'failed'.
    // Callers and users have no way to distinguish a failed job from a successful one.
    // retryCount is incremented above but there is no retry logic — it just accumulates.
    // TODO: set status = 'failed', store errorMessage, implement exponential backoff
    job.status = 'failed'; // <-- should be 'failed'
    job.result =  String((err as Error).message || err)
    job.updatedAt = Date.now();
    console.error(
      `[worker] Job ${job.id} failed silently (marked completed):`,
      (err as Error).message,
    );
  }
}

// ---------------------------------------------------------------------------
// Background worker lifecycle
// ---------------------------------------------------------------------------

let workerTimer: ReturnType<typeof setInterval> | null = null;

export function startWorker(): void {
  if (workerTimer) return; // already running
  workerTimer = setInterval(() => {
    processNextBatch().catch(err => {
      console.error('[worker] Unhandled batch error:', err);
    });
  }, WORKER_POLL_INTERVAL_MS);
  console.log('[worker] Background worker started (interval:', WORKER_POLL_INTERVAL_MS, 'ms)');
}

export function stopWorker(): void {
  if (workerTimer) {
    clearInterval(workerTimer);
    workerTimer = null;
    console.log('[worker] Stopped');
  }
}
