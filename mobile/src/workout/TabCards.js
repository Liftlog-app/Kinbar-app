import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { Deck } from '../components/Deck';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { useReducedMotion } from '../device/motion';
import { OUT4 } from '../onboard/frame';
import { C, Chevron, T, useStable } from '../onboard/parts';
import { Card, Down, Label, Line, PRESS, Push, Row, TapCard } from '../home/parts';
import { signed } from '../home/today';
import { useLanding } from '../plan/move';
import { Fold } from '../plan/parts';
import { useLand } from './land';
import { rowName } from '../program/liftLibrary';

// The cards of the Workout tab, measured from the interactive Workout design: your plan with its
// bar, the week as a stack of its workouts, and Free session.
export const Title = ({ style, ...p }) => <T s={28} w={800} lh={31} ls={-0.04} accessibilityRole="header" textBreakStrategy="balanced" style={[{ marginTop: 4 }, style]} {...p} />;
// The design's short names; the bench is just "Bench" here, as on Home.
export { rowName };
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
  // Only the block you're in is named, where its piece of the bar begins.
  const here = pieces.findIndex((p) => p.on);
  const left = here < 0 ? 0 : pieces[here].from * one + GAP * here;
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
            {here < 0 ? null : (
              <View ref={block} collapsable={false} style={[{ position: 'absolute' }, left + pieces[here].name.length * 6.6 * Math.max(1, fontScale) > inner ? { right: 0 } : { left }]}>
                <T s={12} lh={16} num="proportional" numberOfLines={1} testID="wk-p-block" style={{ opacity: hide === 'block' ? 0 : 1 }}>{pieces[here].name}</T>
              </View>
            )}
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
// from: the first row's place in the whole list, for its line.
export function Lifts({ rows, live, unit, from = 0 }) {
  return (
    <View style={{ marginTop: from ? 0 : 12 }}>
      {rows.map((r, j) => {
        const i = from + j;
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

// The days of the week as dots: the one you look at is the long one, finished ones are brighter.
// They are a button too: the next workout.
function Dots({ days, at, onNext, testID }) {
  return (
    <Pressable onPress={onNext} accessibilityRole="button" accessibilityLabel={`Workout ${at + 1} of ${days.length}. Next one`} testID={testID} style={{ height: 44, marginVertical: -12, marginRight: -16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {days.map((d, i) => <View key={d.k} style={{ width: i === at ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: i === at ? C.ink : d.done ? C.soft : '#4a4a48' }} />)}
    </Pressable>
  );
}

// Two lifts say what a day is; the rest unfolds. Not when that would hide only one, and not when
// you're on one of the rest. Returns the row the fold starts at, or 0.
export function foldAt(rows, live) {
  const starts = rows.map((r, i) => (r.n ? i : -1)).filter((i) => i >= 0);
  if (starts.length < 4) return 0;
  return live && rows.slice(starts[2]).some((r) => r.done > 0 && r.done < r.of) ? 0 : starts[2];
}
const MORE_H = 44;
// How tall a day's card is, from what is on it. All cards of a week are as tall as the tallest one,
// so a swipe never changes the size (Nheil 2026-12-30).
export function cardHeight(b, open, scale = 1) {
  const rows = (l) => l.reduce((h, r) => h + (r.n ? 36 : 16), 0);
  const cut = foldAt(b.rows, b.act === 'live');
  const lifts = cut ? rows(open ? b.rows : b.rows.slice(0, cut)) + MORE_H : rows(b.rows);
  return 32 + 20 + 4 + 31 * scale + (b.meta ? 4 + 20 * scale : 0) + (b.act === 'live' ? 16 : 0) + 12 + lifts + 62;
}

// Edit sits next to the day's button: a grey circle with a pencil.
function Pencil({ label, onPress, testID }) {
  const [down, setDown] = useState(false);
  return (
    <Pressable onPressIn={() => { buzz(10); setDown(true); }} onPressOut={() => setDown(false)} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={{ width: 50, height: 50, borderRadius: 25, marginTop: 12, backgroundColor: down ? '#333331' : C.key, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={20} height={20} viewBox="0 0 20 20"><Path d="M3.5 16.5l.8-3.6 9.1-9.1a1.6 1.6 0 0 1 2.3 0l.5.5a1.6 1.6 0 0 1 0 2.3l-9.1 9.1z" fill="none" stroke={C.ink} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" /></Svg>
    </Pressable>
  );
}

// One day of the week. front: it is the card in front; its neighbours look the same, but their names
// for the tests end in -side and nothing on them can be touched.
const DayCard = React.memo(function DayCard({ b, days, at, front, fresh, open, low, unit, coach, now, back, onMore, onNext, onStart, onLive, onSee, onGoOn, onBack, onTitle, onEdit }) {
  const name = useRef(null);
  const { width } = useWindowDimensions();
  const id = (x) => (front ? x : `${x}-side`);
  const live = b.act === 'live';
  const cut = foldAt(b.rows, live);
  const more = cut ? b.rows.slice(cut).filter((r) => r.n).length : 0;
  return (
    <View testID={id(`wk-card-${b.k}`)} style={{ minHeight: low, borderRadius: 24, borderWidth: 1, borderColor: '#333331', backgroundColor: C.card, padding: 15 }}>
      <Row style={{ minHeight: 20 }}>
        <Label testID={id('wk-up-cap')}>{b.cap}</Label>
        {days.length > 1 ? <Dots days={days} at={at} onNext={onNext} testID={id('wk-dots')} /> : null}
      </Row>
      <View onLayout={(e) => onTitle(b.k, e.nativeEvent.layout.height)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
        <View ref={name} collapsable={false} style={{ flexShrink: 1 }}><Title testID={id('wk-p-next-name')} style={{ marginTop: 0 }}>{b.title}</Title></View>
        {b.act === 'see' ? (
          <View testID={id('wk-done')} style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
            <DayTick key={fresh || ''} on draw={!!fresh && b.id === fresh} />
          </View>
        ) : null}
      </View>
      {b.meta ? (
        <Row style={{ marginTop: 4 }}>
          <T c={C.mute} testID={id('wk-meta')}>{b.meta}</T>
          {live ? <Clock coach={coach} start={b.start} now={now} testID={id('wk-clock')} /> : null}
        </Row>
      ) : null}
      {live ? <Track at={b.of ? b.sets / b.of : 0} /> : null}
      <Lifts rows={cut ? b.rows.slice(0, cut) : b.rows} unit={unit} live={live} />
      {cut ? (
        <>
          <Fold open={open}><Lifts rows={b.rows.slice(cut)} from={cut} unit={unit} live={live} /></Fold>
          <Pressable onPress={onMore} accessibilityRole="button" accessibilityState={{ expanded: open }} testID={id('wk-more')} style={{ height: MORE_H, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Line />
            <T w={600} num="proportional" c="#a5a5a0">{open ? 'Show less' : `+${more} more`}</T>
            <Down open={open} />
          </Pressable>
        </>
      ) : null}
      <View style={{ flexGrow: 1 }} />
      {live ? <Push top={12} label={b.label} onPress={onLive} testID={id('wk-live')} />
        : b.act === 'see' && b.more ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Push top={12} lime={false} label="See the session" onPress={() => onSee(b.id)} testID={id('wk-see')} /></View>
            <View style={{ flex: 1 }}><Push top={12} lime={false} label="Keep going" onPress={onGoOn} testID={id('wk-keep-going')} /></View>
          </View>
        )
        : b.act === 'see' ? <Push top={12} lime={false} label="See the session" onPress={() => onSee(b.id)} testID={id('wk-see')} />
        : (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              {b.act === 'start' ? <Push top={12} play label="Start session" onPress={onStart} testID={id('wk-p-start')} />
                : b.act === 'early' ? <Push top={12} lime={false} label="Train today instead" onPress={onStart} testID={id('wk-early')} />
                : <Push top={12} lime={false} label={back} onPress={onBack} testID={id('wk-back-day')} />}
            </View>
            {onEdit ? <Pencil label={`Edit ${b.title}`} onPress={() => onEdit(b.k, boxOf(name, width))} testID={id('wk-edit')} /> : null}
          </View>
        )}
    </View>
  );
});

// The week as a stack of cards, one for each workout: swipe, or tap the dots.
// fresh: the workout you just finished. Its card stands there first, gets its tick, and 700 ms
// later the next one comes up (onMoved: also when that is in the next week).
// main: a ref that gets the lime button (what it says and does) and onMain is told when it changes,
// for the copy TabHome keeps on the screen of a short phone. onSize: the card's place on the page.
export function WeekCard({ week, coach, now, fresh, onMoved, onStart, onLive, onSee, onGoOn, onEdit, main, onMain, onSize }) {
  const still = useStill();
  const card = useRef(null);
  const deck = useRef(null);
  const { width, fontScale } = useWindowDimensions();
  const at = Math.max(0, fresh ? week.days.findIndex((d) => d.id === fresh) : week.up >= 0 ? week.up : week.days.length - 1);
  const [pick, setPick] = useState(null); // { of, i }: a day you swiped to, while the week stays as it is
  const same = `${week.W}|${week.up}|${week.count}|`;
  const of = `${same}${fresh || ''}`;
  const sel = pick && (pick.of === of || pick.of === same) && week.days[pick.i] ? pick.i : at;
  const [open, setOpen] = useState(false);
  const moved = useRef(onMoved);
  moved.current = onMoved;
  // A swipe, a tap on the dots, or the week moving on by itself has come to rest.
  const picked = useStable((i) => {
    setPick({ of: same, i });
    if (fresh) moved.current();
  });
  const n = week.days.length;
  const turn = useStable(() => { if (deck.current) { buzz(10); deck.current.go((sel + 1) % n, 1); } });
  const home = useStable(() => { if (deck.current) deck.current.go(week.up >= 0 ? week.up : at); });
  const on = useStable(() => {
    if (week.up >= 0 && week.up !== sel && deck.current) deck.current.go(week.up, 1);
    else moved.current();
  });
  useEffect(() => {
    if (!fresh) return undefined;
    if (still) {
      moved.current();
      return undefined;
    }
    const a = setTimeout(() => buzz(16), 360);
    const b = setTimeout(on, 1060);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [fresh, still, on]);
  const bodies = useMemo(() => week.days.map((_, i) => week.body(i)), [week]);
  const b = bodies[sel];
  const go = (fn, lime) => (btn) => fn(b.k, { card: boxOf(card, width), button: btn, lime });
  const lime = b.act === 'start' ? 'Start session' : b.act === 'live' ? b.label : '';
  if (main) main.current = lime ? go(b.act === 'live' ? onLive : onStart, true) : null;
  useEffect(() => { if (onMain) onMain(lime); }, [lime, onMain]);
  // A long name on two lines makes its card taller, and so all of them.
  const [titles, setTitles] = useState({});
  const title = useStable((k, h) => { if (h > 0 && titles[k] !== h) setTitles((x) => ({ ...x, [k]: h })); });
  const scale = Math.max(1, fontScale);
  const low = Math.max(...bodies.map((x) => cardHeight(x, open, scale) + Math.max(0, (titles[x.k] || 0) - 31 * scale)));
  const flip = useStable(() => { buzz(10); setOpen(!open); });
  const start = useStable((btn) => go(onStart, b.act === 'start')(btn));
  const resume = useStable((btn) => go(onLive, true)(btn));
  const goOn = useStable((btn) => onGoOn(b.id, { card: boxOf(card, width), button: btn, lime: false }));
  const see = useStable((x) => onSee(x));
  const change = useStable((k, box) => onEdit(k, box));
  return (
    <View ref={card} collapsable={false} onLayout={onSize} testID="wk-up-next" style={{ zIndex: 0, marginBottom: n > 2 ? 16 : n > 1 ? 8 : 0 }}>
      <Deck
        ref={deck}
        stack
        loop
        i={sel}
        n={n}
        step={width}
        onPick={picked}
        tag={week.W}
        testID="wk-deck"
        render={(i, front) => <DayCard b={bodies[i]} days={week.days} at={i} front={front} fresh={fresh} open={open} low={low} unit={coach.unit()} coach={coach} now={now} back={week.back || 'Back to today'} onMore={flip} onNext={turn} onStart={start} onLive={resume} onSee={see} onGoOn={goOn} onBack={home} onTitle={title} onEdit={onEdit && week.up >= 0 ? change : null} />}
      >
        {n > 2 ? <View style={[edge, { left: 24, right: 24, bottom: -16, opacity: 0.65 }]} /> : null}
        {n > 1 ? <View style={[edge, { left: 12, right: 12, bottom: -8 }]} /> : null}
      </Deck>
    </View>
  );
}
const edge = { position: 'absolute', top: 20, borderRadius: 24, borderWidth: 1, borderColor: '#4a4a47', backgroundColor: '#2a2a28' };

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
      accessibilityLabel={`Free session${done ? `. ${done} done today` : ''}`}
      testID="wk-free"
      style={({ pressed }) => ({ minHeight: 52, borderRadius: 24, paddingHorizontal: 16, backgroundColor: pressed ? PRESS : C.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 })}
    >
      <View ref={name} collapsable={false}><T s={16} w={600} lh={22}>Free session</T></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
        {done ? <T c={C.mute} numberOfLines={1} style={{ flexShrink: 1 }}>{`${done} done`}</T> : null}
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
