import { useEffect, useState } from 'react';
import { CONTACTS, telLink } from '../student/emergencyContacts';

// SOS ACTION PANEL. Opens on the right after "Mark as seen". The admin keeps working on the page behind it.
// Minimised, it becomes a small strip at the bottom right that stays until the case is closed.
//
//   <SosActionPanel sosList sosById openId onOpen={(id) => ...} logCall resolve closeUnconfirmed />
//   openId = the case shown in the panel; '' = minimised.
//
// "Resolve" stays locked until the student has said "I am okay". Without that, the admin can only use
// "Close without confirmation", which needs a note and is saved as a different status.

const SECURITY = CONTACTS.find((c) => c.id === 'security');

const EVENT_TEXT = {
  received: 'SOS received',
  repeat_press: 'Student pressed SOS again',
  seen: 'Marked as seen',
  call_student: 'Called the student',
  call_security: 'Called campus security',
  student_safe: 'Student said "I am okay"',
  student_cancelled: 'Student cancelled the alert',
  reminder: 'Reminder sent',
  resolved: 'Resolved',
  closed_unconfirmed: 'Closed without confirmation',
};

const clock = (v) => new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function statusText(s) {
  if (s.status === 'resolved') return 'Resolved';
  if (s.status === 'closed_unconfirmed') return 'Closed without confirmation';
  if (s.status === 'cancelled') return 'Cancelled by the student';
  if (s.status === 'sent') return 'Not seen yet';
  return s.studentSafeAt ? 'Student is okay, ready to resolve' : 'Waiting for the student to confirm';
}

export default function SosActionPanel({ sosList, sosById, openId, onOpen, logCall, resolve, closeUnconfirmed }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => Date.now());

  const sos = openId ? sosById[openId] : null;
  const seenCases = sosList.filter((s) => s.status === 'acknowledged');

  useEffect(() => { setNote(''); setError(''); }, [openId]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  const minutes = (s) => Math.max(0, Math.floor((now - new Date(s.createdAt).getTime()) / 60000));

  if (!sos) {
    if (!seenCases.length) return null;
    return (
      <div className="sos-strips">
        {seenCases.map((s) => (
          <div key={s.id} className={'sos-strip' + (s.studentSafeAt ? ' is-safe' : '')}>
            <span>
              <strong>SOS open · {minutes(s)} min</strong>
              <br />
              {s.student?.name || s.ref}: {statusText(s)}
            </span>
            <button type="button" className="sd-btn sd-small" onClick={() => onOpen(s.id)}>Open</button>
          </div>
        ))}
      </div>
    );
  }

  const student = sos.student || {};
  const open = sos.status === 'sent' || sos.status === 'acknowledged';
  const safe = !!sos.studentSafeAt;
  const loc = sos.location;

  const run = async (action, after) => {
    if (busy) return;
    setBusy(true);
    setError('');
    const r = await action();
    setBusy(false);
    if (r.error) setError(r.error);
    else if (after) after();
  };

  // The call link dials on a phone; the app also records that the call was made (with the note, if typed).
  const record = (target) => run(() => logCall(sos.id, target, note), () => setNote(''));

  return (
    <aside className="sos-panel" aria-label="SOS case">
      <div className="sos-panel-head">
        <div>
          <h2>{student.name || 'Student'}</h2>
          <p>{sos.ref} · {minutes(sos)} min ago</p>
        </div>
        <button type="button" className="sd-btn sd-small" onClick={() => onOpen('')}>
          {open ? 'Minimise' : 'Close panel'}
        </button>
      </div>

      <div className="sos-panel-body">
        <p className="sos-status" role="status">
          {statusText(sos)}
          {sos.handledBy?.name && ` · Handling by ${sos.handledBy.name}`}
        </p>

        <section>
          <h3>Contact</h3>
          {sos.place && <p>Place: {sos.place}</p>}
          {!loc && <p className="sd-muted">Location not shared.</p>}
          <div className="sos-actions">
            {student.phone && open && (
              <a className="sd-btn sos-call" href={telLink(student.phone)} onClick={() => record('student')}>Call student</a>
            )}
            {SECURITY?.phone && open && (
              <a className="sd-btn sos-call" href={telLink(SECURITY.phone)} onClick={() => record('security')}>Call security</a>
            )}
            {loc && (
              <a className="sd-btn sd-btn-outline" href={`https://www.google.com/maps?q=${loc.lat},${loc.lng}`} target="_blank" rel="noreferrer">
                Open map
              </a>
            )}
          </div>
        </section>

        <section>
          <h3>Timeline</h3>
          <ol className="sos-timeline">
            {(sos.events || []).map((e, i) => (
              <li key={i}>
                <time dateTime={e.at}>{clock(e.at)}</time>
                <span>
                  {EVENT_TEXT[e.type] || e.type}
                  {e.by && ` · ${e.by}`}
                  {e.note && <em>{e.note}</em>}
                </span>
              </li>
            ))}
          </ol>
        </section>

        {open && (
          <section>
            <p className={'sos-confirm' + (safe ? ' is-safe' : '')}>
              {safe ? 'Student confirmed they are okay.' : 'Waiting for the student to confirm "I am okay".'}
            </p>
            <label htmlFor="sos-note">Note</label>
            <textarea id="sos-note" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What happened and what was done" />
            {error && <p className="sd-error" role="alert">{error}</p>}
            <div className="sos-actions">
              <button type="button" className="sd-btn" disabled={!safe || busy} onClick={() => run(() => resolve(sos.id, note))}>
                Resolve
              </button>
              {!safe && (
                <button type="button" className="sd-btn sd-btn-outline" disabled={!note.trim() || busy} onClick={() => run(() => closeUnconfirmed(sos.id, note))}>
                  Close without confirmation
                </button>
              )}
            </div>
            {!safe && <p className="sd-muted">Closing without confirmation needs a note.</p>}
          </section>
        )}
      </div>
    </aside>
  );
}
