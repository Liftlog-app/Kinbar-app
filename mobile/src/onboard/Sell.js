import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, cubicBezier, useAnimatedReaction, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { buzz, tap } from '../device/haptics';
import { OUT4, Step } from './frame';
import { longD, plural } from './model';
import { Btn, C, EASE, H, Quiet, T } from './parts';
import { Road } from './Road';
import { PRICE, endsOn, remindOn } from './trial';

// The free trial, its reminder and the end of it. Built, but not shown yet: see trial.js.
const FEATHER = 'M49.36 16C60.41 24.93 69.45 38.56 69.25 50.45L47.97 51.84 64.59 62.27C58.96 69.35 50.5 73.05 40.35 73.32L35.62 84 30.75 82.69Z';
const Mark = ({ size, color }) => <Svg width={size} height={size} viewBox="0 0 100 100"><Path d={FEATHER} fill={color} /></Svg>;
const Icon = ({ d, box, color }) => (
  <Svg width={20} height={20} viewBox="0 0 20 20">
    {box ? <Rect x={2.5} y={4.5} width={15} height={11} rx={2.5} fill="none" stroke={color} strokeWidth={2} /> : null}
    <Path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);
// linear-gradient(150deg, …) over a w × h box, as two points.
const slope = (w, h, deg) => {
  const a = (deg * Math.PI) / 180;
  const [x, y] = [Math.sin(a), -Math.cos(a)];
  const l = (Math.abs(w * x) + Math.abs(h * y)) / 2;
  return { gradientUnits: 'userSpaceOnUse', x1: w / 2 - x * l, y1: h / 2 - y * l, x2: w / 2 + x * l, y2: h / 2 + y * l };
};

