import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { useReducedMotion } from '../device/motion';
import { OUT4 } from '../onboard/frame';
import { C, Chevron, EASE, T } from '../onboard/parts';
import { Card, Label, Line, PRESS, Push, Row, TapCard } from '../home/parts';
import { signed } from '../home/today';
import { useLanding } from '../plan/move';
import { useLand } from './land';
import { showName } from '../program/liftLibrary';

// The cards of the Workout tab, measured from the interactive Workout design: your plan with its
// bar, the week with a page for each day, and Free session.
export const Title = ({ style, ...p }) => <T s={28} w={800} lh={31} ls={-0.04} accessibilityRole="header" textBreakStrategy="balanced" style={[{ marginTop: 4 }, style]} {...p} />;
// The design's short names; the bench is just "Bench" here, as on Home.
export const rowName = (n) => (n === 'Bench press' ? 'Bench' : showName(n));
export const useStill = () => useReducedMotion() || globalThis.__kinbarMotion === false;

// ---------- your plan ----------
const GAP = 4;
// One piece of the bar: ink as far as you are, over a dimmer grey where you were away.
const Piece = React.memo(function Piece({ from, len, w, at, last }) {
  const fill = (v) => {
    'worklet';
    return Math.max(0, Math.min(1, (v - from) / len));
  };
  // Off at nothing: a bar pushed just out of its box still shows a hair of its edge.
  const at0 = (f) => {
    'worklet';
    return { opacity: f > 0 ? 1 : 0, transform: [{ translateX: -w * (1 - f) }] };
  };
  const ink = useAnimatedStyle(() => at0(fill(last == null ? at.get() : Math.min(last, at.get()))));
  const away = useAnimatedStyle(() => at0(fill(at.get())));
  const bar = { position: 'absolute', left: 0, top: 0, width: w, height: 6, borderRadius: 3 };
  return (
    <View style={{ width: w, height: 6, borderRadius: 3, backgroundColor: '#333331', overflow: 'hidden' }}>
      {last == null ? null : <Animated.View style={[bar, { backgroundColor: '#6e6e69' }, away]} />}
      <Animated.View style={[bar, { backgroundColor: C.ink }, ink]} />
    </View>
  );
});

// Names under their blocks: each at its block's left edge, the last one at the right. A name with
// no room before the next is left out, from the right, as in the design.
export function namesFor(blocks, one, inner, scale = 1) {
  const wide = (n) => n.length * 6.6 * scale;
  let x = 0;
  const all = blocks.map(([name, len], i) => {
    const last = i > 0 && i === blocks.length - 1;
    const at = { name, i, x: last ? inner - wide(name) : x, last };
    x += len * one + GAP;
    return at;
  });
  const out = [];
  for (let i = all.length - 1; i >= 0; i--) if (!out.length || all[i].x + wide(all[i].name) + 4 <= out[0].x) out.unshift(all[i]);
  return out;
}

