// Staff "My cases": reports the admin assigned to me, with detail and status update.
import { useCallback, useEffect, useState } from 'react';
import { loadMyTasks, updateTask, downloadAttachment } from '../api';
import { connectAlerts } from '../realtime';
import './StaffCases.css';
import StickyNotes from '../components/StickyNotes';

const FILTERS = ['All', 'Pending', 'In Review', 'Resolved'];

export default function StaffCases({ onOpenChat }) {
  const [tasks, setTasks] = useState(null);
  const [filter, setFilter] = useState('All');
  const [openId, setOpenId] = useState('');
  const [outcome, setOutcome] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await loadMyTasks();
    if (r.error) return setError(r.error);
    setError('');
    setTasks(r.tasks);
  }, []);

  useEffect(() => {
    load();
    const live = connectAlerts({
      onNew: load, // a new assignment
      onCleared: load, // a retracted one
      onStatus: (s) => { if (s === 'online') load(); },
    });
    return () => live.close();
  }, [load]);

  const task = tasks?.find((t) => t.id === openId);
  const list = (tasks || []).filter((t) => filter === 'All' || t.status === filter);

  const view = (t) => {
    setOpenId(t.id);
    setOutcome(t.outcome || '');
    setError('');
    setNote('');
  };

  const save = async (status) => {
    if (busy) return;
    if (status === 'Resolved' && !outcome.trim()) return setError('Write the outcome before marking this as resolved.');
    if (status === 'Resolved' && !window.confirm('Mark this case as resolved? Chat will close.')) return;
    setBusy(true);
    setError('');
    setNote('');
    const r = await updateTask(task.id, { status, outcome: outcome.trim() });
    setBusy(false);
    if (r.error) return setError(r.error);
    setTasks((all) => all.map((t) => (t.id === r.task.id ? r.task : t)));
    setNote('Saved.');
  };

  const download = async () => {
    const r = await downloadAttachment(task.id, task.file);
    if (r.error) setError(r.error);
  };

  if (task) {
    return (
      <div className="sc">
        <button type="button" className="sc-btn" onClick={() => { setOpenId(''); setError(''); }}>← All cases</button>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.4rem', alignItems: 'flex-start' }}>
        <div className="sc" style={{ flex: '1 1 420px', minWidth: 0 }}>
        <section className="sc-card">
          <div className="sc-top">
            <strong>{task.id}</strong>
            <span className="sc-tag">{task.status}</span>
          </div>
          <h2>{task.title}</h2>
          <dl>
            <dt>Category</dt><dd>{task.category}</dd>
            <dt>Priority</dt><dd>{task.priority || 'Normal'}</dd>
            <dt>Location</dt><dd>{task.location}</dd>
            <dt>Incident date</dt><dd>{task.date} {task.time}</dd>
            <dt>Reporter</dt><dd>{task.anon ? 'Anonymous' : task.who || 'Not available'}</dd>
            <dt>Assigned by</dt><dd>{task.assignedBy || 'Admin'}</dd>
          </dl>
          <p className="sc-desc">{task.description}</p>
          <div className="sc-actions">
            <button type="button" className="sc-btn sc-primary" onClick={() => onOpenChat(task.id)}>Open chat</button>
            {task.file && <button type="button" className="sc-btn" onClick={download}>Download evidence</button>}
          </div>
        </section>

        <section className="sc-card">
          <h3>Update status</h3>
          {task.status === 'Resolved' ? (
            <p>{task.outcome || 'This case is resolved.'}</p>
          ) : (
            <>
              <label htmlFor="sc-outcome">Outcome / action taken</label>
              <textarea id="sc-outcome" rows={4} maxLength={2000} value={outcome} onChange={(e) => setOutcome(e.target.value)} />
              <div className="sc-actions">
                <button type="button" className="sc-btn" disabled={busy} onClick={() => save('In Review')}>
                  {task.status === 'In Review' ? 'Save note' : 'Start review'}
                </button>
                <button type="button" className="sc-btn sc-primary" disabled={busy} onClick={() => save('Resolved')}>Mark resolved</button>
              </div>
            </>
          )}
          {note && <p role="status">{note}</p>}
          {error && <p className="sc-error" role="alert">{error}</p>}
        </section>
        </div>
        <div style={{ flex: '0 1 340px', position: 'sticky', top: 90, maxHeight: 'calc(100vh - 110px)', overflowY: 'auto', padding: '6px 4px' }}>
          <StickyNotes key={task.id} refId={task.id} />
        </div>
        </div>
      </div>
    );
  }

  return (
    <div className="sc">
      <div className="sc-actions">
        {FILTERS.map((f) => (
          <button key={f} type="button" className="sc-btn" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>
        ))}
      </div>
      {error && <p className="sc-error" role="alert">{error}</p>}
      {!tasks && !error && <p>Loading…</p>}
      {tasks && !list.length && <p>No cases here.</p>}
      {list.map((t) => (
        <button key={t.id} type="button" className="sc-card sc-row" onClick={() => view(t)}>
          <span className="sc-top">
            <strong>{t.id}</strong>
            <span className="sc-tag">{t.status}</span>
          </span>
          <span>{t.title}</span>
          <span className="sc-mu">{t.category} · {t.location} · Priority: {t.priority || 'Normal'}</span>
        </button>
      ))}
    </div>
  );
}
