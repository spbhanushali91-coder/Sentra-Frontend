import { useState } from 'react';
import { CATS, downloadAttachment } from '../api';
import Modal from '../student/Modal'; // the same detail popup the student portal uses
import Icon from './StaffIcons';
import '../student/student.css';
import './staffReports.css';
import FeedbackBox from '../components/FeedbackBox';

const FILTERS = [['', 'All'], ['Pending', 'Pending'], ['In Review', 'In review'], ['Resolved', 'Resolved']];
const STEPS = [['Pending', 'Pending'], ['In Review', 'In review'], ['Resolved', 'Resolved']];
const BADGE = { Pending: 'is-pending', 'In Review': 'is-review', Resolved: 'is-resolved' };

const Badge = ({ s }) => <span className={'sl-badge ' + (BADGE[s] || '')}>{s}</span>;
const fmtDate = (d) =>
  d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const fmtSize = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');

// Same status line as the student detail popup.
function Steps({ status }) {
  const at = STEPS.findIndex(([s]) => s === status);
  return (
    <div className="sd-steps" aria-label={'Status: ' + status}>
      {STEPS.map(([s, label], i) => <span key={s} className={'sd-step' + (i <= at ? ' is-on' : '')}>{label}</span>)}
    </div>
  );
}

export default function StaffReports({ user, items, go, initialStatus = '' ,  onRefresh}) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState(initialStatus);
  const [cat, setCat] = useState('');
  const [sort, setSort] = useState('new');
  const [openId, setOpenId] = useState(null);
  const [dl, setDl] = useState({ busy: false, err: '' });

  // App keeps the list oldest-first; show newest first.
  const mine = items.filter((r) => r.reporter === user.id).slice().reverse();
  const count = (s) => (s ? mine.filter((r) => r.status === s).length : mine.length);

  const needle = q.trim().toLowerCase();
  const filtered = mine.filter(
    (r) =>
      (!status || r.status === status) &&
      (!cat || r.category === cat) &&
      (!needle || [r.id, r.title, r.location, r.category].some((s) => (s || '').toLowerCase().includes(needle)))
  );
  const shown = sort === 'old' ? [...filtered].reverse() : filtered;
  const filtering = !!(needle || status || cat);
  const fi = FILTERS.findIndex(([v]) => v === status);

  const rep = openId ? mine.find((r) => r.id === openId) : null;

  const open = (id) => {
    setDl({ busy: false, err: '' });
    setOpenId(id);
  };
  const clearFilters = () => {
    setQ('');
    setStatus('');
    setCat('');
  };

  const download = async () => {
    setDl({ busy: true, err: '' });
    const r = await downloadAttachment(rep.id, rep.file);
    setDl({ busy: false, err: r.error || '' });
  };

  return (
    <>
      <div className="st-card sl-toolbar">
        <div className="sl-search">
          <Icon name="search" size={18} />
          <input
            type="search"
            placeholder="Search by ID, title or location"
            aria-label="Search reports"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        <div className="sl-seg" role="radiogroup" aria-label="Filter by status" style={{ '--i': Math.max(fi, 0) }}>
          <i className="sl-seg-thumb" aria-hidden="true" />
          {FILTERS.map(([v, label]) => (
            <label key={v || 'all'}>
              <input type="radio" name="status-filter" checked={status === v} onChange={() => setStatus(v)} />
              <span>{label} <span className="sl-n">{count(v)}</span></span>
            </label>
          ))}
        </div>

        <select aria-label="Filter by category" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">All categories</option>
          {CATS.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select aria-label="Sort reports" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="new">Newest first</option>
          <option value="old">Oldest first</option>
        </select>
      </div>

      {mine.length > 0 && <p className="sl-meta" role="status">Showing {shown.length} of {mine.length} reports</p>}

      <div className="st-card sl-table">
        {mine.length === 0 && (
          <div className="sl-empty">
            <Icon name="inbox" size={40} />
            <strong>No reports yet</strong>
            <span>Reports you submit will appear here, with their current status.</span>
            <button type="button" className="st-btn st-btn-accent" onClick={() => go('report')}>Report an incident</button>
          </div>
        )}

        {mine.length > 0 && shown.length === 0 && (
          <div className="sl-empty">
            <Icon name="search" size={40} />
            <strong>No matching reports</strong>
            <span>Try a different search, or clear the filters.</span>
            {filtering && <button type="button" className="st-btn st-btn-ghost" onClick={clearFilters}>Clear filters</button>}
          </div>
        )}

        {shown.length > 0 && (
          <table aria-label="My reports">
            <thead>
              <tr>
                <th scope="col">Reference</th>
                <th scope="col">Report</th>
                <th scope="col">Category</th>
                <th scope="col">Date</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} onClick={() => open(r.id)}>
                  <td className="c-id"><span className="sl-id">{r.id}</span></td>
                  <td className="c-title">
                    <button type="button" className="sl-link" onClick={(e) => { e.stopPropagation(); open(r.id); }}>
                      {r.title}
                    </button>
                    {r.anon && (
                      <span className="sl-lock" role="img" aria-label="Submitted anonymously" title="Submitted anonymously">
                        <Icon name="lock" size={14} />
                      </span>
                    )}
                    <span className="sl-sub">{r.location}</span>
                  </td>
                  <td className="c-cat">{r.category}</td>
                  <td className="c-date">{fmtDate(r.createdAt)}</td>
                  <td className="c-status"><Badge s={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Student detail popup, reused as it is. The .sd wrapper only supplies the student theme variables
          (display: contents means it adds no box to the page). */}
      {rep && (
        <div className="sd" style={{ display: 'contents' }}>
          <Modal title={rep.title} onClose={() => setOpenId(null)}>
            <p className="sd-muted">{rep.id}</p>
            <h2 style={{ margin: '6px 40px 18px 0' }}>{rep.title}</h2>
            <Steps status={rep.status} />
            {rep.anon && (
              <p className="sd-muted" style={{ marginTop: 14 }}>
                Submitted anonymously. Administrators cannot see your name.
              </p>
            )}
            {[
              ['Category', rep.category],
              ['Date of incident', rep.time ? fmtDate(rep.createdAt) + ', ' + rep.time : fmtDate(rep.createdAt)],
              ['Location', rep.location || 'Not given'],
              ['Description', rep.description],
              (rep.isOngoing || rep.isSafe) && [
                'Safety check',
                `Still happening: ${rep.isOngoing || 'Not answered'} · Safe at the time: ${rep.isSafe || 'Not answered'}`,
              ],
              ['Handled by', rep.assignee || 'Not assigned yet'],
              ['Outcome', rep.outcome || 'No update yet.'],
            ].filter(Boolean).map(([k, v]) => (
              <div key={k} style={{ marginTop: 14 }}>
                <p className="sd-muted">{k}</p>
                <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{v}</p>
              </div>
            ))}

            <div style={{ marginTop: 14 }}>
              <p className="sd-muted">Attachment</p>
              {rep.file ? (
                <>
                  <p style={{ overflowWrap: 'anywhere' }}>{rep.file}{rep.fileSize ? ` (${fmtSize(rep.fileSize)})` : ''}</p>
                  <button type="button" className="sd-btn sd-btn-outline" style={{ marginTop: 8 }} onClick={download} disabled={dl.busy}>
                    {dl.busy ? 'Preparing…' : 'Download'}
                  </button>
                  {dl.err && <p className="sd-error" role="alert">{dl.err}</p>}
                </>
              ) : (
                <p>None</p>
              )}
            </div>
            <FeedbackBox key={rep.id} report={rep} onSent={() => onRefresh?.()} />            
          </Modal>
        </div>
      )}
    </>
  );
}