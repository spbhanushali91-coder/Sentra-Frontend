import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchMe,
  signOut,
  setUnauthorizedHandler,
  loadMyIncidents,
  loadAllIncidents,
  submitIncident,
  updateIncident,
} from './api';
import RoleSelect from './pages/RoleSelect';
import Auth from './pages/Auth';
import Admin from './pages/Admin';
import ThemeToggle from './components/ThemeToggle';
import useTheme from './theme';
import StudentDashboard from './student/StudentDashboardd.jsx';
import StaffDashboard from './staff/StaffDashboard.jsx';

export default function App() {
  const [booting, setBooting] = useState(true); // true while a saved token is being checked
  const [role, setRole] = useState(null);
  const [user, setUser] = useState(null);
  const home = (u) =>
    u?.role === 'admin'
      ? 'admin'
      : u?.role === 'student'
        ? 'dash'
        : 'report';

  const [view, setView] = useState('report');
  const [items, setItems] = useState([]);
  const [loaded, setLoaded] = useState(false); // first load of the report list finished
  const [toast, setToast] = useState('');
  const [theme, setTheme] = useTheme();
  const seq = useRef(0); // ignores answers that arrive after a newer request or a sign-out

  // Restore the session after a refresh (token in sessionStorage -> GET /api/auth/me).
  useEffect(() => {
    let alive = true;
    fetchMe().then((u) => {
      if (!alive) return;
      if (u) {
        setUser(u);
        setRole(u.role);
        setView(home(u));
      }
      setBooting(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  // The server says the token is invalid/expired -> back to the start.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setRole(null);
      setToast('Your session has expired. Please sign in again.');
    });
  }, []);

  const refresh = useCallback(async () => {
    if (!user) return;
    const mine = ++seq.current;
    const r = user.role === 'admin' ? await loadAllIncidents() : await loadMyIncidents();
    if (mine !== seq.current) return; // a newer request or a sign-out happened meanwhile
    if (r.error) setToast(r.error);
    else setItems(r.items);
    setLoaded(true);
  }, [user]);

  useEffect(() => {
    if (!user) {
      seq.current++;
      setItems([]);
      setLoaded(false);
      return;
    }
    refresh();
  }, [user, refresh]);

  // Coming back to this tab -> pick up status changes made by the admin.
  useEffect(() => {
    if (!user) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [user, refresh]);

  useEffect(() => {
    if (!toast) return;

    const t = setTimeout(() => setToast(''), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  // Submit a new incident report. Returns the real reference ID; throws with the server's message on failure.
  const submit = async (f) => {
    const r = await submitIncident(f);
    if (r.error) throw new Error(r.error);
    setItems((current) => [...current, r.incident]); // list is oldest-first
    return r.incident.id;
  };

  // Update an existing report (admin).
  const update = async (id, p) => {
    const r = await updateIncident(id, p);
    if (r.error) return setToast(r.error);
    setItems((current) => current.map((i) => (i.id === id ? r.incident : i)));
    setToast('Changes saved');
  };

  // Sign out.
  const logout = () => {
    signOut();
    setUser(null);
    setRole(null);
  };

  const toggle = (
    <ThemeToggle
      theme={theme}
      onToggle={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
    />
  );

  const toastEl = toast && (
    <div className="toast" role="status">
      {toast}
    </div>
  );

  // Checking a saved login.
  if (booting) {
    return (
      <main className="narrow">
        <p className="mu">Loading…</p>
      </main>
    );
  }

  // Step 1: Select role.
  if (!role) {
    return (
      <>
        <div className="tt-fixed">{toggle}</div>
        <RoleSelect onPick={setRole} />
        {toastEl}
      </>
    );
  }

  // Step 2: Authentication.
  if (!user) {
    return (
      <>
        <div className="tt-fixed">{toggle}</div>
        <Auth
          role={role}
          onBack={() => setRole(null)}
          onAuth={(u) => {
            setUser(u);
            setView(home(u));
          }}
        />
        {toastEl}
      </>
    );
  }

  // Signed in, waiting for the first list of reports.
  if (!loaded) {
    return (
      <main className="narrow">
        <p className="mu">Loading your reports…</p>
      </main>
    );
  }

  // Student: Open the new Student Dashboard.
  if (user.role === 'student') {
    return (
      <>
        <StudentDashboard
          user={user}
          items={items}
          onSubmit={submit}
          onRefresh={refresh}
        />
        {toastEl}
      </>
    );
  }

    // Staff: open the Staff Dashboard.
  if (user.role === 'staff') {
    return (
      <>
        <StaffDashboard
          user={user}
          items= {items}
          onSubmit={submit}
          onSignOut={logout}
          theme={theme}
          onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        />
        {toastEl}
      </>
    );
  }
  // Admin navigation remains unchanged.
  const nav =
    user.role === 'admin'
      ? [
          ['admin', 'Dashboard'],
          ['track', 'Track'],
          ['hub', 'Awareness hub'],
        ]
      : [
          ['report', 'Report'],
          ['mine', 'My reports'],
          ['track', 'Track'],
          ['hub', 'Awareness hub'],
        ];

  return (
    <>
      <header>
        <span className="logo">Sentra</span>

        <nav aria-label="Main">
          {nav.map(([k, l]) => (
            <button
              key={k}
              aria-current={view === k ? 'page' : undefined}
              onClick={() => setView(k)}
            >
              {l}
            </button>
          ))}
        </nav>

        <span className="mu">
          {user.name} ({user.role})
        </span>

        {toggle}

        <button className="btn alt" onClick={logout}>
          Sign out
        </button>
      </header>

      <main>
        {view === 'report' && (
          <Report key={user.id} user={user} onSubmit={submit} />
        )}

        {view === 'mine' && (
          <MyReports items={items} user={user} go={setView} />
        )}

        {view === 'track' && <Track items={items} />}

        {view === 'hub' && <Hub />}

        {view === 'admin' && (
          <Admin
            user={user}
            items={items}
            onUpdate={update}
          />
        )}
      </main>

      {toastEl}
    </>
  );
}