// week: the week shown when a choice below moves it. front: the tab is the one on the screen; the
// bar fills up to now each time it comes to the front.
export const PlanCard = React.memo(function PlanCard({ plan, at: want, week, front, onPress }) {
  const { width, fontScale } = useWindowDimensions();
  const still = useStill();
  const inner = width - 48 - 32;
  const n = plan.blocks.reduce((a, [, l]) => a + l, 0) || 1;
  const one = (inner - GAP * (plan.blocks.length - 1)) / n;
  const pos = want == null ? plan.at : want;
  const at = useSharedValue(still ? pos : 0);
  const shown = useRef(false);
  useEffect(() => {
    if (!front) {
      shown.current = false;
      return;
    }
    if (still) {
      at.set(pos);
      return;
    }
    const first = !shown.current;
    shown.current = true;
    if (first) at.set(0);
    at.set(first ? withDelay(120, withTiming(pos, { duration: 420, easing: OUT4 })) : withTiming(pos, { duration: 420, easing: OUT4 }));
  }, [at, front, pos, still]);
  const now = Math.min(n - 1, Math.floor(pos));
  let from = 0;
  const pieces = plan.blocks.map(([name, len]) => {
    const p = { name, len, from, on: now >= from && now < from + len };
    from += len;
    return p;
  });
  // What you picked on a page of the plan lands here: a block's name under the bar, the
  // meet's date, or a program's name.
  const bar = useRef(null);
  const [hide, setHide] = useState('');
  const land = useLand();
  const spot = (id) => ({ on: front, onHide: (h) => setHide(h ? id : ''), onLand: () => land.land(48) });
  const block = useLanding('wk-block', spot('block'));
  const meet = useLanding('wk-meet', spot('meet'));
  const whole = useLanding('wk-name', { ...spot('name'), text: plan.name }); // the program you switched to
  const [, title, date] = /^(.*?)(\w{3} \d+)?$/.exec(plan.name);
  const right = week == null ? plan.right : plan.right.replace(/^Week \d+/, `Week ${week}`);
  return (
    <Animated.View style={land.card}>
    <TapCard onPress={() => onPress(boxOf(bar, width))} accessibilityLabel={`${plan.name}, ${right}. Open the plan`} testID="wk-p-edit">
      <Row>
        <View ref={meet} collapsable={false} style={{ flexShrink: 1 }}><View ref={whole} collapsable={false}><T s={16} w={600} lh={22} numberOfLines={1} testID="wk-p-name" style={{ opacity: hide === 'name' ? 0 : 1 }}>{title}{date ? <T s={16} w={600} lh={22} c={hide === 'meet' ? 'transparent' : C.ink}>{date}</T> : null}</T></View></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T testID="wk-p-week">{right}</T>
          <Chevron />
        </View>
      </Row>
      {plan.blocks.length ? (
        <>
          <View ref={bar} collapsable={false} style={{ flexDirection: 'row', gap: GAP, marginTop: 16 }}>
            {pieces.map((p, i) => <Piece key={i} from={p.from} len={p.len} w={p.len * one} at={at} last={plan.last} />)}
          </View>
          <View style={{ height: 16 * Math.max(1, fontScale), marginTop: 8 }}>
            {namesFor(plan.blocks, one, inner, Math.max(1, fontScale)).map((b) => (
              <View key={b.i} ref={pieces[b.i].on ? block : undefined} collapsable={false} style={[{ position: 'absolute' }, b.last ? { right: 0 } : { left: b.x }]}>
                <T s={12} lh={16} num="proportional" c={pieces[b.i].on ? C.ink : C.mute} numberOfLines={1} style={{ opacity: hide === 'block' && pieces[b.i].on ? 0 : 1 }}>{b.name}</T>
              </View>
            ))}
          </View>
        </>
      ) : null}
      {plan.prep ? <T c={C.soft} style={{ marginTop: 8 }} testID="wk-prep">Meet prep starts this week.</T> : null}
    </TapCard>
    </Animated.View>
  );
});

