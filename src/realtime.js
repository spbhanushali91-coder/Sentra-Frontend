// REAL-TIME ALERTS (socket client). Talks to the backend's Socket.IO server (same port as the REST API).
//
//   const live = connectAlerts({ onStatus, onPending, onNew, onCleared, onAcked, onSos, onSosActive, onExpired });
//   live.ack(alertId)   -> Promise<{ ok, already?, message? }>
//   live.close()        -> disconnect (call it on sign-out)
//
// Server -> browser events (see sentra-backend/src/services/realtime.js):
//   alerts:pending [..]   sent on every (re)connect: the FULL list of alerts not accepted yet
//   alert:new {..}        a live buzzer (a task for staff; a "not accepted in time" warning or an SOS reminder for admins)
//   alert:cleared {id}    that alert is closed (accepted / retracted); also arrives on the person's other tabs
//   alert:acked {..}      admins only: a staff member accepted a task
//   sos:active [..]       admins only, sent on every (re)connect: the FULL list of open SOS alerts
//   sos:update {..}       an SOS alert changed (seen / student safe / call logged / reminder / closed / cancelled). A student gets the student view
//                         (no admin name, no coordinates); it arrives on every open tab of that student
//   auth:expired          the login token ran out
import { io } from 'socket.io-client';

const BASE = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/$/, '');
const TOKEN_KEY = 'sentra:token'; // same key as src/api.js
const ACK_TIMEOUT_MS = 8000;

const readToken = () => { try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } };
const call = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };

// status: 'connecting' | 'online' | 'offline' | 'denied' | 'expired'
export function connectAlerts(h = {}) {
  let closed = false;

  const socket = io(BASE, {
    // A function, so every reconnect uses the CURRENT token (not the one from the first connect).
    auth: (cb) => cb({ token: readToken() }),
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
  });

  call(h.onStatus, 'connecting');

  socket.on('connect', () => call(h.onStatus, 'online'));
  socket.on('disconnect', () => { if (!closed) call(h.onStatus, 'offline'); });

  socket.on('connect_error', (err) => {
    if (closed) return;
    if (err && err.message === 'unauthorized') {
      // Bad or missing token: retrying would only repeat the refusal, so stop.
      socket.disconnect();
      call(h.onStatus, 'denied');
    } else {
      call(h.onStatus, 'offline'); // server down / network problem: socket.io keeps retrying by itself
    }
  });

  socket.on('alerts:pending', (list) => call(h.onPending, Array.isArray(list) ? list : []));
  socket.on('alert:new', (a) => { if (a && a.id) call(h.onNew, a); });
  socket.on('alert:cleared', (d) => { if (d && d.id) call(h.onCleared, String(d.id)); });
  socket.on('alert:acked', (d) => { if (d && d.ref) call(h.onAcked, d); });
  socket.on('sos:update', (d) => { if (d && d.id) call(h.onSos, d); });
  socket.on('sos:active', (list) => { if (Array.isArray(list)) call(h.onSosActive, list); });
  socket.on('chat:message', (d) => { if (d && d.referenceId) call(h.onChat, d); });
  socket.on('users:changed', () => window.dispatchEvent(new Event('sentra:users')));
    socket.on('note:new', (d) => { if (d && d.referenceId) window.dispatchEvent(new CustomEvent('sentra:note', { detail: d })); });
  socket.on('auth:expired', () => {
    closed = true;
    call(h.onStatus, 'expired');
    call(h.onExpired);
  });

  return {
    isOnline: () => socket.connected,

    // Press "Accept". Never hangs: gives up after 8 seconds and tells the caller, who can use the REST fallback.
    ack(id) {
      return new Promise((resolve) => {
        if (!socket.connected) return resolve({ ok: false, offline: true, message: 'You are offline. Reconnecting…' });
        let done = false;
        const finish = (r) => { if (!done) { done = true; clearTimeout(timer); resolve(r); } };
        const timer = setTimeout(() => finish({ ok: false, offline: true, message: 'The server did not answer. Please try again.' }), ACK_TIMEOUT_MS);
        socket.emit('alert:ack', { id }, (reply) => finish(reply && typeof reply === 'object' ? reply : { ok: false, message: 'Unexpected reply.' }));
      });
    },

    close() {
      closed = true;
      socket.removeAllListeners();
      socket.disconnect();
    },
  };
}   