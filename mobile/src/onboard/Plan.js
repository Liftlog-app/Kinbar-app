import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedReaction, useDerivedValue, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { Canvas, Circle, Group, LinearGradient, Path, Skia, vec } from '@shopify/react-native-skia';
import Svg, { Defs, LinearGradient as SvgGradient, Rect, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tap } from '../device/haptics';
import { compLine, planFrom } from '../setup/model';
import { BNAME, DAYN, WHAT, dow, fmtN, longD, planBlocks, plural, shortD } from './model';
import { MAIN_TOP } from './frame';
import { Btn, C, Card, EASE, H, T } from './parts';

const EDGE = 24;

// How high the climb is each week: heavier blocks sit higher, easy weeks and the taper dip, and
// it tops out on the day itself. A smooth line through every week that never overshoots one.
export function climbLine(M, w, h) {
  const X = (x) => EDGE + (x / M.W) * (w - 52);
  const Y = (v) => h - 6 - (v / 100) * (h - 24);
  const BASE = { hyp: 16, vol: M.prep ? 30 : 18, str: 50, peak: 78, test: 76, taper: 76 };
  const v = M.ks.map((q) => (q.off ? { hyp: 12, str: 26 }[q.k] + q.i * 4 : BASE[q.k] + q.i * 7) - (q.rest ? 10 : 0));
  const P = [[X(0), Y(v[0] - 5)], ...v.map((y, i) => [X(i + 0.5), Y(y)]), [X(M.W), Y(100)]];
  const sl = P.slice(1).map((p, i) => (p[1] - P[i][1]) / (p[0] - P[i][0]));
  const t = P.map((_, i) => (i === 0 ? sl[0] : i === P.length - 1 ? sl[i - 1] : sl[i - 1] * sl[i] <= 0 ? 0 : (2 * sl[i - 1] * sl[i]) / (sl[i - 1] + sl[i])));
  let d = `M${P[0][0]} ${P[0][1]}`;
  const dots = [[P[0][0], P[0][1], 0]]; // the line walked at small steps: x, y, length so far
  for (let i = 1; i < P.length; i++) {
    const [x0, y0] = P[i - 1];
    const [x1, y1] = P[i];
    const k = (x1 - x0) / 3;
    const b = [y0, y0 + t[i - 1] * k, y1 - t[i] * k, y1];
    d += `C${x0 + k} ${b[1]} ${x1 - k} ${b[2]} ${x1} ${y1}`;
    for (let j = 1; j <= 12; j++) {
      const u = j / 12;
      const n = 1 - u;
      const x = x0 + (x1 - x0) * u;
      const y = n * n * n * b[0] + 3 * n * n * u * b[1] + 3 * n * u * u * b[2] + u * u * u * b[3];
      const l = dots[dots.length - 1];
      dots.push([x, y, l[2] + Math.hypot(x - l[0], y - l[1])]);
    }
  }
  return { d, fill: `${d}V${h}H${P[0][0]}Z`, start: P[0], end: P[P.length - 1], dots, X };
}

const NameTag = ({ text, x, last, head, w }) => {
  const [lit, setLit] = useState(false);
  useAnimatedReaction(() => head.get() >= x - 1, (now, was) => { if (now !== was) scheduleOnRN(setLit, now); }, [x]);
  return (
    <Animated.View style={{ position: 'absolute', maxWidth: w - 48, ...(last ? { right: EDGE } : { left: x }), opacity: lit ? 1 : 0.35, transitionProperty: 'opacity', transitionDuration: 300 }}>
      <T w={last && lit ? 600 : 500} lh={20} c={last && lit ? C.ink : C.soft} numberOfLines={1} maxFontSizeMultiplier={1.15}>{text}</T>
    </Animated.View>
  );
};

