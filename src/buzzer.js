// BUZZER SOUND. Plays YOUR audio file (public/sounds/alert.mp3) in a loop until the alert is accepted.
//
// Browsers refuse to play sound until the person has clicked something on the page (autoplay rule).
// So the staff member presses "Enable alerts" once; that click unlocks the sound. The choice is remembered
// for this tab. After a page refresh the sound is "locked" again until the next click anywhere on the page
// (armOnNextGesture handles that).
//
//   audioState()      -> 'off' (not enabled) | 'locked' (enabled, waiting for a click) | 'ready'
//   enableAudio()     -> Promise<{ ok, message? }>   call it from a click handler
//   disableAudio()    -> turn the sound off
//   armOnNextGesture(cb) -> unlocks on the next click/key press if enabled before; returns a cleanup function
//   startBuzzer(opts) -> true if the buzzer started, false if the sound is off or locked
//   stopBuzzer()
//
// To use another file: put it in public/sounds/ and change SOUND_URL below (mp3, wav and ogg all work).
const SOUND_URL = '/sounds/miniproject_audio2';
const DEFAULT_MAX_RING_MS = 2 * 60 * 1000; // never buzz forever; the escalation to the admins covers the rest
const CONFIRM_MS = 1500; // "Enable alerts" plays the first 1.5 seconds so the person knows it works
const PREF_KEY = 'sentra:alert-sound';

let ctx = null;
let buffer = null; // the decoded audio file
let loading = null;
let source = null; // the sound that is playing right now (the looping buzzer)
let stopTimer = null;
let wanted = false; // a buzzer was asked for (it may be waiting for the file to load)

const wantsSound = () => { try { return sessionStorage.getItem(PREF_KEY) === '1'; } catch { return false; } };
const remember = (on) => {
  try { on ? sessionStorage.setItem(PREF_KEY, '1') : sessionStorage.removeItem(PREF_KEY); } catch { /* storage blocked */ }
};

function context() {
  if (!ctx) {
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    ctx = new AC();
  }
  return ctx;
}

export function audioState() {
  if (!wantsSound()) return 'off';
  return ctx && ctx.state === 'running' ? 'ready' : 'locked';
}

// Downloads and decodes the audio file once; later calls reuse it.
function loadSound() {
  if (buffer) return Promise.resolve(buffer);
  if (loading) return loading;
  loading = (async () => {
    const res = await fetch(SOUND_URL);
    if (!res.ok) throw new Error('Sound file not found');
    buffer = await ctx.decodeAudioData(await res.arrayBuffer());
    return buffer;
  })().catch((e) => { loading = null; throw e; });
  return loading;
}

function play({ loop }) {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = loop;
  src.connect(ctx.destination);
  src.start();
  return src;
}

// MUST be called from a click/tap handler, otherwise the browser keeps the sound locked.
export async function enableAudio() {
  const c = context();
  if (!c) return { ok: false, message: 'This browser cannot play alert sounds.' };
  try { await c.resume(); } catch { /* handled below */ }
  if (c.state !== 'running') return { ok: false, message: 'The browser blocked the sound. Click the button again.' };
  try { await loadSound(); } catch {
    return { ok: false, message: 'The alert sound file is missing. Put it at public/sounds/alert.mp3.' };
  }
  remember(true);
  const preview = play({ loop: false }); // short preview so the person knows it works
  setTimeout(() => { try { preview.stop(); } catch { /* already finished */ } }, CONFIRM_MS);
  return { ok: true };
}

export function disableAudio() {
  stopBuzzer();
  remember(false);
}

// After a refresh: if the person enabled alerts earlier, their next click anywhere unlocks the sound again.
export function armOnNextGesture(onReady) {
  if (typeof document === 'undefined' || !wantsSound() || audioState() === 'ready') return () => {};
  const events = ['pointerdown', 'keydown'];
  const off = () => events.forEach((e) => document.removeEventListener(e, handler, true));
  async function handler() {
    off();
    const c = context();
    if (!c) return;
    try { await c.resume(); } catch { /* ignore */ }
    if (c.state === 'running') {
      loadSound().catch(() => {}); // start loading now so the buzzer has no delay later
      if (typeof onReady === 'function') onReady();
    }
  }
  events.forEach((e) => document.addEventListener(e, handler, true));
  return off;
}

function ringNow(maxMs) {
  if (!wanted || !ctx || ctx.state !== 'running' || !buffer) return;
  if (!source) {
    source = play({ loop: true });
    source.onended = () => { if (source && source.buffer === buffer && !wanted) source = null; };
  }
  clearTimeout(stopTimer);
  stopTimer = setTimeout(stopBuzzer, maxMs); // safety limit
}

// Loops the file until stopBuzzer() or the safety limit. Returns false when no sound can be played
// (the screen must then show the alert in another way, e.g. a banner).
export function startBuzzer({ maxMs = DEFAULT_MAX_RING_MS } = {}) {
  if (!wantsSound() || !ctx || ctx.state !== 'running') return false;
  wanted = true;
  if (buffer) ringNow(maxMs);
  else loadSound().then(() => ringNow(maxMs)).catch(() => { wanted = false; });
  return true;
}

export function stopBuzzer() {
  wanted = false;
  clearTimeout(stopTimer);
  stopTimer = null;
  if (source) {
    try { source.stop(); } catch { /* already stopped */ }
    source = null;
  }
}   