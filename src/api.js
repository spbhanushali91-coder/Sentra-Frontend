// MOCK DATA LAYER (localStorage). When your Express backend is ready, replace each
// function below with a fetch()/axios call to your REST API. Passwords are stored in
// plain text here ONLY for the demo; the real backend must hash them with bcrypt.
export const CATS = ['Harassment', 'Bullying', 'Theft', 'Safety hazard', 'Cyber incident', 'Other'];
export const STATUSES = ['Pending', 'In Review', 'Resolved'];

const get = (k, d) => { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : d; } catch { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };

const SEED_USERS = [
  { id: 'u1', name: 'Asha Patil', email: 'student@campus.edu', password: 'demo1234', role: 'student' },
  { id: 'u2', name: 'Rahul Mehta', email: 'staff@campus.edu', password: 'demo1234', role: 'staff' },
  { id: 'u3', name: 'Admin Desk', email: 'admin@campus.edu', password: 'demo1234', role: 'admin' },
];
const mk = (n, o) => ({ id: 'SEN-2026-' + String(n).padStart(6, '0'), status: 'Pending', assignee: '', outcome: '', file: '', createdAt: '2026-11-2' + n, ...o });
const SEED = [
  mk(1, { title: 'Broken railing on library stairs', category: 'Safety hazard', description: 'The railing on the second-floor stairs is loose and wobbles when used.', location: 'Library, Block B', anon: false, reporter: 'u1', status: 'Resolved', assignee: 'Facilities', outcome: 'Railing replaced on 24 Nov.' }),
  mk(2, { title: 'Repeated insulting messages in class group', category: 'Bullying', description: 'A group chat for our batch has had daily insulting messages aimed at one student.', location: 'Online', anon: true, reporter: 'u1', status: 'In Review', assignee: 'Student Counsellor' }),
  mk(3, { title: 'Laptop stolen from seminar hall', category: 'Theft', description: 'A laptop bag was taken from the back row during the afternoon session.', location: 'Seminar Hall 2', anon: false, reporter: 'u2' }),
];

// ---- auth (POST /api/auth/register, POST /api/auth/login) ----
const users = () => get('sentra:users', SEED_USERS);
export function signUp({ name, email, password, role }) {
  const e = email.trim().toLowerCase();
  if (users().some((u) => u.email === e)) return { error: 'An account with this email already exists. Sign in instead.' };
  put('sentra:users', [...users(), { id: 'u' + Date.now(), name: name.trim(), email: e, password, role }]);
  return { ok: true };
}
export function signIn({ email, password, role }) {
  const u = users().find((x) => x.email === email.trim().toLowerCase());
  if (!u || u.password !== password) return { error: 'Email or password is incorrect. New here? Create an account first.' };
  if (u.role !== role) return { error: `This account is registered as ${u.role}. Go back and choose ${u.role}.` };
  const { password: _pw, ...user } = u;
  return { user };
}

// ---- incidents (GET/POST/PATCH /api/incidents) ----
export const loadIncidents = () => get('sentra:items', SEED);
export const saveIncidents = (v) => put('sentra:items', v);
// The API must never send `reporter` to admins for anonymous reports.
export const adminView = ({ reporter, ...r }) => ({ ...r, who: r.anon ? null : users().find((u) => u.id === reporter)?.name });
