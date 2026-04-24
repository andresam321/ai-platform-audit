import express from 'express';
import cors from 'cors';
import jobsRouter from './routes/jobs';
import usageRouter from './routes/usage';
import subscriptionsRouter from './routes/subscriptions';
import { startWorker } from './services/worker';

export const app = express();

app.use(cors());
app.use(express.json());

// Mount routes
app.use('/jobs', jobsRouter);
app.use('/usage', usageRouter);
app.use('/subscriptions', subscriptionsRouter);

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', ts: Date.now() });
});

// ---------------------------------------------------------------------------
// Start server only when executed directly (not imported by tests).
// Vitest sets NODE_ENV=test automatically.
// ---------------------------------------------------------------------------
if (process.env.NODE_ENV !== 'test') {
  const PORT = process.env.PORT ?? 3001;
  app.listen(PORT, () => {
    console.log(`[server] http://localhost:${PORT}`);
    startWorker();
  });
}
