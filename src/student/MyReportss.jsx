
import { useState } from 'react';
import './myreport.css';

const FILTERS = [['', 'All'], ['Pending', 'Pending'], ['In Review', 'In review'], ['Resolved', 'Resolved']];
const BADGE = { Pending: 'is-pending', 'In Review': 'is-review', Resolved: 'is-resolved' };
const niceDate = (d) => {
  const x = new Date(d + 'T00:00:00');
  return Number.isNaN(x.getTime()) ? d : x.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

// mine: this student's reports, newest first. onView opens the popup in the dashboard.
export default function MyReports({ mine, onView, onReport }) {
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();
  const shown = mine.filter((r) => (!status || r.status === status)
    && (!q || r.title.toLowerCase().includes(q) || r.id.toLowerCase().includes(q)));

  return (
    <>
      <div className="sd-top">
        <div>
          <h1>My reports</h1>
          <p className="sd-muted">View and track the incident reports you have submitted.</p>
        </div>
        <button className="sd-btn sd-btn-accent" onClick={onReport}>Report an incident</button>
      </div>

      {!mine.length ? (
        <section className="sd-box sd-m-empty">
          <h3>You haven’t submitted any reports yet</h3>
          <p className="sd-muted">If you experience or witness an incident, please report it.</p>
          <button className="sd-btn" onClick={onReport}>Report an incident</button>
        </section>
      ) : (
        <>
          <section className="sd-box sd-m-bar">
            <div className="sd-m-tabs" role="group" aria-label="Filter by status">
              {FILTERS.map(([value, label]) => (
                <button key={label} aria-pressed={status === value} onClick={() => setStatus(value)}>
                  {label} ({value ? mine.filter((r) => r.status === value).length : mine.length})
                </button>
              ))}
            </div>
            <input type="search" aria-label="Search by title or reference ID" placeholder="Search by title or reference ID" value={query} onChange={(e) => setQuery(e.target.value)} />
          </section>

          <section className="sd-box">
            {shown.length ? (
              <table className="sd-m-table">
                <thead>
                  <tr><th>Title</th><th>Reference ID</th><th>Category</th><th>Date</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.id}>
                      <td className="sd-m-main">
                        <strong>{r.title}</strong>
                        <p className="sd-muted">{r.anon ? 'Anonymous · ' : ''}{r.description}</p>
                      </td>
                      <td data-label="Reference ID">{r.id}</td>
                      <td data-label="Category">{r.category}</td>
                      <td data-label="Date">{niceDate(r.createdAt)}</td>
                      <td data-label="Status"><span className={'sd-m-badge ' + BADGE[r.status]}>{r.status === 'In Review' ? 'In review' : r.status}</span></td>
                      <td data-label="Action"><button className="sd-btn sd-btn-outline" onClick={() => onView(r)} aria-label={'View ' + r.id}>View</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="sd-muted" role="status">No reports match.</p>}
          </section>
        </>
      )}
    </>
  );
}