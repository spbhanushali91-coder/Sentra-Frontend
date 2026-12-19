import { useEffect, useRef, useState } from 'react';
import { trackIncident } from '../api';
import Icon from './StaffIcons';
import './staffTrack.css';

const STEPS = [
  ['Pending', 'Pending', 'Received and waiting for review.', 'is-pending'],
  ['In Review', 'In review', 'Someone is looking into it.', 'is-review'],
  ['Resolved', 'Resolved', 'Closed. Read the outcome.', 'is-resolved'],
];
const REF_RE = /^SEN-\d{4}-\d{6}$/; // same shape the server accepts
const fmtDay = (d) =>
  d ? new Date(d.length === 10 ? d + 'T00:00:00' : d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

// initialRef: set when the staff member arrives from "Track this report" after submitting.
// The search always asks the server, which only returns the signed-in person's OWN report.
export default function StaffTrack({ user, items, initialRef }) {
  const [query, setQuery] = useState(initialRef || '');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [checkedAt, setCheckedAt] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshErr, setRefreshErr] = useState('');
  const [copied, setCopied] = useState('');
  const latest = useRef(0); // only the newest request may update the screen

  const mine = items.filter((r) => r.reporter === user.id).slice().reverse().slice(0, 5);
  const at = report ? STEPS.findIndex(([s]) => s === report.status) : -1;

  const lookup = async (value) => {
    const id = value.trim().toUpperCase();
    const mineSearch = ++latest.current;
    setQuery(id);
    setReport(null);
    setNotFound(false);
    setRefreshing(false);
    setRefreshErr('');
    setCopied('');
    if (!id) {
      setLoading(false);
      return setError('Enter a reference ID.');
    }
    if (!REF_RE.test(id)) {
      setLoading(false);
      return setError('Reference IDs look like SEN-2026-000001.');
    }
    setError('');
    setLoading(true);
    const r = await trackIncident(id);
    if (mineSearch !== latest.current) return;
    setLoading(false);
    if (r.incident) {
      setReport(r.incident);
      setCheckedAt(new Date());
    } else if (r.notFound) {
      setNotFound(true); // same answer for "does not exist" and "belongs to someone else"
    } else {
      setError(r.error);
    }
  };

  // Re-check the shown report without clearing the screen (so a new status appears in place).
  const refresh = async () => {
    if (!report || refreshing) return;
    const mineSearch = ++latest.current;
    setRefreshing(true);
    setRefreshErr('');
    const r = await trackIncident(report.id);
    if (mineSearch !== latest.current) return;
    setRefreshing(false);
    if (r.incident) {
      setReport(r.incident);
      setCheckedAt(new Date());
    } else {
      setRefreshErr(r.error || 'Could not refresh. Showing the last known status.');
    }
  };

  // Arrived from the success sheet: look the report up straight away.
  useEffect(() => {
    if (initialRef) lookup(initialRef);
  }, [initialRef]);

  // Coming back to this tab: pick up a status the admin changed meanwhile.
  useEffect(() => {
    if (!report) return undefined;
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [report?.id]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(report.id); setCopied('Copied'); }
    catch { setCopied('Could not copy'); }
  };

  const stepNote = (i) => {
    if (i === 0) return report.submittedAt ? 'Submitted ' + fmtDay(report.submittedAt) : 'Submitted';
    if (i === at) return 'Current status';
    if (i < at) return 'Completed';
    return i === 2 ? 'Outcome pending' : 'Not yet';
  };

  return (
    <>
      <form className="tk-find" onSubmit={(e) => { e.preventDefault(); lookup(query); }}>
        <Icon name="search" size={22} />
        <label className="tk-sr" htmlFor="tk-ref">Reference ID</label>
        <input
          id="tk-ref"
          className="tk-input"
          placeholder="SEN-2026-000001"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          aria-describedby={error ? 'tk-err' : undefined}
        />
        <button type="submit" className="st-btn" disabled={loading}>{loading ? 'Checking…' : 'Track'}</button>
      </form>
      {error ? (
        <p className="st-error tk-hint" id="tk-err" role="alert">{error}</p>
      ) : (
        <p className="tk-hint">Enter the reference ID you received when you submitted. You can only track your own reports.</p>
      )}

      <div className="tk-grid">
        <div aria-live="polite">
          {report ? (
            <section className={'st-card tk-result ' + (STEPS[at]?.[3] || '')}>
              <div className="tk-hero">
                <div>
                  <span className="tk-badge">{report.status}</span>
                  <p className="tk-mean">{STEPS[at]?.[2]}</p>
                </div>
                <button type="button" className="st-btn st-btn-ghost tk-small" onClick={refresh} disabled={refreshing}>
                  {refreshing ? 'Checking…' : 'Refresh'}
                </button>
              </div>
              {refreshErr && <p className="st-error" role="alert" style={{ marginTop: 10 }}>{refreshErr}</p>}

              <div className="tk-ref">
                <b>{report.id}</b>
                <button type="button" className="st-btn st-btn-ghost tk-small" onClick={copy}>Copy</button>
                {copied && <span className="tk-ok" role="status">{copied}</span>}
              </div>
              <h2 className="tk-title">{report.title}</h2>

              <div className="tk-tl" role="img" aria-label={'Status: ' + report.status}>
                {STEPS.map(([s, label], i) => (
                  <div key={s} className={'tk-st' + (i <= at ? ' is-on' : '') + (i === at ? ' is-cur' : '')}>
                    {label}
                    <small>{stepNote(i)}</small>
                  </div>
                ))}
              </div>

              <dl className="tk-facts">
                <div><dt>Category</dt><dd>{report.category}</dd></div>
                <div><dt>Date of incident</dt><dd>{fmtDay(report.createdAt)}{report.time ? ', ' + report.time : ''}</dd></div>
                <div><dt>Location</dt><dd>{report.location || 'Not given'}</dd></div>
                <div><dt>Report type</dt><dd>{report.anon ? 'Anonymous' : 'Named'}</dd></div>
              </dl>

              <dl className="tk-handled">
                <h3>Handling</h3>
                <div><dt>Handled by</dt><dd>{report.assignee || 'Not assigned yet'}</dd></div>
                <div><dt>Outcome</dt><dd>{report.outcome || 'No update yet.'}</dd></div>
              </dl>

              <div className="tk-foot">
                <span>{checkedAt ? 'Last checked ' + checkedAt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : ''}</span>
                <span>Checked again automatically when you return to this tab</span>
              </div>
            </section>
          ) : (
            <section className="st-card tk-empty">
              {loading ? (
                <div role="status" style={{ display: 'grid', justifyItems: 'center', gap: 12, width: '100%' }}>
                  <span className="tk-skel" />
                  <span className="tk-skel" />
                  <span>Checking…</span>
                </div>
              ) : notFound ? (
                <>
                  <Icon name="search" size={40} />
                  <strong>No report found</strong>
                  <span>No report found with that reference ID. Check the ID, or pick one of your recent reports.</span>
                </>
              ) : (
                <>
                  <Icon name="track" size={40} />
                  <strong>Your result will appear here</strong>
                  <span>Type a reference ID above, or pick one of your recent reports.</span>
                </>
              )}
            </section>
          )}
        </div>

        <aside className="tk-side">
          <section className="st-card">
            <h3>Your recent reports</h3>
            {mine.length ? (
              <div className="tk-list">
                {mine.map((r) => (
                  <button key={r.id} type="button" className={'tk-rc' + (report?.id === r.id ? ' is-sel' : '')} onClick={() => lookup(r.id)}>
                    <span>
                      <strong>{r.title}</strong>
                      <span className="tk-id">{r.id}</span>
                    </span>
                    <span className={'sl-badge ' + (STEPS.find(([s]) => s === r.status)?.[3] || '')}>{r.status}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="st-muted">No reports yet.</p>
            )}
          </section>

          <section className="st-card">
            <h3>What each status means</h3>
            {STEPS.map(([s, label, meaning, cls]) => (
              <div key={s} className={'tk-key ' + cls}>
                <i />
                <div>
                  <strong>{label}</strong>
                  <p>{meaning}</p>
                </div>
              </div>
            ))}
          </section>
        </aside>
      </div>
    </>
  );
}