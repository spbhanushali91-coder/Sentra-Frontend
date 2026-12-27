
import { useCallback, useEffect, useRef, useState } from 'react';
import { connectAlerts } from '../realtime';
import {
  sendSos,
  cancelSos,
  loadMyOpenSos,
} from '../api';
import { mergeSos, deriveSos, isOpenSos } from './sosState';

const SEND_TIMEOUT_MS = 15000;

export const CANCEL_FAIL_TEXT =
  'Could not request cancellation. If you still need help, call now.';

const makeRequestId = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return `sos-${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

const getId = (item) => item?.id || item?._id || '';

const getOpenAlerts = (result) => {
  const list =
    result?.alerts ||
    result?.items ||
    result?.emergencies ||
    [];

  return Array.isArray(list) ? list : [];
};

const newestFirst = (a, b) =>
  new Date(b?.createdAt || 0) - new Date(a?.createdAt || 0);

function mergeAlertList(current, incoming) {
  const map = new Map(current.map((item) => [getId(item), item]));

  incoming.forEach((item) => {
    const id = getId(item);
    if (!id) return;

    const previous = map.get(id);
    map.set(id, previous ? mergeSos(previous, item) : item);
  });

  return [...map.values()].sort(newestFirst);
}

export default function useSos({
  sendTimeoutMs = SEND_TIMEOUT_MS,
} = {}) {
  const [alerts, setAlerts] = useState([]);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancellationPending, setCancellationPending] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [live, setLive] = useState('connecting');
  const [now, setNow] = useState(() => Date.now());

  const alive = useRef(false);
  const alertsRef = useRef([]);
  const sendBusy = useRef(false);
  const cancelBusy = useRef(false);
  const wasOffline = useRef(false);

  // Keep refs synchronized for socket callbacks and async requests.
  useEffect(() => {
    alertsRef.current = alerts;
  }, [alerts]);

  const apply = useCallback((incoming) => {
    if (!incoming || !getId(incoming)) return;

    setNow(Date.now());

    setAlerts((previous) => {
      const id = getId(incoming);
      const index = previous.findIndex(
        (item) => getId(item) === id
      );

      let next;

      if (index === -1) {
        next = [...previous, incoming];
      } else {
        next = [...previous];
        next[index] = mergeSos(previous[index], incoming);
      }

      next.sort(newestFirst);
      alertsRef.current = next;

      return next;
    });
  }, []);

  const restore = useCallback(async () => {
    const before = new Set(alertsRef.current.map(getId));
    const result = await loadMyOpenSos();

    if (!alive.current) return result;

    if (!result.error) {
      const incoming = getOpenAlerts(result);

      setAlerts((previous) => {
        // Preserve cases created while this request was in flight.
        const incomingIds = new Set(
          incoming.map(getId).filter(Boolean)
        );

        const preserved = previous.filter((item) => {
          if (!isOpenSos(item)) return false;
          // A case we already had that the server no longer lists as open was closed.
          return !incomingIds.has(getId(item)) && !before.has(getId(item));
        });

        const merged = mergeAlertList(preserved, incoming);
        alertsRef.current = merged;

        return merged;
      });
    } else {
      setError(result.error);
    }

    setLoading(false);
    return result;
  }, []);

  useEffect(() => {
    alive.current = true;

    restore();

    const connection = connectAlerts({
      onStatus: (status) => {
        if (!alive.current) return;

        setLive(status);

        if (status === 'offline') {
          wasOffline.current = true;
        }

        if (status === 'online' && wasOffline.current) {
          wasOffline.current = false;
          restore();
        }
      },

      onSos: (incoming) => {
        if (alive.current) apply(incoming);
      },

      onSosActive: () => {
        // Some server configurations may also deliver the active list.
        // REST remains the source used to restore the student's cases.
        if (alive.current) restore();
      },

      onExpired: () => {
        if (alive.current) {
          setLive('expired');
          setError('Your session expired. Please sign in again.');
        }
      },
    });

    const onFocus = () => restore();

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        setNow(Date.now());
        restore();
      }
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      alive.current = false;
      connection.close();
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [restore, apply]);

  const activeAlerts = alerts.filter(isOpenSos);

  // The existing SOS panel displays one primary alert.
  // The complete list remains available as `alerts`.
  const alert =
    activeAlerts[0] ||
    alerts[0] ||
    null;

  const view = deriveSos({
    alert,
    sending,
    failed,
    now,
  });

  useEffect(() => {
    if (view.phase !== 'sent' || view.msLeft <= 0) {
      return undefined;
    }

    const timer = setTimeout(
      () => setNow(Date.now()),
      view.msLeft + 50
    );

    return () => clearTimeout(timer);
  }, [view.phase, view.msLeft]);

  const send = useCallback(async ({
    place,
    location,
    description,
  } = {}) => {
    // Several emergencies may be open together; only block a double tap while one is sending.
    if (sendBusy.current) {
      return { skipped: true };
    }

    sendBusy.current = true;
    setSending(true);
    setFailed(false);
    setError('');

    // Keep the same ID when a request times out or the network fails.
    // A new ID is created only after a confirmed response.
    if (!sendRequestId.current) {
      sendRequestId.current = makeRequestId();
    }

    let timer;
    let timedOut = false;

    try {
      const request = sendSos({
        place,
        location,
        description,
        clientRequestId: sendRequestId.current,
      });

      const timeout = new Promise((resolve) => {
        timer = setTimeout(() => {
          timedOut = true;
          resolve({ timedOut: true });
        }, sendTimeoutMs);
      });

      const result = await Promise.race([request, timeout]);

      if (result.timedOut) {
        if (alive.current) {
          setFailed(true);
          setError('The request timed out. Check your connection and call now.');
        }

        // If the original request eventually succeeds, apply its server response.
        request.then((late) => {
          if (!alive.current || !late?.ok || !late.alert) return;

          sendRequestId.current = null;
          setFailed(false);
          setError('');
          apply(late.alert);
        }).catch(() => {});

        return { error: 'timeout', status: 0 };
      }

      if (result.ok && result.alert) {
        sendRequestId.current = null;

        if (alive.current) {
          apply(result.alert);
          setFailed(false);
        }
      } else {
        if (alive.current) {
          setFailed(true);
          setError(result.error || 'Alert not sent. Call now.');
        }

        // Keep the ID for uncertain network/server failures.
        // Definitive validation errors can be retried with a fresh ID.
        if (result.status >= 400 && result.status < 500 &&
            result.status !== 409 && result.status !== 429) {
          sendRequestId.current = null;
        }
      }

      return result;
    } catch {
      if (alive.current) {
        setFailed(true);
        setError('Alert not sent. Check your connection and call now.');
      }

      return { error: 'network', status: 0 };
    } finally {
      clearTimeout(timer);
      sendBusy.current = false;

      if (alive.current) {
        setSending(false);
      }
    }
  }, [apply, sendTimeoutMs]);

  const sendRequestId = useRef(null);

  const cancel = useCallback(async (reason = '') => {
    const current = alertsRef.current.find(isOpenSos);

    if (!current || cancelBusy.current) {
      return { skipped: true };
    }

    const cleanReason = String(reason).trim();

    if (cleanReason.length < 3 || cleanReason.length > 500) {
      const message = 'Please enter a cancellation reason (3–500 characters).';
      setError(message);
      return { error: message };
    }

    cancelBusy.current = true;
    setCancelling(true);
    setError('');

    try {
      const result = await cancelSos(current.id, cleanReason);

      if (!alive.current) return result;

      if (result.ok && result.alert) {
        apply(result.alert);

        // A cancellation request is not a closed case.
        setCancellationPending(true);
      } else {
        setError(result.error || CANCEL_FAIL_TEXT);
      }

      return result;
    } catch {
      if (alive.current) setError(CANCEL_FAIL_TEXT);
      return { error: CANCEL_FAIL_TEXT };
    } finally {
      cancelBusy.current = false;

      if (alive.current) {
        setCancelling(false);
      }
    }
  }, [apply]);

  const dismiss = useCallback(() => {
    // Never dismiss an active case.
    if (alertsRef.current.some(isOpenSos)) return;

    setAlerts([]);
    alertsRef.current = [];
    setFailed(false);
    setCancellationPending(false);
    setError('');
  }, []);

  return {
    ...view,
    alert,
    alerts,
    activeAlerts,
    sending,
    cancelling,
    cancellationPending,
    error,
    loading,
    live,
    send,
    cancel,
    dismiss,
    refresh: restore,
  };
}
