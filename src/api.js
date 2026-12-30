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
export async function signUp({
  name,
  email,
  password,
  role,
  phone,
  rollNo,
  department,
  year,
  staffId,
  designation,
  availability,
}) {
  const body = {
    name: name.trim(),
    email: email.trim(),
    password,
    role,
    phone,
  };

  if (role === 'student') {
    body.rollNo = rollNo;
    body.department = department;
    body.year = year;
  }

  if (role === 'staff') {
    body.department = department;
    body.staffId = staffId;
    body.designation = designation;
    body.availability = availability;
  }

  const r = await request('/api/auth/register', {
    method: 'POST',
    auth: false,
    body,
  });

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

// ---- admin: overview numbers (GET /api/admin/meta, GET /api/admin/stats) ----
export async function loadAdminMeta() {
  const r = await request('/api/admin/meta');
  return r.ok ? { slaHours: r.data.slaHours, statuses: r.data.statuses, categories: r.data.categories } : fail(r);
}
// Returns { stats }: total, Pending, 'In Review', Resolved, byCategory, trend (12 months), slaBreached, slaHours, avgResolutionHours.
export async function loadAdminStats() {
  const r = await request('/api/admin/stats');
  return r.ok ? { stats: r.data } : fail(r, 'Could not load the statistics.');
}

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




// ---- SOS: "Alert campus team" (the student screen never depends on these calls: the call buttons work without them) ----
// Every failure here carries `status` (0 = the server could not be reached, 429 = too many presses, ...) so the screen can
// say "Alert not sent. Call now." for all of them.
const sosFail = (r, fallback) => ({ ...fail(r, fallback), status: r.status });

// POST /api/sos -> { ok: true, alert, already } | { error, status }
// alert = { id, ref, status: 'sent' | 'acknowledged' | 'cancelled', createdAt, ackAt, cancelledAt, adminsOnline, sharedLocation }
// `already: true` means an alert of mine was already open (pressed twice), so nobody was buzzed again.
// `location` ({ lat, lng, accuracy }) is sent ONLY when the student chose to share it; anything else is left out.
// `description` is optional. `clientRequestId` must stay the SAME when one emergency is retried.
export async function sendSos({ place, location, description, clientRequestId } = {}) {
  const body = { confirm: true };
  if (typeof description === 'string' && description.trim()) body.description = description.trim();
  if (clientRequestId) body.clientRequestId = clientRequestId;
  const p = typeof place === 'string' ? place.trim() : '';
  if (p) body.place = p;
  if (location && Number.isFinite(location.lat) && Number.isFinite(location.lng)) {
    body.location = { lat: location.lat, lng: location.lng };
    if (Number.isFinite(location.accuracy)) body.location.accuracy = location.accuracy;
  }
  const r = await request('/api/sos', { method: 'POST', body });
  return r.ok ? { ok: true, alert: r.data.alert, already: !!r.data.already } : sosFail(r, 'Alert not sent.');
}
// POST /api/sos/:id/cancel  A REQUEST only: the case stays open until an admin reviews it. `reason` needs 3+ characters.
export async function cancelSos(id, reason) {
  const r = await request('/api/sos/' + encodeURIComponent(id) + '/cancel', { method: 'POST', body: { reason } });
  return r.ok ? { ok: true, alert: r.data.alert } : sosFail(r, 'Could not cancel the alert.');
}
// GET /api/sos/latest -> { alert } (alert is null when there is nothing recent and open) | { error, status }
export async function loadLatestSos() {
  const r = await request('/api/sos/latest');
  return r.ok ? { alert: r.data.alert || null } : sosFail(r, 'Could not load your alert.');
}

// ---- SOS: admin screens ----
// alert = { id, ref, status, student: { id, name }, place, location, createdAt, ackAt, handledBy, studentSafeAt, repeatCount,
//           closedAt, closedBy, closeNote, reminderCount, events: [{ type, by, note, at }] }
// Every function returns the NEW alert from the server ({ alert }) or { error, status }. 409 = the case is not in the right
// state (for example Resolve before the student has said "I am okay"); the error text says why.
const sosPath = (id, action = '') => '/api/sos/' + encodeURIComponent(id) + action;
async function adminSos(path, options, fallback) {
  const r = await request(path, options);
  return r.ok ? { alert: r.data.alert } : sosFail(r, fallback);
}

// GET /api/sos -> every open alert, newest first.
export async function loadOpenSos() {
  const r = await request('/api/sos');
  return r.ok ? { alerts: r.data.alerts || [] } : sosFail(r, 'Could not load the open SOS alerts.');
}
export const loadSos = (id) => adminSos(sosPath(id), undefined, 'Could not load this alert.');
export const markSosSeen = (id) => adminSos(sosPath(id, '/seen'), { method: 'POST' }, 'Could not mark the alert as seen.');
// target: 'student' | 'staff' | 'security'. This only records the call; the app does not dial.
export const logSosCall = (id, target, note = '') =>
  adminSos(sosPath(id, '/log-call'), { method: 'POST', body: { target, note } }, 'Could not record the call.');
export const resolveSos = (id, note = '') =>
  adminSos(sosPath(id, '/resolve'), { method: 'POST', body: { note } }, 'Could not resolve the alert.');
export const closeSosUnconfirmed = (id, note) =>
  adminSos(sosPath(id, '/close-unconfirmed'), { method: 'POST', body: { note } }, 'Could not close the alert.');

// ---- SOS: admin, assignment and review ----
export const setSosPriority = (id, priority) =>
  adminSos(sosPath(id, '/priority'), { method: 'POST', body: { priority } }, 'Could not set the priority.');
export const assignSosStaff = (id, staffId) =>
  adminSos(sosPath(id, '/assign'), { method: 'POST', body: { staffId } }, 'Could not assign the staff member.');
// decision: 'approved' | 'rejected'
export const reviewSosCancellation = (id, decision, note = '') =>
  adminSos(sosPath(id, '/cancellation-review'), { method: 'POST', body: { decision, note } }, 'Could not save the decision.');
export async function loadSosStaff() {
  const r = await request('/api/sos/staff/available');
  return r.ok ? { staff: r.data.staff || [] } : sosFail(r, 'Could not load the staff list.');
}

// ---- SOS: student ----
async function sosData(path, options, fallback) {
  const r = await request(path, options);
  return r.ok ? { ok: true, ...r.data } : sosFail(r, fallback);
}
const post = (body) => ({ method: 'POST', body });

export const loadMyOpenSos = () => sosData('/api/sos/open', undefined, 'Could not load your emergencies.');
export const answerSosArrival = (id, arrived) =>
  sosData(sosPath(id, '/arrival'), post({ arrived }), 'Could not send your answer.');
// outcome: 'fully_solved' | 'partially_solved' | 'not_solved'
export const submitSosSolved = (id, { outcome, helpReceived, furtherAssistance, description }) =>
  sosData(sosPath(id, '/problem-solved'), post({ outcome, helpReceived, furtherAssistance, description }), 'Could not send your response.');
export const sendSosLocation = (id, location) =>
  sosData(sosPath(id, '/gps'), post({ location }), 'Could not share the location.');
// student -> 'admin' | 'staff'
export const logMySosCall = (id, target) =>
  sosData(sosPath(id, '/log-call'), post({ target }), 'Could not record the call.');

// ---- SOS: assigned staff ----
export const loadAssignedSos = () => sosData('/api/sos/assigned', undefined, 'Could not load your emergencies.');
// step: 'accept' | 'approaching' | 'arrived'
export const sosStaffStep = (id, step) =>
  sosData('/api/sos/assigned/' + encodeURIComponent(id) + '/step', post({ step }), 'Could not update the status.');
// staff -> 'student' | 'admin'
export const logStaffSosCall = (id, target, note = '') =>
  sosData('/api/sos/assigned/' + encodeURIComponent(id) + '/log-call', post({ target, note }), 'Could not record the call.');
export const sendStaffSosLocation = (id, location) =>
  sosData('/api/sos/assigned/' + encodeURIComponent(id) + '/gps', post({ location }), 'Could not share the location.');

// ---- SOS: shared ----
export const loadSosContacts = (id) => sosData(sosPath(id, '/contacts'), undefined, 'Could not load the contacts.');

// Downloads the summary of a CLOSED case (admin, or the case's student).
export async function downloadSosSummary(id, ref = 'sos') {
  try {
    const res = await fetch(BASE + sosPath(id, '/summary.pdf'), { headers: { Authorization: 'Bearer ' + getToken() } });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return { error: data.message || 'Could not download the summary.', status: res.status };
    }
    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = `${ref}-summary.pdf`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true };
  } catch {
    return { error: NETWORK_ERROR, status: 0 };
  }
}
 
