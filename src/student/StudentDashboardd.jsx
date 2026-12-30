import { useEffect, useRef, useState } from 'react';
import Modal from './Modal';
import ReportIncident, { draftKey } from './ReportIncident';
import MyReports from './MyReportss';
import TrackReport from './TrackReport';
import AwarenessHub from './AwarenessHub';
import AdminMessages from '../admin/AdminMessages';
import NotificationBell from './NotificationBell';
import useStudentAlerts from './useStudentAlerts';
import FeedbackBox from '../components/FeedbackBox';
import './student.css';
import { loadChats, escalateReport  } from '../api';
import { connectAlerts } from '../realtime';

function EscalateButton({ report }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const age = Date.now() - Date.parse(report.submittedAt);
  if (report.status === 'Resolved' || !(age >= 7 * 24 * 60 * 60 * 1000)) return null;

  const send = async () => {
    setBusy(true);
    setError('');
    const r = await escalateReport(report.id);
    setBusy(false);
    if (r.error) setError(r.error);
    else setNote(r.message);
  };

  return (
    <div style={{ marginTop: 14 }}>
      {note ? <p role="status">{note}</p> : (
        <button type="button" className="sd-btn sd-btn-accent" disabled={busy} onClick={send}>
          {busy ? 'Sending…' : 'Send to admin'}
        </button>
      )}
      {error && <p className="sd-error" role="alert">{error}</p>}
    </div>
  );
}
const STATS = [
  ['Pending', 'Pending', 'Waiting for admin review', ''],
  ['In Review', 'In review', 'Being looked into', ' is-review'],
  ['Resolved', 'Resolved', 'Outcome available to read', ' is-resolved'],
];
const NAV = ['Overview', 'Report incident', 'My reports', 'Track report', 'Awareness hub', 'Messages'];

function Steps({ status }) {
  const at = STATS.findIndex(([s]) => s === status);
  return (
    <div className="sd-steps" aria-label={'Status: ' + status}>
      {STATS.map(([s, label], i) => <span key={s} className={'sd-step' + (i <= at ? ' is-on' : '')}>{label}</span>)}
    </div>
  );
}

