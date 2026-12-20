import { useEffect, useRef, useState } from 'react';
import { trackIncident } from '../api';
import './track.css';

const STEPS = [
  ['Pending', 'Pending', 'Received and waiting for review.', ''],
  ['In Review', 'In review', 'Someone is looking into it.', ' is-review'],
  ['Resolved', 'Resolved', 'Closed. Read the outcome.', ' is-resolved'],
];

// mine: this student's reports, newest first (for the "recent" list). The search itself asks the server,
// which only ever returns the signed-in student's OWN report.
export default function TrackReport({ mine, jump, onJumpDone   }) {
  const [query, setQuery] = useState('');
  const [searched, setSearched] = useState('');
  const [error, setError] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const latest = useRef(0); // only the newest search may update the screen

  const at = report ? STEPS.findIndex(([s]) => s === report.status) : -1;

  const track = async (value) => {
    const id = value.trim().toUpperCase();
    const mineSearch = ++latest.current;
    setQuery(id);
    setSearched(id);
    setReport(null);
    if (!id) {
      setLoading(false);
      return setError('Enter a reference ID.');
    }
    setError('');
    setLoading(true);
    const r = await trackIncident(id);
    if (mineSearch !== latest.current) return;
    setLoading(false);
    if (r.incident) setReport(r.incident);
    else setError(r.notFound ? '' : r.error); // not found -> the usual "No report found" text below
  };
  useEffect(() => {
    if (!jump) return;
    track(jump);
    if (onJumpDone) onJumpDone();
  }, [jump]);
  return (
    <>
      <section className="sd-t-hero">
        <span className="sd-t-sun" />
        <svg className="sd-t-wave" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
          <path fill="#1d4474" d="M0 90C180 65 330 100 520 78S800 25 1000 40V100H0Z" />
          <path fill="#12274a" d="M0 100C220 82 400 105 600 90S850 55 1000 70V100Z" />
        </svg>
        <div className="sd-t-content">
          <h1>Track a report</h1>
          <p>Enter your reference ID to see where your report stands.</p>
          <form onSubmit={(e) => { e.preventDefault(); track(query); }}>
            <label htmlFor="ref">Reference ID</label>
            <div className="sd-t-find">
              <input id="ref" placeholder="SEN-2026-000001" value={query} onChange={(e) => setQuery(e.target.value)} />
              <button type="submit" className="sd-btn sd-btn-accent">Check status</button>
            </div>
          </form>
        </div>
      </section>

      <div className="sd-t-grid">
        <div aria-live="polite">
          {report ? (
            <section className={'sd-box sd-t-result' + (STEPS[at]?.[3] || '')}>
              <p className="sd-muted">{report.id}</p>
              <h2>{report.title}</h2>
              <div className="sd-steps" aria-label={'Status: ' + report.status}>
                {STEPS.map(([s, label], i) => <span key={s} className={'sd-step' + (i <= at ? ' is-on' : '')}>{label}</span>)}
              </div>
              <div className="sd-t-info">
                <div><p className="sd-muted">Category</p><p>{report.category}</p></div>
                <div><p className="sd-muted">Date of incident</p><p>{report.createdAt}</p></div>
                <div><p className="sd-muted">Report type</p><p>{report.anon ? 'Anonymous' : 'Named'}</p></div>
              </div>
              <div className="sd-t-outcome">
                <p className="sd-muted">Outcome</p>
                <p>{report.outcome || 'No update yet.'}</p>
              </div>
            </section>
          ) : (
            <section className="sd-box sd-t-empty">
              {loading ? (
                <p className="sd-muted" role="status">Checking…</p>
              ) : error || searched ? (
                <p className="sd-error" role="alert">{error || 'No report found with that reference ID.'}</p>
              ) : (
                <>
                  <h3>Your result will appear here</h3>
                  <p className="sd-muted">Type a reference ID above or pick one of your recent reports.</p>
                </>
              )}
            </section>
          )}
        </div>

        <div className="sd-t-side">
          <section className="sd-box">
            <h3 style={{ marginBottom: 10 }}>Your recent reports</h3>
            {mine.slice(0, 3).map((r) => (
              <button key={r.id} className="sd-t-recent" onClick={() => track(r.id)}>
                <strong>{r.title}</strong>
                <span className="sd-muted">{r.id}</span>
              </button>
            ))}
            {!mine.length && <p className="sd-muted">No reports yet.</p>}
          </section>
          <section className="sd-box">
            <h3>What each status means</h3>
            {STEPS.map(([s, label, meaning, cls]) => (
              <div key={s} className={'sd-t-key' + cls}>
                <strong>{label}</strong>
                <p className="sd-muted">{meaning}</p>
              </div>
            ))}
          </section>
        </div>
      </div>
    </>
  );
}