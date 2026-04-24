import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/server';
import { resetStore, usageStore } from '../src/store';
import { incrementUsage, checkQuota } from '../src/services/usageService';

const ALICE = 'key_alice_001';
const auth  = (key: string) => ({ Authorization: key });

beforeEach(() => {
  resetStore();
});

// ---------------------------------------------------------------------------
// Usage tracking
// ---------------------------------------------------------------------------

describe('GET /usage', () => {
  it('returns zero usage before any jobs are created', async () => {
    const res = await request(app)
      .get('/usage')
      .set(auth(ALICE));

    expect(res.status).toBe(200);
    expect(res.body.jobsUsed).toBe(0);
    expect(res.body.plan).toBe('Basic');
    expect(res.body.limit).toBe(10);
  });

  // BUG 3 — Incorrect expectation (passing test hiding a bug):
  // After creating one job, usageStore.jobsUsed should be 1.
  // But due to Bug 3 (double-increment in route + service), it is actually 2.
  // This test only asserts jobsUsed > 0 — too loose to catch the double-count.
  // It passes and gives false confidence that usage tracking is working correctly.
  it('usage counter increases after creating a job', async () => {
    await request(app)
      .post('/jobs/create')
      .set(auth(ALICE))
      .send({ input: 'test doc' });

    const record = usageStore.get('user_alice');
    // Incorrect expectation — checks > 0 instead of === 1
    // Passes even though actual value is 2
    expect(record?.jobsUsed).toBeGreaterThan(0);
  });

  // BUG 3 — Strict assertion: one job creation should produce usage count of 1.
  // FAILS because route handler AND service both call incrementUsage() per job.
  it('creating one job results in a usage count of exactly 1', async () => {
    await request(app)
      .post('/jobs/create')
      .set(auth(ALICE))
      .send({ input: 'test doc' });

    const record = usageStore.get('user_alice');
    // FAILS: actual value is 2 (Bug 3 double-increment)
    expect(record?.jobsUsed).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Quota enforcement
// ---------------------------------------------------------------------------

describe('POST /subscriptions/check', () => {
  it('returns plan info and allowed:true when under limit', async () => {
    const res = await request(app)
      .post('/subscriptions/check')
      .set(auth(ALICE));

    expect(res.status).toBe(200);
    expect(res.body.allowed).toBe(true);
    expect(res.body.planName).toBe('Basic');
    expect(typeof res.body.remaining).toBe('number');
    expect(res.body.limit).toBe(10);
  });

  // BUG 4 — Off-by-one in quota enforcement.
  // Alice is on the Basic plan with a limit of 10 jobs.
  // Setting jobsUsed = 10 means the limit is REACHED — no more jobs should be allowed.
  // But checkQuota uses `used > limit` instead of `used >= limit`,
  // so `10 > 10` evaluates false and the job is permitted anyway.
  //
  // This test FAILS: POST /jobs/create returns 201 instead of 429.
  it('rejects job creation when the user is exactly at their monthly limit', async () => {
    // Directly set usage to the plan limit (Basic = 10)
    const record = usageStore.get('user_alice')!;
    record.jobsUsed = 10; // AT the limit — should be blocked

    const res = await request(app)
      .post('/jobs/create')
      .set(auth(ALICE))
      .send({ input: 'one too many' });

    // FAILS: returns 201 because checkQuota allows it (Bug 4 off-by-one)
    expect(res.status).toBe(429);
  });
});

// ---------------------------------------------------------------------------
// Unit — usageService internals
// ---------------------------------------------------------------------------

describe('usageService', () => {
  it('incrementUsage raises the stored counter', () => {
    incrementUsage('user_alice');
    const record = usageStore.get('user_alice');
    expect(record?.jobsUsed).toBe(1);
  });

  it('checkQuota returns allowed:false when well over limit', () => {
    const record = usageStore.get('user_alice')!;
    record.jobsUsed = 50; // well above Basic limit of 10
    const result = checkQuota('user_alice');
    expect(result.allowed).toBe(false);
  });
});