function Climb({ M, B, w, small, still, open, onPress, label }) {
  const h = small ? 72 : 156;
  const L = useMemo(() => climbLine(M, w, h), [M, w, h]);
  const kit = useMemo(() => ({ line: Skia.Path.MakeFromSVGString(L.d), fill: Skia.Path.MakeFromSVGString(L.fill), cuts: B.slice(1).map((q) => Skia.Path.MakeFromSVGString(`M${L.X(q.a)} 0V${h}`)) }), [L, B, h]);
  const t = useSharedValue(still ? 1 : 0);
  const ping = useSharedValue(1);
  useEffect(() => {
    if (still) return undefined;
    // Its first frames wait until the screen has mounted.
    const f = requestAnimationFrame(() => {
      t.set(withDelay(250, withTiming(1, { duration: 1900, easing: Easing.inOut(Easing.quad) })));
      ping.set(withDelay(2150, withRepeat(withTiming(0, { duration: 1800, easing: Easing.out(Easing.quad) }), 2, false)));
    });
    return () => cancelAnimationFrame(f);
  }, [L]); // eslint-disable-line react-hooks/exhaustive-deps
  const dots = L.dots;
  const at = useDerivedValue(() => {
    const want = t.get() * dots[dots.length - 1][2];
    let i = 1;
    while (i < dots.length - 1 && dots[i][2] < want) i++;
    const a = dots[i - 1];
    const b = dots[i];
    const k = b[2] === a[2] ? 1 : (want - a[2]) / (b[2] - a[2]);
    return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k };
  }, [dots]);
  const cx = useDerivedValue(() => at.get().x);
  const cy = useDerivedValue(() => at.get().y);
  const clip = useDerivedValue(() => ({ x: 0, y: -20, width: at.get().x, height: h + 20 }), [h]);
  const pr = useDerivedValue(() => 9 * (0.5 + 1.9 * (1 - ping.get())));
  const po = useDerivedValue(() => (ping.get() >= 1 ? 0 : 0.8 * ping.get()));
  // Names under the line; one that would run into its neighbour is left out.
  const tags = useMemo(() => {
    const all = [...B.map((q) => [M.prep ? (q.id === 'off' ? 'Off-season' : 'Meet prep') : BNAME[q.id], L.X(q.a)]), [M.g === 'off' ? 'New maxes' : 'Meet day', L.end[0], true]];
    const wide = (n) => n.length * 7.6;
    const keep = [];
    for (let i = all.length - 1; i >= 0; i--) {
      const [n, x, last] = all[i];
      const left = last ? w - EDGE - wide(n) : x;
      if (!keep.length || left + wide(n) + 8 <= keep[0].left) keep.unshift({ n, x, last, left });
    }
    return keep;
  }, [B, L, M, w]);
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={label} testID="plan-climb" style={{ marginHorizontal: -EDGE, marginTop: small ? 8 : 12 }}>
      <View pointerEvents="none">
        <Canvas style={{ width: w, height: h + 12, marginTop: -6, marginBottom: -6 }}>
          <Group transform={[{ translateY: 6 }]}>
            {kit.cuts.map((p, i) => <Path key={i} path={p} style="stroke" strokeWidth={1} color={C.chip} />)}
            <Group clip={clip}>
              <Path path={kit.fill}><LinearGradient start={vec(0, 0)} end={vec(0, h)} colors={['rgba(242,242,238,0.32)', 'rgba(242,242,238,0)']} /></Path>
            </Group>
            <Path path={kit.line} style="stroke" strokeWidth={3} strokeCap="round" strokeJoin="round" color={C.ink} end={t} />
            <Circle cx={L.start[0]} cy={L.start[1]} r={5} color="#000" />
            <Circle cx={L.start[0]} cy={L.start[1]} r={5} color={C.ink} style="stroke" strokeWidth={3} />
            <Circle cx={L.end[0]} cy={L.end[1]} r={pr} color={C.ink} opacity={po} style="stroke" strokeWidth={2} />
            <Circle cx={cx} cy={cy} r={7} color={C.ink} />
          </Group>
        </Canvas>
        <View style={{ height: 20, marginTop: small ? 4 : 8 }}>
          {tags.map((q) => <NameTag key={q.n + q.x} text={q.n} x={q.x} last={q.last} head={cx} w={w} />)}
        </View>
      </View>
    </Pressable>
  );
}