// onRefresh (optional): reloads the report list. Called when a status alert arrives, so counts and lists update by themselves.
export default function StudentDashboard({ user, items, onSubmit, onSignOut, onRefresh }) {
  const [page, setPage] = useState(0); // index in NAV
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState(null);
  const [jump, setJump] = useState(null); // a report ID the Track page should open (set when a notification is clicked)
  const [toast, setToast] = useState(null); // the live alert on screen right now
  const toastTimer = useRef(0);

  // A status alert arrived live: refresh the reports and show a toast for a few seconds.
  // "Report received" alerts only add to the bell badge: the student has just seen the submit confirmation.
  const al = useStudentAlerts({
    onLive: (a) => {
      if (a.type !== 'report_status' && a.type !== 'report_message') return;
      if (onRefresh) onRefresh();
      setToast(a);
      clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(null), 6000);
    },
  });
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const [chatRef, setChatRef] = useState('');


    const [chatUnread, setChatUnread] = useState(0);
  useEffect(() => {
    const refresh = async () => {
      const r = await loadChats();
      if (!r.error) setChatUnread(r.chats.reduce((n, c) => n + c.unread.reporter, 0));
    };
    refresh();
    const live = connectAlerts({ onChat: refresh, onStatus: (s) => { if (s === 'online') refresh(); } });
    return () => live.close();
  }, [page]);
  const mine = items.filter((i) => i.reporter === user.id).reverse(); // newest first
  const shown = filter ? mine.filter((i) => i.status === filter) : mine.slice(0, 3);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const go = (i) => {
    setChatRef('');
    setPage(i);
    window.scrollTo(0, 0);
  };
  const openReport = (ref) => { // a notification was clicked: go to Track report and search that ID
    setJump(ref);
    go(3);
  };
  const openAlert = (ref, type) => {
    if (type !== 'report_message') return openReport(ref);
    setChatRef(ref);
    setPage(5);
    window.scrollTo(0, 0);
  };
  const viewToast = () => {
    clearTimeout(toastTimer.current);
    al.markRead(toast.id);
    openReport(toast.ref, toast.type);
    setToast(null);
  };
  const signOut = () => {
    try { sessionStorage.removeItem(draftKey(user.id)); } catch { /* ignore */ }
    onSignOut();
  };

  return (
    <div className="sd">
      <nav className="sd-side" aria-label="Student">
        <div className="sd-logo">SENTRA</div>
        {NAV.map((n, i) => (
          <button key={n} className="sd-link" aria-current={page === i ? 'page' : undefined} onClick={() => go(i)}>{n}{n === 'Messages' && chatUnread > 0 ? ` (${chatUnread})` : ''}</button>
        ))}
        <NotificationBell
          alerts={al.alerts}
          unread={al.unread}
          loading={al.loading}
          error={al.error}
          live={al.live}
          onRead={al.markRead}
          onReadAll={al.markAllRead}
          onOpenReport={openAlert}
          onRetry={al.reload}
        />
        <div className="sd-user">
          <span>{user.name}</span>
          <button className="sd-link" onClick={signOut}>Sign out</button>
        </div>
      </nav>

      <div className="sd-main" role="main">
        {page === 1 && <ReportIncident user={user} onSubmit={onSubmit} onDone={() => go(0)} />}

        {page === 2 && <MyReports mine={mine} onView={setOpen} onReport={() => go(1)} />}

        {page === 3 && <TrackReport items={items} mine={mine} jump={jump} onJumpDone={() => setJump(null)} />}

        {page === 4 && <AwarenessHub />}

        {page === 5 && <AdminMessages key={chatRef} openId={chatRef} staffView onOpenReport={openReport} />}
        
        {page === 0 && (
        <>
        <div className="sd-top">
          <div>
            <h1>{greet}, {user.name.split(' ')[0]}</h1>
            <p className="sd-muted">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          </div>
        </div>
        <section className="sd-hero">
          <span className="sd-sun" />
          <svg className="sd-waves" viewBox="0 0 1000 190" preserveAspectRatio="none" aria-hidden="true">
            <path fill="#1d4474" d="M230 190C330 150 420 155 520 135S690 45 800 70S930 55 1000 42V190Z" />
            <path fill="#12274a" stroke="#fff" strokeWidth="1.5" d="M390 190C500 150 590 165 690 130S830 105 890 120S970 100 1000 92V190Z" />
          </svg>
          <div className="sd-hero-content">
            <h2>Speak up. Stay safe.</h2>
            <p>Report an incident and help keep your campus community informed.</p>
            <button className="sd-btn" onClick={() => go(1)}>Report an incident →</button>
          </div>
        </section>

        <section className="sd-stats" aria-label="Filter reports by status">
          {STATS.map(([s, label, hint, cls]) => (
            <button key={s} className={'sd-box sd-stat' + cls} aria-pressed={filter === s} onClick={() => setFilter(filter === s ? '' : s)}>
              <b>{mine.filter((i) => i.status === s).length}</b>
              <strong>{label}</strong>
              <span className="sd-muted">{hint}</span>
            </button>
          ))}
        </section>

        <section className="sd-box">
          <h3 style={{ marginBottom: 12 }}>{filter ? filter + ' reports' : 'Recent reports'}</h3>
          {shown.map((r) => (
            <div className="sd-row" key={r.id}>
              <div>
                <strong>{r.title}</strong>
                <p className="sd-muted">{r.id} · {r.createdAt}</p>
              </div>
              <Steps status={r.status} />
              <button className="sd-btn sd-btn-outline" onClick={() => setOpen(r)} aria-label={'View ' + r.id}>View</button>
            </div>
          ))}
          {!shown.length && <p className="sd-muted">No reports to show.</p>}
        </section>
        </>
        )}
      </div>

      {open && (
        <Modal title={open.title} onClose={() => setOpen(null)}>
          <p className="sd-muted">{open.id}</p>
          <h2 style={{ margin: '6px 40px 18px 0' }}>{open.title}</h2>
          <Steps status={open.status} />
          {[
            ['Category', open.category],
            ['Date of incident', open.time ? open.createdAt + ', ' + open.time : open.createdAt],
            ['Location', open.location || 'Not given'],
            ['Description', open.description],
            ['Attachment', open.file || 'None'],
            ['Outcome', open.outcome || 'No update yet.'],
          ].map(([k, v]) => (
            <div key={k} style={{ marginTop: 14 }}>
              <p className="sd-muted">{k}</p>
              <p>{v}</p>
            </div>
          ))}
          <EscalateButton key={'esc-' + open.id} report={open} />          
          <FeedbackBox key={open.id} report={open} onSent={(u) => { setOpen(u); onRefresh?.(); }} />          
        </Modal>
      )}

      <div role="status" aria-live="polite">
        {toast && (
          <div className="sd-toast">
            <span>{toast.message}</span>
            <button type="button" className="sd-toast-btn" onClick={viewToast}>View</button>
          </div>
        )}
      </div>
    </div>
  );
}