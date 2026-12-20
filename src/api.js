// API LAYER. Every function talks to the Express/MongoDB backend. Nothing here uses localStorage.
// The login token (JWT) is kept in sessionStorage, same lifetime as the old session (cleared when the tab closes).
export const CATS = ['Harassment', 'Bullying', 'Theft', 'Safety hazard', 'Cyber incident', 'Other'];
export const STATUSES = ['Pending', 'In Review', 'Resolved'];

const BASE = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/$/, '');
const TOKEN_KEY = 'sentra:token';

// ---- token helpers (storage can be blocked, so every access is wrapped) ----
const getToken = () => { try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; } };
const setToken = (t) => { try { sessionStorage.setItem(TOKEN_KEY, t); } catch { /* ignore */ } };
const clearToken = () => { try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } };

// App.jsx registers a callback; it runs when the server says the token is no longer valid.
let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

const NETWORK_ERROR = 'Cannot reach the server. Check your connection and try again.';

async function request(path, { method = 'GET', body, form, auth = true } = {}) {
  const headers = {};
  const token = getToken();
  if (auth && token) headers.Authorization = 'Bearer ' + token;
  let payload;
  if (form) payload = form; // the browser sets the multipart boundary itself
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }

  let res;
  try {
    res = await fetch(BASE + path, { method, headers, body: payload });
  } catch {
    return { ok: false, status: 0, data: { message: NETWORK_ERROR } };
  }
  let data = {};
  try { data = await res.json(); } catch { /* empty or non-JSON body */ }
  if (res.status === 401 && auth && token) { clearToken(); onUnauthorized(); } // expired / invalid token -> sign out
  return { ok: res.ok, status: res.status, data };
}
const fail = (r, fallback) => ({ error: r.data?.message || fallback || 'Something went wrong. Please try again.' });

// The screens treat `createdAt` as the DATE OF THE INCIDENT (yyyy-mm-dd), so map it here and
// keep the real submit time in `submittedAt`.
const normalize = (r) => ({ ...r, submittedAt: r.createdAt, createdAt: r.date || String(r.createdAt || '').slice(0, 10) });

// ---- auth (POST /api/auth/register, POST /api/auth/login, GET /api/auth/me) ----
export async function signUp({ name, email, password, role }) {
  const r = await request('/api/auth/register', { method: 'POST', auth: false, body: { name: name.trim(), email: email.trim(), password, role } });
  return r.ok ? { ok: true } : fail(r);
}
export async function signIn({ email, password, role }) {
  const r = await request('/api/auth/login', { method: 'POST', auth: false, body: { email: email.trim(), password, role } });
  if (!r.ok || !r.data.token) return fail(r);
  setToken(r.data.token);
  return { user: r.data.user };
}
// Restores the session after a refresh. Returns the user, or null (no token / expired / server unreachable).
export async function fetchMe() {
  if (!getToken()) return null;
  const r = await request('/api/auth/me');
  return r.ok ? r.data.user : null;
}
export const signOut = () => clearToken();

// ---- incidents ----
// GET /api/incidents/mine. Returned OLDEST first because the student screens call .reverse() to show newest first.
export async function loadMyIncidents() {
  const r = await request('/api/incidents/mine');
  return r.ok ? { items: r.data.incidents.map(normalize).reverse() } : fail(r, 'Could not load your reports.');
}

// POST /api/incidents (multipart). f.attachment is an optional File object.
export async function submitIncident(f) {
  const form = new FormData();
  form.append('title', f.title.trim());
  form.append('category', f.category);
  form.append('description', f.description.trim());
  form.append('location', f.location.trim());
  form.append('date', f.date);
  form.append('time', f.time || '');
  form.append('isOngoing', f.isOngoing ?? f.ongoing ?? '');
  form.append('isSafe', f.isSafe ?? f.safe ?? '');
  form.append('anon', String(!!f.anon));
  if (f.attachment) form.append('file', f.attachment);
  const r = await request('/api/incidents', { method: 'POST', form });
  return r.ok ? { incident: normalize(r.data.incident) } : fail(r, 'Unable to submit the report. Please try again.');
}

// GET /api/incidents/track/:id. The server only returns the signed-in student's OWN report;
// someone else's ID looks exactly like an ID that does not exist.
export async function trackIncident(id) {
  const r = await request('/api/incidents/track/' + encodeURIComponent(id));
  if (r.ok) return { incident: normalize(r.data.incident) };
  return { ...fail(r, 'Could not check this report.'), notFound: r.status === 404 };
}


