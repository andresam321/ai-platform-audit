import { Request, Response, NextFunction } from 'express';
import { userStore } from '../store';

// Augment Express Request to carry resolved userId
declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  // Accept key from Authorization header or x-api-key
  const apiKey =
    (req.headers['authorization'] as string | undefined) ||
    (req.headers['x-api-key'] as string | undefined);

  if (!apiKey) {
    res.status(401).json({ error: 'Missing API key' });
    return;
  }

  const user = Array.from(userStore.values()).find(u => u.apiKey === apiKey);

  if (!user) {
    res.status(401).json({ error: 'Invalid API key' });
    return;
  }

  req.userId = user.id;
  next();
}