// ---------- lifts ----------
const mark = (gain) => (gain > 0 ? C.gain : C.drop);
export function Lifts({ rows, live, min, unit }) {
  return (
    <View style={{ marginTop: 12, minHeight: min }}>
      {rows.map((r, i) => {
        const more = !r.n;
        const ok = live && r.done === r.of && r.of > 0;
        const part = live && !ok && r.done > 0;
        const ink = ok ? C.mute : null;
        return (
          <View key={i} accessible accessibilityLabel={`${r.n ? `${r.n}, ` : ''}${r.sets} ${r.kg}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: more ? 24 : 36, marginTop: more ? -8 : 0, paddingBottom: more ? 4 : 0 }}>
            {i && !more ? <Line /> : null}
            <T w={600} num="proportional" c={ink || C.ink} numberOfLines={1} style={{ flex: 1 }}>{rowName(r.n)}</T>
            {r.gain ? <T w={700} c={mark(r.gain)} testID="wk-gain">{`Max ${signed(r.gain)} ${unit}`}</T> : null}
            <T c={ink || C.soft}>{part ? `${r.done} of ${r.of} done` : r.sets}</T>
            <T w={r.soft ? 500 : 700} num="tabular" c={ink || (r.soft ? C.soft : C.ink)} numberOfLines={1} style={{ width: 84, textAlign: 'right' }}>{r.kg}</T>
          </View>
        );
      })}
    </View>
  );
}
export const Track = ({ at }) => (
  <View style={{ height: 4, borderRadius: 2, backgroundColor: '#2b2b2b', marginTop: 12, overflow: 'hidden' }}>
    <View style={{ height: 4, borderRadius: 2, backgroundColor: C.ink, width: `${Math.round(at * 100)}%` }} />
  </View>
);

// The workout's clock. It keeps the seconds to itself, so the card around it never redraws.
export function Clock({ coach, start, now, testID }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const h = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(h);
  }, []);
  const s = Math.max(0, now() - start);
  return <T testID={testID}>{s > 4 * 36e5 ? `Started ${Math.floor(s / 36e5)}h ago` : coach.mmss(s / 1000)}</T>;
}

// ---------- the week ----------
// The tick by a finished day. draw: it is new, so it is drawn in from the left.
function DayTick({ on, draw }) {
  const t = useSharedValue(draw ? 0 : 1);
  useEffect(() => {
    if (draw) t.set(withDelay(120, withTiming(1, { duration: 240, easing: OUT4 })));
  }, [draw, t]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: -12 * (1 - t.get()) }] }));
  const b = useAnimatedStyle(() => ({ transform: [{ translateX: 12 * (1 - t.get()) }] }));
  return (
    <Animated.View style={[{ width: 12, height: 12, overflow: 'hidden' }, a]}>
      <Animated.View style={b}>
        <Svg width={12} height={12} viewBox="0 0 12 12"><Path d="M2 6.4l2.8 2.8L10 3.4" fill="none" stroke={on ? '#000' : C.soft} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" /></Svg>
      </Animated.View>
    </Animated.View>
  );
}

function Days({ days, sel, up, fresh, onPick }) {
  const { width } = useWindowDimensions();
  const n = days.length;
  const many = n > 4;
  const s = many && width <= 380 ? 12 : 14;
  return (
    <View accessibilityLabel="Day" style={{ marginTop: 12, backgroundColor: '#0a0a0a', borderRadius: 20, padding: 4 }}>
      <View style={{ flexDirection: 'row' }}>
        <Animated.View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${100 / n}%`, borderRadius: 16, backgroundColor: C.ink, transform: [{ translateX: `${sel * 100}%` }], transitionProperty: 'transform', transitionDuration: 280, transitionTimingFunction: EASE }} />
        {days.map((d, i) => {
          const on = i === sel;
          return (
            <Pressable
              key={d.k}
              onPress={() => { if (!on) { buzz(10); onPick(i); } }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${d.long}, ${d.name}${d.done ? ', done' : i === up ? ', up next' : ''}`}
              testID={`wk-day-${d.k}`}
              style={{ flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center' }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <T s={12} lh={16} num="proportional" c={on ? '#000' : C.soft} numberOfLines={1} maxFontSizeMultiplier={1.3}>{d.small}</T>
                {d.done ? <DayTick key={`${d.id}-${fresh}`} on={on} draw={!!fresh && d.id === fresh} /> : null}
              </View>
              <T s={s} w={600} lh={20} c={on ? '#000' : C.soft} numberOfLines={1} maxFontSizeMultiplier={1.2}>{many && d.short === 'Deadlift' ? 'Dead' : d.short}</T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// fresh: the workout you just finished. Its day stands there first, gets its tick, and 700 ms
// later the week moves on to the next one (onMoved: also to the next week).
// main: a ref that gets the lime button (what it says and does) and onMain is told when it changes,
// for the copy TabHome keeps on the screen of a short phone. onSize: the card's place on the page.
export function WeekCard({ week, coach, now, fresh, onMoved, onStart, onLive, onSee, onGoOn, main, onMain, onSize, children }) {
  const still = useStill();
  const card = useRef(null);
  const { width } = useWindowDimensions();
  const at = Math.max(0, fresh ? week.days.findIndex((d) => d.id === fresh) : week.up >= 0 ? week.up : week.days.length - 1);
  const [pick, setPick] = useState(null); // { of, i }: a day you tapped, while the week stays as it is
  const of = `${week.W}|${week.up}|${week.count}|${fresh || ''}`;
  const sel = pick && pick.of === of && week.days[pick.i] ? pick.i : at;
  const o = useSharedValue(1);
  const was = useRef(sel);
  const fade = useAnimatedStyle(() => ({ opacity: o.get() }));
  useEffect(() => {
    if (was.current === sel) return;
    was.current = sel;
    if (still) return;
    o.set(0);
    o.set(withTiming(1, { duration: 240, easing: OUT4 }));
  }, [sel, o, still]);
  const moved = useRef(onMoved);
  moved.current = onMoved;
  useEffect(() => {
    if (!fresh) return undefined;
    if (still) {
      moved.current();
      return undefined;
    }
    const a = setTimeout(() => buzz(16), 360);
    const b = setTimeout(() => moved.current(), 1060);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [fresh, still]);
  const b = week.body(sel);
  const go = useCallback((fn, lime) => (btn) => {
    const box = boxOf(card, width);
    fn(b.k, { card: box, button: btn, lime });
  }, [b.k, width]);
  const lime = b.act === 'start' ? 'Start session' : b.act === 'live' ? b.label : '';
  if (main) main.current = lime ? go(b.act === 'live' ? onLive : onStart, true) : null;
  useEffect(() => { if (onMain) onMain(lime); }, [lime, onMain]);
  return (
    <Card ref={card} collapsable={false} onLayout={onSize} testID="wk-up-next">
      <Row style={{ minHeight: 20 }}>
        <Label>{week.cap}</Label>
        <T testID="wk-count">{week.count}</T>
      </Row>
      <Days days={week.days} sel={sel} up={week.up} fresh={fresh} onPick={(i) => { if (fresh) moved.current(); setPick({ of: fresh ? `${week.W}|${week.up}|${week.count}|` : of, i }); }} />
      <Animated.View style={[{ marginTop: 16 }, fade]}>
        <Row style={{ minHeight: 20 }}>
          <Label testID="wk-up-cap">{b.cap}</Label>
          {b.act === 'live' ? <Clock coach={coach} start={b.start} now={now} testID="wk-clock" /> : null}
        </Row>
        <Title testID="wk-p-next-name">{b.title}</Title>
        <T c={C.mute} style={{ marginTop: 4 }} testID="wk-meta">{b.meta}</T>
        {b.act === 'live' ? <Track at={b.of ? b.sets / b.of : 0} /> : null}
        <Lifts rows={b.rows} unit={coach.unit()} live={b.act === 'live'} min={week.recovery ? 108 : 164} />
        {b.act === 'start' ? <Push top={12} play label="Start session" onPress={go(onStart, true)} testID="wk-p-start" />
          : b.act === 'live' ? <Push top={12} label={b.label} onPress={go(onLive, true)} testID="wk-live" />
          : b.act === 'see' && b.more ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Push top={12} lime={false} label="See the session" onPress={() => onSee(b.id)} testID="wk-see" /></View>
              <View style={{ flex: 1 }}><Push top={12} lime={false} label="Keep going" onPress={go((_, at) => onGoOn(b.id, at), false)} testID="wk-keep-going" /></View>
            </View>
          )
          : b.act === 'see' ? <Push top={12} lime={false} label="See the session" onPress={() => onSee(b.id)} testID="wk-see" />
          : b.act === 'early' ? <Push top={12} lime={false} label="Train today instead" onPress={go(onStart, false)} testID="wk-early" />
          : <Push top={12} lime={false} label={week.back || 'Back to today'} onPress={() => setPick({ of, i: week.up >= 0 ? week.up : at })} testID="wk-back-day" />}
      </Animated.View>
      {children}
    </Card>
  );
}

// ---------- free sessions ----------
export function FreeLive({ free, onLive }) {
  const card = useRef(null);
  const { width } = useWindowDimensions();
  return (
    <Card ref={card} collapsable={false} testID="wk-up-next">
      <Row style={{ minHeight: 20 }}>
        <Label>In progress</Label>
        <T c={C.mute}>Free session</T>
      </Row>
      <Title testID="wk-p-next-name">{free.name}</Title>
      <T c={C.mute} style={{ marginTop: 4 }} testID="wk-meta">{free.meta}</T>
      <Track at={free.of ? free.sets / free.of : 0} />
      <Push label={`Back to ${free.temp ? 'workout' : free.name}`} onPress={(btn) => onLive(null, { card: boxOf(card, width), button: btn, lime: true })} testID="wk-live" />
    </Card>
  );
}
export function FreeRow({ done, onPress }) {
  const name = useRef(null);
  const { width } = useWindowDimensions();
  return (
    <Pressable
      onPress={() => { buzz(10); onPress(boxOf(name, width)); }}
      accessibilityRole="button"
      accessibilityLabel={`Free session.${done ? ` ${done} done today.` : ''} Your plan stays`}
      testID="wk-free"
      style={({ pressed }) => ({ minHeight: 52, borderRadius: 24, paddingHorizontal: 16, backgroundColor: pressed ? PRESS : C.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 })}
    >
      <View ref={name} collapsable={false}><T s={16} w={600} lh={22}>Free session</T></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
        <T c={C.mute} numberOfLines={1} style={{ flexShrink: 1 }}>{done ? `${done} done` : 'Your plan stays'}</T>
        {done ? <Svg width={16} height={16} viewBox="0 0 20 20"><Path d="M4 10.5l4 4 8-9" fill="none" stroke={C.ink} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" /></Svg> : null}
        <Chevron />
      </View>
    </Pressable>
  );
}

// The design's note at the bottom: black on ink, with one thing to press.
export function Toast({ toast, bottom }) {
  if (!toast || !toast.text) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 24, right: 24, bottom }}>
      <View accessibilityLiveRegion="polite" testID="toast" style={{ minHeight: 44, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: C.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <T w={600} num="proportional" c="#000" style={{ flexShrink: 1 }}>{toast.text}</T>
        {toast.action ? (
          <Pressable onPress={toast.onAction} accessibilityRole="button" testID="toast-action" hitSlop={12} style={{ minHeight: 20, justifyContent: 'center' }}>
            <T w={800} c="#000" style={{ textDecorationLine: 'underline' }}>{toast.action}</T>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
