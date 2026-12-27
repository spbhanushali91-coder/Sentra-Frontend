import { useEffect, useRef, useState } from 'react';
import { armOnNextGesture, audioState, enableAudio, startBuzzer, stopBuzzer } from '../buzzer';

// SOS POPUP. Shown on every admin page while any SOS has not been seen (status 'sent').
// Rendered by AdminDashboard. It has no close button on purpose: it goes away only when the case is seen
// (by this or another admin) or the student cancels.
//
//   <SosPopup sosList={sosList} markSeen={markSeen} logCall={logCall} onSeen={(id) => ...} />

function timeAgo(value, now) {
  const min = Math.floor((now - new Date(value).getTime()) / 60000);
  if (!(min >= 1)) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  return `${h} h ${min % 60} min ago`;
}

export default function SosPopup({ sosList, markSeen, logCall, onSeen }) {
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sound, setSound] = useState(() => audioState());
  const [now, setNow] = useState(() => Date.now());
  const seenButton = useRef(null);

  // Oldest first: the student who has waited longest is shown first, and a new SOS never covers an older one.
  const waiting = sosList.filter((s) => s.status === 'sent').reverse();
  const at = Math.min(index, Math.max(0, waiting.length - 1));
  const sos = waiting[at];
  // Changes when a new SOS arrives or the server sends a reminder, so the buzzer rings again.
  const ringKey = waiting.map((s) => `${s.id}:${s.reminderCount || 0}`).join(',');

  useEffect(() => armOnNextGesture(() => setSound('ready')), []);

  useEffect(() => {
    if (!ringKey) return undefined;
    startBuzzer();
    return stopBuzzer;
  }, [ringKey, sound]);

  // "2 min ago" stays correct while the card is open.
  useEffect(() => {
    if (!ringKey) return undefined;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, [ringKey]);

  const id = sos ? sos.id : '';
  useEffect(() => {
    setError('');
    if (id) seenButton.current?.focus();
  }, [id]);

  if (!sos) return null;

  const student = sos.student || {};
  const details = [student.department, student.year, student.rollNo].filter(Boolean).join(' · ');
  const loc = sos.location;

  const onMarkSeen = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    const r = await markSeen(sos.id);
    setBusy(false);
    if (r.error) setError(r.error);
    else if (onSeen) onSeen(sos.id);
  };

  const turnSoundOn = async () => {
    const r = await enableAudio();
    if (r.ok) setSound('ready');
    else setError(r.message);
  };

  return (
    <div className="sos-overlay">
      <div className="sos-card" role="alertdialog" aria-modal="true" aria-labelledby="sos-title">
        <div className="sos-head">
          <span className="sos-badge">SOS</span>
          <h2 id="sos-title">Student needs help</h2>
        </div>

        <div className="sos-body">
          <p className="sos-name">{student.name || 'Name not available'}</p>
          {details && <p className="sd-muted">{details}</p>}
          <p className="sd-muted">
            {sos.ref} · {timeAgo(sos.createdAt, now)}
            {sos.repeatCount > 0 && ` · pressed ${sos.repeatCount + 1} times`}
          </p>

          <div className="sos-row">
            <span>{sos.place || (loc ? 'Location shared' : 'Location not shared')}</span>
            {loc && (
              <a href={`https://www.google.com/maps?q=${loc.lat},${loc.lng}`} target="_blank" rel="noreferrer">
                Open map
              </a>
            )}
          </div>

          {!student.phone && (
            <p className="sd-muted">No phone number saved for this student. Call campus security if needed.</p>
          )}
          {error && <p className="sd-error" role="alert">{error}</p>}

          <div className="sos-actions">
            {student.phone && (
              <a className="sd-btn sos-call" href={`tel:${student.phone}`} onClick={() => logCall(sos.id, 'student')}>
                Call student
              </a>
            )}
            <button ref={seenButton} type="button" className="sd-btn sd-btn-outline" onClick={onMarkSeen} disabled={busy}>
              {busy ? 'Saving…' : 'Mark as seen'}
            </button>
          </div>

          {sound !== 'ready' && (
            <button type="button" className="sos-link" onClick={turnSoundOn}>Turn alert sound on</button>
          )}

          {waiting.length > 1 && (
            <div className="sos-row">
              <span>{at + 1} of {waiting.length} waiting</span>
              <button type="button" className="sos-link" onClick={() => setIndex((at + 1) % waiting.length)}>
                Show next
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
