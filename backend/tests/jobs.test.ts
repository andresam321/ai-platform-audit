import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/server';
import { resetStore } from '../src/store';
import { processNextBatch } from '../src/services/worker';

const ALICE = 'key_alice_001';
const BOB   = 'key_bob_001';

const auth = (key: string) => ({ Authorization: key });

beforeEach(() => {
  resetStore();
});

// ---------------------------------------------------------------------------
// Job creation
// ---------------------------------------------------------------------------

describe('POST /jobs/create', () => {
  it('creates a job and returns 201 with job data', async () => {
    const res = await request(app)
      .post('/jobs/create')
      .set(auth(ALICE))
      .send({ input: 'Summarise this document.' });

    expect(res.status).toBe(201);
    expect(res.body.job).toBeDefined();
    expect(res.body.job.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.job.status).toBe('pending');
    expect(res.body.job.userId).toBe('user_alice');
  });

  // BUG 10 — Misleading failing test:
  // This test always fails, but the failure looks like a code regression.
  // The status is intentionally 'pending' — the string 'queued' is not a valid
  // JobStatus in this codebase. Before investigating the implementation, check
  // whether the test expectation itself is correct.
  it('sets initial job status to queued', async () => {
    const res = await request(app)
      .post('/jobs/create')
      .set(auth(ALICE))
      .send({ input: 'Hello' });

    expect(res.status).toBe(201);
    // WRONG EXPECTATION: status is 'pending', not 'queued'
    // This is a test bug, not a code bug.
    expect(res.body.job.status).toBe('queued');
  });

  it('returns 400 when input is empty', async () => {
    const res = await request(app)
      .post('/jobs/create')
      .set(auth(ALICE))
      .send({ input: '' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();
  });

  // BUG 1 — Idempotency key deduplication is broken.
  // Sending the same idempotencyKey twice should return the same job ID.
  // Fails because jobService checks the cache with the raw key but stores
  // it under the compound key `${userId}:${idempotencyKey}` — they never match.
  it('returns the same job for duplicate idempotency key', async () => {
    const payload = { input: 'Process report.pdf', idempotencyKey: 'req-abc-789' };

    const r1 = await request(app).post('/jobs/create').set(auth(ALICE)).send(payload);
    const r2 = await request(app).post('/jobs/create').set(auth(ALICE)).send(payload);

    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);
    // FAILS: two distinct jobs are created — r1.body.job.id !== r2.body.job.id
    expect(r1.body.job.id).toBe(r2.body.job.id);
  });
});

// ---------------------------------------------------------------------------
// Job retrieval
// ---------------------------------------------------------------------------

describe('GET /jobs/:id', () => {
  // Note: this endpoint returns { data: job }, NOT { job: job }.
  // The test is written to match the actual backend shape.
  // The frontend api.ts is NOT written this way — see api.ts for the mismatch.
  it('retrieves an existing job by id', async () => {
    const createRes = await request(app)
      .post('/jobs/create')
      .set(auth(ALICE))
      .send({ input: 'Analyse this' });

    const jobId = createRes.body.job.id;

    const getRes = await request(app)
      .get(`/jobs/${jobId}`)
      .set(auth(ALICE));

    expect(getRes.status).toBe(200);
    expect(getRes.body.data).toBeDefined();
    expect(getRes.body.data.id).toBe(jobId);
  });

  it('returns 403 when a different user requests the job', async () => {
    const createRes = await request(app)
      .post('/jobs/create')
      .set(auth(ALICE))
      .send({ input: 'Alice only' });

    const jobId = createRes.body.job.id;

    const getRes = await request(app)
      .get(`/jobs/${jobId}`)
      .set(auth(BOB)); // Bob tries to read Alice's job

    expect(getRes.status).toBe(403);
  });
});

// ---------------------------------------------------------------------------
// Job processing
// ---------------------------------------------------------------------------

describe('Job processing', () => {
  // BUG 11 — Passing test that hides a real bug:
  // This test verifies the job leaves the 'pending'/'processing' state after
  // processNextBatch() runs. It passes — because Bug 11 marks EVERY job as
  // 'completed' regardless of whether processing succeeded or threw.
  //
  // The real bug: a job with 'FAIL' in its input should end up as 'failed'.
  // The assertion here is too loose (it only checks the status is NOT pending/processing),
  // so it green-lights the broken behaviour.
  it('job reaches a terminal state after worker runs (too loose)', async () => {
    const res = await request(app)
      .post('/jobs/create')
      .set(auth(ALICE))
      .send({ input: 'FAIL this job on purpose' });

    await processNextBatch();

    const getRes = await request(app)
      .get(`/jobs/${res.body.job.id}`)
      .set(auth(ALICE));

    // Passes — but only because Bug 11 marks failed jobs as 'completed'
    expect(getRes.body.data.status).not.toBe('pending');
    expect(getRes.body.data.status).not.toBe('processing');
  });

  // BUG 11 — Direct assertion: jobs that fail processing should be 'failed'.
  // FAILS because the worker catch block sets status = 'completed' instead.
  it('marks a job as failed when the processing step throws', async () => {
    const res = await request(app)
      .post('/jobs/create')
      .set(auth(ALICE))
      .send({ input: 'Please FAIL now' });

    await processNextBatch();

    const getRes = await request(app)
      .get(`/jobs/${res.body.job.id}`)
      .set(auth(ALICE));

    // FAILS: actual status is 'completed' due to Bug 11
    expect(getRes.body.data.status).toBe('failed');
  });
});