const PLAIN = { Squat: 0, 'Bench press': 1, Deadlift: 2 };
// The lift's name in the way you do it: "High bar squat", "Wide-grip bench", "Sumo deadlift".
export function liftTitle(n, comp) {
  if (n === 'Squat') return comp.squat === 'low' ? 'Low bar squat' : 'High bar squat';
  if (n === 'Bench press') return { wide: 'Wide-grip bench', close: 'Close-grip bench' }[comp.bench] || 'Bench';
  if (n === 'Deadlift') return comp.dl === 'sumo' ? 'Sumo deadlift' : 'Deadlift';
  return n;
}
// The first week as cards, from the plan that is really saved, with weights from your maxes.
export function weekCards(M, a, today) {
  const step = a.unit === 'lb' ? 5 : 2.5;
  const kg = (l) => (l.pct ? `${fmtN(Math.round((M.cur[PLAIN[l.base]] * l.pct) / 100 / step) * step)}` : null);
  return planFrom(a, today).weeks[0].days.filter((d) => d.lifts.length).map((d, i) => ({
    k: d.k,
    when: i ? DAYN[dow(d.date)] : 'First workout, today',
    name: liftTitle(d.lifts[0].n, a.comp),
    w: kg(d.lifts[0]),
    sets: `${d.lifts[0].sets} × ${d.lifts[0].reps}`,
    more: d.lifts.slice(1).map((l) => ({ n: l.n === 'Bench press' ? 'Bench' : l.n, sets: `${l.sets} × ${l.reps}`, w: kg(l) })),
  }));
}

const DAY1 = ({ w, h }) => (
  <Svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }}>
    <Defs><SvgGradient id="day1" x1="0.2" y1="0" x2="0.8" y2="1"><Stop offset="0" stopColor="#fff" /><Stop offset="0.6" stopColor="#e6e6df" /><Stop offset="1" stopColor="#cfcfc6" /></SvgGradient></Defs>
    <Rect width={w} height={h} fill="url(#day1)" />
  </Svg>
);
function WorkoutCard({ c, unit, first, i, still, small }) {
  const [box, setBox] = useState(null);
  const ink = first ? '#0c0c0b' : C.ink;
  const m = first ? '#4a4a46' : C.soft;
  const rule = first ? '#0c0c0b1f' : '#2e2e2c';
  return (
    <Animated.View
      onLayout={first ? (e) => setBox(e.nativeEvent.layout) : undefined}
      testID={`plan-card-${c.k}`}
      style={[{ width: 290, padding: small ? 16 : 20, borderRadius: 24, overflow: 'hidden', backgroundColor: first ? '#e6e6df' : '#1a1a19' }, still || i > 1 ? null : { animationName: { from: { opacity: 0, transform: [{ translateX: 64 }] }, to: { opacity: 1, transform: [{ translateX: 0 }] } }, animationDuration: 700, animationDelay: 200 + 80 * i, animationTimingFunction: EASE, animationFillMode: 'backwards' }]}
    >
      {first && box ? <DAY1 w={box.width} h={box.height} /> : null}
      <T w={600} lh={20} c={m}>{c.when}</T>
      <T s={28} w={800} lh={32} ls={-0.04} c={ink} numberOfLines={1} adjustsFontSizeToFit style={{ marginTop: small ? 8 : 16, marginBottom: 4 }}>{c.name}</T>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 12 }}>
        <T s={40} w={800} lh={48} ls={-0.04} c={ink}>{c.w}<T s={16} w={600} c={m} ls={0}><T s={16} ls={0.13}> </T>{unit}</T></T>
        <T s={20} w={700} lh={28} c={ink}>{c.sets}</T>
      </View>
      {c.more.map((x, j) => (
        <View key={x.n + j} style={{ flexDirection: 'row', paddingTop: 10, paddingBottom: j === c.more.length - 1 ? 0 : 10, borderTopWidth: 1, borderTopColor: rule }}>
          <T w={600} lh={20} c={ink} style={{ flex: 1 }}>{x.n}</T>
          <T lh={20} c={m}>{x.sets}</T>
          {x.w ? <T w={600} lh={20} c={ink} style={{ minWidth: 68, textAlign: 'right' }}>{`${x.w} ${unit}`}</T> : null}
        </View>
      ))}
    </Animated.View>
  );
}

