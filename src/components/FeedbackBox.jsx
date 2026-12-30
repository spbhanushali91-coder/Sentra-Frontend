import { useState } from 'react';
import { sendFeedback } from '../api';

// Shown inside a resolved report's popup (student and staff). onSent gets the updated report.
export default function FeedbackBox({ report, onSent }) {
  const [saved, setSaved] = useState(null);
  const [notOk, setNotOk] = useState(false);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (report.status !== 'Resolved') return null;

  const given = report.feedback || saved;
  if (given) {
    return (
      <p role="status">
        {given.satisfied
          ? 'Thank you. You marked this as resolved.'
          : `You told us this is not resolved: ${given.comment}`}
      </p>
    );
  }

  const send = async (satisfied) => {
    if (!satisfied && !comment.trim()) return setError('Tell us what is still not resolved.');
    setBusy(true);
    setError('');
    const r = await sendFeedback(report.id, satisfied, comment.trim());
    setBusy(false);
    if (r.error) return setError(r.error);
    setSaved(r.incident.feedback);
    if (onSent) onSent(r.incident);
  };

  return (
    <div>
      <p><strong>Are you satisfied with the outcome?</strong></p>

      {!notOk ? (
        <p>
          <button type="button" className="sd-btn sd-btn-accent" disabled={busy} onClick={() => send(true)}>
            Yes
          </button>{' '}
          <button type="button" className="sd-btn sd-btn-outline" disabled={busy} onClick={() => setNotOk(true)}>
            No
          </button>
        </p>
      ) : (
        <>
          <label>
            What is still not resolved?
            <textarea rows="3" maxLength="1000" value={comment} disabled={busy}
              onChange={(e) => setComment(e.target.value)} />
          </label>
          <p>
            <button type="button" className="sd-btn sd-btn-accent" disabled={busy} onClick={() => send(false)}>
              {busy ? 'Sending…' : 'Send'}
            </button>{' '}
            <button type="button" className="sd-btn sd-btn-outline" disabled={busy}
              onClick={() => { setNotOk(false); setError(''); }}>
              Back
            </button>
          </p>
        </>
      )}

      {error && <p className="sd-error" role="alert">{error}</p>}
    </div>
  );
}
