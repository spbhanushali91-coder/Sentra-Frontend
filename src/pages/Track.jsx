import { useState } from 'react';
import Badge from '../components/Badge';

export default function Track({ items }) {
  const [q, setQ] = useState('');
  const [r, setR] = useState(undefined);
  const find = (e) => { e.preventDefault(); setR(items.find((i) => i.id === q.trim().toUpperCase()) || null); };
  return (
    <div className="card">
      <h1>Track a report</h1>
      <form onSubmit={find}>
        <label htmlFor="q">Reference ID</label>
        <div className="row">
          <input id="q" placeholder="SEN-2026-000001" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn" type="submit" style={{ flex: '0 0 auto' }}>Check status</button>
        </div>
      </form>
      {r === null && <p className="err" role="alert">No report found with that reference ID.</p>}
      {r && (
        <div style={{ marginTop: '1rem' }} aria-live="polite">
          <h3>{r.title}</h3>
          <p><Badge s={r.status} /> <span className="mu">{r.category}, filed {r.createdAt}</span></p>
          {r.outcome && <p><strong>Outcome:</strong> {r.outcome}</p>}
        </div>
      )}
    </div>
  );
}
