import { useSyncExternalStore } from 'react';
import { restFor, restWhy } from '../coach';
import { appNow } from '../device/clock';

// Rest timer (rebuild step S6), the HTML app's T object and startRest / tick / the
// −15 / +15 / Skip buttons, as plain functions plus one small store.
//
// State: { end, dur, start, base, i, k, why, alarmUntil } in ms / seconds, like the HTML app.
// end > now means running; after it runs out, alarmUntil keeps "Rest over" up for 4 s.
export const IDLE = Object.freeze({ end: 0, dur: 0, start: 0, base: 0, i: null, k: null, why: '', alarmUntil: 0 });
export const ALARM_MS = 4000;
export const READAPT_MS = 60000; // RPE typed within a minute of the set still changes the rest

export function startRest(sec, meta, now) {
  const dur = Math.max(5, sec);
  return {
    end: now + dur * 1000,
    dur,
    start: now,
    base: meta ? meta.base : sec,
    i: meta ? meta.i : null,
    k: meta ? meta.k : null,
    why: meta ? meta.why : '',
    alarmUntil: 0,
  };
}

// Rest for a set just logged (exercise i, set k), from the lifter's timer settings.
// x (optional): the plan entry; a Builder 2.0 exercise's own rest replaces the timer setting.
export function restAfterSet(coach, i, k, rpe, now, x) {
  const t = coach.tm();
  const base = x && x.rest > 0 ? x.rest : i === 0 ? t.main : t.rest;
  const { sec, why } = restFor(coach, i, rpe, x);
  return startRest(sec, { base, i, k, why }, now);
}

// −15 / +15: never below 1 s left; the bar's full length grows if needed.
export function adjustRest(T, deltaSec, now) {
  if (!(T.end > now)) return T;
  let end = T.end + deltaSec * 1000;
  if (end <= now + 1000) end = now + 1000;
  return { ...T, end, dur: Math.max(T.dur, (end - now) / 1000) };
}

// RPE entered (or changed) for the set that started this rest, within a minute: redo the
// length from the base rest, as the HTML app does when "adapt" is on.
export function readaptRest(coach, T, i, k, rpe, now) {
  const ev = parseFloat(rpe);
  if (!coach.tm().adapt || !(T.end > now) || T.i !== i || T.k !== k || now - T.start >= READAPT_MS || !(ev > 0)) return T;
  const f = coach.rpeFactor(ev);
  const dur = Math.round(T.base * f);
  return { ...T, dur, end: T.start + dur * 1000, why: restWhy(f, ev) };
}

export function stopRest() {
  return IDLE;
}

// Called on every tick. When time is up it returns the alarm state and ended: true once.
export function tickRest(T, now) {
  if (T.end && !(T.end > now)) return { T: { ...T, end: 0, alarmUntil: now + ALARM_MS }, ended: true };
  return { T, ended: false };
}

// What the bar shows.
export function restView(T, now) {
  const running = T.end > now;
  const left = running ? (T.end - now) / 1000 : 0;
  return {
    running,
    alarm: !running && T.alarmUntil > now,
    left: Math.ceil(left),
    frac: running && T.dur ? Math.max(0, Math.min(1, left / T.dur)) : 0,
    why: T.why,
    endsAt: running ? T.end : 0,
  };
}

// One timer for the whole app, so it keeps running when you switch tabs.
// effects: { onChange(T, prev) } is told about every change (schedule/cancel the alert),
// onEnd() when rest runs out while the app is open (haptics).
export function createRestTimer({ now = () => appNow(), onChange = () => {}, onEnd = () => {} } = {}) {
  let T = IDLE;
  const subs = new Set();
  const emit = () => subs.forEach((fn) => fn());
  const set = (next) => {
    if (next === T) return;
    const prev = T;
    T = next;
    onChange(T, prev);
    emit();
  };
  return {
    get: () => T,
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    start: (sec, meta) => set(startRest(sec, meta, now())),
    afterSet: (coach, i, k, rpe, x) => set(restAfterSet(coach, i, k, rpe, now(), x)),
    adjust: (d) => set(adjustRest(T, d, now())),
    readapt: (coach, i, k, rpe) => set(readaptRest(coach, T, i, k, rpe, now())),
    // Small changes while it runs: why it is this long, or which set it belongs to now.
    patch: (p) => T.end > now() && set({ ...T, ...p }),
    stop: () => set(stopRest()),
    tick() {
      const r = tickRest(T, now());
      if (r.ended) {
        T = r.T; // the alert already fired on its own; nothing to reschedule
        onEnd();
        emit();
      } else if (T.alarmUntil && !(T.alarmUntil > now()) && !(T.end > now())) {
        T = IDLE;
        emit();
      }
    },
  };
}

export function useRestState(timer) {
  return useSyncExternalStore(timer.subscribe, timer.get, timer.get);
}
