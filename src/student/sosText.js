// What the SOS box says, as plain data (no React), so every sentence can be tested.
// The box never says more than the server confirmed:
//   - "seen" is said only for phase 'seen' (an admin pressed Accept)
//   - phase 'sent' only says "alert sent"; it never says help is coming
//   - anything that is not a confirmed delivery or a confirmed "seen" ends with "Call now."
//
// sosMessage(view) -> null | { tone: 'ok' | 'info' | 'warn' | 'bad', urgent: boolean, lines: string[] }
//   view: { phase, noReply, adminsOffline, live, sharedLocation } (phase etc. come from useSos)
//   urgent: the screen reader should interrupt (role="alert")

export const TEXT = {
  sending: 'Sending the alert…',
  failed: 'Alert not sent. Call now.',
  sent: 'Alert sent to the campus team. No one has confirmed it yet.',
  waiting: 'This screen will tell you when someone has seen it.',
  adminsOffline: 'No campus staff are online right now. Call now.',
  noReply: 'No one has responded yet. Call now.',
  seen: 'A campus team member has seen your alert.',
  seenCall: 'If you are in danger, call now.',
  cancelled: 'Alert cancelled.',
  safe: 'You told the campus team that you are okay.',
  safeAgain: 'If you need help again, call now or send a new alert.',
  closed: 'This alert has been closed.',
  closedCall: 'If you still need help, call now or send a new alert.',
  located: 'Your location was shared.',
  notLocated: 'Your location was not shared.',
  offline: 'You are offline, so updates may be delayed.',
  signIn: 'Sign in again to see updates.',
};

const liveLine = (live) => {
  if (live === 'offline') return TEXT.offline;
  if (live === 'denied' || live === 'expired') return TEXT.signIn;
  return null;
};
const locationLine = (shared) => (shared === true ? TEXT.located : shared === false ? TEXT.notLocated : null);

export function sosMessage({ phase, noReply = false, adminsOffline = false, live = 'online', sharedLocation } = {}) {
  if (phase === 'sending') return { tone: 'info', urgent: false, lines: [TEXT.sending] };
  if (phase === 'failed') return { tone: 'bad', urgent: true, lines: [TEXT.failed] };
  if (phase === 'cancelled') return { tone: 'info', urgent: false, lines: [TEXT.cancelled] };
  if (phase === 'safe') return { tone: 'ok', urgent: false, lines: [TEXT.safe, TEXT.safeAgain] };
  if (phase === 'closed') return { tone: 'info', urgent: false, lines: [TEXT.closed, TEXT.closedCall] };

  if (phase === 'seen') {
    const lines = [TEXT.seen, TEXT.seenCall, locationLine(sharedLocation), liveLine(live)].filter(Boolean);
    return { tone: 'ok', urgent: false, lines };
  }

  if (phase === 'sent') {
    const lines = [TEXT.sent];
    if (adminsOffline) lines.push(TEXT.adminsOffline);
    if (noReply) lines.push(TEXT.noReply);
    else if (!adminsOffline) lines.push(TEXT.waiting);
    const loc = locationLine(sharedLocation); if (loc) lines.push(loc);
    const lv = liveLine(live); if (lv) lines.push(lv);
    const callNow = adminsOffline || noReply;
    return { tone: callNow ? 'warn' : 'info', urgent: callNow, lines };
  }
  return null; // idle
}
