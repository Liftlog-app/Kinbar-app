import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { Deck } from '../components/Deck';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { Card, Down, Label, Line, Push, ROW_PRESS } from '../home/parts';
import { useTabSpace } from '../navigation/GlassTabBar';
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
const ROAD_H = 48; // one block of the road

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

function BlockRow({ b, onPress }) {
  return (
    <Pressable onPress={() => { buzz(10); onPress(b); }} accessibilityRole="button" accessibilityLabel={`${b.name}, ${b.past ? 'done' : `starts ${b.when}`}`} testID={`plan-block-${b.from + 1}`} style={({ pressed }) => [blockRow, { backgroundColor: pressed ? ROW_PRESS : 'transparent' }]}>
      <Line />
      <T s={16} w={b.past ? 500 : 600} num="proportional" c={b.past ? C.soft : C.ink} numberOfLines={1} style={{ flexShrink: 1 }}>{b.name}</T>
      {b.past ? <Done /> : <T c={C.soft} num="proportional">{b.when}</T>}
    </Pressable>
  );
}
const blockRow = { minHeight: ROAD_H, marginHorizontal: -16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 };
// The road to the meet: the block you're in. Tap it and the others unfold around it, in their order.
function Road({ blocks, open, onOpen, onBlock }) {
  const at = Math.max(0, blocks.findIndex((b) => b.now));
  const here = blocks[at];
  const rest = (list) => (list.length ? <View style={{ marginHorizontal: -16 }}><Fold open={open}><View style={{ paddingHorizontal: 16 }}>{list.map((b) => <BlockRow key={b.i} b={b} onPress={onBlock} />)}</View></Fold></View> : null);
  return (
    <>
      {rest(blocks.slice(0, at))}
      <Pressable onPress={() => { buzz(10); onOpen(); }} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${here.name}, now. All blocks`} testID="plan-road" style={({ pressed }) => [blockRow, { backgroundColor: pressed ? ROW_PRESS : 'transparent' }]}>
        <Line />
        <T s={16} w={600} num="proportional" numberOfLines={1} style={{ flexShrink: 1 }} testID="plan-road-name">{here.name}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ backgroundColor: C.ink, borderRadius: 10, paddingHorizontal: 8 }}><T s={12} w={600} lh={20} c="#000">Now</T></View>
          <Down open={open} />
        </View>
      </Pressable>
      {rest(blocks.slice(at + 1))}
    </>
  );
}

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
const DayRow = React.memo(function DayRow({ d, side, open, onOpen, onEdit, onTrain }) {
  const id = (x) => `${x}${side ? '-side' : ''}`;
  const name = useRef(null);
  const { width } = useWindowDimensions();
  const rows = useMemo(() => (open ? d.rows() : null), [open, d]);
  const keep = useRef(rows); // still there while it folds
  if (rows) keep.current = rows;
  return (
    <View style={{ marginHorizontal: -16, paddingHorizontal: 16 }}>
      <Line />
      <Pressable onPress={() => { buzz(10); onOpen(d.k); }} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${d.small}, ${d.name}${d.done ? ', done' : d.tag ? `, ${d.tag.toLowerCase()}` : ''}`} testID={id(`plan-day-${d.k}`)} style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T c={C.soft} num="proportional" numberOfLines={1} style={{ width: /^Day/.test(d.small) ? 44 : 36 }}>{d.small}</T>
        <View style={{ flex: 1, alignItems: 'flex-start', paddingVertical: 4 }}>
          <View ref={name} collapsable={false}><T s={16} w={600} num="proportional" numberOfLines={2} testID={id(`plan-day-${d.k}-name`)}>{d.name}</T></View>
        </View>
        {d.done ? <Tick size={16} /> : d.tag ? <T w={600} num="proportional" testID={id(`plan-day-${d.k}-status`)}>{d.tag}</T> : null}
        <Down open={open} />
      </Pressable>
      <Fold open={open}>
        <View style={{ paddingBottom: 16 }} testID={id(`plan-lifts-${d.k}`)}>
          {(keep.current || []).map((r, i) => <LiftRow key={i} r={r} first={!i} />)}
          {d.edit || d.live ? <Push top={12} h={44} s={14} lime={false} label={d.live ? 'Back to the workout' : 'Edit this day'} onPress={() => onEdit(d, boxOf(name, width))} testID={id(`plan-edit-${d.k}`)} /> : null}
          {onTrain && d.edit && d.here && !d.now ? <Push top={8} h={44} s={14} lime={false} label="Train today instead" onPress={(b) => onTrain(d.k, b)} testID={id(`plan-train-${d.k}`)} /> : null}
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

// A quiet row at the foot of the week.
const FootRow = ({ title, open, onPress, testID }) => (
  <View style={{ marginHorizontal: -16, paddingHorizontal: 16 }}>
    <Line />
    <Pressable onPress={() => { buzz(10); onPress(); }} accessibilityRole="button" accessibilityState={open == null ? undefined : { expanded: open }} testID={testID} style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <T c={C.soft} num="proportional" style={{ flex: 1 }}>{title}</T>
      {open == null ? null : <Down open={open} />}
    </Pressable>
  </View>
);

// The day a folded week shows: the one that is up, else the last one done; another week its first.
const dayUp = (week) => {
  const n = week.days.length;
  if (n < 2) return -1;
  const up = week.days.findIndex((d) => d.tag);
  return up >= 0 ? up : week.here ? n - 1 : 0;
};

// One week: a workout, and the rest unfolds around it with "All 4 days". Every week starts out the
// same height, so a swipe never changes the size. side: a neighbour, only there to be seen.
const Week = React.memo(function Week({ week, N, side, openK, tops, all, still, onHome, onOpen, onTops, onAll, onEdit, onTrain, back }) {
  const id = (x) => `${x}${side ? '-side' : ''}`;
  const up = dayUp(week);
  const days = (list) => list.map((d) => <DayRow key={d.k} d={d} side={side} open={!side && openK === d.k} onOpen={onOpen} onEdit={onEdit} onTrain={onTrain} />);
  const fold = (inside) => <View style={{ marginHorizontal: -16 }}><Fold grows open={all}><View style={{ paddingHorizontal: 16 }}>{inside}</View></Fold></View>;
  const heavy = week.tops.length && week.days.length ? (
    <>
      <FootRow title="Heaviest sets, % of max" open={tops} onPress={onTops} testID={id('plan-tops')} />
      <Fold open={tops}>
        <View style={{ paddingBottom: 8 }}>
          {week.tops.map(([n, p]) => (
            <View key={n} style={{ minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }} testID={id(`plan-top-${n}`)}>
              <T c={C.soft}>{n}</T>
              <Pct v={p} still={still} />
            </View>
          ))}
        </View>
      </Fold>
    </>
  ) : null;
  return (
    <Card testID={id('plan-week')} style={{ minHeight: WEEK_H, paddingBottom: 0, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46 }}>
        <View style={{ flex: 1 }} accessibilityLiveRegion={side ? 'none' : 'polite'}>
          <T s={20} w={700} lh={26} ls={-0.02} accessibilityRole="header" testID={id('plan-week-title')}>{week.title}</T>
          <T c={C.soft} num="proportional" numberOfLines={1} adjustsFontSizeToFit testID={id('plan-week-sub')}>{week.sub}</T>
        </View>
        {week.here ? <T c={C.soft} lh={26} testID={id('plan-week-of')} style={{ alignSelf: 'flex-start' }}>{`${week.n} of ${N}`}</T> : (
          <Pressable onPress={onHome} accessibilityRole="button" accessibilityLabel={`Back to ${back.toLowerCase()}`} testID={id('plan-week-back')} style={({ pressed }) => ({ height: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: pressed ? '#333' : '#242424' })}>
            <T w={600} num="proportional">{back}</T>
          </Pressable>
        )}
      </View>
      <View style={{ marginTop: 12 }}>
        {up < 0 ? <>{days(week.days)}{heavy}</> : (
          <>
            {up ? fold(days(week.days.slice(0, up))) : null}
            {days([week.days[up]])}
            {up < week.days.length - 1 || heavy ? fold(<>{days(week.days.slice(up + 1))}{heavy}</>) : null}
            <FootRow title={`All ${week.days.length} days`} open={all} onPress={onAll} testID={id('plan-all')} />
          </>
        )}
        {week.days.length ? null : <T c={C.soft} style={{ paddingBottom: 16 }}>Rest, no sessions.</T>}
      </View>
    </Card>
  );
});
const WEEK_H = 178;
// The page's margin, where the week next door peeks in: a tap there goes to it.
const sideTap = { position: 'absolute', top: 0, bottom: 0, width: 24 };

// from: where the bar on the Workout card is ({ y }), or null.
export function PlanScreen({ coach, data, today, now, from, back = 'Workout', onBack, onEdit, onTrain, onSettings, onSwitch, onMove, onAttempts, onResults }) {
  const insets = useSafeAreaInsets();
  const tabs = useTabSpace();
  const still = useStill();
  const { width, height } = useWindowDimensions();
  const v = useMemo(() => planPage(coach, today, now()), [coach, data, today, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sel, setSel] = useState(v ? v.cur : 0);
  const [openK, setOpenK] = useState(null);
  const [tops, setTops] = useState(false);
  const [road, setRoad] = useState(false); // all blocks
  const [all, setAll] = useState(false); // all days of this week
  // Another plan under the same page (a new meet date, a new block): this week again.
  const id = v ? `${v.kind}|${v.N}|${v.cur}|${v.end ? v.end.date : ''}` : '';
  const was = useRef(id);
  if (v && was.current !== id) {
    was.current = id;
    if (sel !== v.cur) setSel(v.cur);
    if (openK) setOpenK(null);
    if (road) setRoad(false);
    if (all) setAll(false);
  }
  const at = v ? Math.max(0, Math.min(v.N - 1, sel)) : 0;
  // Each week is worked out once, when it first comes near.
  const week = useMemo(() => { const kept = {}; return (i) => { kept[i] = kept[i] || v.week(i); return kept[i]; }; }, [v]);
  const deck = useRef(null);
  const turn = useStable((i) => { if (deck.current) { buzz(10); deck.current.go(i); } });
  const home = useStable(() => turn(v.cur));
  const scroll = useRef(null);
  const place = useRef({ week: 0, stack: 0, y: 0 });
  const go = useStable((i) => { setSel(i); setOpenK(null); });
  // Picking a block closes the road, so the week it goes to moves up by the rows that fold away.
  const block = useStable((b) => {
    go(b.from);
    setRoad(false);
    const p = place.current;
    const tall = all ? Math.min(440, 88 + 52 * (v.week(b.from).days.length + 2)) : WEEK_H;
    const over = p.stack + p.week - ROAD_H * (v.blocks.length - 1) + tall - p.y - (height - tabs);
    if (over > 0 && scroll.current) scroll.current.scrollTo({ y: p.y + over, animated: !still });
  });
  const flipRoad = useCallback(() => setRoad((x) => !x), []);
  const flipAll = useCallback(() => setAll((x) => !x), []);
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
  const meetCard = v.attempts && v.attempts.open ? ( // only once there is something to open
    <Animated.View key="meet" style={parts}>
      <Card style={{ paddingVertical: 0, overflow: 'hidden' }} testID="plan-meet-rows">
        <GoRow first soft h={56} title="Attempts" onPress={onAttempts} testID="plan-attempts" />
        {v.results ? <GoRow h={56} title="Meet results" onPress={onResults} testID="plan-results" /> : null}
      </Card>
    </Animated.View>
  ) : null;
  const weekCard = (
    <Animated.View key="week" style={parts} onLayout={(e) => { place.current.week = e.nativeEvent.layout.y; }}>
      <Deck
        ref={deck}
        i={at}
        n={v.N}
        step={width - 48 + 8}
        inset={24}
        onPick={go}
        testID="plan-deck"
        render={(i, front) => <Week week={week(i)} side={!front} back={v.next ? 'Next week' : 'This week'} N={v.N} openK={openK} tops={tops} all={all} still={still} onHome={home} onAll={flipAll} onOpen={open} onTops={flip} onEdit={edit} onTrain={free ? train : null} />}
      >
        {at > 0 ? <Pressable onPress={() => turn(at - 1)} accessibilityRole="button" accessibilityLabel="Week before" testID="plan-week-prev" style={[sideTap, { left: 0 }]} /> : null}
        {at < v.N - 1 ? <Pressable onPress={() => turn(at + 1)} accessibilityRole="button" accessibilityLabel="Week after" testID="plan-week-next" style={[sideTap, { right: 0 }]} /> : null}
      </Deck>
    </Animated.View>
  );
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
                  <Road blocks={blocks} open={road} onOpen={flipRoad} onBlock={block} />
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
