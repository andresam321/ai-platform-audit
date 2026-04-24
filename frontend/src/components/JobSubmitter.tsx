import React, { useState } from 'react';
import { createJob, Job } from '../api';

interface Props {
  onJobCreated: (job: Job) => void;
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 10px',
  border: '1px solid #d1d5db',
  borderRadius: '6px',
  fontSize: '14px',
  fontFamily: 'inherit',
};

const btnStyle = (disabled: boolean): React.CSSProperties => ({
  padding: '9px 18px',
  background: disabled ? '#9ca3af' : '#2563eb',
  color: '#fff',
  border: 'none',
  borderRadius: '6px',
  fontSize: '14px',
  fontWeight: 600,
  cursor: disabled ? 'not-allowed' : 'pointer',
  alignSelf: 'flex-start',
});

export function JobSubmitter({ onJobCreated }: Props) {
  const [input, setInput] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // BUG 7 — Duplicate submission on rapid clicks:
  // `isSubmitting` is set to true AFTER `createJob()` is awaited, not before it.
  // A user who clicks Submit twice quickly dispatches two POST /jobs/create requests
  // before the first response comes back and flips the flag.
  //
  // The button's `disabled={isSubmitting}` guard is correct in principle,
  // but is useless here because the flag is never true during the network call.
  //
  // Fix: move `setIsSubmitting(true)` to BEFORE the await.
  const handleSubmit = async () => {
    if (!input.trim()) {
      setError('Input is required');
      return;
    }

    setError(null);

    try {
      // BUG 7: isSubmitting should be set here, before the await
      const job = await createJob(input.trim(), idempotencyKey.trim() || undefined);

      // By the time we reach this line, a second click has already fired
      // another createJob() request — the flag change below comes too late.
      setIsSubmitting(true);

      onJobCreated(job);
      setInput('');
      setIdempotencyKey('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit job');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      style={{
        background: '#fff',
        border: '1px solid #e5e7eb',
        borderRadius: '10px',
        padding: '20px',
        marginBottom: '20px',
      }}
    >
      <h2 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '14px', color: '#111827' }}>
        Submit New Job
      </h2>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <textarea
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="Enter text or document content to process…"
          rows={4}
          style={{ ...inputStyle, resize: 'vertical' }}
        />

        <input
          type="text"
          value={idempotencyKey}
          onChange={e => setIdempotencyKey(e.target.value)}
          placeholder="Idempotency key (optional — prevents duplicate jobs)"
          style={inputStyle}
        />

        {error && (
          <p style={{ fontSize: '13px', color: '#dc2626', margin: 0 }}>{error}</p>
        )}

        <button onClick={handleSubmit} disabled={isSubmitting} style={btnStyle(isSubmitting)}>
          {isSubmitting ? 'Submitting…' : 'Submit Job'}
        </button>
      </div>
    </div>
  );
}
