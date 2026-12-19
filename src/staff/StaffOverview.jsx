import { useEffect, useRef, useState } from 'react';
import Icon from './StaffIcons';
import { POLICE, CONTACTS, telLink } from '../student/emergencyContacts';
import { SAFETY_TIPS } from '../student/awarenessData';
import './staffOverview.css';

const TILES = [
  { key: '', label: 'Total reports', hint: 'All reports you submitted', color: 'var(--st-text)' },
  { key: 'Pending', label: 'Pending', hint: 'Waiting for review', color: 'var(--tangerine)' },
  { key: 'In Review', label: 'In review', hint: 'Being looked into', color: 'var(--blue)' },
  { key: 'Resolved', label: 'Resolved', hint: 'Outcome available', color: 'var(--green)' },
];
const SEG = { Pending: 'is-pending', 'In Review': 'is-review', Resolved: 'is-resolved' };
const ALL_TIPS = SAFETY_TIPS.flatMap((g) => g.tips);

// Counts up to the number (skipped when the person prefers reduced motion).
function useCountUp(target, ms = 600) {
  const [n, setN] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || target === from.current) {
      from.current = target;
      setN(target);
      return undefined;
    }
    const start = performance.now();
    const a = from.current;
    let raf;
    const tick = (t) => {
      const p = Math.min(1, (t - start) / ms);
      const v = Math.round(a + (target - a) * (1 - Math.pow(1 - p, 3)));
      from.current = v;
      setN(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return n;
}

function Tile({ t, n, i, onOpen }) {
  const shown = useCountUp(n);
  return (
    <button type="button" className="ov-tile" style={{ '--c': t.color, '--n': i }} onClick={onOpen} aria-label={`${t.label}: ${n}. View these reports`}>
      <span className="ov-lab">{t.label}</span>
      <span className="ov-go" aria-hidden="true">↗</span>
      <span className="ov-num">{shown}</span>
      <span className="ov-hint">{t.hint}</span>
    </button>
  );
}

const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's') + ' ago';
const ago = (iso) => {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return plural(m, 'minute');
  const h = Math.floor(m / 60);
  if (h < 24) return plural(h, 'hour');
  const d = Math.floor(h / 24);
  if (d === 1) return 'yesterday';
  if (d < 7) return plural(d, 'day');
  if (d < 30) return plural(Math.floor(d / 7), 'week');
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};
// Uses `updatedAt` as soon as the backend sends it; until then it shows the submit time.
const stamp = (r) =>
  r.updatedAt && r.submittedAt && new Date(r.updatedAt) - new Date(r.submittedAt) > 60000
    ? 'Updated ' + ago(r.updatedAt)
    : 'Submitted ' + ago(r.submittedAt);

export default function StaffOverview({ user, items, go }) {
  // Everything below is computed from the reports the server returned for this staff member.
  const mine = items.filter((r) => r.reporter === user.id).slice().reverse(); // newest first
  const total = mine.length;
  const by = { Pending: 0, 'In Review': 0, Resolved: 0 };
  mine.forEach((r) => { if (r.status in by) by[r.status] += 1; });
  const recent = mine.slice(0, 5);
  const pct = (n) => Math.round((n / total) * 100);

  const security = CONTACTS.find((c) => c.id === 'security');
  const tip = ALL_TIPS[Math.floor(Date.now() / 86400000) % ALL_TIPS.length]; // changes daily

  return (
    <>
      <section className="ov-tiles" aria-label="Your report counts">
        {TILES.map((t, i) => (
          <Tile key={t.label} t={t} i={i} n={t.key ? by[t.key] : total} onOpen={() => go('reports', t.key)} />
        ))}
      </section>

      <div className="ov-cols">
        <div className="ov-stack">
          <section className="st-card">
            <div className="ov-row">
              <h3>Status overview</h3>
              <small>{total} {total === 1 ? 'report' : 'reports'}</small>
            </div>
            {total ? (
              <>
                <div className="ov-dist" role="img" aria-label={`${by.Pending} pending, ${by['In Review']} in review, ${by.Resolved} resolved`}>
                  {Object.keys(SEG).map((s) => by[s] > 0 && <i key={s} className={SEG[s]} style={{ width: (by[s] / total) * 100 + '%' }} />)}
                </div>
                <div className="ov-legend">
                  <span style={{ '--c': 'var(--tangerine)' }}><b>{by.Pending}</b> Pending · {pct(by.Pending)}%</span>
                  <span style={{ '--c': 'var(--blue)' }}><b>{by['In Review']}</b> In review · {pct(by['In Review'])}%</span>
                  <span style={{ '--c': 'var(--green)' }}><b>{by.Resolved}</b> Resolved · {pct(by.Resolved)}%</span>
                </div>
              </>
            ) : (
              <p className="st-muted">Your status breakdown appears here once you submit a report.</p>
            )}
          </section>

          <section className="st-card">
            <div className="ov-row">
              <h3>Recent activity</h3>
              {total > 0 && <small>Latest {recent.length} {recent.length === 1 ? 'report' : 'reports'}</small>}
            </div>
            {total ? (
              <>
                <div className="ov-list">
                  {recent.map((r) => (
                    <button key={r.id} type="button" className="ov-item" onClick={() => go('track', r.id)}>
                      <span>
                        <strong>{r.title}</strong>
                        <span className="ov-meta"><span className="ov-id">{r.id}</span> · {stamp(r)}</span>
                      </span>
                      <span className={'sl-badge ' + ({ Pending: 'is-pending', 'In Review': 'is-review', Resolved: 'is-resolved' }[r.status] || '')}>{r.status}</span>
                    </button>
                  ))}
                </div>
                <button type="button" className="ov-link" onClick={() => go('reports')}>View all my reports →</button>
              </>
            ) : (
              <div className="ov-welcome">
                <Icon name="inbox" size={40} />
                <strong>Welcome to SENTRA</strong>
                <span>You have not submitted any reports yet. Speak up when something is not right, anonymously if you prefer.</span>
                <button type="button" className="st-btn st-btn-accent" onClick={() => go('report')}>Submit your first report</button>
              </div>
            )}
          </section>
        </div>

        <aside className="ov-stack">
          <section className="st-card">
            <h3>Quick actions</h3>
            <div className="ov-qa">
              <button type="button" className="st-btn st-btn-accent" onClick={() => go('report')}>
                <Icon name="plus" size={18} /> Report an incident
              </button>
              <button type="button" className="st-btn st-btn-ghost" onClick={() => go('track')}>Track a report</button>
              <button type="button" className="st-btn st-btn-ghost" onClick={() => go('reports')}>View my reports</button>
            </div>
          </section>

          <section className="st-card">
            <h3>Stay safe</h3>
            <div className="ov-emerg">
              <div>
                <strong>In an emergency, call {POLICE.phone}</strong>
                <p>{POLICE.label}</p>
              </div>
              <a className="ov-call" href={telLink(POLICE.phone)}>Call {POLICE.phone}</a>
            </div>
            {security?.phone && (
              <p className="st-muted" style={{ marginTop: 12 }}>
                Campus security:{' '}
                <a href={telLink(security.phone)} style={{ color: 'inherit', fontWeight: 700 }}>{security.phone}</a>
              </p>
            )}
            <div className="ov-tip">
              <small>Safety tip</small>
              {tip}
            </div>
            <button type="button" className="ov-link ov-link-gap" onClick={() => go('awareness')}>Open Awareness hub →</button>
          </section>
        </aside>
      </div>
    </>
  );
}