// ---- chat (thread: 'reporter' | 'internal') ----
const chatPath = (ref) => '/api/incidents/' + encodeURIComponent(ref) + '/messages';

export async function loadChats() {
  const r = await request('/api/incidents/chats');
  return r.ok ? { chats: r.data.chats } : fail(r, 'Could not load your chats.');
}

export async function loadChatThread(ref, thread = 'reporter') {
  const r = await request(chatPath(ref) + '?thread=' + thread);
  return r.ok ? { chat: r.data.chat, messages: r.data.messages } : fail(r, 'Could not load the messages.');
}

export async function sendChatMessage(ref, text, thread = 'reporter') {
  const r = await request(chatPath(ref), { method: 'POST', body: { text, thread } });
  return r.ok ? { messages: r.data.messages } : fail(r, 'Could not send the message.');
}



// ---- admin: user management (GET/PATCH /api/admin/users) ----
export async function loadUsers() {
  const r = await request('/api/admin/users');
  return r.ok ? { users: r.data.users } : fail(r, 'Could not load users.');
}
// action: 'approve' | 'disable' | 'enable'
export async function updateUser(id, action) {
  const r = await request('/api/admin/users/' + encodeURIComponent(id), { method: 'PATCH', body: { action } });
  return r.ok ? { user: r.data.user } : fail(r, 'Could not update the user.');
}

