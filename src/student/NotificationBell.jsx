import { useEffect, useRef, useState } from 'react';
import './notifications.css';

// NOTIFICATION BELL (student sidebar). A "Notifications" button with an unread badge that opens a panel with the
// student's alerts. Data comes from useStudentAlerts; this file only draws it.
//   alerts   [{ id, type, ref, title, message, status, createdAt, ackAt }]  newest first (ackAt = null means unread)
//   onRead(id)         mark one alert as read          onReadAll()     mark every unread alert as read
//   onOpenReport(ref)  open that report on the Track page      onRetry()  load the inbox again after an error
const TONE = { Pending: 'is-pending', 'In Review': 'is-review', Resolved: 'is-resolved' };
const tone = (a) => (a.type === 'report_status' ? TONE[a.status] || '' : 'is-received');

function ago(iso) {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const m = Math.floor((Date.now() - t) / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return m + ' min ago';
  const h = Math.floor(m / 60);
  if (h < 24) return h + ' h ago';
  const d = Math.floor(h / 24);
  if (d < 7) return d + ' d ago';
  return new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export default function NotificationBell({ alerts, unread, loading, error, live, onRead, onReadAll, onOpenReport, onRetry }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const btn = useRef(null);
  const panel = useRef(null);

  // While the panel is open: Escape closes it (focus goes back to the button), and so does a click outside.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    const onDown = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    panel.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [open]);

  const pick = (a) => {
    if (onRead) onRead(a.id);
    setOpen(false);
    if (onOpenReport) onOpenReport(a.ref, a.type);
    };

  return (
    <div className="sd-bell" ref={wrap}>
      <button
        ref={btn}
        type="button"
        className="sd-link sd-bell-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={'Notifications, ' + (unread ? unread + ' unread' : 'none unread')}
        onClick={() => setOpen(!open)}
      >
        <span>Notifications</span>
        {unread > 0 && <span className="sd-badge" aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {open && (
        <div className="sd-n-panel" role="dialog" aria-labelledby="sd-n-title" tabIndex={-1} ref={panel}>
          <div className="sd-n-head">
            <h3 id="sd-n-title">Notifications</h3>
            <button type="button" className="sd-n-readall" onClick={onReadAll} disabled={!unread}>Mark all read</button>
          </div>

          {live === 'offline' && <p className="sd-muted sd-n-note" role="status">Reconnecting… new alerts may be delayed.</p>}
          {error && (
            <p className="sd-error sd-n-note" role="alert">
              {error}{' '}
              {onRetry && <button type="button" className="sd-n-retry" onClick={onRetry}>Try again</button>}
            </p>
          )}

          {loading && !alerts.length ? (
            <p className="sd-muted sd-n-empty" role="status">Loading…</p>
          ) : !alerts.length ? (
            <div className="sd-n-empty">
              <strong>No notifications yet</strong>
              <p className="sd-muted">You will see an update here when your report is received, reviewed or resolved.</p>
            </div>
          ) : (
            <ul className="sd-n-list">
              {alerts.map((a) => (
                <li key={a.id}>
                  <button type="button" className={'sd-n-item ' + tone(a) + (a.ackAt ? '' : ' is-unread')} onClick={() => pick(a)}>
                    <span className="sd-n-dot" aria-hidden="true" />
                    <span className="sd-n-body">
                      <span className="sd-n-msg">{!a.ackAt && <span className="sd-vh">Unread. </span>}{a.message}</span>
                      <span className="sd-muted">{a.title ? a.title + ' · ' : ''}<span className="sd-n-ref">{a.ref}</span></span>
                    </span>
                    <time className="sd-muted sd-n-time" dateTime={a.createdAt}>{ago(a.createdAt)}</time>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}