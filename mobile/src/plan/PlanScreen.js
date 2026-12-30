import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { Card, Down, Label, Line, Push, ROW_PRESS } from '../home/parts';
import { useTabSpace } from '../navigation/GlassTabBar';
import { OUT4 } from '../onboard/frame';
import { C, Chevron, T, useStable } from '../onboard/parts';
import { rowName, useStill } from '../workout/TabCards';
import { useLand } from '../workout/land';
import { planPage } from './page';
import { Back, Fold, GoRow } from './parts';
import { clamp01, useLanding, useMove, usePageMove } from './move';

// The plan page, from the interactive Workout design: how long to go, the road there, one week at a
// time. What it says is worked out in page.js. Opened from the Workout card, that card's bar travels
// up and becomes this page's bar.
const MID = '#6e6e69';
const REST = '#333331';

// One block of the bar: ink for the weeks behind you, a softer grey for the week you're in.
const Block = ({ b, cur }) => {
  const at = (n) => `${Math.max(0, Math.min(100, (n / b.weeks) * 100))}%`;
  return (
    <View style={{ flex: b.weeks, height: 6, borderRadius: 3, backgroundColor: b.past ? C.ink : REST, overflow: 'hidden' }}>
      {b.now ? <View style={[bar, { width: at(cur - b.from + 1), backgroundColor: MID }]} /> : null}
      {b.now && cur > b.from ? <View style={[bar, { width: at(cur - b.from), backgroundColor: C.ink }]} /> : null}
    </View>
  );
};
const bar = { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 3 };
// A finished block's tick.
const Done = () => <Svg width={18} height={18} viewBox="0 0 20 20"><Path d="M4 10.5l4 4 8-9" fill="none" stroke={C.soft} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" /></Svg>;
const Tick = ({ size, sw = 2.2 }) => <Svg width={size} height={size} viewBox="0 0 12 12"><Path d="M2 6.4l2.8 2.8L10 3.4" fill="none" stroke={C.soft} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" /></Svg>;
const Gear = () => (
  <Svg width={20} height={20} viewBox="0 0 24 24">
    <Path d="M4 7h9M19 7h1M4 17h1M11 17h9" stroke={C.ink} strokeWidth={1.8} strokeLinecap="round" fill="none" />
    <Circle cx={16} cy={7} r={2.6} stroke={C.ink} strokeWidth={1.8} fill="none" />
    <Circle cx={8} cy={17} r={2.6} stroke={C.ink} strokeWidth={1.8} fill="none" />
  </Svg>
);

function BlockRow({ b, line = true, onPress }) {
  return (
    <Pressable onPress={() => { buzz(10); onPress(b); }} accessibilityRole="button" accessibilityLabel={`${b.name}, ${b.past ? 'done' : b.now ? 'now' : `starts ${b.when}`}`} testID={`plan-block-${b.from + 1}`} style={({ pressed }) => ({ minHeight: 48, marginHorizontal: -16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, backgroundColor: pressed ? ROW_PRESS : 'transparent' })}>
      {line ? <Line /> : null}
      <T s={16} w={b.past ? 500 : 600} num="proportional" c={b.past ? C.soft : C.ink} numberOfLines={1} style={{ flexShrink: 1 }}>{b.name}</T>
      {b.past ? <Done /> : b.now ? (
        <View style={{ backgroundColor: C.ink, borderRadius: 10, paddingHorizontal: 8 }}><T s={12} w={600} lh={20} c="#000">Now</T></View>
      ) : <T c={C.soft} num="proportional">{b.when}</T>}
    </Pressable>
  );
}
function Group({ title, side, open: first, children, testID }) {
  const [open, setOpen] = useState(first);
  return (
    <View>
      <Pressable onPress={() => { buzz(10); setOpen(!open); }} accessibilityRole="button" accessibilityState={{ expanded: open }} testID={testID} style={{ minHeight: 52, marginHorizontal: -16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Line />
        <T s={16} w={600}>{title}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{side ? <T c={C.soft} num="proportional">{side}</T> : null}<Down open={open} /></View>
      </Pressable>
      <View style={{ marginHorizontal: -16 }}><Fold open={open}><View style={{ paddingHorizontal: 16 }}>{children}</View></Fold></View>
    </View>
  );
}

const Arrow = ({ dir, off, onPress, label, testID }) => (
  <Pressable disabled={off} onPress={() => { buzz(10); onPress(); }} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off }} testID={testID} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: pressed ? '#333' : '#242424', alignItems: 'center', justifyContent: 'center', opacity: off ? 0.35 : 1 })}>
    <Chevron dir={dir} color={C.ink} w={8} h={14} />
  </Pressable>
);

