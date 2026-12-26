import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Canvas, Picture, Skia, createPicture } from '@shopify/react-native-skia';
import { GestureDetector } from 'react-native-gesture-handler';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { buzz, tap } from '../device/haptics';
import { setLine, toUnit } from '../transfer/model';
import { LIFTS, PLATES, fmtN, num } from './model';
import { useDrag } from './drag';
import { OUT4, OwnRow, Step } from './frame';
import { Btn, C, Count, EASE, H, Seg, T, useStable } from './parts';
import { useSkFont } from './skFont';

// Best lifts, one at a time on a curved ruler. Every number here is the design's own.
const TICK = 14; // px between steps
const RAD = 440; // how curved the ruler is
export const BEGIN = { kg: { Squat: 100, Bench: 60, Deadlift: 120 }, lb: { Squat: 225, Bench: 135, Deadlift: 275 } };
export const stepOf = (unit) => { 'worklet'; return unit === 'lb' ? 5 : 2.5; };
export const topOf = (unit) => { 'worklet'; return unit === 'lb' ? 1200 : 550; };
export const snapTo = (v, unit) => { 'worklet'; return Math.max(stepOf(unit), Math.min(topOf(unit), Math.round(v / stepOf(unit)) * stepOf(unit))); };
export const platesIn = (v, unit) => PLATES[unit].filter((p) => p <= v).length;
// The next lift with no number, looking past the one you're on, or -1.
export const nextEmpty = (v, cur) => [1, 2].map((d) => (cur + d) % 3).find((i) => !v[i]) ?? -1;
const LIN = { easing: Easing.linear };

// The ruler itself, redrawn on the UI thread as `pos` moves.
const Ruler = React.memo(function Ruler({ pos, sway, set, unit, w, h }) {
  const font = useSkFont(600, 12);
  const st = stepOf(unit);
  const top = topOf(unit);
  const big = unit === 'lb' ? 5 : 4;
  const paint = useMemo(() => {
    const p = Skia.Paint();
    p.setAntiAlias(true);
    p.setStrokeCap(1); // round
    return p;
  }, []);
  const colors = useMemo(() => Object.fromEntries(Object.entries({ ink: C.ink, on: '#a9a9a3', big: '#6c6c67', small: '#3d3d3a', label: C.mute }).map(([k, v]) => [k, Skia.Color(v)])), []);
  const picture = useDerivedValue(() => {
    const at = (pos.get() + sway.get()) / st;
    const lit = set.get();
    return createPicture((c) => {
      const mid = w / 2;
      const Y = h - 80;
      const line = (x1, y1, x2, y2, col, width, alpha) => {
        paint.setColor(col);
        paint.setAlphaf(alpha);
        paint.setStyle(1); // stroke
        paint.setStrokeWidth(width);
        c.drawLine(x1, y1, x2, y2, paint);
      };
      for (let n = Math.max(0, Math.floor(at - mid / TICK) - 3); n <= Math.min(top / st, at + mid / TICK + 3); n++) {
        const a = ((n - at) * TICK) / RAD;
        const sn = Math.sin(a);
        const cs = Math.cos(a);
        const d = Math.abs(RAD * sn);
        const edge = Math.max(0, 1 - Math.pow(d / mid, 3));
        if (edge <= 0) continue;
        const five = n % big === 0;
        const H2 = (five ? 22 : 12) + Math.exp((-d * d) / 2600) * 26;
        const on = a <= 0 && lit;
        const col = on ? (five ? colors.ink : colors.on) : five ? colors.big : colors.small;
        line(mid + RAD * sn, Y + RAD - RAD * cs, mid + (RAD + H2) * sn, Y + RAD - (RAD + H2) * cs, col, five ? 3 : 2, edge);
        if (five && d > 18 && font) {
          const v = n * st;
          const s = v >= 1000 ? `1,${String(v - 1000).padStart(3, '0')}` : String(v);
          paint.setColor(colors.label);
          paint.setAlphaf(edge);
          paint.setStyle(0); // fill
          c.save();
          c.translate(mid + (RAD - 24) * sn, Y + RAD - (RAD - 24) * cs);
          c.rotate((a * 180) / Math.PI, 0, 0);
          c.drawText(s, -font.getTextWidth(s) / 2, 4, paint, font);
          c.restore();
        }
      }
      line(mid, Math.max(3, Y - 66), mid, Y + 12, colors.ink, 5, 1);
    }, { width: w, height: h });
  }, [w, h, unit, font]);
  return <Canvas style={{ width: w, height: h }} pointerEvents="none"><Picture picture={picture} /></Canvas>;
});

