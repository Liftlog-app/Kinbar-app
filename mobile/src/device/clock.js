// The app's one clock. Everything that asks "what time is it?" (plan weeks, Home, rest timers,
// missed days, the meet countdown, the trial, saved workouts) asks appNow(), never Date.now().
// It is the phone's time, unless the debug menu moved it (test builds only, src/debug). The
// phone's own clock is never changed. __tests__/clock.test.js fails on a stray Date.now().
//
// Animations are the exception: they time themselves with Date.now().
let read = () => Date.now();
let moved = null; // { at, real, rate }: pretend time `at` was set at phone time `real`
const subs = new Set();

export const realNow = () => read();
export const appNow = () => (moved ? Math.round(moved.at + (read() - moved.real) * moved.rate) : read());
export const clockState = () => moved;
export const clockRate = () => (moved ? moved.rate : 1);
// When a pretend moment comes up on the phone's own clock: what notifications are set with.
export const toReal = (ms) => (moved ? Math.round(moved.real + (ms - moved.at) / moved.rate) : ms);

// { at, real, rate } or null for the phone's own time.
export function setClock(next) {
  moved = next ? { at: +next.at, real: next.real == null ? read() : +next.real, rate: next.rate > 0 ? +next.rate : 1 } : null;
  subs.forEach((fn) => fn());
}
export function onClock(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}
// Slow motion bends Date.now() for animations; the app's time keeps reading the real one.
export function setRealClock(fn) {
  read = fn || (() => Date.now());
}
