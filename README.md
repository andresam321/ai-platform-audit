# AI Processing Platform — Engineering Audit Assessment

**Time target:** 60–90 minutes  
**Level:** Senior Backend / Platform Engineer

---

## Setup

```bash
pnpm install
pnpm dev      # starts backend (:3001) and frontend (:5173)
pnpm test     # runs backend test suite
```

---

## Context

You have inherited a backend platform for an AI-powered document processing service. The system has been in production for several months across two engineering teams. It mostly works — but there are reports of:

- **Duplicate job submissions** appearing under the same idempotency key
- **Usage counters drifting** out of sync with actual job activity
- **Inconsistent API responses** causing silent frontend breakage
- **Jobs appearing stuck** in intermediate states in the dashboard
- **Quota enforcement** behaving unexpectedly near plan limits
- **Performance degradation** under moderate load on the usage endpoint
- **Internal data leaking** in certain API responses

---

## Assessment Tasks

### Part 1 — Audit & Diagnose (25–35 min)

Read through the codebase. Identify and document bugs. For each bug, note:
- The file(s) involved
- The root cause (not just the symptom)
- Any cross-file interactions

Pay attention to the test suite — not all failing tests represent code bugs, and not all passing tests mean the code is correct.

### Part 2 — Fix (25–35 min)

Implement minimal, surgical fixes. Do not refactor unless the refactor is required to fix a bug.

### Part 3 — Verify (10–15 min)

Run `pnpm test`. Explain any tests that remain failing and why.

---

## Architecture

```
backend/src/
  server.ts          — Express app setup, worker bootstrap
  types.ts           — Shared type definitions
  store.ts           — In-memory data store (jobs, users, plans, usage)
  routes/
    jobs.ts          — POST /jobs/create, GET /jobs/:id, GET /jobs
    usage.ts         — GET /usage
    subscriptions.ts — POST /subscriptions/check
  services/
    jobService.ts    — Job creation and retrieval
    usageService.ts  — Usage metering and quota enforcement
    worker.ts        — Async background job processor
  middleware/
    auth.ts          — API key authentication

frontend/src/
  api.ts             — API client
  App.tsx            — Root component
  components/
    JobSubmitter.tsx  — Job creation form
    JobList.tsx       — Job list with live status polling
```

---

## Seeded Test Users

| User     | API Key        | Plan  | Monthly Limit |
|----------|---------------|-------|---------------|
| Alice    | key_alice_001 | Basic | 10 jobs       |
| Bob      | key_bob_001   | Pro   | 100 jobs      |

Pass the API key via the `Authorization` header.

---

## Notes

- All state is in-memory. The store resets on server restart.
- The background worker polls every 3 seconds for pending jobs.
- Jobs with `FAIL` anywhere in their input simulate a processing failure.
- Do not install additional dependencies.
