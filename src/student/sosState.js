
export const NO_REPLY_MS = 60 * 1000;

const RANK = {
  sent: 0,
  acknowledged: 1,
};

const CLOSED = [
  'resolved',
  'closed_unconfirmed',
  'cancelled',
];

const rank = (status) =>
  Object.prototype.hasOwnProperty.call(RANK, status)
    ? RANK[status]
    : 0;

const time = (value) => {
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
};

const getId = (item) => item?.id || item?._id || null;

/**
 * Merge updates for ONE SOS case only.
 *
 * Different SOS cases must be stored separately by useSos.js.
 * A terminal server status cannot be reversed by an older event.
 */
export function mergeSos(current, incoming) {
  if (!incoming || typeof incoming !== 'object') {
    return current || null;
  }

  if (!getId(incoming)) return current || null;
  if (!current) return incoming;

  // Never merge two different emergency cases.
  if (getId(current) !== getId(incoming)) {
    return current;
  }

  // Once the server confirms a final status, stale updates cannot reopen it.
  if (CLOSED.includes(current.status)) {
    return current;
  }

  if (CLOSED.includes(incoming.status)) {
    return {
      ...current,
      ...incoming,
    };
  }

  // Status moves forward: sent -> acknowledged.
  if (rank(incoming.status) < rank(current.status)) {
    return {
      ...incoming,
      ...current,
      staff: current.staff || incoming.staff,
      safeAt: current.safeAt || incoming.safeAt || null,
    };
  }

  return {
    ...current,
    ...incoming,

    // Preserve nested staff details when a partial socket update arrives.
    staff: incoming.staff
      ? {
          ...(current.staff || {}),
          ...incoming.staff,
        }
      : current.staff,

    // Preserve the latest known event history if an update omits it.
    events: Array.isArray(incoming.events)
      ? incoming.events
      : current.events,

    safeAt: incoming.safeAt || current.safeAt || null,
  };
}

/**
 * Open means the server has not closed or cancelled the case.
 * A student response does not itself close an SOS.
 */
export const isOpenSos = (alert) =>
  Boolean(
    alert &&
      ['sent', 'acknowledged'].includes(alert.status)
  );

/**
 * Derives the primary SOS panel state.
 *
 * phase:
 * idle | sending | sent | seen | safe | closed | cancelled | failed
 */
export function deriveSos({
  alert,
  alerts = [],
  sending = false,
  failed = false,
  now = Date.now(),
} = {}) {
  const primary =
    alert ||
    alerts.find(isOpenSos) ||
    alerts[0] ||
    null;

  let phase = 'idle';

  if (isOpenSos(primary)) {
    phase =
      primary.status === 'acknowledged'
        ? 'seen'
        : 'sent';
  } else if (sending) {
    phase = 'sending';
  } else if (failed) {
    phase = 'failed';
  } else if (primary?.status === 'cancelled') {
    phase = 'cancelled';
  } else if (
    primary &&
    CLOSED.includes(primary.status)
  ) {
    phase = 'closed';
  } else if (primary?.safeAt) {
    // Legacy compatibility only; active server status takes precedence.
    phase = 'safe';
  }

  let msLeft = 0;

  if (phase === 'sent') {
    const elapsed = Math.max(
      0,
      now - time(primary.createdAt)
    );

    msLeft = Math.max(0, NO_REPLY_MS - elapsed);
  }

  return {
    phase,
    noReply: phase === 'sent' && msLeft === 0,
    adminsOffline:
      phase === 'sent' &&
      primary.adminsOnline === false,
    msLeft,
  };
}
