// Core domain types
// NOTE: Job contains several internal fields (retryCount, internalCost) that are
// meant for internal tracking only and should be stripped before API responses.

export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface Job {
  id: string;
  userId: string;
  status: JobStatus;
  input: string;
  result?: string;
  errorMessage?: string;
  createdAt: number;
  updatedAt: number;
  // Internal tracking — should NOT be exposed in public API responses
  retryCount: number;
  internalCost: number;
  idempotencyKey?: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  planId: string;
  apiKey: string;
}

export interface Plan {
  id: string;
  name: string;
  monthlyJobLimit: number;
  costPerJob: number;
}

export interface UsageRecord {
  userId: string;
  jobsUsed: number;
  periodStart: number;
}

export interface CreateJobRequest {
  input: string;
  idempotencyKey?: string;
}
