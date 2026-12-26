// Slow motion and the frame counter. Slow motion bends the clocks animations read, on both
// threads: Date.now, timers and frames in JavaScript, and Reanimated's frame time on the UI
// thread. The app's own time (src/device/clock.js) keeps running at its normal speed.
// It can't reach what Android itself animates: page slides, pop-up slides and scrolling.
import { Platform } from 'react-native';
import { scheduleOnUI } from 'react-native-worklets';
import { setRealClock } from '../device/clock';

export const SPEEDS = [[1, 'Normal speed'], [0.5, 'Half speed (0.5x)'], [0.25, 'Quarter speed (0.25x)'], [0.1, 'Very slow (0.1x)']];
let speed = 1;
let was = null; // the phone's own functions
let base = { at: 0, real: 0 };
export const slowSpeed = () => speed;

function slowUI(rate) {
  'worklet';
  const g = globalThis;
  if (!g._getAnimationTimestamp || !g.requestAnimationFrame) return;
  let s = g.__kinbarSlow;
  if (!s) {
    s = { rate: 1, at: 0, real: 0, ts: g._getAnimationTimestamp, raf: g.requestAnimationFrame };
    s.at = s.ts();
    s.real = s.at;
    g.__kinbarSlow = s;
    const bend = (t) => s.at + (t - s.real) * s.rate;
    g._getAnimationTimestamp = () => bend(s.ts());
    g.requestAnimationFrame = (cb) => s.raf.call(g, (t) => {
      const old = g.__frameTimestamp;
      g.__frameTimestamp = bend(t);
      cb(bend(t));
      g.__frameTimestamp = old;
    });
  }
  const now = s.ts();
  s.at = s.at + (now - s.real) * s.rate;
  s.real = now;
  s.rate = rate;
}

export function setSlow(rate) {
  if (!was) {
    if (rate === 1) return;
    const p = globalThis.performance;
    was = { now: Date.now, setTimeout: globalThis.setTimeout, raf: globalThis.requestAnimationFrame, perf: p && p.now ? p.now.bind(p) : null };
    const real = was.now.bind(Date);
    base = { at: real(), real: real() };
    const off = () => base.at + (real() - base.real) * speed - real();
    setRealClock(real);
    Date.now = () => Math.round(real() + off());
    globalThis.setTimeout = (fn, ms, ...a) => was.setTimeout.call(globalThis, fn, (ms || 0) / speed, ...a);
    if (was.raf) globalThis.requestAnimationFrame = (cb) => was.raf.call(globalThis, (t) => cb(t + off()));
  } else {
    const real = was.now.call(Date);
    base = { at: base.at + (real - base.real) * speed, real };
  }
  speed = rate;
  if (Platform.OS !== 'web' && typeof scheduleOnUI === 'function') scheduleOnUI(slowUI, rate);
  if (rate === 1) {
    // Back to the phone's own clocks for good.
    Date.now = was.now;
    globalThis.setTimeout = was.setTimeout;
    if (was.raf) globalThis.requestAnimationFrame = was.raf;
    setRealClock(null);
    was = null;
  }
}

// The phone's own frame timer, whatever slow motion does.
export const frame = (cb) => (was && was.raf ? was.raf : globalThis.requestAnimationFrame).call(globalThis, cb);

let fps = false;
const subs = new Set();
export const fpsOn = () => fps;
export function setFps(v) {
  fps = v;
  subs.forEach((f) => f());
}
export const onFps = (f) => {
  subs.add(f);
  return () => subs.delete(f);
};
