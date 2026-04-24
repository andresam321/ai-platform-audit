// API client
//
// BUG 5 — API shape inconsistency:
// The backend returns three different envelope shapes for job-related endpoints:
//
//   POST /jobs/create  → { job: Job }         ← correct, matches below
//   GET  /jobs/:id     → { data: Job }         ← backend sends `data`, we read `job` → undefined
//   GET  /jobs         → { tasks: Job[] }      ← backend sends `tasks`, we read `jobs` → undefined
//
// getJob() and getJobs() will silently return undefined / [] because the
// field names don't match. No runtime error is thrown; the UI simply shows
// stale or empty state, making this difficult to trace.

const BASE = '/api';

export interface Job {
  id: string;
  userId: string;
  status: string;
  input: string;
  result?: string;
  createdAt: number;
  updatedAt: number;
  // Note: backend also leaks retryCount and internalCost (Bug 6)
}

export interface UsageInfo {
  userId: string;
  jobsUsed: number;
  limit: number;
  remaining: number;
  plan: string;
}

export interface QuotaInfo {
  allowed: boolean;
  remaining: number;
  limit: number;
  planName: string;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      // TODO: replace with real auth token from context
      Authorization: 'key_alice_001',
      ...init?.headers,
    },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }

  return res.json() as Promise<T>;
}

// Correct — backend returns { job: Job }
export async function createJob(input: string, idempotencyKey?: string): Promise<Job> {
  const data = await apiFetch<{ job: Job }>('/jobs/create', {
    method: 'POST',
    body: JSON.stringify({ input, idempotencyKey }),
  });
  return data.job;
}

// BUG 5: Backend returns { data: Job } but we destructure .job → always undefined.
// Any caller that uses the returned Job object will receive undefined and likely
// crash silently (e.g. reading .status on undefined throws in the polling loop).
export async function getJob(jobId: string): Promise<Job> {
  const data = await apiFetch<{ job: Job }>(`/jobs/${jobId}`);
  return data.job; // should be data.data
}

// BUG 5: Backend returns { tasks: Job[] } but we read .jobs → always undefined.
// The nullish coalescing fallback hides the bug by returning [] instead of throwing.
export async function getJobs(): Promise<Job[]> {
  const data = await apiFetch<{ jobs: Job[] }>('/jobs');
  return data.jobs ?? []; // should be (data as any).tasks ?? []
}

export async function getUsage(): Promise<UsageInfo> {
  return apiFetch<UsageInfo>('/usage');
}

export async function checkQuota(): Promise<QuotaInfo> {
  return apiFetch<QuotaInfo>('/subscriptions/check', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}
