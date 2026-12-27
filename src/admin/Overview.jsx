import { useEffect, useState } from 'react';
import { loadAdminStats } from '../api';
import TrendChart from './TrendChart';

export default function Overview({ items, user, onGo, onOpen }) {
  const [stats, setStats] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    loadAdminStats().then((r) => { if (!alive) return; if (r.error) setErr(r.error); else { setErr(''); setStats(r.stats); } });
    return () => { alive = false; };
  }, [items]);

  const waiting = items.filter((i) => i.status === 'Pending')
    .sort((a, b) => new Date(a.submittedAt) - new Date(b.submittedAt)).slice(0, 5);
  const cards = stats && [
    ['Total reports', stats.total, '', {}],
    ['Pending', stats.Pending, '', { status: 'Pending' }],
    ['In review', stats['In Review'], ' is-review', { status: 'In Review' }],
    ['Resolved', stats.Resolved, ' is-resolved', { status: 'Resolved' }],
    [`Over ${stats.slaHours}h pending`, stats.slaBreached, ' is-alert', { sla: true }],
  ];
  const maxCat = stats ? Math.max(1, ...Object.values(stats.byCategory)) : 1;

  return (
    <>
      <div className="sd-top">
        <div>
          <h1>Administrator dashboard</h1>
          <p className="sd-muted">Welcome, {user.name}. Here is where the reports stand.</p>
        </div>
      </div>
      {err && <p className="sd-error" role="alert">{err}</p>}
      {!stats && !err && <p className="sd-muted">Loading statistics…</p>}
      {stats && (
        <>
          <section className="sd-stats sd-stats-5" aria-label="Report totals">
            {cards.map(([label, n, cls, preset]) => (
              <button key={label} className={'sd-box sd-stat' + cls} onClick={() => onGo(preset)}>
                <b>{n}</b><strong>{label}</strong>
                <span className="sd-muted">{preset.sla ? (n ? 'Needs attention now' : 'All on time') : 'Open the list'}</span>
              </button>
            ))}
          </section>

          <div className="sd-ad-grid">
            <section className="sd-box">
              <h3 className="sd-r-title">Reports per month</h3>
              <TrendChart data={stats.trend} />
              <p className="sd-muted">{stats.avgResolutionHours === null ? 'No resolved reports yet.' : `Average time to resolve: ${stats.avgResolutionHours < 48 ? stats.avgResolutionHours + ' hours' : Math.round(stats.avgResolutionHours / 24) + ' days'}.`}</p>
            </section>

            <section className="sd-box">
              <h3 className="sd-r-title">By category</h3>
              {Object.entries(stats.byCategory).map(([c, n]) => (
                <div className="sd-bar-row" key={c}>
                  <span>{c}</span>
                  <span className="sd-bar-track"><span className="sd-bar-fill" style={{ width: (n / maxCat) * 100 + '%' }} /></span>
                  <b>{n}</b>
                </div>
              ))}
            </section>
          </div>

          <section className="sd-box">
            <h3 className="sd-r-title">Waiting the longest</h3>
            {!waiting.length && <p className="sd-muted">No pending reports. Nice.</p>}
            {waiting.map((r) => (
              <div className="sd-row sd-row-2" key={r.id}>
                <div>
                  <strong>{r.title}</strong>
                  <p className="sd-muted">{r.id} · {r.category}</p>
                </div>
                <span className={'sd-sla' + (r.slaBreached ? ' is-late' : '')}>{r.pendingHours}h waiting{r.slaBreached ? ' · overdue' : ''}</span>
                <button className="sd-btn sd-btn-outline" onClick={() => onOpen(r.id)} aria-label={'Open ' + r.id}>Open</button>
              </div>
            ))}
          </section>
        </>
      )}
    </>
  );
}