const LiftRow = ({ r, first }) => {
  const more = !r.n;
  return (
    <View accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: more ? 24 : 36, marginTop: more ? -8 : 0, paddingBottom: more ? 4 : 0 }}>
      {first || more ? null : <Line />}
      <T w={600} num="proportional" numberOfLines={1} style={{ flex: 1 }}>{rowName(r.n)}</T>
      <T c={C.soft}>{r.sets}</T>
      <T w={r.soft ? 500 : 700} num="tabular" c={r.soft ? C.soft : C.ink} numberOfLines={1} style={{ width: 84, textAlign: 'right' }}>{r.kg}</T>
    </View>
  );
};

// A day of the week: tap it and its lifts unfold under it.
const DayRow = React.memo(function DayRow({ d, open, first, onOpen, onEdit, onTrain }) {
  const name = useRef(null);
  const { width } = useWindowDimensions();
  const rows = useMemo(() => (open ? d.rows() : null), [open, d]);
  const keep = useRef(rows); // still there while it folds
  if (rows) keep.current = rows;
  return (
    <View style={{ marginHorizontal: -16, paddingHorizontal: 16 }}>
      {first ? null : <Line />}
      <Pressable onPress={() => { buzz(10); onOpen(d.k); }} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${d.small}, ${d.name}${d.done ? ', done' : d.tag ? `, ${d.tag.toLowerCase()}` : ''}`} testID={`plan-day-${d.k}`} style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T c={C.soft} num="proportional" numberOfLines={1} style={{ width: /^Day/.test(d.small) ? 44 : 36 }}>{d.small}</T>
        <View style={{ flex: 1, alignItems: 'flex-start', paddingVertical: 4 }}>
          <View ref={name} collapsable={false}><T s={16} w={600} num="proportional" numberOfLines={2} testID={`plan-day-${d.k}-name`}>{d.name}</T></View>
        </View>
        {d.done ? <Tick size={16} /> : d.tag ? <T w={600} num="proportional" testID={`plan-day-${d.k}-status`}>{d.tag}</T> : null}
        <Down open={open} />
      </Pressable>
      <Fold open={open}>
        <View style={{ paddingBottom: 16 }} testID={`plan-lifts-${d.k}`}>
          {(keep.current || []).map((r, i) => <LiftRow key={i} r={r} first={!i} />)}
          {d.edit || d.live ? <Push top={12} h={44} s={14} lime={false} label={d.live ? 'Back to the workout' : 'Edit this day'} onPress={() => onEdit(d, boxOf(name, width))} testID={`plan-edit-${d.k}`} /> : null}
          {onTrain && d.edit && d.here && !d.now ? <Push top={8} h={44} s={14} lime={false} label="Train today instead" onPress={(b) => onTrain(d.k, b)} testID={`plan-train-${d.k}`} /> : null}
        </View>
      </Fold>
    </View>
  );
});

// "82.5%": rolls to the new week's number.
function Pct({ v, still }) {
  const [n, setN] = useState(v);
  const at = useRef(v);
  useEffect(() => {
    const from = at.current;
    if (from === v) return undefined;
    if (still) { at.current = v; setN(v); return undefined; }
    let h;
    let t0 = null;
    const f = (t) => {
      if (t0 == null) t0 = t;
      const x = Math.min(1, (t - t0) / 280);
      at.current = x < 1 ? Math.round((from + (v - from) * (1 - (1 - x) ** 4)) * 2) / 2 : v;
      setN(at.current);
      if (x < 1) h = requestAnimationFrame(f);
    };
    h = requestAnimationFrame(f);
    return () => cancelAnimationFrame(h);
  }, [v, still]);
  return <T w={600} num="tabular">{`${n}%`}</T>;
}

// The week you look at. keep: a ref that holds { sel, open } for when you come back from a day.
const Week = React.memo(function Week({ week, N, openK, tops, still, onWeek, onOpen, onTops, onEdit, onTrain, onLayout }) {
  const o = useSharedValue(1);
  const was = useRef(week.i);
  useEffect(() => {
    if (was.current === week.i) return;
    was.current = week.i;
    if (still) return;
    o.set(0);
    o.set(withTiming(1, { duration: 280, easing: OUT4 }));
  }, [week.i, o, still]);
  const fade = useAnimatedStyle(() => ({ opacity: o.get() }));
  return (
    <Card onLayout={onLayout} testID="plan-week" style={{ paddingBottom: week.days.length ? 0 : 16, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
          <T s={20} w={700} lh={26} ls={-0.02} accessibilityRole="header" testID="plan-week-title">{week.title}</T>
          <T c={C.soft} num="proportional" testID="plan-week-sub">{week.sub}</T>
        </View>
        <Arrow dir="left" off={!week.i} onPress={() => onWeek(week.i - 1)} label="Week before" testID="plan-week-prev" />
        <Arrow dir="right" off={week.i >= N - 1} onPress={() => onWeek(week.i + 1)} label="Week after" testID="plan-week-next" />
      </View>
      <Animated.View style={[{ marginTop: 12 }, fade]}>
        {week.days.map((d, i) => <DayRow key={`${week.i}-${d.k}`} d={d} first={!i} open={openK === d.k} onOpen={onOpen} onEdit={onEdit} onTrain={onTrain} />)}
        {week.days.length ? null : <T c={C.soft}>Rest, no sessions.</T>}
      </Animated.View>
      {week.tops.length && week.days.length ? (
        <View style={{ marginHorizontal: -16, paddingHorizontal: 16 }}>
          <Line />
          <Pressable onPress={() => { buzz(10); onTops(); }} accessibilityRole="button" accessibilityState={{ expanded: tops }} testID="plan-tops" style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T c={C.soft} num="proportional" style={{ flex: 1 }}>Heaviest sets, % of max</T>
            <Down open={tops} />
          </Pressable>
          <Fold open={tops}>
            <View style={{ paddingBottom: 8 }}>
              {week.tops.map(([n, p]) => (
                <View key={n} style={{ minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }} testID={`plan-top-${n}`}>
                  <T c={C.soft}>{n}</T>
                  <Pct v={p} still={still} />
                </View>
              ))}
            </View>
          </Fold>
        </View>
      ) : null}
    </Card>
  );
});

// from: where the bar on the Workout card is ({ y }), or null.
export function PlanScreen({ coach, data, today, now, from, back = 'Workout', onBack, onEdit, onTrain, onSettings, onSwitch, onMove, onAttempts, onResults }) {
  const insets = useSafeAreaInsets();
  const tabs = useTabSpace();
  const still = useStill();
  const { height } = useWindowDimensions();
  const v = useMemo(() => planPage(coach, today, now()), [coach, data, today, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sel, setSel] = useState(v ? v.cur : 0);
  const [openK, setOpenK] = useState(null);
  const [tops, setTops] = useState(false);
  // Another plan under the same page (a new meet date, a new block): this week again.
  const id = v ? `${v.kind}|${v.N}|${v.cur}|${v.end ? v.end.date : ''}` : '';
  const was = useRef(id);
  if (v && was.current !== id) {
    was.current = id;
    if (sel !== v.cur) setSel(v.cur);
    if (openK) setOpenK(null);
  }
  const at = v ? Math.max(0, Math.min(v.N - 1, sel)) : 0;
  const week = useMemo(() => (v ? v.week(at) : null), [v, at]);
  const scroll = useRef(null);
  const place = useRef({ week: 0, stack: 0, y: 0 });
  const go = useStable((i) => { setSel(i); setOpenK(null); });
  const block = useStable((b) => {
    go(b.now ? v.cur : b.from);
    const p = place.current;
    const over = p.stack + p.week + Math.min(p.tall || 440, 440) - p.y - (height - tabs);
    if (over > 0 && scroll.current) scroll.current.scrollTo({ y: p.y + over, animated: !still });
  });
  const open = useCallback((k) => setOpenK((o) => (o === k ? null : k)), []);
  const flip = useCallback(() => setTops((x) => !x), []);
  const edit = useStable((d, box) => onEdit({ week: at + 1, k: d.k, name: d.name, now: d.now, here: d.here, live: d.live, W: d.W, bi: d.bi, di: d.di }, box && box.y > 40 && box.y < height - tabs ? { x: box.x, y: box.y } : null));

  // A day of this week that isn't up: only while nothing is under way.
  const train = useStable((k, b) => onTrain(k, b));
  const free = !coach.liveSess();

  // The date you picked lands in the Meet day row.
  const [hide, setHide] = useState(false);
  const land = useLand();
  const date = useLanding('plan-meet', { onHide: setHide, onLand: () => land.land(48) });

  // Opening out of the card: the bar first, the rest around it, the big number last.
  const m = usePageMove();
  const { t, out, bar: isBar } = useMove();
  const line = useRef(null);
  const d = useSharedValue(0);
  const measured = useRef(false);
  const measure = () => {
    if (measured.current || !isBar || !from) return;
    const b = boxOf(line, 0);
    if (!b) return;
    measured.current = true;
    d.set(from.y - b.y);
  };
  const far = useSharedValue(0); // scrolled away: the bar isn't there to travel back
  const p = useAnimatedStyle(() => {
    const x = t.get() * (1 - out.get());
    return x >= 1 ? { zIndex: 1, transform: [{ translateY: 0 }] } : { opacity: 1 - far.get() * out.get(), transform: [{ translateY: d.get() * (1 - x) * (1 - far.get()) }] };
  });
  const card = useAnimatedStyle(() => ({ opacity: isBar ? clamp01((t.get() * (1 - out.get()) - 0.15) / 0.7) : 1 }));
  const big = useAnimatedStyle(() => ({ opacity: isBar ? clamp01((t.get() * (1 - out.get()) - 0.9) * 10) : 1 }));
  const black = useAnimatedStyle(() => ({ opacity: isBar ? 1 - far.get() * out.get() : 1 }));
  if (!v) return null;
  const { cap, count, blocks, end } = v;
  const parts = [m.parts, m.rise];
  const meetCard = v.attempts ? (
    <Animated.View key="meet" style={parts}>
      <Card style={{ paddingVertical: 0, overflow: 'hidden' }} testID="plan-meet-rows">
        <GoRow first soft h={56} title="Attempts" side={v.attempts.open ? '' : `Opens ${v.attempts.at}`} onPress={v.attempts.open ? onAttempts : null} testID="plan-attempts" />
        {v.results ? <GoRow h={56} title="Meet results" onPress={onResults} testID="plan-results" /> : null}
      </Card>
    </Animated.View>
  ) : null;
  const weekCard = (
    <Animated.View key="week" style={parts} onLayout={(e) => { place.current.week = e.nativeEvent.layout.y; place.current.tall = e.nativeEvent.layout.height; }}>
      <Week week={week} N={v.N} openK={openK} tops={tops} still={still} onWeek={go} onOpen={open} onTops={flip} onEdit={edit} onTrain={free ? train : null} />
    </Animated.View>
  );
  const rows = (list, skip) => list.map((b, i) => <BlockRow key={b.i} b={b} line={i > 0 || !skip} onPress={block} />);
  return (
    <View style={{ flex: 1 }} testID="plan-screen" collapsable={false}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, isBar ? black : m.back]} />
      <ScrollView ref={scroll} onLayout={measure} onScroll={(e) => { place.current.y = e.nativeEvent.contentOffset.y; far.set(place.current.y > 40 ? 1 : 0); }} scrollEventThrottle={32} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top, paddingHorizontal: 24, paddingBottom: tabs + 16 }}>
        <Animated.View style={m.parts}>
          <Back label={back} onPress={onBack} testID="plan-back" />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <Pressable onPress={() => { buzz(10); onSwitch(); }} accessibilityRole="button" accessibilityLabel="Your programs" testID="plan-switch" style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
              <T s={28} w={800} lh={31} ls={-0.04} numberOfLines={1} accessibilityRole="header" testID="plan-title" style={{ flexShrink: 1 }}>{v.title}</T>
              <Svg width={14} height={9} viewBox="0 0 12 8" style={{ flexShrink: 0 }}><Path d="M1 1.5l5 5 5-5" fill="none" stroke={C.mute} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" /></Svg>
            </Pressable>
            <Pressable onPress={() => { buzz(10); onSettings(); }} accessibilityRole="button" accessibilityLabel={v.own ? 'Edit program' : 'Plan settings'} testID="plan-settings" style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: pressed ? C.chip : '#1a1a1a', alignItems: 'center', justifyContent: 'center' })}><Gear /></Pressable>
          </View>
        </Animated.View>
        <View style={{ gap: 12, paddingTop: 12 }} onLayout={(e) => { place.current.stack = e.nativeEvent.layout.y; }}>
          <Animated.View style={isBar ? null : parts}>
            <Animated.View style={land.card}>
              <View style={{ padding: 16, paddingBottom: 0 }}>
                <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: C.card, borderRadius: 24 }, card]} />
                <Animated.View style={isBar ? m.parts : null}><Label testID="plan-cap">{cap}</Label></Animated.View>
                <Animated.View style={[{ flexDirection: 'row', alignItems: 'baseline', marginTop: 8 }, big]}>
                  <T s={40} w={800} lh={40} ls={-0.04} testID="plan-count">{String(count[0])}</T>
                  {count[1] ? <T s={16} w={600} c={C.soft} style={{ marginLeft: 11 }}>{count[1]}</T> : null}
                </Animated.View>
                <Animated.View ref={line} collapsable={false} style={[{ flexDirection: 'row', gap: 4, marginTop: 16 }, p]} importantForAccessibility="no-hide-descendants">
                  {blocks.map((b) => <Block key={b.i} b={b} cur={v.cur} />)}
                </Animated.View>
                <Animated.View style={[{ marginTop: 12, overflow: 'hidden', marginHorizontal: -16, paddingHorizontal: 16, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 }, isBar ? m.parts : null]} testID="plan-blocks">
                  {v.prep ? (
                    <>
                      <Group title="Build" open={!v.inPrep} testID="plan-group-build">{rows(blocks.filter((b) => b.off))}</Group>
                      <Group title="Meet prep" side={v.inPrep ? '' : v.prep} open={v.inPrep} testID="plan-group-prep">{rows(blocks.filter((b) => !b.off))}</Group>
                    </>
                  ) : rows(blocks)}
                  {end ? (
                    <GoRow big title="Meet day" label={`Meet day, ${end.date}${end.move ? '. Move your meet' : ''}`} onPress={end.move ? onMove : null} testID="plan-meet">
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Animated.View style={land.thing}><View ref={date} collapsable={false}><T w={600} num="proportional" style={{ opacity: hide ? 0 : 1 }} testID="plan-meet-date">{end.short}</T></View></Animated.View>
                        {end.move ? <Chevron /> : null}
                      </View>
                    </GoRow>
                  ) : null}
                </Animated.View>
              </View>
            </Animated.View>
          </Animated.View>
          {v.results ? [meetCard, weekCard] : [weekCard, meetCard]}
        </View>
      </ScrollView>
    </View>
  );
}
