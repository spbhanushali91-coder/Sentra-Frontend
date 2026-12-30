import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './StaffIcons';
import StaffReport, { staffDraftKey } from './StaffReport';
import StaffReports from './StaffReports';
import StaffTrack from './StaffTrack';
import AdminMessages from '../admin/AdminMessages';
import StaffCases from './StaffCases';
import StaffOverview from './StaffOverview';
import StaffAwareness from './StaffAwareness';
import StaffSos from './StaffSos';
import { loadAssignedSos, loadChats  } from '../api';
import { connectAlerts } from '../realtime';
import { armOnNextGesture, audioState, startBuzzer, stopBuzzer } from '../buzzer';
import '../student/student.css';
import '../admin/emergency.css';
import './staff.css';

// Centre of the top bar. "Report incident" is the prominent button on the right, profile is in the avatar menu.
const NAV = [
  { key: 'overview', label: 'Overview', icon: 'overview' },
  { key: 'reports', label: 'My reports', icon: 'reports' },
  { key: 'track', label: 'Track report', icon: 'track' },
  { key: 'awareness', label: 'Awareness hub', icon: 'awareness' },
];

// Titles stay under 15 characters (Apple's toolbar guideline).
const PAGES = {
  messages: { title: 'Messages', note: 'Chats for your assigned cases and your own reports.' },  
  sos: { title: 'Emergency', note: 'Emergency cases assigned to you by the admin.' },
  overview: { title: 'Overview', phase: 5, note: 'Your report counts and recent activity will appear here, from real data.' },
  report: { title: 'Report incident', phase: 2, note: 'Submit an incident, anonymously if you choose, and get a reference ID.' },
  cases: { title: 'My cases', note: 'Reports the admin assigned to you.' }, 
  reports: { title: 'My reports', phase: 3, note: 'Search and filter the reports you have submitted.' },
  track: { title: 'Track report', phase: 4, note: 'Follow a report by its reference ID: Pending, In Review or Resolved.' },
  awareness: { title: 'Awareness hub', phase: 6, note: 'Campus policies, helplines and safety tips.' },
  profile: { title: 'Profile', phase: 7, note: 'Your account details.' },
};

const initials = (name = '') =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => (w[0] || '').toUpperCase()).join('') || 'S';

