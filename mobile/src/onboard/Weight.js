import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { cancelAnimation, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Canvas, Picture, Skia, createPicture } from '@shopify/react-native-skia';
import { GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { tap } from '../device/haptics';
import { LB } from '../plan/scores';
import { CLASSES } from '../setup/model';
import { num } from './model';
import { useDrag } from './drag';
import { OUT4, Step } from './frame';
import { Btn, C, H, Seg, T, useStable } from './parts';
import { useSkFont } from './skFont';

export const LIMITS = { kg: [35, 200], lb: [77, 440] };
const start = (unit) => (unit === 'kg' ? 80 : 175); // where the ruler rests before you answer
const px = (unit) => { 'worklet'; return unit === 'kg' ? 10 : 10 * LB; }; // 10 px a kilo
export const capOf = (kg, unit) => (unit === 'kg' ? kg : Math.round((kg / LB) * 2) / 2); // a class limit in your unit
export const classAt = (v, unit, sex) => {
  const i = CLASSES[sex].findIndex((c) => v <= capOf(c, unit));
  return i < 0 ? CLASSES[sex].length : i;
};
export function classLine(bw, unit, sex) {
  const v = num(bw);
  if (!v) return 'Drag or type';
  const list = CLASSES[sex];
  const i = classAt(v, unit, sex);
  const plus = i === list.length ? '+' : '';
  const k = list[Math.min(i, list.length - 1)];
  return unit === 'kg' ? `${k}${plus} kg class` : `${capOf(k, unit)}${plus} lb class (${k}${plus} kg)`;
}
const clamp = (v, unit) => { 'worklet'; return Math.round(Math.max(LIMITS[unit][0], Math.min(LIMITS[unit][1], v)) * 2) / 2; };

const RH = 112;
const Ruler = React.memo(function Ruler({ pos, on, unit, sex, w }) {
  const font = useSkFont(600, 12);
  const paint = useMemo(() => {
    const p = Skia.Paint();
    p.setAntiAlias(true);
    p.setStrokeCap(1);
    return p;
  }, []);
  const col = useMemo(() => Object.fromEntries(Object.entries({ bar: C.seg, lit: '#4a4a47', small: '#4a4a47', big: '#8a8a85', label: C.mute }).map(([k, v]) => [k, Skia.Color(v)])), []);
  const bars = useMemo(() => {
    const E = [...CLASSES[sex], 220];
    return E.map((c, i) => {
      const a = i ? E[i - 1] : 20;
      const last = i === E.length - 1;
      return { x: a * 10 + 2, w: (c - a) * 10 - 4, at: i ? (last ? (a + 8) * 10 : (a + c) * 5) : (c - 7) * 10, text: last ? `${capOf(a, unit)}+` : String(capOf(c, unit)) };
    });
  }, [unit, sex]);
  // Each bar's own light, so the class you pass fades up while the last one fades down.
  const glow = useSharedValue({ was: -1, is: -1 });
  const glowT = useSharedValue(1);
  useEffect(() => {
    glow.set({ was: glow.get().is, is: on });
    glowT.set(0);
    glowT.set(withTiming(1, { duration: 200 }));
  }, [on, glow, glowT]);
  const kgOf = unit === 'kg' ? 1 : LB;
  const by = unit === 'kg' ? 1 : 5;
  const every = unit === 'kg' ? 5 : 10;
  const picture = useDerivedValue(() => {
    const x0 = w / 2 - pos.get() * kgOf * 10;
    const { was, is } = glow.get();
    const t = glowT.get();
    return createPicture((c) => {
      bars.forEach((b, i) => {
        if (x0 + b.x > w || x0 + b.x + b.w < 0) return;
        const r = Skia.RRectXY(Skia.XYWHRect(x0 + b.x, 40, b.w, 24), 6, 6);
        paint.setStyle(0);
        paint.setColor(col.bar);
        c.drawRRect(r, paint);
        const lit = i === is ? t : i === was ? 1 - t : 0;
        if (lit > 0) {
          paint.setColor(col.lit);
          paint.setAlphaf(lit);
          c.drawRRect(r, paint);
        }
        if (font) {
          paint.setColor(col.label);
          c.drawText(b.text, x0 + b.at - font.getTextWidth(b.text) / 2, 88, paint, font);
        }
      });
      paint.setStyle(1);
      paint.setStrokeWidth(2);
      const lo = unit === 'kg' ? 25 : 60;
      const hi = unit === 'kg' ? 215 : 470;
      const from = Math.max(lo, Math.floor(-x0 / (kgOf * 10) / by) * by);
      for (let n = from; n <= hi; n += by) {
        const x = x0 + n * kgOf * 10;
        if (x > w) break;
        const five = n % every === 0;
        paint.setColor(five ? col.big : col.small);
        c.drawLine(x, five ? 14 : 22, x, 32, paint);
      }
    }, { width: w, height: RH });
  }, [w, unit, bars, font]);
  return (
    <View style={{ height: RH }} pointerEvents="none">
      <Canvas style={{ width: w, height: RH }}><Picture picture={picture} /></Canvas>
      <View style={{ position: 'absolute', left: w / 2 - 2, top: 0, width: 4, height: 64, borderRadius: 2, backgroundColor: C.ink }} />
    </View>
  );
});

const Key = ({ label, children, onPress, bg = C.key, style, testID }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={({ pressed }) => [{ borderRadius: 16, backgroundColor: pressed && bg === C.key ? '#3a3a37' : bg, alignItems: 'center', justifyContent: 'center' }, style]}>
    {children}
  </Pressable>
);

// What a key does to the typed text. `fresh` is the first key after the pad opens: it replaces.
export function typeKey(value, k, { step, fresh }) {
  if (k === '+' || k === '-') return String(Math.max(0, Math.round((num(value) + (k === '+' ? step : -step)) * 10) / 10) || '');
  const v = fresh ? '' : value;
  if (k === 'del') return v.slice(0, -1);
  if (k === '.') return v.includes('.') ? v : `${v || '0'}.`;
  return `${v}${k}`.slice(0, 5);
}

// Slides up over the dock. The ruler stays above it.
function Pad({ up, step, onKey, onHeight, small }) {
  const insets = useSafeAreaInsets();
  const kh = small ? 44 : 52;
  const gap = small ? 4 : 8;
  const h = useSharedValue(400);
  const t = useSharedValue(0);
  useEffect(() => { t.set(withTiming(up ? 1 : 0, { duration: 300, easing: OUT4 })); }, [up, t]);
  const move = useAnimatedStyle(() => {
    const at = { transform: [{ translateY: h.get() * (1 - t.get()) }], opacity: t.get() > 0 ? 1 : 0 };
    return t.get() >= 1 ? { ...at, zIndex: 3 } : at; // tells the layout tree where the keys are; see Sheet
  });
  const num1 = (k) => <Key key={k} label={k} onPress={() => onKey(k)} testID={`pad-${k}`} style={{ flex: 1, height: kh }}><T s={20} w={600} maxFontSizeMultiplier={1.2}>{k}</T></Key>;
  const rows = [['1', '2', '3', '-'], ['4', '5', '6', '+']];
  return (
    <Animated.View
      onLayout={(e) => { h.set(e.nativeEvent.layout.height); onHeight(e.nativeEvent.layout.height); }}
      pointerEvents={up ? 'auto' : 'none'}
      accessibilityElementsHidden={!up}
      importantForAccessibility={up ? 'auto' : 'no-hide-descendants'}
      testID="setup-pad"
      style={[{ position: 'absolute', zIndex: 3, left: 0, right: 0, bottom: 0, paddingTop: small ? 8 : 12, paddingHorizontal: small ? 12 : 16, paddingBottom: (small ? 12 : 20) + insets.bottom, gap, backgroundColor: C.card, borderTopLeftRadius: 24, borderTopRightRadius: 24 }, move]}
    >
      {rows.map((r) => (
        <View key={r[0]} style={{ flexDirection: 'row', gap }}>
          {r.map((k) => (/\d/.test(k) ? num1(k) : (
            <Key key={k} label={`${k === '+' ? 'Add' : 'Take off'} ${step}`} onPress={() => onKey(k)} testID={`pad-${k}`} style={{ flex: 1, height: kh }}><T w={600} c={C.soft} maxFontSizeMultiplier={1.2}>{`${k === '+' ? '+' : '−'}${step}`}</T></Key>
          )))}
        </View>
      ))}
      <View style={{ flexDirection: 'row', gap }}>
        <View style={{ flex: 3, gap }}>
          <View style={{ flexDirection: 'row', gap }}>{['7', '8', '9'].map(num1)}</View>
          <View style={{ flexDirection: 'row', gap }}>
            {num1('.')}
            {num1('0')}
            <Key label="Delete" onPress={() => onKey('del')} testID="pad-del" style={{ flex: 1, height: kh }}>
              <Svg width={24} height={18} viewBox="0 0 24 18"><Path d="M8 1h13a2 2 0 012 2v12a2 2 0 01-2 2H8L1 9zM12 6l6 6M18 6l-6 6" fill="none" stroke={C.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /></Svg>
            </Key>
          </View>
        </View>
        <Key label="Done" bg={C.lime} onPress={() => onKey('ok')} testID="pad-ok" style={{ flex: 1, minWidth: 0 }}><T s={16} w={600} c={C.onLime} maxFontSizeMultiplier={1.2}>Done</T></Key>
      </View>
    </Animated.View>
  );
}

// ref.back() puts the pad away first.
export const Weight = React.forwardRef(function Weight({ bw: given, sex, unit, still, onBw, onSex, onNext }, ref) {
  const [bw, setBw] = useState(given); // moves with the ruler; the rest of setup hears once it rests
  const win = useWindowDimensions();
  const small = win.height <= 720;
  const W = win.width;
  const [typing, setTyping] = useState(false);
  const [padH, setPadH] = useState(276);
  const fresh = useRef(true);
  const v = num(bw);
  const rest = v ? Math.max(LIMITS[unit][0], Math.min(LIMITS[unit][1], v)) : start(unit);
  const pos = useSharedValue(rest);
  const glide = (to, ms, wait = 0) => {
    const go = withTiming(to, { duration: ms, easing: OUT4 });
    pos.set(still ? to : wait ? withDelay(wait, go) : go);
  };
  useEffect(() => {
    if (still) return;
    pos.set(rest - (unit === 'kg' ? 14 : 30));
    glide(rest, 620, 120);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  React.useImperativeHandle(ref, () => ({ back: () => { if (!typing) return false; setTyping(false); return true; } }));
  const last = useRef(bw);
  const put = (n) => {
    const s = String(clamp(n, unit));
    if (s !== last.current) setBw(s);
    last.current = s;
  };
  const save = () => { if (last.current !== given) onBw(last.current); };
  const key = (k) => {
    if (k === 'ok') {
      tap();
      setTyping(false);
      return;
    }
    tap();
    const s = typeKey(bw, k, { step: 0.5, fresh: fresh.current });
    fresh.current = false;
    last.current = s;
    setBw(s);
    onBw(s);
    if (num(s)) glide(Math.max(LIMITS[unit][0], Math.min(LIMITS[unit][1], num(s))), 320);
  };
  // Dragging: every half step it passes is said, once a frame at most.
  const from = useSharedValue(0);
  const live = useSharedValue(false);
  const frame = useRef(null);
  const heard = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const say = useStable((n) => {
    heard.current = n;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => put(heard.current));
  });
  useAnimatedReaction(() => (live.get() ? clamp(pos.get(), unit) : null), (n, was) => { if (n !== null && n !== was) scheduleOnRN(say, n); }, [unit]);
  const held = useStable(() => setTyping(false));
  const rest_ = useStable((n) => { cancelAnimationFrame(frame.current); put(n); save(); });
  const drag = useDrag({
    grab: () => {
      'worklet';
      cancelAnimation(pos);
      from.set(pos.get());
      scheduleOnRN(held);
    },
    move: (by) => {
      'worklet';
      live.set(true);
      pos.set(Math.max(LIMITS[unit][0], Math.min(LIMITS[unit][1], from.get() - by / px(unit))));
    },
    let_: ({ tap: tapped, v: speed, at }) => {
      'worklet';
      live.set(false);
      const p = pos.get();
      const fling = speed * 140;
      const to = clamp(tapped ? p + (at - W / 2) / px(unit) : p - fling / px(unit), unit);
      pos.set(still ? to : withTiming(to, { duration: tapped || fling ? 420 : 120, easing: OUT4 }));
      scheduleOnRN(rest_, to);
    },
  });
  const bump = (d) => {
    const to = clamp((v || pos.get()) + d, unit);
    put(to);
    save();
    glide(to, 120);
  };
  const next = useStable(onNext);
  return (
    <View style={{ flex: 1 }}>
      <Step testID="step-weight" contentStyle={typing ? { paddingBottom: padH } : null} dock={typing ? null : <Btn label="Next" onPress={next} testID="setup-next" />}>
        <H testID="setup-question">What do you weigh?</H>
        {typing ? null : <T s={16} lh={22} c={C.soft} style={{ marginTop: 8 }}>Optional</T>}
        <Pressable
          onPress={() => { fresh.current = true; setTyping(true); }}
          accessibilityRole="button"
          accessibilityLabel={v ? `Bodyweight, ${bw} ${unit}. Type a number` : 'Type your bodyweight'}
          testID="setup-bw"
          style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: small ? (typing ? 8 : 24) : 48, minHeight: 56 }}
        >
          <T s={40} w={800} lh={56} ls={-0.04} c={bw ? (typing && fresh.current ? C.lime : C.ink) : '#4a4a47'} maxFontSizeMultiplier={1.2} testID="setup-bw-value">{bw || '0'}</T>
          {typing ? <Animated.View key="caret" style={{ width: 2, height: 36, borderRadius: 1, backgroundColor: C.lime, alignSelf: 'center', marginLeft: -6, animationName: { '0%': { opacity: 1 }, '50%': { opacity: 1 }, '51%': { opacity: 0 }, '100%': { opacity: 0 } }, animationDuration: 1100, animationIterationCount: 'infinite' }} /> : null}
          <T s={20} w={600} c={C.soft} maxFontSizeMultiplier={1.2}>{unit}</T>
        </Pressable>
        <T s={16} lh={24} c={C.soft} center style={{ marginTop: 4, minHeight: 24 }} accessibilityLiveRegion="polite" testID="setup-class">{classLine(bw, unit, sex)}</T>
        <GestureDetector gesture={drag}>
          <View
            collapsable={false}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel="Bodyweight"
            accessibilityValue={{ text: v ? `${bw} ${unit}` : 'Not set' }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) => bump(e.nativeEvent.actionName === 'increment' ? 0.5 : -0.5)}
            testID="setup-bw-ruler"
            style={{ height: RH, marginHorizontal: -24, marginTop: small && typing ? 8 : 24, overflow: 'hidden' }}
          >
            <Ruler pos={pos} on={v ? classAt(v, unit, sex) : -1} unit={unit} sex={sex} w={W} />
          </View>
        </GestureDetector>
        {typing ? null : <Seg items={[['M', 'Male'], ['F', 'Female']]} value={sex} onPick={onSex} label="Sex" prefix="setup-sex-" h={52} style={{ marginTop: small ? 16 : 32 }} />}
      </Step>
      <Pad up={typing} step={0.5} onKey={key} onHeight={setPadH} small={small} />
    </View>
  );
});
