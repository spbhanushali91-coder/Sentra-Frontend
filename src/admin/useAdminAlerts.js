
import { useCallback, useEffect, useRef, useState } from 'react';
import { connectAlerts } from '../realtime';
import {
  acceptAlert,
  loadPendingAlerts,
  loadOpenSos,
  loadSos,
  assignSosStaff, setSosPriority, reviewSosCancellation, markSosSeen,
  logSosCall,
  resolveSos,
  closeSosUnconfirmed,
} from '../api';

// ADMIN ALERTS + SOS CASES. Call this hook ONCE (it opens one socket) and pass the values down.
//
//   alerts     the buzzer notifications (SOS, SOS reminder, staff escalation)
//   sosList    open SOS cases, newest first (status 'sent' = nobody has seen it yet)
//   sosById    every SOS received in this session, also closed ones, so an open panel can show how it ended
//   markSeen(id), logCall(id, target, note), resolve(id, note), closeUnconfirmed(id, note)
//              each resolves to { ok: true } or { error }
//
// The server is the source of truth: the SOS list is reloaded on every (re)connect and whenever an SOS buzzer arrives.
const ADMIN_TYPES = ['sos_alert', 'sos_reminder', 'task_escalated'];
const OPEN_SOS = ['sent', 'acknowledged'];
const KEEP = 50;

const isOpen = (s) => OPEN_SOS.includes(s.status);
const lastEventAt = (s) =>
  (s.events || []).reduce((t, e) => Math.max(t, new Date(e.at).getTime() || 0), 0);

// Messages can arrive in any order: a closed case never reopens, and an older copy never replaces a newer one.
function mergeSos(prev, incoming) {
  const next = { ...prev };

  for (const s of incoming) {
    const old = next[s.id];

    if (old && !isOpen(old) && isOpen(s)) continue;
    if (old && isOpen(s) && lastEventAt(s) < lastEventAt(old)) continue;

    next[s.id] = s;
  }

  return next;
}

const isAdminAlert = (a) =>
  !!a && !!a.id && ADMIN_TYPES.includes(a.type);

const newestFirst = (a, b) =>
  new Date(b.createdAt || 0) - new Date(a.createdAt || 0);

function merge(prev, incoming) {
  const map = new Map(prev.map((a) => [a.id, a]));

  for (const a of incoming) {
    const old = map.get(a.id);

    map.set(
      a.id,
      old
        ? { ...old, ...a, ackAt: old.ackAt || a.ackAt || null }
        : a
    );
  }

  return [...map.values()].sort(newestFirst).slice(0, KEEP);
}

