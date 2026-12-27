// BUZZER SOUND. Plays YOUR audio file (public/sounds/miniproject_audio2.mp3) in a loop until the alert is handled.
//
// The buzzer rings the moment an alert arrives. The browser's autoplay rule only decides whether the page is ALLOWED
// to make sound: until the person has clicked or pressed a key anywhere on the page once, the sound is "locked".
// That rule cannot be turned off, so the page unlocks the sound by itself on the FIRST click, tap or key press
// anywhere (the sign-in click counts too, as long as the page was not refreshed since). There is no separate
// "enable sound" step. After a refresh the next click anywhere unlocks it again.
//
//   audioState()       -> 'ready'  the sound can play now
//                         'locked' waiting for the first click or key press (the screen should say so when an alert arrives)
//                         'off'    the person muted it on purpose (remembered in this browser)
//                         'unsupported'  this browser cannot play sounds
//   watchAudio(cb)     -> cb(state) now and on every change; also starts waiting for the first click. Returns a stop function.
//   startBuzzer(opts)  -> true if the buzzer started, false if the sound is locked / off (show the alert another way)
//   stopBuzzer()
//   disableAudio()     -> mute on purpose           enableAudio() -> unmute (call it from a click handler)
//   armOnNextGesture(cb) -> cb() once when the sound becomes ready; returns a stop function (kept for older screens)
//   flashTitle(text)   -> blinks the browser tab title between `text` and the normal title; returns a stop function
//
// SECOND CHANNEL (works even when the sound is locked): desktop notifications. The browser must allow them once
// (askDesktop(), from a click) and the site must run on HTTPS (localhost counts). The notification stays on the screen
// until it is clicked, even when the browser is minimised, and the computer plays its own notification sound
// (it follows the computer's settings, so "Do not disturb" silences it).
//
//   desktopState()     -> 'granted' | 'default' (not asked yet) | 'denied' | 'unsupported'
//   askDesktop()       -> Promise<state>   call it from a click handler
//   showDesktop({ title, body, tag }) -> the notification, or null when it cannot be shown. The same `tag` replaces the old one and alerts again.
//   closeDesktop(tag)  -> removes the notification of that tag (call it when the alert is handled)
//
// To use another file: put it in public/sounds/ and change SOUND_URL below (mp3, wav and ogg all work).
const SOUND_URL = '/sounds/miniproject_audio2.mp3';
const DEFAULT_MAX_RING_MS = 2 * 60 * 1000; // never buzz forever; the reminders cover the rest
const MUTE_KEY = 'sentra:alert-muted';
const GESTURES = ['pointerdown', 'click', 'touchend', 'keydown'];

let ctx = null;
let buffer = null; // the decoded audio file
let loading = null;
let source = null; // the sound that is playing right now (the looping buzzer)
let stopTimer = null;
let wanted = false; // a buzzer was asked for (it may be waiting for the file to load)
let armed = false; // listening for the first click / key press
const listeners = new Set();

const isMuted = () => { try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; } };
const setMuted = (on) => {
  try { on ? localStorage.setItem(MUTE_KEY, '1') : localStorage.removeItem(MUTE_KEY); } catch { /* storage blocked */ }
};
const supported = () => typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);

function context() {
  if (!ctx) {
    if (!supported()) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    // The browser can also suspend the sound later (for example when the tab sleeps): wait for the next click again.
    ctx.onstatechange = () => { if (ctx.state !== 'running') arm(); notify(); };
  }
  return ctx;
}

export function audioState() {
  if (!supported()) return 'unsupported';
  if (isMuted()) return 'off';
  return ctx && ctx.state === 'running' ? 'ready' : 'locked';
}

let lastState = null; // so a state is announced once, even when several events arrive together
function notify() {
  const s = audioState();
  if (s === lastState) return;
  lastState = s;
  listeners.forEach((cb) => { try { cb(s); } catch { /* one bad listener must not stop the others */ } });
}

