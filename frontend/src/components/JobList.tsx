import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getJob, Job } from '../api';

interface Props {
  jobs: Job[];
  onRefresh: () => void;
}

const POLL_INTERVAL_MS = 2500;

const STATUS_BADGE: Record<string, { bg: string; fg: string; label: string }> = {
  pending:    { bg: '#fef3c7', fg: '#92400e', label: 'Pending'    },
  processing: { bg: '#dbeafe', fg: '#1e40af', label: 'Processing' },
  completed:  { bg: '#d1fae5', fg: '#065f46', label: 'Completed'  },
  failed:     { bg: '#fee2e2', fg: '#991b1b', label: 'Failed'     },
};

export function JobList({ jobs, onRefresh }: Props) {
  // Track which job IDs currently have an active polling interval
  const [pollingIds, setPollingIds] = useState<Set<string>>(new Set());
  const timers = useRef<Map<string, ReturnType<typeof setInterval>>>(new Map());

  const stopPolling = useCallback((jobId: string) => {
    const t = timers.current.get(jobId);
    if (t) {
      clearInterval(t);
      timers.current.delete(jobId);
    }
    setPollingIds(prev => {
      const next = new Set(prev);
      next.delete(jobId);
      return next;
    });
  }, []);

  const startPolling = useCallback(
    (jobId: string) => {
      if (timers.current.has(jobId)) return; // already polling

      setPollingIds(prev => new Set([...prev, jobId]));

      const timer = setInterval(async () => {
        try {
          // BUG 5 interaction: getJob() returns undefined because api.ts reads
          // .job from the response body but the backend sends { data: Job }.
          // `updated` is always undefined here; the status check below is a no-op.
          const updated = await getJob(jobId);

          if (!updated) {
            // Silently skips — polling continues forever for this job
            return;
          }

          // BUG 8 — Stale state: polling stops as soon as status leaves 'pending',
          // even if the new status is 'processing' (i.e. the job is still in flight).
          // Jobs transition: pending → processing → completed | failed
          // This condition exits too early — the UI freezes on 'processing' and
          // never learns the job completed.
          //
          // Fix: stop only when status === 'completed' || status === 'failed'
          if (updated.status !== 'pending') {
            stopPolling(jobId);
            onRefresh();
          }
        } catch (err) {
          console.warn(`[poll] Error fetching job ${jobId}:`, err);
          stopPolling(jobId);
        }
      }, POLL_INTERVAL_MS);

      timers.current.set(jobId, timer);
    },
    [stopPolling, onRefresh],
  );

  useEffect(() => {
    jobs.forEach(job => {
      if (job.status === 'pending' || job.status === 'processing') {
        startPolling(job.id);
      } else {
        stopPolling(job.id);
      }
    });
  }, [jobs, startPolling, stopPolling]);

  // Cleanup all timers on unmount
  useEffect(() => {
    return () => {
      timers.current.forEach(t => clearInterval(t));
    };
  }, []);

  if (jobs.length === 0) {
    return (
      <p style={{ color: '#6b7280', fontSize: '14px', padding: '12px 0' }}>
        No jobs yet. Submit one above.
      </p>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {jobs.map(job => {
        const badge = STATUS_BADGE[job.status] ?? { bg: '#f3f4f6', fg: '#374151', label: job.status };
        const isActive = pollingIds.has(job.id);

        return (
          <div
            key={job.id}
            style={{
              background: '#fff',
              border: '1px solid #e5e7eb',
              borderRadius: '10px',
              padding: '14px 16px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontFamily: 'monospace', fontSize: '12px', color: '#6b7280' }}>
                {job.id.slice(0, 8)}…
              </span>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 600,
                  padding: '2px 10px',
                  borderRadius: '999px',
                  background: badge.bg,
                  color: badge.fg,
                }}
              >
                {badge.label}
                {isActive && ' ⟳'}
              </span>
            </div>

            <p style={{ fontSize: '13px', color: '#374151', margin: '0 0 6px', wordBreak: 'break-word' }}>
              {job.input.length > 140 ? `${job.input.slice(0, 140)}…` : job.input}
            </p>

            {job.result && (
              <div
                style={{
                  marginTop: '8px',
                  background: '#f9fafb',
                  border: '1px solid #e5e7eb',
                  borderRadius: '6px',
                  padding: '8px 10px',
                  fontSize: '12px',
                  color: '#374151',
                }}
              >
                <strong>Result:</strong> {job.result}
              </div>
            )}

            <p style={{ fontSize: '11px', color: '#9ca3af', marginTop: '8px' }}>
              Created {new Date(job.createdAt).toLocaleTimeString()}
              {' · '}Updated {new Date(job.updatedAt).toLocaleTimeString()}
            </p>
          </div>
        );
      })}
    </div>
  );
}
