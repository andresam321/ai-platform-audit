import { Router, Request, Response } from 'express';
import { authMiddleware } from '../middleware/auth';
import { createJob, getJobById, getJobsByUser } from '../services/jobService';
import { checkQuota, incrementUsage } from '../services/usageService';
import { CreateJobRequest } from '../types';

const router = Router();
router.use(authMiddleware);

// ---------------------------------------------------------------------------
// POST /jobs/create
// ---------------------------------------------------------------------------
router.post('/create', (req: Request, res: Response) => {
  const userId = req.userId!;
  const body = req.body as CreateJobRequest;

  if (!body.input || typeof body.input !== 'string' || body.input.trim() === '') {
    res.status(400).json({ error: 'input is required and must be a non-empty string' });
    return;
  }

  const quota = checkQuota(userId);
  if (!quota.allowed) {
    res.status(429).json({ error: 'Monthly job quota exceeded', remaining: 0 });
    return;
  }

  // BUG 3 — Part 2 of 2:
  // Usage is incremented here in the route handler (pre-charge pattern)
  // AND inside jobService.createJob() (accounting pattern).
  // Both run on every job creation, so jobsUsed climbs by 2 per job.
  //
  // This was originally intentional: the route would pre-charge and the service
  // would skip its own increment. But when the service was refactored, nobody
  // removed the increment here. The bug is masked in the GET /usage endpoint
  // by Bug 9 (which recalculates from raw job count instead of usageStore).
  // incrementUsage(userId);

  const job = createJob(userId, body);

  // BUG 12 interaction: `job` is a direct reference to the stored object.
  // Deleting idempotencyKey here mutates the stored Job, permanently removing
  // the key from the store — breaking idempotency for any future lookup on this job.
  // The intent was to strip the internal field before the response, but a copy
  // should be made first.
  delete (job as Partial<typeof job>).idempotencyKey;

  // BUG 5: This endpoint returns { job: ... }
  // GET /jobs/:id returns { data: ... }  — inconsistent
  // GET /jobs      returns { tasks: ... } — inconsistent AND wrong field name
  //
  // BUG 6: job object includes retryCount and internalCost (internal fields).
  // No sanitization layer exists.
  res.status(201).json({ job });
});

// ---------------------------------------------------------------------------
// GET /jobs/:id
// ---------------------------------------------------------------------------
router.get('/:id', (req: Request, res: Response) => {
  const userId = req.userId!;
  const job = getJobById(req.params.id);

  if (!job) {
    res.status(404).json({ error: 'Job not found' });
    return;
  }

  if (job.userId !== userId) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  // BUG 5: Returns { data: job } — frontend api.ts expects { job: ... }
  // BUG 6: Internal fields (retryCount, internalCost, idempotencyKey) all exposed
  res.json({ data: job });
});

// ---------------------------------------------------------------------------
// GET /jobs
// ---------------------------------------------------------------------------
router.get('/', (req: Request, res: Response) => {
  const userId = req.userId!;
  const jobs = getJobsByUser(userId);

  // BUG 5: Field is named 'tasks' — a leftover from a refactor that renamed
  // "tasks" to "jobs" across most of the codebase but missed this response key.
  // Frontend getJobs() reads .jobs, which will be undefined.
  res.json({ tasks: jobs });
});

export default router;
