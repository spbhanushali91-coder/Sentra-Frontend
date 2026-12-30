import { useCallback, useEffect, useRef, useState } from 'react';
import { connectAlerts } from '../realtime';
import { acceptAlert, loadMyAlerts, markAllAlertsRead } from '../api';

// STUDENT ALERTS (data for the bell). One hook, one source of truth:
//   - the inbox (latest 50 alerts, read + unread) comes from REST: GET /api/notifications/mine
//   - new alerts arrive live over the socket ("alert:new"), and unread ones are re-sent on every (re)connect ("alerts:pending")
//   - "alert:cleared" means the alert was marked read on another tab/device
// Only the two student alert types are shown here. Staff/admin task alerts are ignored on purpose.
//
//   const { alerts, unread, loading, error, live, markRead, markAllRead, reload } = useStudentAlerts({ onLive });
//   onLive(alert) runs ONCE for each alert that arrives live (not for the inbox or for the list re-sent after a reconnect).
//   markRead(id) / markAllRead() update the screen first, then tell the server; if the server refuses they are undone.
const STUDENT_TYPES = ['report_received', 'report_status', 'report_message'];
const KEEP = 50;

const isStudentAlert = (a) => !!a && !!a.id && STUDENT_TYPES.includes(a.type);
const newestFirst = (a, b) => new Date(b.createdAt) - new Date(a.createdAt);

// Merges lists by id. "Read" always wins: once an alert is read it can never become unread again.
function merge(prev, incoming) {
  const map = new Map(prev.map((a) => [a.id, a]));
  for (const a of incoming) {
    const old = map.get(a.id);
    map.set(a.id, old ? { ...old, ...a, ackAt: old.ackAt || a.ackAt || null } : a);
  }
  return [...map.values()].sort(newestFirst).slice(0, KEEP);
}

export default function useStudentAlerts({ onLive } = {}) {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [live, setLive] = useState('connecting'); // 'connecting' | 'online' | 'offline' | 'denied' | 'expired'

  const alertsRef = useRef([]); // the latest list, for the handlers below
  const onLiveRef = useRef(onLive);
  const seen = useRef(new Set()); // ids already shown, so one alert never toasts twice
  const closedElsewhere = useRef(new Set()); // "cleared" arrived before the alert itself did
  const alive = useRef(false);
  const wasOffline = useRef(false);

  useEffect(() => { alertsRef.current = alerts; }, [alerts]);
  useEffect(() => { onLiveRef.current = onLive; }, [onLive]);

  const stamp = (a) => (closedElsewhere.current.has(a.id) && !a.ackAt ? { ...a, ackAt: new Date().toISOString() } : a);
  const take = (list) => {
    const mine = list.filter(isStudentAlert).map(stamp);
    mine.forEach((a) => seen.current.add(a.id));
    return mine;
  };

  const reload = useCallback(async () => {
    const r = await loadMyAlerts();
    if (!alive.current) return;
    if (r.error) setError(r.error);
    else { setError(''); setAlerts((prev) => merge(prev, take(r.alerts || []))); }
    setLoading(false);
  }, []);

  useEffect(() => {
    alive.current = true;
    reload();

    const conn = connectAlerts({
      onStatus: (s) => {
        if (!alive.current) return;
        setLive(s);
        if (s === 'offline') wasOffline.current = true;
        if (s === 'online' && wasOffline.current) { wasOffline.current = false; reload(); } // catch up on what was missed
      },
      onPending: (list) => { if (alive.current) setAlerts((prev) => merge(prev, take(Array.isArray(list) ? list : []))); },
      onNew: (a) => {
        if (!alive.current || !isStudentAlert(a)) return;
        const fresh = !seen.current.has(a.id);
        setAlerts((prev) => merge(prev, take([a])));
        if (fresh && typeof onLiveRef.current === 'function') onLiveRef.current(a);
      },
      onCleared: (id) => {
        if (!alive.current) return;
        closedElsewhere.current.add(id);
        const now = new Date().toISOString();
        setAlerts((prev) => prev.map((x) => (x.id === id && !x.ackAt ? { ...x, ackAt: now } : x)));
      },
    });

    return () => { alive.current = false; conn.close(); };
  }, [reload]);

  const markRead = useCallback(async (id) => {
    const target = alertsRef.current.find((x) => x.id === id);
    if (!target || target.ackAt) return { ok: true };
    const now = new Date().toISOString();
    setAlerts((prev) => prev.map((x) => (x.id === id ? { ...x, ackAt: now } : x)));
    const r = await acceptAlert(id);
    if (r.error && alive.current) {
      setAlerts((prev) => prev.map((x) => (x.id === id ? { ...x, ackAt: null } : x)));
      setError(r.error);
      return { error: r.error };
    }
    return { ok: true };
  }, []);

  const markAllRead = useCallback(async () => {
    const before = alertsRef.current;
    if (!before.some((x) => !x.ackAt)) return { ok: true };
    const now = new Date().toISOString();
    setAlerts((prev) => prev.map((x) => (x.ackAt ? x : { ...x, ackAt: now })));
    const r = await markAllAlertsRead();
    if (r.error && alive.current) {
      const wasUnread = new Set(before.filter((x) => !x.ackAt).map((x) => x.id));
      setAlerts((prev) => prev.map((x) => (wasUnread.has(x.id) ? { ...x, ackAt: null } : x)));
      setError(r.error);
      return { error: r.error };
    }
    return { ok: true };
  }, []);

  const unread = alerts.filter((x) => !x.ackAt).length;
  return { alerts, unread, loading, error, live, markRead, markAllRead, reload };
}