// GET /api/incidents/:id/attachment. The endpoint needs the login token, so a plain link cannot be used:
// the file is fetched with the token and saved frosm a temporary blob URL.
export async function downloadAttachment(id, fileName) {
  const token = getToken();
  let res;
  try {
    res = await fetch(BASE + '/api/incidents/' + encodeURIComponent(id) + '/attachment', {
      headers: token ? { Authorization: 'Bearer ' + token } : {},
    });
  } catch {
    return { error: NETWORK_ERROR };
  }
  if (res.status === 401) {
    clearToken();
    onUnauthorized();
    return { error: 'Your session has expired. Please sign in again.' };
  }
  if (!res.ok) {
    let msg = '';
    try { msg = (await res.json()).message; } catch { /* not JSON */ }
    return { error: msg || 'Could not download the file.' };
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName || 'attachment';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true };
}
// ---- admin (thin wrappers, wired properly when the admin side is built) ----
export async function loadAllIncidents() {
  const items = [];
  for (let page = 1; page <= 20; page++) {
    const r = await request('/api/incidents?limit=100&page=' + page);
    if (!r.ok) return fail(r, 'Could not load reports.');
    items.push(...r.data.incidents.map(normalize));
    if (items.length >= r.data.total) break;
  }
  return { items };
}
export async function updateIncident(id, patch) {
  const r = await request('/api/incidents/' + encodeURIComponent(id), { method: 'PATCH', body: patch });
  return r.ok ? { incident: normalize(r.data.incident) } : fail(r, 'Could not save the changes.');
}
// The server already hides the reporter of anonymous reports (`who` is null), so nothing to do here.
export const adminView = (r) => r;


// ---- staff tasks: reports the admin ASSIGNED to me (GET/PATCH /api/incidents/tasks/...) ----
// status is optional ('Pending' | 'In Review' | 'Resolved'). Returns { tasks, stats: { total, Pending, 'In Review', Resolved } }.
export async function loadMyTasks(status = '') {
  const q = status ? '?status=' + encodeURIComponent(status) : '';
  const r = await request('/api/incidents/tasks/mine' + q);
  return r.ok ? { tasks: r.data.tasks.map(normalize), stats: r.data.stats } : fail(r, 'Could not load your tasks.');
}
export async function loadTask(id) {
  const r = await request('/api/incidents/tasks/' + encodeURIComponent(id));
  if (r.ok) return { task: normalize(r.data.task) };
  return { ...fail(r, 'Could not open this task.'), notFound: r.status === 404 };
}
// patch = { status: 'In Review' | 'Resolved', outcome: '...' }. "Resolved" needs an outcome (the server checks it too).
export async function updateTask(id, patch) {
  const r = await request('/api/incidents/tasks/' + encodeURIComponent(id), { method: 'PATCH', body: patch });
  return r.ok ? { task: normalize(r.data.task) } : fail(r, 'Could not update the task.');
}

// ---- admin: assign a report to a staff member ----
// GET /api/users?role=staff -> [{ id, name, email, openTasks }]
export async function loadStaffList() {
  const r = await request('/api/users?role=staff');
  return r.ok ? { staff: r.data.users } : fail(r, 'Could not load the staff list.');
}
// POST /api/incidents/:id/assign. `alert.delivered` is how many of the staff member's tabs were buzzed (0 = offline, they see it at next sign-in).
export async function assignIncident(id, staffId) {
  const r = await request('/api/incidents/' + encodeURIComponent(id) + '/assign', { method: 'POST', body: { staffId } });
  return r.ok
    ? { incident: normalize(r.data.incident), alert: r.data.alert || { sent: false, delivered: 0 }, message: r.data.message }
    : fail(r, 'Could not assign this report.');
}

// ---- alerts over plain HTTP (fallback for when the websocket is down) ----
export async function loadPendingAlerts() {
  const r = await request('/api/notifications/mine?status=pending');
  return r.ok ? { alerts: r.data.alerts, pending: r.data.pending } : fail(r, 'Could not load your alerts.');
}
export async function acceptAlert(id) {
  const r = await request('/api/notifications/' + encodeURIComponent(id) + '/ack', { method: 'POST' });
  return r.ok ? { ok: true, already: /already/i.test(r.data.message || ''), ref: r.data.ref } : fail(r, 'Could not accept the alert.');
}


// GET /api/notifications/mine -> the latest 50 alerts (read and unread) + how many are unread. Used by the student bell.
// Each alert: { id, type, ref, title, category, message, status, createdAt, ackAt } (ackAt = null means unread).
export async function loadMyAlerts() {
  const r = await request('/api/notifications/mine');
  return r.ok ? { alerts: r.data.alerts, pending: r.data.pending } : fail(r, 'Could not load your notifications.');
}
// Mark ONE alert as read: use acceptAlert(id) above (same route, a student's "read" is the server's "ackAt").
// POST /api/notifications/read-all -> marks all of my unread student alerts as read.
export async function markAllAlertsRead() {
  const r = await request('/api/notifications/read-all', { method: 'POST' });
  return r.ok ? { ok: true, marked: r.data.marked || 0 } : fail(r, 'Could not mark your notifications as read.');
}