export async function sendFeedback(id, satisfied, comment) {
  const r = await request('/api/incidents/' + encodeURIComponent(id) + '/feedback', { method: 'POST', body: { satisfied, comment } });
  return r.ok ? { incident: normalize(r.data.incident) } : fail(r, 'Could not send your feedback.');
}

export async function escalateReport(id) {
  const r = await request('/api/incidents/' + encodeURIComponent(id) + '/escalate', { method: 'POST' });
  return r.ok ? { message: r.data.message } : fail(r, 'Could not send to admin.');
}


export async function reopenIncident(id) {
  const r = await request('/api/incidents/' + encodeURIComponent(id) + '/reopen', { method: 'POST' });
  return r.ok ? { incident: normalize(r.data.incident) } : fail(r, 'Could not reopen this report.');
}

// ---- internal notes (admin + assigned staff) ----
export async function loadNotes(ref) {
  const r = await request('/api/incidents/' + encodeURIComponent(ref) + '/notes');
  return r.ok ? { notes: r.data.notes, history: r.data.history } : fail(r, 'Could not load the notes.');
}

export async function addNote(ref, text) {
  const r = await request('/api/incidents/' + encodeURIComponent(ref) + '/notes', { method: 'POST', body: { text } });
  return r.ok ? { note: r.data.note } : fail(r, 'Could not save the note.');
}

export async function deleteNote(ref, id) {
  const r = await request('/api/incidents/' + encodeURIComponent(ref) + '/notes/' + id, { method: 'DELETE' });
  return r.ok ? { ok: true } : fail(r, 'Could not remove the note.');
}


// ---- report export (admin) ----
export async function exportReports(format, ids) {
  try {
    const res = await fetch(BASE + '/api/admin/reports/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + getToken() },
      body: JSON.stringify({ format, ids }),
    });
    if (res.status === 401) onUnauthorized();
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return { error: data.message || 'Could not export the reports.' };
    }
    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sentra-reports.' + format;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true };
  } catch {
    return { error: NETWORK_ERROR };
  }
}