export default function useAdminAlerts({ onLive } = {}) {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [live, setLive] = useState('connecting');
  const [sosById, setSosById] = useState({});
  const [sosError, setSosError] = useState('');

  const alive = useRef(false);
  const connRef = useRef(null);
  const alertsRef = useRef([]);
  const seen = useRef(new Set());
  const sosRef = useRef({});
  const onLiveRef = useRef(onLive);
  const wasOffline = useRef(false);

  useEffect(() => {
    alertsRef.current = alerts;
  }, [alerts]);

  useEffect(() => {
    onLiveRef.current = onLive;
  }, [onLive]);

  const applySos = useCallback((incoming) => {
    if (!alive.current) return;

    sosRef.current = mergeSos(sosRef.current, incoming);
    setSosById(sosRef.current);
  }, []);

  // A full list of open cases from the server. A case we still show as open but that is NOT in the list
  // was closed while we were away (or is brand new), so ask for that one to learn its real state.
  const applySnapshot = useCallback(async (list) => {
    const ids = new Set(list.map((s) => s.id));
    const missing = Object.values(sosRef.current).filter((s) => isOpen(s) && !ids.has(s.id));

    applySos(list);

    const fresh = await Promise.all(missing.map((s) => loadSos(s.id)));
    applySos(fresh.filter((r) => r.alert).map((r) => r.alert));
  }, [applySos]);

  const reloadSos = useCallback(async () => {
    const r = await loadOpenSos();

    if (!alive.current) return;

    if (r.error) {
      setSosError(r.error);
    } else {
      setSosError('');
      await applySnapshot(r.alerts);
    }
  }, [applySnapshot]);

  const reload = useCallback(async () => {
    try {
      const r = await loadPendingAlerts();

      if (!alive.current) return;

      if (r.error) {
        setError(r.error);
      } else {
        setError('');

        const incoming = (r.alerts || []).filter(isAdminAlert);

        incoming.forEach((a) => seen.current.add(a.id));
        setAlerts((prev) => merge(prev, incoming));
      }
    } catch (err) {
      if (alive.current) {
        setError(err.message || 'Could not load alerts.');
      }
    } finally {
      if (alive.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    reload();
    reloadSos();

    const conn = connectAlerts({
      onStatus: (s) => {
        if (!alive.current) return;

        setLive(s);

        if (s === 'offline') wasOffline.current = true;

        if (s === 'online' && wasOffline.current) {
          wasOffline.current = false;
          reload();
          reloadSos();
        }

        if (s === 'denied' || s === 'expired') {
          setError('Session expired or unauthorized. Please sign in again.');
        }
      },

      onPending: (list) => {
        if (!alive.current) return;

        const incoming = (Array.isArray(list) ? list : [])
          .filter(isAdminAlert);

        incoming.forEach((a) => seen.current.add(a.id));
        setAlerts((prev) => merge(prev, incoming));
      },

      onNew: (alert) => {
        if (!alive.current || !isAdminAlert(alert)) return;

        const fresh = !seen.current.has(alert.id);
        seen.current.add(alert.id);

        setAlerts((prev) => merge(prev, [alert]));

        // A new SOS comes as a buzzer only, so fetch the case itself.
        if (alert.type === 'sos_alert' || alert.type === 'sos_reminder') reloadSos();

        if (fresh && typeof onLiveRef.current === 'function') {
          onLiveRef.current(alert);
        }
      },

      onCleared: (id) => {
        if (!alive.current) return;

        const now = new Date().toISOString();

        setAlerts((prev) =>
          prev.map((a) =>
            a.id === id
              ? { ...a, ackAt: a.ackAt || now }
              : a
          )
        );
      },

      // alert:acked is for staff accepting task_assigned alerts.
      // It must NOT acknowledge an admin alert.
      onAcked: () => {},

      onSos: (sos) => applySos([sos]),

      onSosActive: (list) => {
        if (alive.current) applySnapshot(list);
      },

      onExpired: () => {
        if (!alive.current) return;

        setLive('expired');
        setError('Your session has expired. Please sign in again.');
      },
    });

    connRef.current = conn;

    return () => {
      alive.current = false;
      conn.close();
      connRef.current = null;
    };
  }, [reload, reloadSos, applySos, applySnapshot]);

  // Runs one admin action on a case and keeps the case the server sends back.
  const sosAction = useCallback(async (id, request) => {
    const r = await request();

    if (r.error) {
      // Someone else may have changed the case (409), so read it again.
      const now = await loadSos(id);
      if (now.alert) applySos([now.alert]);
      return { error: r.error };
    }

    applySos([r.alert]);
    return { ok: true };
  }, [applySos]);

  const markSeen = useCallback((id) => sosAction(id, () => markSosSeen(id)), [sosAction]);
  const logCall = useCallback(
    (id, target, note) => sosAction(id, () => logSosCall(id, target, note)),
    [sosAction]
  );
  const resolve = useCallback((id, note) => sosAction(id, () => resolveSos(id, note)), [sosAction]);
  const closeUnconfirmed = useCallback(
    (id, note) => sosAction(id, () => closeSosUnconfirmed(id, note)),
    [sosAction]
  );

  const assignStaff = useCallback((id, staffId) => sosAction(id, () => assignSosStaff(id, staffId)), [sosAction]);
  const setPriority = useCallback((id, p) => sosAction(id, () => setSosPriority(id, p)), [sosAction]);
  const reviewCancellation = useCallback(
    (id, decision, note) => sosAction(id, () => reviewSosCancellation(id, decision, note)),
    [sosAction]
  );

  const acknowledge = useCallback(async (id) => {
    const target = alertsRef.current.find((a) => a.id === id);

    if (!target || target.ackAt) return { ok: true };

    const conn = connRef.current;

    let result = conn
      ? await conn.ack(id)
      : { ok: false, offline: true };

    if (!result.ok) {
      try {
        const fallback = await acceptAlert(id);

        if (fallback.error) {
          if (alive.current) setError(fallback.error);
          return { error: fallback.error };
        }

        result = { ok: true };
      } catch (err) {
        const message = err.message || 'Could not accept alert.';
        if (alive.current) setError(message);
        return { error: message };
      }
    }

    if (alive.current) {
      const now = new Date().toISOString();

      setAlerts((prev) =>
        prev.map((a) =>
          a.id === id
            ? { ...a, ackAt: a.ackAt || now }
            : a
        )
      );
    }

    return { ok: true };
  }, []);

  const pending = alerts.filter((a) => !a.ackAt).length;
  const sosList = Object.values(sosById).filter(isOpen).sort(newestFirst);

  return {
    alerts,
    pending,
    loading,
    error,
    live,
    acknowledge,
    reload,
    sosList,
    sosById,
    sosError,
    markSeen,
    logCall,
    resolve,
    closeUnconfirmed,
    assignStaff,
    setPriority,
    reviewCancellation,
    reloadSos,
  };
}