const Row = ({ a, b, c, width, first }) => (
  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingTop: first ? 0 : 12, paddingBottom: 12, borderTopWidth: first ? 0 : 1, borderTopColor: C.rule }}>
    <T s={16} w={600} style={{ minWidth: width }}>{a}</T>
    <T c={C.soft} style={{ flex: 1 }}>{b}</T>
    {c ? <T c={C.soft}>{c}</T> : null}
  </View>
);

export function Plan({ M, a, today, still, onStart, busy }) {
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const small = win.height <= 720;
  const [open, setOpen] = useState(false);
  const B = useMemo(() => planBlocks(M), [M]);
  const cards = useMemo(() => weekCards(M, a, today), [M, a, today]);
  const scroll = useRef(null);
  const title = M.g === 'off' ? '12 weeks to new maxes' : `${plural(M.W, 'week')} to meet day`;
  return (
    <View style={{ flex: 1 }} testID="step-program">
      <ScrollView ref={scroll} contentContainerStyle={{ paddingTop: insets.top + MAIN_TOP, paddingHorizontal: EDGE, paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
        <H lh={44} testID="setup-plan-name">{title}</H>
        <T c={C.soft} testID="setup-plan-meta">{`${M.g === 'off' ? '' : `${longD(M.D)} · `}${a.days} days a week · ~${a.len} min`}</T>
        {M.W > 1 ? <Climb M={M} B={B} w={win.width} small={small} still={still} open={open} onPress={() => setOpen(!open)} label={`${title}. Show the blocks`} /> : null}
        {open ? (
          <Card style={{ marginTop: 16, paddingBottom: 4 }} testID="setup-blocks">
            {B.map((q, i) => (M.prep
              ? <Row key={q.id} first={!i} width={64} a={i ? shortD(M.wk(q.a)) : 'Now'} b={i ? 'Meet prep starts' : 'Off-season blocks'} c={plural(q.b - q.a, 'week')} />
              : <Row key={q.id} first={!i} width={M.g === 'off' ? 112 : 88} a={BNAME[q.id]} b={WHAT[q.id]} c={plural(q.b - q.a, 'week')} />))}
            {M.prep ? (
              <View testID="setup-far">
                <Row width={64} a={shortD(M.D)} b="Meet day" />
                <T c={C.mute} style={{ marginTop: 4, marginBottom: 12 }}>Your meet is over 16 weeks out, so you build first. Kinbar switches to meet prep by itself and tells you.</T>
              </View>
            ) : null}
          </Card>
        ) : null}
        {cards.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={302} decelerationRate="fast" accessibilityLabel="Your first week" testID="plan-deck" style={{ marginTop: small ? 12 : 20, marginHorizontal: -EDGE }} contentContainerStyle={{ gap: 12, paddingHorizontal: EDGE }}>
            {cards.map((c, i) => <WorkoutCard key={c.k} c={c} unit={a.unit} first={!i} i={i} still={still} small={small} />)}
          </ScrollView>
        ) : null}
        <T c={C.mute} style={{ marginTop: 16 }} testID="plan-comp">{compLine(a.comp)}</T>
      </ScrollView>
      <View style={{ paddingTop: 16, paddingHorizontal: EDGE, paddingBottom: 24 + insets.bottom, backgroundColor: C.bg }}>
        <Btn label="Start week 1" onPress={onStart} disabled={busy} testID="setup-start" />
      </View>
    </View>
  );
}
