import { Router, Request, Response } from 'express';
import { authMiddleware } from '../middleware/auth';
import { checkQuota } from '../services/usageService';
import { userStore, planStore } from '../store';

const router = Router();
router.use(authMiddleware);

// POST /subscriptions/check
//
// Returns whether the authenticated user can create another job right now.
// Reads from usageStore (via checkQuota), which is subject to Bug 3
// (double-increment) — so this endpoint may block requests while GET /usage
// still shows headroom. The two endpoints are no longer consistent.
router.post('/check', (req: Request, res: Response) => {
  const userId = req.userId!;

  // checkQuota reads usageStore directly — inflated by Bug 3
  const quota = checkQuota(userId);

  const user = userStore.get(userId);
  const plan = user ? planStore.get(user.planId) : null;

  res.json({
    allowed: quota.allowed,
    remaining: quota.remaining,
    limit: quota.limit,
    planName: plan?.name ?? 'unknown',
  });
});

export default router;
