import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { buzz } from '../device/haptics';
import { dayNum } from '../plan/rules';
import { Step } from './frame';
import { Btn, C, EASE, Quiet, T } from './parts';
import { Road } from './Road';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LIN = Easing.linear;
const SOFT = (x) => { 'worklet'; return 1 - Math.pow(1 - x, 1.6); };
const ALL_MS = 2400; // the whole line, however fast the internet is

// Their own climb: how many workouts they had done by each day, from the first one to today.
export function sessionCurve(dates, today) {
  const d = [...dates].sort();
  const from = dayNum(d[0]);
  const span = Math.max(1, dayNum(today) - from);
  const n = 48;
  const at = d.map((x) => Math.min(1, Math.max(0, (dayNum(x) - from) / span)));
  return Array.from({ length: n + 1 }, (_, i) => 0.1 + (0.82 * at.filter((x) => x <= i / n + 1e-9).length) / d.length);
}
export const firstMonth = (dates) => { const a = [...dates].sort()[0]; return `${MON[+a.slice(5, 7) - 1]} ${a.slice(0, 4)}`; };

const Big = ({ p, total, small }) => {
  const [n, setN] = useState(0);
  useAnimatedReaction(() => Math.round(total * p.get()), (v, was) => { if (v !== was) scheduleOnRN(setN, v); }, [total]);
  return (
    <T s={small ? 56 : 72} w={800} lh={small ? 60 : 76} ls={-0.055} numberOfLines={1} maxFontSizeMultiplier={1.1} testID="back-number" style={{ fontVariant: ['proportional-nums'] }}>
      {n}<T s={28} w={800} ls={-0.04} maxFontSizeMultiplier={1.1}> sessions</T>
    </T>
  );
};

// Back on a new phone: their training comes in newest first while the number counts it.
//   total, dates   what the account holds        next   { name, week } or null: what's up next
//   onRestore(onStep)  gets the rest: { ok } or { error }; calling it again goes on
//   onNext()   everything is here                onSkip()   train now, the rest comes by itself
export function Back({ total, dates, today, next, onRestore, onNext, onSkip, still }) {
  const win = useWindowDimensions();
  const small = win.height <= 720;
  const [state, setState] = useState('load'); // load | cut | done
  const [left, setLeft] = useState(total);
  const Y = useMemo(() => sessionCurve(dates, today), [dates, today]);
  const p = useSharedValue(0);
  const pop = useSharedValue(1);
  const goal = useRef({ to: 0, end: 0 }); // where the line is headed, and when it gets there
  const alive = useRef(true);
  const timer = useRef(null);
  useEffect(() => () => { alive.current = false; clearTimeout(timer.current); }, []);

  // The line never runs ahead of what has really arrived.
  const roll = (got, last) => {
    const to = Math.min(1, got / total);
    const g = goal.current;
    const from = g.to;
    if (to <= from && !last) return;
    const wait = Math.max(0, g.end - Date.now());
    const ms = Math.max(1, ALL_MS * (to - from));
    goal.current = { to, end: Date.now() + wait + ms };
    if (still) p.set(to);
    else if (wait && !last) p.set(withTiming(to, { duration: wait + ms, easing: LIN }));
    else p.set(withTiming(to, { duration: wait + ms, easing: last ? SOFT : LIN }));
  };
  const load = async () => {
    setState('load');
    const r = await onRestore((got) => { if (alive.current) { setLeft(Math.max(0, total - got)); roll(got, got >= total); } });
    if (!alive.current || (!r.ok && !r.error)) return;
    if (r.ok) roll(total, true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (r.error) {
        setState('cut');
        return;
      }
      setState('done');
      buzz(12);
      if (!still) {
        pop.set(0);
        pop.set(withTiming(1, { duration: 420, easing: LIN }));
      }
    }, still ? 0 : Math.max(0, goal.current.end - Date.now()) + 30);
  };
  useEffect(() => {
    goal.current = { to: 0, end: Date.now() + (still ? 0 : 450) };
    load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const grown = useAnimatedStyle(() => { const t = SOFT(pop.get()); return { transform: [{ scale: t < 1 ? 1 + 0.1 * (1 - t) * Math.cos(t * 7) : 1 }] }; });
  const [sub, btn] = { load: ['Coming back to this phone', 'Getting your training'], cut: [`Connection lost. ${left} still to come.`, 'Try again'], done: ['All back on this phone', 'Continue'] }[state];
  return (
    <Step
      testID="step-back"
      top={small ? 28 : 38}
      contentStyle={{ paddingBottom: small ? 8 : 16 }}
      dockStyle={small ? { paddingTop: 8 } : null}
      dock={
        <>
          <Btn label={btn} off={state === 'load'} disabled={state === 'load'} onPress={() => (state === 'cut' ? load() : onNext())} testID="back-go" />
          <View style={{ opacity: state === 'cut' ? 1 : 0 }} pointerEvents={state === 'cut' ? 'auto' : 'none'} importantForAccessibility={state === 'cut' ? 'auto' : 'no-hide-descendants'} accessibilityElementsHidden={state !== 'cut'}>
            <Quiet label="Train now, get the rest later" onPress={onSkip} testID="back-skip" />
          </View>
        </>
      }
    >
      <T s={16} lh={24} c={C.soft}>Welcome back</T>
      <Animated.View style={[{ marginTop: small ? 4 : 8, transformOrigin: 'left' }, grown]}><Big p={p} total={total} small={small} /></Animated.View>
      <T s={16} lh={24} c={C.soft} style={{ marginTop: 4 }} accessibilityLiveRegion="polite" testID="back-sub">{sub}</T>
      <Road Y={Y} p={p} done={state === 'done'} label="Your training so far" style={{ marginTop: small ? 8 : 16, ...(small ? { minHeight: 88 } : null) }}>
        <T lh={20} c={C.soft} style={{ position: 'absolute', left: 24, bottom: 0 }}>{firstMonth(dates)}</T>
        <T lh={20} c={C.soft} style={{ position: 'absolute', right: 24, bottom: 0 }}>Today</T>
      </Road>
      {next ? (
        <Animated.View testID="back-next" style={[{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, marginTop: 24, padding: 16, borderRadius: 24, backgroundColor: C.card }, still ? null : { animationName: { from: { opacity: 0, transform: [{ translateY: 24 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } }, animationDuration: 500, animationDelay: 250, animationFillMode: 'backwards', animationTimingFunction: EASE }]}>
          <View style={{ flex: 1 }}>
            <T lh={20} c={C.soft}>Up next</T>
            <T s={28} w={800} lh={32} ls={-0.04} numberOfLines={2}>{next.name}</T>
          </View>
          {next.week ? <T w={600} lh={28} c={C.soft}>{next.week}</T> : null}
        </Animated.View>
      ) : null}
    </Step>
  );
}
