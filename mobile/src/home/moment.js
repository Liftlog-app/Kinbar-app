import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Easing, cancelAnimation, useAnimatedReaction, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { buzz } from '../device/haptics';
import { DUST_MS } from '../components/Chalk';
import { readSeen, saveSeen } from './seen';
import { useReducedMotion } from '../device/motion';

// What Home does the first time you see it after a workout. One clock, in ms, runs on the UI
// thread; every part of the screen works out where it is from that clock, so nothing is redrawn
// by React while it plays. All times are the interactive design's.
export function part(t, a, b) {
  'worklet';
  return Math.max(0, Math.min(1, (t - a) / (b - a)));
}
export function mix(a, b, t) {
  'worklet';
  return a + (b - a) * t;
}
export function out3(x) {
  'worklet';
  return 1 - Math.pow(1 - x, 3);
}
export function out4(x) {
  'worklet';
  return 1 - Math.pow(1 - x, 4);
}

// kind: gain | record | bar | week, or null when nothing is new. amount: how far the number climbs.
export function timeline(kind, amount) {
  if (kind === 'gain' || kind === 'record') {
    const n = Math.max(1, Math.min(14, Math.round(Math.abs(amount) / 0.5)));
    const from = 360;
    const to = from + 240 + n * 130;
    const hit = to + 270;
    const tick = to + 620;
    const fill = tick + 240 + 120;
    return { kind, n, from, to, hit, tick, fill, lock: Infinity, end: kind === 'record' ? Math.max(fill + 200, hit + DUST_MS) : fill + 200, over: fill + 200 };
  }
  if (kind === 'week') return { kind, n: 0, from: 0, to: 0, hit: Infinity, tick: 0, fill: 420, lock: 620, end: 1620, over: 1620 };
  return { kind, n: 0, from: 0, to: 0, hit: Infinity, tick: 0, fill: 200, lock: Infinity, end: 400, over: 400 };
}

// How many half kilos have gone up at t: 0 before it starts, n at the top.
export function stepAt(tl, t) {
  'worklet';
  if (!tl.n) return 0;
  return Math.floor(part(t, tl.from, tl.to) * tl.n + 1e-6);
}

const HIT = { gain: 48, record: [70, 40, 35] };

// id: the workout to celebrate, or null. onScreen: Home is the tab in front.
// Returns { moment: { t, tl, owed }, skip }; t stands at the end whenever nothing is playing.
export function useMoment({ id: sid, at = 0, kind, amount, onScreen, onPlay }) {
  const still = useReducedMotion() || globalThis.__kinbarMotion === false;
  // A workout you went on with and ended again counts as new.
  const id = sid && at ? `${sid}@${at}` : sid;
  const [seen, setSeen] = useState(null); // null until the phone has told us
  useEffect(() => {
    let on = true;
    readSeen().then((v) => on && setSeen((s) => s || v || '-'));
    return () => { on = false; };
  }, []);
  const tl = useMemo(() => timeline(kind, amount), [kind, amount]);
  const owed = !!(id && kind && seen && seen !== id && seen !== sid);
  // Until the phone has said, keep the old numbers up, so the new ones never flash by first.
  const hold = !still && !!(id && kind) && (owed || seen === null);
  const t = useSharedValue(1e9);
  const quiet = useSharedValue(true);
  const playing = useRef(false);

  // Before it plays, Home stands as it was before the workout.
  useLayoutEffect(() => {
    if (playing.current) return;
    t.set(hold ? 0 : 1e9);
  }, [hold, t, id]);

  const done = useCallback(() => {
    playing.current = false;
    t.set(1e9);
  }, [t]);
  const skip = useCallback(() => {
    if (!playing.current) return;
    quiet.set(true);
    cancelAnimation(t);
    done();
  }, [done, quiet, t]);

  const start = useRef(onPlay);
  start.current = onPlay;
  useEffect(() => {
    if (!owed || !onScreen) return undefined;
    const go = () => {
      saveSeen(id);
      setSeen(id);
      if (still) return;
      playing.current = true;
      if (start.current) start.current(tl);
      quiet.set(false);
      t.set(0);
      t.set(withTiming(tl.end, { duration: tl.end, easing: Easing.linear }, (ok) => {
        'worklet';
        if (ok) scheduleOnRN(done);
      }));
    };
    // Give the tab a frame to be on the glass first.
    const h = requestAnimationFrame(go);
    return () => cancelAnimationFrame(h);
  }, [owed, onScreen]); // eslint-disable-line react-hooks/exhaustive-deps

  const feel = useCallback((e) => {
    if (e === 'step') buzz(11);
    else if (e === 'hit') buzz(HIT[tl.kind]);
    else if (e === 'bar') buzz(16);
    else buzz([34, 46, 60]);
  }, [tl]);
  useAnimatedReaction(() => {
    const x = t.get();
    return { q: stepAt(tl, x), hit: x >= tl.hit, bar: x >= tl.fill + 200, lock: x >= tl.lock + 450 };
  }, (now, was) => {
    if (!was || quiet.get()) return;
    if (now.hit && !was.hit) scheduleOnRN(feel, 'hit');
    else if (now.lock && !was.lock) scheduleOnRN(feel, 'lock');
    else if (now.bar && !was.bar) scheduleOnRN(feel, 'bar');
    else if (now.q > was.q && now.q < tl.n) scheduleOnRN(feel, 'step');
  }, [tl]);

  const moment = useMemo(() => ({ t, tl, owed: hold }), [t, tl, hold]);
  return { moment, skip };
}
