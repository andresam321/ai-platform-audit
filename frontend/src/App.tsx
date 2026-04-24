import React, { useCallback, useEffect, useState } from 'react';
import { getJobs, getUsage, Job, UsageInfo } from './api';
import { JobSubmitter } from './components/JobSubmitter';
import { JobList } from './components/JobList';

export default function App() {
  const [jobs, setJobs]         = useState<Job[]>([]);
  const [usage, setUsage]       = useState<UsageInfo | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchUsage = useCallback(async () => {
    try {
      const data = await getUsage();
      setUsage(data);
    } catch (e) {
      console.error('Failed to fetch usage:', e);
    }
  }, []);

  // BUG 5 downstream: getJobs() returns [] because api.ts reads .jobs while
  // the backend sends { tasks: [...] }. The job list always appears empty on
  // page load / refresh, even though jobs exist on the server.
  const fetchJobs = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await getJobs();
      setJobs(data); // will always be [] due to Bug 5
    } catch (e) {
      console.error('Failed to fetch jobs:', e);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchJobs();
    fetchUsage();
  }, [fetchJobs, fetchUsage]);

  const handleJobCreated = (job: Job) => {
    // Optimistic prepend — doesn't require a round-trip
    setJobs(prev => [job, ...prev]);
    fetchUsage();
  };

  const usagePct = usage ? Math.min(100, (usage.jobsUsed / usage.limit) * 100) : 0;
  const barColor = usage && usage.remaining === 0 ? '#dc2626' : '#2563eb';

  return (
    <div style={{ maxWidth: 720, margin: '0 auto', padding: '32px 16px' }}>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 22, fontWeight: 800, color: '#111827', letterSpacing: '-0.5px' }}>
          AI Processing Platform
        </h1>
        <p style={{ fontSize: 13, color: '#6b7280', marginTop: 4 }}>
          Submit documents for async AI processing. Jobs are queued and processed in the background.
        </p>
      </div>

      {/* Usage bar */}
      {usage && (
        <div
          style={{
            background: '#fff',
            border: '1px solid #e5e7eb',
            borderRadius: 10,
            padding: '14px 18px',
            marginBottom: 20,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: 13, color: '#374151' }}>
              Plan: <strong>{usage.plan}</strong>
            </span>
            <span style={{ fontSize: 13, color: '#374151' }}>
              <strong>{usage.jobsUsed}</strong> / {usage.limit} jobs used this month
            </span>
          </div>
          <div
            style={{
              height: 6,
              background: '#f3f4f6',
              borderRadius: 3,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${usagePct}%`,
                height: '100%',
                background: barColor,
                borderRadius: 3,
                transition: 'width 0.3s ease',
              }}
            />
          </div>
          {usage.remaining === 0 && (
            <p style={{ fontSize: 12, color: '#dc2626', marginTop: 6 }}>
              Monthly limit reached. Upgrade your plan to create more jobs.
            </p>
          )}
        </div>
      )}

      {/* Job submission */}
      <JobSubmitter onJobCreated={handleJobCreated} />

      {/* Job list */}
      <div style={{ marginTop: 4 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <h2 style={{ fontSize: 15, fontWeight: 700, color: '#111827' }}>
            Your Jobs
          </h2>
          <button
            onClick={fetchJobs}
            disabled={refreshing}
            style={{
              padding: '5px 12px',
              fontSize: 13,
              background: '#f9fafb',
              border: '1px solid #d1d5db',
              borderRadius: 6,
              cursor: refreshing ? 'not-allowed' : 'pointer',
              color: '#374151',
            }}
          >
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>

        <JobList jobs={jobs} onRefresh={fetchJobs} />
      </div>
    </div>
  );
}