// Waits for the first click / tap / key press anywhere and unlocks the sound inside it (browsers only allow that there).
async function onGesture() {
  const c = context();
  if (!c) return;
  const resumed = c.resume().catch(() => {}); // called synchronously, inside the click
  await resumed;
  if (c.state === 'running') {
    disarm();
    loadSound().catch(() => {}); // start loading now so the buzzer has no delay later
    notify();
  } // else: this event did not count as a real click (for example the start of a touch); keep waiting
}
function arm() {
  if (armed || typeof document === 'undefined' || isMuted() || !supported()) return;
  armed = true;
  GESTURES.forEach((e) => document.addEventListener(e, onGesture, true));
}
function disarm() {
  if (!armed) return;
  armed = false;
  GESTURES.forEach((e) => document.removeEventListener(e, onGesture, true));
}

export function watchAudio(cb) {
  listeners.add(cb);
  if (supported() && !isMuted()) { context(); arm(); }
  const now = audioState();
  lastState = now;
  try { cb(now); } catch { /* ignore */ }
  return () => { listeners.delete(cb); };
}

// Older screens: call cb() once when the sound is ready.
export function armOnNextGesture(onReady) {
  const s = audioState();
  if (s === 'ready' || s === 'off' || s === 'unsupported') return () => {};
  let done = false;
  const stop = watchAudio((state) => {
    if (state === 'ready' && !done) {
      done = true;
      if (typeof onReady === 'function') onReady();
    }
  });
  return stop;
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

// Unmute. MUST be called from a click/tap handler, otherwise the browser keeps the sound locked.

// Silently unlock audio. MUST be called from a click/tap handler.
// No preview or test sound is played here.
export async function enableAudio() {
  const c = context();

  if (!c) {
    return {
      ok: false,
      message: 'This browser cannot play alert sounds.',
    };
  }

  try {
    await c.resume();
  } catch {
    // Checked below.
  }

  if (c.state !== 'running') {
    return {
      ok: false,
      message: 'The browser could not unlock alert audio.',
    };
  }

  try {
    await loadSound();
  } catch {
    return {
      ok: false,
      message: `The alert sound file is missing. Put it at public${SOUND_URL}.`,
    };
  }

  setMuted(false);
  disarm();
  notify();

  return { ok: true };
}


// Mute on purpose. The choice is remembered in this browser until the person unmutes.
export function disableAudio() {
  stopBuzzer();
  setMuted(true);
  disarm();
  notify();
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
// (the screen must then show the alert in another way, for example a banner and a blinking tab title).
export function startBuzzer({ maxMs = DEFAULT_MAX_RING_MS } = {}) {
  if (audioState() !== 'ready') return false;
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

// ---- Desktop notifications ----
const shown = new Map(); // tag -> open notification, so it can be removed when the alert is handled

export function desktopState() {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

export async function askDesktop() {
  if (desktopState() !== 'default') return desktopState();
  try { await Notification.requestPermission(); } catch { /* old browsers use a callback; the state below tells the truth */ }
  return desktopState();
}

export function showDesktop({ title, body = '', tag = '' } = {}) {
  if (desktopState() !== 'granted') return null;
  try {
    const opts = { body, requireInteraction: true };
    if (tag) { opts.tag = tag; opts.renotify = true; } // renotify needs a tag, otherwise the browser throws
    const n = new Notification(title, opts);
    n.onclick = () => { try { window.focus(); n.close(); } catch { /* ignore */ } };
    if (tag) shown.set(tag, n);
    return n;
  } catch {
    return null; // some browsers (for example Chrome on Android) only allow notifications through a service worker
  }
}

export function closeDesktop(tag) {
  const n = shown.get(tag);
  shown.delete(tag);
  if (n) { try { n.close(); } catch { /* already closed */ } }
}

// Blinks the browser tab title so an alert is noticed even when the sound is locked or the tab is in the background.
// Only one blink runs at a time; the stop function restores the real title.
let flash = null;
export function flashTitle(text) {
  if (typeof document === 'undefined') return () => {};
  if (flash) flash.stop();
  const original = document.title;
  let on = false;
  const timer = setInterval(() => { on = !on; document.title = on ? text : original; }, 1000);
  const me = {
    stop() {
      clearInterval(timer);
      document.title = original;
      if (flash === me) flash = null;
    },
  };
  flash = me;
  return me.stop;
}