export default function StaffDashboard({ user, items, onSubmit, onSignOut, onRefresh, theme, onToggleTheme }) {
  const [page, setPage] = useState('overview');
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [trackRef, setTrackRef] = useState('');
  const [reportsInitialStatus, setReportsInitialStatus] = useState('');
  const wrapRef = useRef(null);
  const avatarRef = useRef(null);
    const [unread, setUnread] = useState(0);
  const [chatRef, setChatRef] = useState('');    
  const refreshUnread = useCallback(async () => {
    const r = await loadChats();
    if (!r.error) setUnread(r.chats.reduce((n, c) => n + c.unread.reporter + c.unread.internal, 0));
  }, []);

  useEffect(() => {
    refreshUnread();
    const live = connectAlerts({ onChat: refreshUnread, onStatus: (s) => { if (s === 'online') refreshUnread(); } });
    return () => live.close();
  }, [page, refreshUnread]);

  // Emergencies assigned to me: drives the top bar count, the banner and the buzzer.
  const [sosList, setSosList] = useState([]);
  const [sound, setSound] = useState(() => audioState());
  const [notices, setNotices] = useState({}); // follow-ups shown on every page until dismissed
  const notify = useCallback((key, title, text) => {
    setNotices((old) => (key in old ? old : { ...old, [key]: { title, text } }));
  }, []);

  const refreshSos = useCallback(async () => {
    const r = await loadAssignedSos();
    if (!r.error) setSosList(r.alerts || []);
  }, []);

  useEffect(() => {
    const live = connectAlerts({
      onStatus: (status) => { if (status === 'online') refreshSos(); },
      onNew: () => refreshSos(),
      onCleared: () => refreshSos(),
      onSos: (sos) => {
        const reply = sos.problemSolvedResponses?.at(-1);
        if (['resolved', 'closed_unconfirmed', 'cancelled'].includes(sos.status)) {
          notify(`closed-${sos.id}`, `Case closed: ${sos.ref}`,
            sos.status === 'cancelled' ? 'This emergency was cancelled.' : 'Admin has closed this emergency.');
        } else if (reply) {
          notify(`reply-${reply.id}`, `Student response: ${sos.ref}`,
            reply.outcome === 'fully_solved' && !reply.furtherAssistance
              ? '✓ The student says the problem is solved.'
              : 'The student still needs help. Please check the case.');
        }
        refreshSos();
      },
      onSosActive: () => refreshSos(),
    });
    refreshSos();
    window.addEventListener('focus', refreshSos);
    return () => {
      live.close();
      window.removeEventListener('focus', refreshSos);
    };
  }, [refreshSos, notify]);

  // Ring while any case is still waiting for my Accept.
  const waiting = sosList.filter((a) => a.staff?.stage === 'assigned').length;

  useEffect(() => armOnNextGesture(() => setSound('ready')), []);

  useEffect(() => {
    if (!waiting) return undefined;
    startBuzzer();
    // Safety net so the buzzer stops even if a socket event is missed after Accept.
    const timer = setInterval(refreshSos, 5000);
    return () => {
      clearInterval(timer);
      stopBuzzer();
    };
  }, [waiting, sound, refreshSos]);

  // The bar gets a stronger shadow and shows the page title once the page scrolls.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close the profile menu on outside click or Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setMenuOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        avatarRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  // go('track', 'SEN-2026-000001') opens Track with that reference ID already looked up.
const go = (key, value = '') => {
  setPage(key);
  setChatRef(key === 'messages' ? value : '');  
  setTrackRef(key === 'track' ? value : '');
  setReportsInitialStatus(key === 'reports' ? value : '');
  setMenuOpen(false);
  window.scrollTo(0, 0);
};
    const signOut = () => {
    try { sessionStorage.removeItem(staffDraftKey(user.id)); } catch { /* ignore */ }
    onSignOut();
  };

  const idx = NAV.findIndex((n) => n.key === page); // -1 when the page is not in the centre nav
  const current = PAGES[page];
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const first = (user.name || '').split(' ')[0];
  const dark = theme === 'dark';

  return (
    <div className="st">
      <header className={'st-bar' + (scrolled ? ' is-scrolled' : '')}>
        <div className="st-bar-in">
          <div className="st-brand">
            <span className="st-logo">SENTRA</span>
            <span className="st-title" aria-hidden="true">{current.title}</span>
          </div>

          <nav className="st-nav" aria-label="Staff sections" style={{ '--i': Math.max(idx, 0) }} data-none={idx < 0 ? '' : undefined}>
            <span className="st-ind" aria-hidden="true" />
            {NAV.map((n) => (
              <button
                key={n.key}
                className="st-nav-btn"
                aria-label={n.label}
                aria-current={page === n.key ? 'page' : undefined}
                onClick={() => go(n.key)}
              >
                <Icon name={n.icon} size={20} />
                <span className="st-tip" aria-hidden="true">{n.label}</span>
              </button>
            ))}
          </nav>

          <div className="st-actions">
            <button
              className="st-icon-btn"
              style={{ width: 'auto', padding: '0 10px', borderRadius: 999, fontWeight: 700 }}
              aria-current={page === 'cases' ? 'page' : undefined}
              onClick={() => go('cases')}
            >
              My cases
            </button>            
            <button
              className="st-icon-btn"
              style={{ width: 'auto', padding: '0 10px', borderRadius: 999, fontWeight: 700 }}
              aria-current={page === 'messages' ? 'page' : undefined}
              onClick={() => go('messages')}
            >
              Messages{unread ? ` ${unread}` : ''}
            </button>            
            <button
              className="st-icon-btn"
              style={{ width: 'auto', minWidth: 40, padding: '0 10px', borderRadius: 999, fontWeight: 800,
                background: sosList.length ? '#b42a22' : undefined, color: sosList.length ? '#fff' : '#b42a22' }}
              aria-label={`Emergency, ${sosList.length} active`}
              aria-current={page === 'sos' ? 'page' : undefined}
              onClick={() => go('sos')}
            >
              Emergency{sosList.length ? ` ${sosList.length}` : ''}
              <span className="st-tip" aria-hidden="true">Assigned emergencies</span>
            </button>

            <button
              className="st-icon-btn"
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={onToggleTheme}
            >
              <Icon name={dark ? 'sun' : 'moon'} size={19} />
              <span className="st-tip" aria-hidden="true">{dark ? 'Light mode' : 'Dark mode'}</span>
            </button>

            <button
              className="st-cta"
              aria-label="Report incident"
              aria-current={page === 'report' ? 'page' : undefined}
              onClick={() => go('report')}
            >
              <Icon name="plus" size={18} />
              <span>Report</span>
            </button>

            <div className="st-menu-wrap" ref={wrapRef}>
              <button
                ref={avatarRef}
                className="st-avatar"
                aria-label="Account menu"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((o) => !o)}
              >
                {initials(user.name)}
                {!menuOpen && <span className="st-tip st-tip-end" aria-hidden="true">Account</span>}
              </button>

              {menuOpen && (
                <div className="st-menu" role="menu" aria-label="Account">
                  <div className="st-menu-head">
                    <strong>{user.name}</strong>
                    <span>Staff · {user.email}</span>
                  </div>
                  <button className="st-menu-item" role="menuitem" onClick={() => go('profile')}>
                    <Icon name="user" size={18} /> Profile &amp; account
                  </button>
                  <button className="st-menu-item is-danger" role="menuitem" onClick={signOut}>
                    <Icon name="logout" size={18} /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="st-main">
        <div className="st-page" key={page}>
          {waiting > 0 && page !== 'sos' && (
            // Same styling as the admin SOS popup (admin/emergency.css).
            <div className="sd" style={{ display: 'block', minHeight: 0, background: 'transparent', marginBottom: 16 }}>
              <div className="ec-modal" style={{ width: '100%', maxHeight: 'none' }}>
                <div className="ec-head" role="alert">
                  <span className="ec-brand">SENTRA EMERGENCY</span>
                  <h2 className="ec-title">
                    {waiting} {waiting === 1 ? 'emergency needs' : 'emergencies need'} your response
                  </h2>
                  {sound === 'locked' && <p className="ec-sub">Click anywhere to turn on the alert sound.</p>}
                </div>
                <div className="ec-body">
                  <div className="ec-actions">
                    <button type="button" className="ec-btn ec-btn--primary" onClick={() => go('sos')}>
                      Open emergency
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {Object.entries(notices).filter(([, n]) => n).map(([key, n]) => (
            <div key={key} className="sd" style={{ display: 'block', minHeight: 0, background: 'transparent', marginBottom: 16 }}>
              <div className="ec-modal ec-modal--case" style={{ width: '100%', maxHeight: 'none' }}>
                <div className="ec-body" role="status">
                  <div className="ec-done">
                    <div>
                      <strong>{n.title}</strong>
                      <span>{n.text}</span>
                    </div>
                  </div>
                  <div className="ec-actions">
                    <button type="button" className="ec-btn" onClick={() => go('sos')}>Open emergency</button>
                    <button type="button" className="ec-btn" onClick={() => setNotices((old) => ({ ...old, [key]: null }))}>
                      Dismiss
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}

          <div className="st-head">
            <h1>{page === 'overview' ? `${greet}, ${first}` : current.title}</h1>
            <p className="st-sub">
              {page === 'overview'
                ? new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })
                : current.note}
            </p>
          </div>

{page === 'cases' ? (
  <StaffCases onOpenChat={(id) => go('messages', id)} />
) : page === 'messages' ? (
  <AdminMessages key={chatRef} openId={chatRef} staffView />
) : page === 'sos' ? (  <AdminMessages staffView />
) : page === 'sos' ? (  <StaffSos user={user} />
) : page === 'overview' ? (
  <StaffOverview user={user} items={items} go={go} />
) : page === 'report' ? (
  <StaffReport user={user} onSubmit={onSubmit} go={go} />
) : page === 'reports' ? (
  <StaffReports
    user={user}
    items={items}
    go={go}
    initialStatus={reportsInitialStatus}
    onRefresh={onRefresh}
  />
) : page === 'track' ? (
  <StaffTrack user={user} items={items} initialRef={trackRef} />
) : page === 'awareness' ? (
  <StaffAwareness />  
) : (
  <div className="st-grid">
    <section className="st-card">
      <h3>{current.title}</h3>
      <p className="st-muted">{current.note}</p>
      <span className="st-soon">Coming in phase {current.phase}</span>
    </section>
  </div>
)}
        </div>
      </main>
    </div>
  );
}