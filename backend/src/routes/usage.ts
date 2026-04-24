import { Router, Request, Response } from 'express';
import { authMiddleware } from '../middleware/auth';
import { recalculateUsageFromJobs } from '../services/usageService';
import { userStore, planStore } from '../store';

const router = Router();
router.use(authMiddleware);

// GET /usage
//
// BUG 9 (performance): Uses recalculateUsageFromJobs() which iterates every job
// in the store on every request. With thousands of jobs this becomes very slow.
// The usageStore already maintains an accurate per-user counter (ignoring Bug 3)
// that could be read in O(1) with usageStore.get(userId).
//
// An additional side-effect: recalculateUsageFromJobs() returns the TRUE job count
// while usageStore reflects the double-incremented value (Bug 3). This means
// GET /usage shows the correct number, but POST /subscriptions/check and quota
// enforcement both read from usageStore and see the inflated value. The dashboard
// therefore shows usage=5 while the backend is blocking at usage=10.
router.get('/', (req: Request, res: Response) => {
  const userId = req.userId!;

  // BUG 9: O(n) full scan — should be: usageStore.get(userId)?.jobsUsed ?? 0
  const jobsUsed = recalculateUsageFromJobs(userId);

  const user = userStore.get(userId);
  const plan = user ? planStore.get(user.planId) : undefined;
  const limit = plan?.monthlyJobLimit ?? 0;

  res.json({
    userId,
    jobsUsed,
    limit,
    remaining: Math.max(0, limit - jobsUsed),
    plan: plan?.name ?? 'unknown',
  });
});

export default router;