function Bill({ yearly, onPick, tight, top }) {
  const one = (y, name, price, sub) => {
    const on = yearly === y;
    return (
      <Pressable onPress={() => { if (!on) { tap(); onPick(y); } }} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${name}, ${price}, ${sub}`} testID={y ? 'bill-year' : 'bill-month'} style={({ pressed }) => ({ flex: 1, paddingVertical: tight ? 8 : 14, paddingHorizontal: 16, borderRadius: 20, backgroundColor: on ? '#1f1f1e' : C.card, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 20, borderWidth: on ? 2 : 1, borderColor: on ? C.ink : '#333' }]} />
        {y ? <View style={{ position: 'absolute', right: 12, top: -12, height: 24, paddingHorizontal: 10, borderRadius: 12, backgroundColor: C.ink, justifyContent: 'center' }}><T s={12} w={700} lh={16} c="#0c0c0b">{PRICE.save}</T></View> : null}
        <T lh={20} c={C.soft}>{name}</T>
        <T s={20} w={800} lh={28} ls={-0.03}>{price}</T>
        <T lh={20} num="proportional" c={C.soft}>{sub}</T>
      </Pressable>
    );
  };
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="How you pay" style={{ flexDirection: 'row', gap: 12, marginTop: top }}>
      {one(true, 'Yearly', PRICE.year, `${PRICE.yearMonthly} a month`)}
      {one(false, 'Monthly', PRICE.month, 'Every month')}
    </View>
  );
}
const Fine = ({ children, style }) => <T s={12} lh={16} c={C.soft} center accessibilityLiveRegion="polite" testID="fine" textBreakStrategy="balanced" style={[{ marginTop: 12 }, style]}>{children}</T>;

// The pass: name of the plan on top, how long it runs underneath.
function Pass({ name, line, size, still }) {
  const [box, setBox] = useState(null);
  const h = { tall: 232, mid: 156, small: 112 }[size];
  const f = { tall: [280, -40, -24], mid: [176, -12, -12], small: [136, -8, -12] }[size];
  const pad = { tall: [20, 24], mid: [16, 20], small: [12, 16] }[size];
  return (
    <Animated.View onLayout={(e) => setBox(e.nativeEvent.layout)} style={[{ height: h, paddingVertical: pad[0], paddingHorizontal: pad[1], borderRadius: 24, overflow: 'hidden', backgroundColor: '#ebebe5' }, still ? null : { animationName: { from: { opacity: 0, transform: [{ perspective: 700 }, { translateY: 48 }, { rotateX: '-24deg' }, { scale: 0.94 }] }, to: { opacity: 1, transform: [{ perspective: 700 }, { translateY: 0 }, { rotateX: '0deg' }, { scale: 1 }] } }, animationDuration: 700, animationTimingFunction: EASE, animationFillMode: 'backwards' }]}>
      {box ? (
        <Svg style={StyleSheet.absoluteFill} width={box.width} height={h}>
          <Defs><LinearGradient id="pass" {...slope(box.width, h, 150)}><Stop offset="0" stopColor="#fff" /><Stop offset="0.6" stopColor="#e6e6df" /><Stop offset="1" stopColor="#cfcfc6" /></LinearGradient></Defs>
          <Rect width={box.width} height={h} fill="url(#pass)" />
        </Svg>
      ) : null}
      <View pointerEvents="none" style={{ position: 'absolute', right: f[1], top: f[2] }}><Mark size={f[0]} color="#0c0c0b" /></View>
      <T w={600} lh={20} c="#4a4a46" testID="trial-plan">{name}</T>
      <View style={{ flex: 1 }} />
      <T s={size === 'tall' ? 40 : 28} w={800} lh={size === 'tall' ? 40 : 32} ls={-0.04} c="#0c0c0b" accessibilityRole="header" maxFontSizeMultiplier={1.2}>{size === 'tall' ? '14 days\nfree' : '14 days free'}</T>
      <T w={600} lh={20} c="#4a4a46" style={{ marginTop: 8 }} num="proportional" maxFontSizeMultiplier={1.1} testID="trial-length">{line}</T>
      {box && !still ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateX: '-110%' }], animationName: { from: { transform: [{ translateX: '-110%' }] }, to: { transform: [{ translateX: '110%' }] } }, animationDuration: 1000, animationDelay: 550, animationTimingFunction: 'ease-in-out' }]}>
          <Svg width={box.width} height={h}>
            <Defs><LinearGradient id="glint" {...slope(box.width, h, 105)}><Stop offset="0.4" stopColor="#fff" stopOpacity="0" /><Stop offset="0.5" stopColor="#fff" stopOpacity="0.6" /><Stop offset="0.6" stopColor="#fff" stopOpacity="0" /></LinearGradient></Defs>
            <Rect width={box.width} height={h} fill="url(#glint)" />
          </Svg>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

//   name, line   what the pass says about their plan
export function Trial({ name, line, today, onStart, onClose, busy, still }) {
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const size = win.height <= 720 ? 'small' : win.height <= 880 ? 'mid' : 'tall';
  const tall = size === 'tall';
  const [yearly, setYearly] = useState(true);
  const dot = tall ? 40 : 36;
  const steps = [
    ['Your plan starts', 'Today', 'M4 10.5l4 4 8-9'],
    ['We remind you', longD(remindOn(today)), 'M5 8a5 5 0 0110 0c0 5 2 6 2 6H3s2-1 2-6M8.5 17h3'],
    ['First payment', longD(endsOn(today)), 'M2.5 8.5h15', true],
  ];
  return (
    <View style={{ flex: 1 }}>
      <Step
        testID="step-trial"
        top={size === 'small' ? 50 : 58}
        contentStyle={{ paddingBottom: tall ? 16 : 8 }}
        dockStyle={tall ? null : { paddingTop: 8, ...(size === 'small' ? { paddingBottom: 12 + insets.bottom } : null) }}
        dock={
          <>
            <Btn label="Start free trial" disabled={busy} onPress={() => onStart(yearly ? 'year' : 'month')} testID="trial-start" />
            <Fine style={size === 'small' ? { marginTop: 8 } : null}>{`$0 today. Then ${yearly ? `${PRICE.year} a year` : `${PRICE.month} a month`}, renews until you cancel in Google Play.`}</Fine>
          </>
        }
      >
        <Pass name={name} line={line} size={size} still={still} />
        <View style={{ marginTop: { tall: 32, mid: 16, small: 12 }[size] }}>
          {steps.map(([a, b, d, card], i) => (
            <Animated.View key={a} style={[{ minHeight: i === 2 ? (size === 'small' ? 40 : 44) : { tall: 64, mid: 48, small: 44 }[size], paddingLeft: 56 }, still ? null : { animationName: { from: { opacity: 0, transform: [{ translateY: 12 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } }, animationDuration: 500, animationDelay: 200 + i * 80, animationFillMode: 'backwards', animationTimingFunction: EASE }]}>
              <View style={{ position: 'absolute', left: 0, top: 2, width: dot, height: dot, borderRadius: 20, backgroundColor: i ? C.key : C.ink, alignItems: 'center', justifyContent: 'center' }}><Icon d={d} box={card} color={i ? C.ink : '#0c0c0b'} /></View>
              {tall && i < 2 ? <View style={{ position: 'absolute', left: 19, top: 46, width: 2, height: 16, borderRadius: 1, backgroundColor: '#3a3a37' }} /> : null}
              <T s={16} w={700} lh={22} ls={-0.01}>{a}</T>
              <T lh={20} c={C.soft}>{b}</T>
            </Animated.View>
          ))}
        </View>
        <Bill yearly={yearly} onPick={setYearly} tight={size === 'small'} top={{ tall: 36, mid: 24, small: 20 }[size]} />
      </Step>
      <Pressable onPress={() => { tap(); onClose(); }} accessibilityRole="button" accessibilityLabel="Close" testID="trial-close" style={({ pressed }) => ({ position: 'absolute', zIndex: 2, top: insets.top + 10, right: 12, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? C.key : 'transparent' })}>
        <Svg width={16} height={16} viewBox="0 0 16 16"><Path d="M2 2l12 12M14 2L2 14" stroke={C.soft} strokeWidth={2} strokeLinecap="round" /></Svg>
      </Pressable>
    </View>
  );
}

// The reminder itself, on their lock screen.
export function Remind({ today, onOn, onLater, still }) {
  const small = useWindowDimensions().height <= 720;
  return (
    <Step
      testID="step-remind"
      scroll={false}
      top={small ? 32 : 34}
      contentStyle={{ paddingBottom: 0 }}
      dock={
        <>
          <Btn label="Turn on notifications" onPress={onOn} testID="remind-on" />
          <Quiet label="Not now" onPress={onLater} testID="remind-later" />
        </>
      }
    >
      <H>We’ll remind you before you pay</H>
      <View style={{ flex: 1, marginTop: small ? 16 : 32, marginHorizontal: -24, overflow: 'hidden' }}>
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ position: 'absolute', top: 0, left: '50%', marginLeft: -143, width: 286, height: 600, borderRadius: 48, overflow: 'hidden', alignItems: 'center', paddingTop: 20 }}>
          <Svg style={StyleSheet.absoluteFill} width={286} height={600}>
            <Defs><LinearGradient id="lock" gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={0} y2={380}><Stop offset="0" stopColor="#232322" /><Stop offset="1" stopColor="#0c0c0b" /></LinearGradient></Defs>
            <Rect width={286} height={600} fill="url(#lock)" />
            <Rect x={5} y={5} width={276} height={590} rx={43} fill="none" stroke="#000" strokeWidth={6} />
            <Rect x={1} y={1} width={284} height={598} rx={47} fill="none" stroke="#3f3f3c" strokeWidth={2} />
          </Svg>
          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: '#000', marginBottom: 36 }} />
          <T s={16} w={600} lh={24} c="#c9c9c4" maxFontSizeMultiplier={1.2}>{longD(remindOn(today))}</T>
          <T s={80} w={700} lh={84} ls={-0.05} maxFontSizeMultiplier={1}>9:41</T>
        </View>
        <Animated.View style={[{ position: 'absolute', zIndex: 1, left: 24, right: 24, top: small ? 180 : 212, padding: 16, borderRadius: 24, backgroundColor: '#30302e', borderWidth: 1, borderColor: '#4a4a46', flexDirection: 'row', gap: 12, alignItems: 'center', elevation: 12, shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 20, shadowOffset: { width: 0, height: 16 } }, still ? null : { animationName: { from: { opacity: 0, transform: [{ translateY: -72 }, { scale: 0.92 }] }, to: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] } }, animationDuration: 700, animationDelay: 450, animationFillMode: 'backwards', animationTimingFunction: cubicBezier(0.2, 1.25, 0.35, 1) }]}>
          <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}><Mark size={44} color={C.ink} /></View>
          <View style={{ flex: 1 }}>
            <T s={16} w={700} lh={22}>Your trial ends in 2 days</T>
            <T lh={20} c="#c9c9c4" testID="remind-line">{`You pay nothing until ${longD(endsOn(today))}.`}</T>
          </View>
        </Animated.View>
        <Svg pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }} width="100%" height={96}>
          <Defs><LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#000" stopOpacity="0" /><Stop offset="1" stopColor="#000" /></LinearGradient></Defs>
          <Rect width="100%" height={96} fill="url(#fade)" />
        </Svg>
      </View>
    </Step>
  );
}

// Day 15, only for someone who cancelled: their own two weeks, and the road that is left.
//   state   up (gain) | flat (sessions) | idle (hardly trained); see endedState in trial.js
//   weeks   how long their plan is      end   'Meet day' | 'Max test' | 'Last week'
//   onKeep(period)  resolves true once Google Play confirms; onHistory: look and export only
export function Ended({ state, gain, unit, sessions, weeks, end, onKeep, onDone, onHistory, still }) {
  const win = useWindowDimensions();
  const small = win.height <= 720;
  const [yearly, setYearly] = useState(true);
  const [n, setN] = useState(0);
  const [done, setDone] = useState(null); // null | 'here' | 'full'
  const [busy, setBusy] = useState(false);
  const [w, setW] = useState(win.width);
  const [lw, setLw] = useState(0);
  const cut = state === 'idle' ? 0 : Math.max(0.16, Math.min(0.4, 2 / Math.max(3, weeks)));
  // Someone with no gain yet gets a flat start, never an invented climb.
  const Y = useMemo(() => {
    const b = (q) => 0.1 + 0.8 * Math.pow(q, 1.15) + 0.035 * Math.sin(q * 13) * (1 - q);
    return Array.from({ length: 141 }, (_, i) => {
      const x = i / 140;
      if (state !== 'flat') return b(x);
      return x < cut ? 0.1 + 0.012 * Math.sin((x / cut) * 9) : 0.1 + (b(x) - 0.1) * Math.pow((x - cut) / (1 - cut), 0.35);
    });
  }, [state, cut]);
  const p = useSharedValue(0);
  const q = useSharedValue(0); // the number counts with it
  const pop = useSharedValue(1);
  const rest = useSharedValue(0);
  const goal = state === 'up' ? gain : sessions;
  useAnimatedReaction(() => Math.round(goal * q.get()), (v, was) => { if (v !== was) scheduleOnRN(setN, v); }, [goal]);
  const timer = useRef(null);
  useEffect(() => {
    if (still) {
      p.set(cut); q.set(1); rest.set(1); setDone('here');
      return undefined;
    }
    const ms = state === 'idle' ? 300 : 1300;
    const o = { duration: ms, easing: (x) => { 'worklet'; return 1 - Math.pow(1 - x, 1.6); } };
    p.set(withDelay(300, withTiming(cut, o)));
    q.set(withDelay(300, withTiming(1, o)));
    timer.current = setTimeout(() => {
      setDone('here');
      buzz(12);
      pop.set(0);
      pop.set(withTiming(1, { duration: 420, easing: Easing.linear }));
      rest.set(withTiming(1, { duration: 900, easing: OUT4 }));
    }, 300 + ms);
    return () => clearTimeout(timer.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const grown = useAnimatedStyle(() => { const x = 1 - Math.pow(1 - pop.get(), 4); return { transform: [{ scale: x < 1 ? 1 + 0.1 * (1 - x) * Math.cos(x * 7) : 1 }] }; });
  const keep = async () => {
    if (busy) return;
    setBusy(true);
    const ok = await onKeep(yearly ? 'year' : 'month');
    if (!ok) { setBusy(false); return; }
    rest.set(1);
    setDone(null);
    p.set(still ? 1 : withTiming(1, { duration: 1500, easing: (x) => { 'worklet'; return 1 - Math.pow(1 - x, 1.8); } }));
    timer.current = setTimeout(() => { setDone('full'); buzz([10, 30, 24]); onDone(); }, still ? 0 : 1500);
  };
  const big = { s: small ? 56 : 72, w: 800, lh: small ? 60 : 76, ls: -0.055, maxFontSizeMultiplier: 1.1, numberOfLines: 1 };
  const unitT = (x) => <T s={28} w={800} ls={-0.04} c={state === 'up' ? C.gain : C.ink} maxFontSizeMultiplier={1.1}><T s={28} ls={0.04} maxFontSizeMultiplier={1.1}> </T>{x}</T>;
  const x = 24 + cut * (w - 48);
  return (
    <Step
      testID="step-ended"
      top={small ? 28 : 38}
      contentStyle={{ paddingBottom: small ? 8 : 16 }}
      dockStyle={small ? { paddingTop: 8 } : null}
      dock={
        <>
          <Btn label={state === 'idle' ? 'Start my plan' : 'Keep going'} disabled={busy} onPress={keep} testID="ended-keep" />
          <Fine>{`${yearly ? `${PRICE.year} today, then every year` : `${PRICE.month} today, then every month`} until you cancel in Google Play.`}</Fine>
          <Quiet label="Just see my history" onPress={onHistory} testID="ended-history" />
        </>
      }
    >
      <T s={16} lh={24} c={C.soft}>Your free trial has ended</T>
      <Animated.View style={[{ marginTop: small ? 4 : 8, transformOrigin: 'left' }, grown]}>
        <T {...big} c={state === 'up' ? C.gain : C.ink} testID="ended-number">{state === 'idle' ? 'Day 1' : <>{state === 'up' ? `+${n}` : n}{unitT(state === 'up' ? unit : plural(sessions, 'session').replace(/^\d+ /, ''))}</>}</T>
      </Animated.View>
      <T s={16} lh={24} num="proportional" c={C.soft} style={{ marginTop: 4 }}>{{ up: 'on your total in 14 days', flat: 'done in your first 14 days', idle: 'Your plan starts fresh from today' }[state]}</T>
      <Road Y={Y} p={p} cut={cut} color={state === 'up' ? C.gain : C.ink} tint={0.28} rest restOn={rest} done={done} low={12} high={28} onSize={setW} label={{ up: 'Your total has climbed for 14 days. The road to the end of your plan is still ahead.', flat: 'You trained for 14 days. The climb is still ahead.', idle: 'Your plan, from today to the end.' }[state]} style={{ marginTop: small ? 8 : 16, ...(small ? { minHeight: 88 } : null) }}>
        <T lh={20} num="proportional" w={600} onLayout={(e) => setLw(e.nativeEvent.layout.width)} style={{ position: 'absolute', left: Math.max(24, x - lw / 2), bottom: 0 }}>{state === 'idle' ? 'Today' : 'Day 14'}</T>
        <T lh={20} w={done === 'full' ? 600 : 500} c={done === 'full' ? C.ink : C.soft} style={{ position: 'absolute', right: 24, bottom: 0 }}>{end}</T>
      </Road>
      <Bill yearly={yearly} onPick={setYearly} tight={small} top={small ? 20 : 28} />
    </Step>
  );
}
