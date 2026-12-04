import { useEffect, useState } from 'react';
import { loadIncidents, saveIncidents } from './api';
import RoleSelect from './pages/RoleSelect';
import Auth from './pages/Auth';
import Report from './pages/Report';
import MyReports from './pages/MyReports';
import Track from './pages/Track';
import Hub from './pages/Hub';
import Admin from './pages/Admin';
import Dashboard from './pages/Dashboard';
import ThemeToggle from './components/ThemeToggle';
import useTheme from './theme';

export default function App() {
  // Session lives in sessionStorage so a refresh keeps the user signed in.
  const [saved] = useState(() => { try { return JSON.parse(sessionStorage.getItem('sentra:session')); } catch { return null; } });
  const [role, setRole] = useState(saved?.role ?? null); // step 1: choose role
  const [user, setUser] = useState(saved); // step 2: sign in / sign up
  const home = (u) => (u?.role === 'admin' ? 'admin' : u?.role === 'student' ? 'dash' : 'report');
  const [view, setView] = useState(() => home(saved));
  const [items, setItems] = useState(loadIncidents);
  const [toast, setToast] = useState('');
  const [theme, setTheme] = useTheme();

  useEffect(() => saveIncidents(items), [items]);
  useEffect(() => {
    try {
      if (user) sessionStorage.setItem('sentra:session', JSON.stringify(user));
      else sessionStorage.removeItem('sentra:session');
    } catch { /* ignore */ }
  }, [user]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const submit = (f) => {
    const id = 'SEN-2026-' + String(items.length + 1).padStart(6, '0');
    setItems([...items, { id, title: f.title.trim(), category: f.category, description: f.description.trim(), location: f.location, file: f.file, anon: f.anon, reporter: user.id, status: 'Pending', assignee: '', outcome: '', createdAt: f.date }]);
    setToast('Report submitted');
    return id;
  };
  const update = (id, p) => { setItems(items.map((i) => (i.id === id ? { ...i, ...p } : i))); setToast('Changes saved'); };
  const logout = () => { setUser(null); setRole(null); };

  const toggle = <ThemeToggle theme={theme} onToggle={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />;
  if (!role) return <><div className="tt-fixed">{toggle}</div><RoleSelect onPick={setRole} /></>;
  if (!user)
    return (
      <>
        <div className="tt-fixed">{toggle}</div>
        <Auth role={role} onBack={() => setRole(null)} onAuth={(u) => { setUser(u); setView(home(u)); }} />
      </>
    );

  const nav = user.role === 'admin'
    ? [['admin', 'Dashboard'], ['track', 'Track'], ['hub', 'Awareness hub']]
    : [...(user.role === 'student' ? [['dash', 'Dashboard']] : []), ['report', 'Report'], ['mine', 'My reports'], ['track', 'Track'], ['hub', 'Awareness hub']];

  return (
    <>
      <header>
        <span className="logo">Sentra</span>
        <nav aria-label="Main">
          {nav.map(([k, l]) => <button key={k} aria-current={view === k ? 'page' : undefined} onClick={() => setView(k)}>{l}</button>)}
        </nav>
        <span className="mu">{user.name} ({user.role})</span>
        {toggle}
        <button className="btn alt" onClick={logout}>Sign out</button>
      </header>
      <main>
        {view === 'dash' && <Dashboard items={items} user={user} go={setView} />}
        {view === 'report' && <Report key={user.id} user={user} onSubmit={submit} />}
        {view === 'mine' && <MyReports items={items} user={user} go={setView} />}
        {view === 'track' && <Track items={items} />}
        {view === 'hub' && <Hub />}
        {view === 'admin' && <Admin user={user} items={items} onUpdate={update} />}
      </main>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