const Round = React.memo(function Round({ d, label, onPress, testID, size }) {
  const [down, setDown] = useState(false);
  return (
    <Animated.View style={{ width: size, height: size, borderRadius: 24, backgroundColor: down ? '#3a3a37' : C.key, transform: [{ scale: down ? 0.9 : 1 }], transitionProperty: ['transform', 'backgroundColor'], transitionDuration: [120, 200], transitionTimingFunction: EASE }}>
      <Pressable onPressIn={() => setDown(true)} onPressOut={() => setDown(false)} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={16} height={16} viewBox="0 0 16 16"><Path d={d} fill="none" stroke={C.ink} strokeWidth={2.4} strokeLinecap="round" /></Svg>
      </Pressable>
    </Animated.View>
  );
});

const Tile = React.memo(React.forwardRef(function Tile({ i, k, value, on, hidden, onPress, small, bump }, ref) {
  const [down, setDown] = useState(false);
  const pop = useAnimatedStyle(() => {
    const t = bump.get();
    return { transform: [{ scale: t < 1 ? 1 + 0.07 * (1 - t) * Math.cos(t * 8) : 1 }] };
  });
  return (
    <Animated.View style={[{ flex: 1 }, pop]}>
      <Animated.View style={{ borderRadius: 20, backgroundColor: on ? '#1f1f1e' : C.card, borderWidth: 2, borderColor: on ? C.ink : C.card, transform: [{ scale: down ? 0.97 : 1 }], transitionProperty: ['transform', 'backgroundColor', 'borderColor'], transitionDuration: [120, 250, 250], transitionTimingFunction: EASE }}>
        <Pressable onPressIn={() => setDown(true)} onPressOut={() => setDown(false)} onPress={() => onPress(i)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${k}, ${value ? fmtN(value) : 'not set'}`} testID={`setup-tile-${k}`} style={{ paddingVertical: small ? 2 : 8, paddingHorizontal: 10 }}>
          <T lh={20} c={C.soft} numberOfLines={1}>{k}</T>
          <View ref={ref} collapsable={false} style={{ height: 28, justifyContent: 'center' }}>
            {value ? <T s={20} w={800} lh={28} ls={-0.03} numberOfLines={1} style={{ opacity: hidden ? 0 : 1 }} testID={`setup-max-${k}`}>{fmtN(value)}</T> : <View style={{ width: 16, height: 4, borderRadius: 2, backgroundColor: '#3a3a37' }} />}
          </View>
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}));

// maxes: { Squat: '180', … } as saved. from: the last import, { app, u, m }.
//   ref.back()       steps back a lift; false on the first one
//   ref.fill(from)   an import: the ruler spins to every lift that has no number yet
export const Lifts = React.forwardRef(function Lifts({ maxes, unit, maxSrc, from, today, still, onMax, onSrc, onNext, onImport, onToast }, ref) {
  const win = useWindowDimensions();
  const small = win.height <= 720;
  const W = win.width;
  const RH = small ? 120 : 160;
  const st = stepOf(unit);
  // The numbers live here while a ruler moves; the rest of setup hears about them once it rests.
  const [values, setValues] = useState(() => LIFTS.map((k) => num(maxes[k])));
  const saved = useRef(values);
  const [cur, setCur] = useState(() => { const e = values.findIndex((v) => !v); return e < 0 ? 2 : e; });
  const k = LIFTS[cur];
  const v = values[cur];
  const begin = v || BEGIN[unit][k];
  const [shown, setShown] = useState(begin); // what the ruler points at while nothing is set
  const [flying, setFlying] = useState(null); // { i, text, size, x0, y0, x1, y1 }

  const pos = useSharedValue(begin);
  const sway = useSharedValue(0); // the hint that the ruler moves
  const swayT = useSharedValue(1);
  const set = useSharedValue(!!v);
  const writing = useSharedValue(false);
  const lean = useSharedValue(0);
  const punchT = useSharedValue(1);
  const punchK = useSharedValue(0);
  const inT = useSharedValue(1);
  const inDir = useSharedValue(1);
  const numOn = useSharedValue(1);
  const plateT = useSharedValue(1);
  const flyT = useSharedValue(0);
  const flyBox = useSharedValue({ x0: 0, y0: 0, x1: 0, y1: 0, k: 1 });
  const sumT = useSharedValue(1);
  const bumps = [useSharedValue(1), useSharedValue(1), useSharedValue(1)];

  const root = useRef(null);
  const big = useRef(null);
  const slots = [useRef(null), useRef(null), useRef(null)];
  const now = useRef({});
  now.current = { values, cur, unit };
  const timers = useRef(new Set());
  const busy = useRef(false);
  const lock = useSharedValue(false); // the same, for the finger
  const hold = (on) => { busy.current = on; lock.set(on); };
  const later = (ms, f) => {
    if (still) return f();
    const id = setTimeout(() => { timers.current.delete(id); f(); }, ms);
    timers.current.add(id);
    return undefined;
  };
  const drop = () => { timers.current.forEach(clearTimeout); timers.current.clear(); };
  useEffect(() => drop, []); // eslint-disable-line react-hooks/exhaustive-deps
  const run = (sv, ms, to = 1, o = {}) => sv.set(still ? to : withTiming(to, { duration: ms, easing: OUT4, ...o }));

  const punch = (scale, ms) => {
    if (still) return;
    punchK.set(scale - 1);
    punchT.set(0);
    run(punchT, ms);
  };
  // A new answer. Crossing a plate gives it a kick, any other step a tiny tick.
  const write = (n) => {
    const { values: all, cur: i, unit: u } = now.current;
    const old = all[i];
    if (n === old) return;
    set.set(true);
    const next = all.map((x, j) => (j === i ? n : x));
    now.current.values = next;
    setValues(next);
    const was = platesIn(old, u);
    const is = platesIn(n, u);
    if (is > was && old) {
      buzz([10, 20, 24]);
      punch(1.14, 420);
    } else buzz(3);
    if (is !== was && is && !still) {
      plateT.set(0);
      run(plateT, 360);
    }
  };
  const save = () => {
    const { values: all } = now.current;
    all.forEach((n, i) => { if (n !== saved.current[i]) onMax(LIFTS[i], String(n)); });
    saved.current = all;
  };
  // The ruler reports every step it passes; the words follow once a frame, with the last one.
  const heard = useRef(null);
  const frame = useRef(null);
  const quiet = () => { cancelAnimationFrame(frame.current); heard.current = null; };
  useEffect(() => quiet, []);
  const say = useStable((n, w) => {
    if (!heard.current) {
      frame.current = requestAnimationFrame(() => {
        const [to, answer] = heard.current;
        heard.current = null;
        if (answer) write(to);
        else setShown(to);
      });
    }
    heard.current = [n, w];
  });
  const top = topOf(unit);
  useAnimatedReaction(
    () => Math.max(st, Math.min(top, Math.round((pos.get() + sway.get()) / st) * st)),
    (n, was) => { if (was !== null && n !== was) scheduleOnRN(say, n, writing.get()); },
    [st, top],
  );
  useAnimatedReaction(() => swayT.get(), (x) => { sway.set(x < 1 ? Math.sin(x * Math.PI * 3) * (1 - x) * 3 * st : 0); }, [st]);

  const stop = () => { quiet(); cancelAnimation(pos); cancelAnimation(swayT); swayT.set(1); };
  // Leaving a lift while its ruler still rolls: the answer is where it was going.
  const settle = () => {
    if (aim.current) write(aim.current);
    aim.current = 0;
  };
  const settleT = useRef(null);
  const aim = useRef(0); // where a roll will end, so quick taps on + add up
  const finger = useRef(false);
  const rest = useStable((to, asAnswer) => {
    quiet();
    aim.current = 0;
    finger.current = false;
    writing.set(false);
    if (!asAnswer) {
      setShown(to);
      return;
    }
    write(to);
    save();
  });
  // Spins to a number. `asAnswer` also makes it the answer, the last step for certain.
  const roll = (to, ms, asAnswer, wait = 0) => {
    clearTimeout(settleT.current);
    writing.set(!!asAnswer);
    aim.current = asAnswer ? to : 0;
    const go = withTiming(to, { duration: ms, easing: OUT4 });
    pos.set(still ? to : wait ? withDelay(wait, go) : go);
    if (still) rest(to, asAnswer);
    else settleT.current = setTimeout(() => rest(to, asAnswer), ms + wait + 20);
  };
  useEffect(() => () => clearTimeout(settleT.current), []);
  // Nothing set yet: the ruler sways once to show it moves.
  const nudge = () => {
    if (still || finger.current || now.current.values[now.current.cur]) return;
    swayT.set(0);
    swayT.set(withDelay(500, withTiming(1, { duration: 1500, ...LIN })));
  };
  // Brings a lift up: its name slides in and the ruler spins to its number.
  const pick = (i, animate = true) => {
    settle();
    const { values: all, cur: was, unit: u } = now.current;
    const d = i >= was ? 1 : -1;
    stop();
    save();
    now.current.cur = i;
    setCur(i);
    set.set(!!all[i]);
    const to = all[i] || BEGIN[u][LIFTS[i]];
    numOn.set(1);
    if (!animate || still) {
      pos.set(to);
      setShown(to);
      return;
    }
    inDir.set(d);
    inT.set(0);
    pos.set(Math.max(0, to - d * 18 * stepOf(u)));
    requestAnimationFrame(() => {
      run(inT, 420);
      roll(to, 900, false, 80);
      if (!all[i]) later(980, nudge);
    });
  };
  const began = useRef(false);
  useEffect(() => {
    if (began.current) return;
    began.current = true;
    if (still) return;
    // The screen itself is still sliding in; start once it is on the glass.
    const f = requestAnimationFrame(() => requestAnimationFrame(() => pick(now.current.cur)));
    return () => cancelAnimationFrame(f);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const box = (r) => {
    try {
      const a = r.current.getBoundingClientRect();
      const p = root.current.getBoundingClientRect();
      return { x: a.left - p.left, y: a.top - p.top };
    } catch {
      return { x: 0, y: 0 }; // tests have no layout
    }
  };
  const size = small || unit === 'kg' ? 56 : 72;
  // Next: the number flies up into its tile, the total counts, the next lift rolls in.
  const fly = (then) => {
    if (still) return then();
    const i = now.current.cur;
    const A = box(big);
    const B = box(slots[i]);
    flyBox.set({ x0: A.x, y0: A.y, x1: B.x, y1: B.y, k: 20 / size });
    flyT.set(0);
    numOn.set(0);
    setFlying({ i, text: fmtN(now.current.values[i]) });
    requestAnimationFrame(() => {
      run(flyT, 460);
      later(460, () => {
        setFlying(null);
        bumps[i].set(0);
        run(bumps[i], 420);
      });
      later(240, then);
    });
    return undefined;
  };
  const next = () => {
    if (busy.current) return;
    settle();
    const { values: all, cur: i } = now.current;
    if (!all[i]) {
      onToast(`Drag to your ${LIFTS[i].toLowerCase()} first`);
      nudge();
      return;
    }
    stop();
    clearTimeout(settleT.current);
    pos.set(all[i]);
    save();
    hold(true);
    const n = nextEmpty(all, i);
    fly(() => {
      if (n >= 0) {
        hold(false);
        pick(n);
        return;
      }
      sumT.set(0);
      run(sumT, 420);
      later(420, () => {
        hold(false);
        numOn.set(1);
        onNext();
      });
    });
  };
  const bump = (d) => {
    const { values: all, cur: i, unit: u } = now.current;
    stop();
    const old = aim.current || all[i];
    roll(snapTo((old || snapTo(pos.get(), u)) + (old ? d * stepOf(u) : 0), u), 180, true);
  };

  useImperativeHandle(ref, () => ({
    back: () => {
      if (now.current.cur === 0) {
        settle();
        stop();
        clearTimeout(settleT.current);
        save();
        return false;
      }
      pick(now.current.cur - 1);
      return true;
    },
    // A number you set yourself stays; the import fills the empty ones, one after another.
    fill: (got, done) => {
      const { unit: u, values: all } = now.current;
      const todo = LIFTS.map((_, i) => i).filter((i) => got.m[LIFTS[i]] && !all[i]);
      hold(true);
      const go = (n) => {
        if (n === todo.length) {
          hold(false);
          const e = now.current.values.findIndex((x) => !x);
          if (e >= 0) later(500, () => pick(e));
          if (done) done();
          return;
        }
        const i = todo[n];
        const m = got.m[LIFTS[i]];
        const to = toUnit(m.v, got.u, u);
        pick(i, false);
        pos.set(Math.max(0, to - 30 * stepOf(u)));
        roll(to, 850, true);
        later(900, () => {
          punch(1.1, 300);
          later(250, () => go(n + 1));
        });
      };
      go(0);
    },
  }));

  // ---------- dragging: it follows the finger, flings, and settles on a real step
  const from0 = useSharedValue(0);
  const held = useStable(() => { quiet(); clearTimeout(settleT.current); aim.current = 0; finger.current = true; });
  const flung = useStable((to) => { aim.current = to; });
  const drag = useDrag({
    grab: () => {
      'worklet';
      if (lock.get()) return;
      cancelAnimation(pos);
      cancelAnimation(swayT);
      swayT.set(1);
      from0.set(pos.get());
      scheduleOnRN(held);
    },
    move: (by, v) => {
      'worklet';
      if (lock.get()) return;
      writing.set(true);
      pos.set(Math.max(0, Math.min(top, from0.get() - (by / TICK) * st)));
      if (!still) lean.set(Math.max(-9, Math.min(9, v * 5)));
    },
    let_: ({ tap: tapped, v, at }) => {
      'worklet';
      if (lock.get()) return;
      const p = pos.get();
      const off = Math.max(-1, Math.min(1, (at - W / 2) / RAD));
      const to = snapTo(tapped ? p + ((RAD * Math.asin(off)) / TICK) * st : p - ((v * 320) / TICK) * st, unit);
      lean.set(still ? 0 : withTiming(0, { duration: 380, easing: OUT4 }));
      writing.set(true);
      if (still) {
        pos.set(to);
        scheduleOnRN(rest, to, true);
        return;
      }
      scheduleOnRN(flung, to);
      pos.set(withTiming(to, { duration: Math.min(1300, 160 + (Math.abs(to - p) / st) * 32), easing: OUT4 }, (ok) => {
        'worklet';
        if (ok) scheduleOnRN(rest, to, true);
      }));
    },
  });
  const less = useStable(() => bump(-1));
  const more = useStable(() => bump(1));
  const onward = useStable(next);
  const tile = useStable((i) => { if (i !== cur && !busy.current) { tap(); pick(i); } });

  const title = useAnimatedStyle(() => ({ opacity: inT.get(), transform: [{ translateX: inDir.get() * 40 * (1 - inT.get()) }] }));
  const number = useAnimatedStyle(() => {
    const t = punchT.get();
    return { opacity: numOn.get() * inT.get(), transform: [{ scale: t < 1 ? 1 + punchK.get() * (1 - t) * Math.cos(t * 7) : 1 }, { skewX: `${lean.get()}deg` }] };
  });
  const plate = useAnimatedStyle(() => ({ transform: [{ translateY: 10 * (1 - plateT.get()) }] }));
  const flight = useAnimatedStyle(() => {
    const t = flyT.get();
    const b = flyBox.get();
    return { transform: [{ translateX: b.x0 + (b.x1 - b.x0) * t }, { translateY: b.y0 + (b.y1 - b.y0) * t - Math.sin(t * Math.PI) * 24 }, { scale: 1 + (b.k - 1) * t }] };
  });
  const sumUp = useAnimatedStyle(() => {
    const t = sumT.get();
    return { transform: [{ scale: t < 1 ? 1 + 0.25 * (1 - t) * Math.cos(t * 7) : 1 }] };
  });

  const total = values.reduce((x, y) => x + y, 0);
  const all = values.every(Boolean);
  const nx = nextEmpty(values, cur);
  const p = platesIn(v, unit);
  const line = !v ? 'Drag to set' : p ? `${p}-plate ${k.toLowerCase()}` : '';
  const got = from && from.m[k];
  const use = got ? toUnit(got.v, from.u, unit) : 0;
  const src = got ? `${from.app}: ${setLine(got, from.u, unit, today)}${got.rough ? ', rough guess' : ''}` : from ? `No ${k.toLowerCase()} in your ${from.app} file. Go low if unsure.` : '';

  return (
    <View ref={root} collapsable={false} style={{ flex: 1 }}>
      <Step
        testID="step-lifts"
        dockStyle={small ? { paddingTop: 8, paddingBottom: 16 } : null}
        dock={
          <>
            <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: small ? 8 : 16 }}>
              <Animated.View style={[{ transformOrigin: 'left' }, sumUp]}><Count value={total} reset={unit} ms={320} still={still} text={(n) => (n ? `${fmtN(n)} ${unit}` : 'Your total')} s={20} w={800} lh={24} ls={-0.03} testID="setup-total" /></Animated.View>
              <T c={C.soft}>{total ? `${maxSrc === 'tested' ? 'Tested total' : 'Est. total'}${all ? '' : ' so far'}` : ''}</T>
            </View>
            <Btn label={nx < 0 ? 'Next' : `Next: ${LIFTS[nx].toLowerCase()}`} off={!v} onPress={onward} testID="setup-next" />
          </>
        }
      >
        <Animated.View style={title}><H testID="setup-question">{`Your best ${k.toLowerCase()}`}</H></Animated.View>
        {small ? null : <T s={16} lh={22} c={C.soft} style={{ marginTop: 8 }}>A guess is fine</T>}
        <View accessibilityLabel="Your lifts" style={{ flexDirection: 'row', gap: 8, marginTop: small ? 8 : 20 }}>
          {LIFTS.map((x, i) => <Tile key={x} ref={slots[i]} i={i} k={x} value={values[i]} on={i === cur} hidden={flying && flying.i === i} small={small} bump={bumps[i]} onPress={tile} />)}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: small ? 8 : 28 }}>
          <Round d="M2 8h12" label="Less" onPress={less} testID="setup-less" size={small ? 44 : 48} />
          <Animated.View style={[{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }, number]}>
            <View ref={big} collapsable={false}><T s={size} w={800} lh={small ? 60 : 76} ls={-0.05} c={v ? C.ink : '#4a4a47'} num="tabular" maxFontSizeMultiplier={1} testID="setup-number">{fmtN(v || snapTo(shown, unit))}</T></View>
            <T s={20} w={600} c={C.soft} maxFontSizeMultiplier={1.2}>{unit}</T>
          </Animated.View>
          <Round d="M2 8h12M8 2v12" label="More" onPress={more} testID="setup-more" size={small ? 44 : 48} />
        </View>
        <Animated.View style={[{ minHeight: small ? 20 : 24 }, plate]}><T s={16} w={600} lh={small ? 20 : 24} c={p ? C.ink : C.soft} center testID="setup-plate">{line}</T></Animated.View>
        <GestureDetector gesture={drag}>
          <View
            collapsable={false}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={`Best ${k.toLowerCase()}`}
            accessibilityValue={{ text: v ? `${fmtN(v)} ${unit}` : 'Not set' }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) => bump(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
            testID="setup-ruler"
            style={{ height: RH, marginTop: small ? 0 : 8, marginHorizontal: -24 }}
          >
            <Ruler pos={pos} sway={sway} set={set} unit={unit} w={W} h={RH} />
          </View>
        </GestureDetector>
        {from ? (
          <Pressable disabled={!got || v === use} onPress={() => { tap(); roll(use, 700, true); }} accessibilityRole={got && v !== use ? 'button' : 'text'} testID={`setup-from-${k}`} style={{ minHeight: got && v !== use ? 44 : 20, justifyContent: 'center', marginBottom: 4 }}>
            <T c={C.soft} center>{src}{got && v !== use ? <T w={600}>{`. Use ${fmtN(use)}`}</T> : null}</T>
          </Pressable>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: small ? 4 : 12, marginTop: small ? 0 : 8, paddingVertical: small ? 4 : 12 }}>
          <T c={C.soft}>These are</T>
          <Seg items={[['est', 'Gym estimate'], ['tested', 'Tested']]} value={maxSrc} onPick={onSrc} label="Where the numbers come from" prefix="setup-src-" style={{ width: 232 }} />
        </View>
        {onImport ? <OwnRow text="Coming from Strong or Hevy?" link="Import" onPress={() => { if (!busy.current) onImport(); }} testID="setup-import" /> : null}
      </Step>
      {flying ? (
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', zIndex: 3, left: 0, top: 0, transformOrigin: 'top left' }, flight]}>
          <T s={size} w={800} lh={small ? 60 : 76} ls={-0.05} maxFontSizeMultiplier={1}>{flying.text}</T>
        </Animated.View>
      ) : null}
    </View>
  );
});
