import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { buzz } from '../device/haptics';
import { OUT4 } from '../onboard/frame';
import { C, Chevron, Seg, T, useStable } from '../onboard/parts';
import { LiftChart } from './LiftChart';
import { N, dayText, half } from './lifts';
import { Card, Label, Line, ROW_PRESS, Row, Unit, deltaInk } from './parts';
import { num, signed } from './today';
import { useReducedMotion } from '../device/motion';
import { Modal } from '../components/Modal';

const isoAt = (n) => new Date(n * 864e5).toISOString().slice(0, 10);

// The number and the words under it. They change with every step of a finger, so they keep their
// own state and the rest of the page stands still.
const Readout = React.forwardRef(function Readout({ page, range, pinned }, ref) {
  const r = page.ranges[range];
  const [v, setV] = useState(() => half(r.vals[0]));
  const [d, setD] = useState(r.delta);
  const [at, setAt] = useState(-1);
  useImperativeHandle(ref, () => ({ setV, setD, setAt }), []);
  const u = page.unit;
  const day = at >= 0 ? dayText(isoAt(Math.round(r.from + (r.days * at) / (N - 1))), range > 2) : '';
  const words = day || (pinned ? `From ${num(pinned.w)} ${u} × ${pinned.r}, ${dayText(pinned.date)}` : `${signed(d)} ${u} ${r.words}`);
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', height: 40, marginTop: 12 }}>
        <T s={40} w={800} lh={40} ls={-0.04} maxFontSizeMultiplier={1} testID="lift-number">{num(v)}</T>
        <Unit>{u}</Unit>
      </View>
      <T w={600} num="proportional" c={day || pinned ? C.ink : deltaInk(d)} style={{ marginTop: 8 }} testID="lift-delta">{words}</T>
    </>
  );
});

const Fact = ({ label, w, unit, sub, testID }) => (
  <Card style={{ flex: 1 }} testID={testID}>
    <Label>{label}</Label>
    <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 4 }}>
      <T s={20} w={800} lh={25} ls={-0.03}>{num(w)}</T>
      <Unit>{unit}</Unit>
    </View>
    <T s={12} c={C.mute} num="proportional" style={{ marginTop: 4 }}>{sub}</T>
  </Card>
);

// A lift's own page, opened from its row on Home. It lies over Home and the tab bar: Home goes to
// black while this comes in.
export function LiftPage({ page, onClosed }) {
  const still = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const inner = width - 48 - 32;
  const [range, setRange] = useState(0);
  const [pinned, setPinned] = useState(null); // a top set
  const t = useSharedValue(0); // opening
  const out = useSharedValue(0); // closing
  const chart = useRef(null);
  const text = useRef(null);
  const scroll = useRef(null);
  const top = useRef(0); // how far the page is scrolled
  const chartY = useRef(0);
  const closing = useRef(false);

  useEffect(() => {
    // Not in the frame the page is made in, or its first steps are lost.
    let h = requestAnimationFrame(() => {
      h = requestAnimationFrame(() => t.set(withTiming(1, { duration: still ? 0 : 420, easing: OUT4 })));
    });
    return () => cancelAnimationFrame(h);
  }, [still, t]);
  const close = useStable(() => {
    if (closing.current) return;
    closing.current = true;
    const end = () => onClosed();
    out.set(withTiming(1, { duration: still ? 0 : 240, easing: OUT4 }, (ok) => {
      'worklet';
      if (ok) scheduleOnRN(end);
    }));
  });
  const dark = useAnimatedStyle(() => ({ opacity: out.get() > 0 ? 1 - Math.max(0, (out.get() - 0.2) / 0.8) : Math.min(1, t.get() * 2.5) }));
  const body = useAnimatedStyle(() => ({ opacity: out.get() > 0 ? Math.max(0, 1 - out.get() * 2.5) : Math.max(0, (t.get() - 0.3) / 0.7) }));

  const setV = useCallback((v) => text.current && text.current.setV(v), []);
  const setD = useCallback((v) => text.current && text.current.setD(v), []);
  const setAt = useCallback((i) => {
    if (i >= 0) setPinned(null);
    if (text.current) text.current.setAt(i);
  }, []);
  const pick = useStable((i) => {
    setPinned(null);
    setRange(i);
    chart.current.setRange(i);
  });
  const tapSet = useStable((s) => {
    buzz(10);
    if (pinned && pinned.id === s.id) {
      setPinned(null);
      chart.current.unpin();
      return;
    }
    // A set from before this range: show the shortest range that has it.
    let at = range;
    if (s.day < page.ranges[at].from) {
      const wide = page.ranges.findIndex((r, i) => i > at && r.from <= s.day);
      if (wide > 0) {
        at = wide;
        setRange(at);
        chart.current.setRange(at);
      }
    }
    const r = page.ranges[at];
    setPinned(s);
    chart.current.pin(Math.max(0, Math.min(N - 1, ((s.day - r.from) / r.days) * (N - 1))), s.est);
    if (top.current > chartY.current - 90) scroll.current.scrollTo({ y: Math.max(0, chartY.current - 150), animated: !still });
  });
  const r = page.ranges[range];
  const items = useMemo(() => page.ranges.map((x, i) => [i, x.name]), [page]);
  const u = page.unit;
  const last = half(r.vals[N - 1]);
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={close} testID="lift-page">
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#000' }, dark]} />
        <Animated.View style={[{ flex: 1 }, body]}>
          <ScrollView ref={scroll} onScroll={(e) => { top.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={32} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top, paddingHorizontal: 24, paddingBottom: insets.bottom + 24 }}>
            <Pressable onPress={() => { buzz(10); close(); }} accessibilityRole="button" accessibilityLabel="Back to Home" testID="lift-back" style={{ alignSelf: 'flex-start', height: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 16 }}>
              <Chevron dir="left" color={C.soft} w={8} h={14} sw={1.7} />
              <T c={C.soft} num="proportional">Home</T>
            </Pressable>
            <T s={28} w={800} lh={31} ls={-0.04} accessibilityRole="header" testID="lift-title">{page.label}</T>
            <View style={{ gap: 12, marginTop: 8 }} onLayout={(e) => { chartY.current = e.nativeEvent.layout.y + 120; }}>
              <Card>
                <Label>Est. max</Label>
                <Readout ref={text} page={page} range={range} pinned={pinned} />
                <LiftChart ref={chart} page={page} range={range} intro={t} width={inner} onNumber={setV} onDelta={setD} onAt={setAt} label={`${num(last)} ${u} now, ${signed(r.delta)} ${r.words}`} />
                <View style={{ height: 18, marginTop: 4, marginRight: 40 }} testID="lift-ticks">
                  {r.ticks.map(([x, s]) => (
                    <T key={`${x}${s}`} s={12} lh={17} c={C.mute} num="proportional" numberOfLines={1} style={{ position: 'absolute', left: x * (inner - 46), transform: [{ translateX: x < 0.06 ? 0 : x === 1 ? '-100%' : '-50%' }] }}>{s}</T>
                  ))}
                </View>
                {r.still ? <T s={12} lh={17} c={C.mute} num="proportional" style={{ marginTop: 12 }} testID="lift-still">{r.still}</T> : null}
                <Seg items={items} value={range} onPick={pick} label="Time range" prefix="range-" h={52} inner={22} bg="#0a0a0a" idle={C.mute} ms={280} style={{ marginTop: 16 }} />
              </Card>
              {page.heavy || page.third ? (
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  {page.heavy ? <Fact label="Heaviest" w={page.heavy.w} unit={u} sub={page.heavy.sub} testID="lift-heavy" /> : null}
                  {page.third ? <Fact label="Planned third" w={page.third.w} unit={u} sub={page.third.when} testID="lift-third" /> : null}
                </View>
              ) : null}
              {page.top.length ? (
                <Card style={{ paddingBottom: 0, overflow: 'hidden' }} testID="lift-top">
                  <Row style={{ marginBottom: 4 }}><Label>Top sets</Label><Label>Est. max</Label></Row>
                  {page.top.map((s, i) => {
                    const on = !!pinned && pinned.id === s.id;
                    const sub = `${s.e ? `RPE ${num(s.e)} · ` : ''}${dayText(s.date)}`;
                    return (
                      <Pressable key={s.id} onPress={() => tapSet(s)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${num(s.w)} ${u} for ${s.r}, ${sub}, estimated max ${num(s.est)} ${u}. Show on graph`} testID={`top-set-${i}`} style={({ pressed }) => ({ minHeight: 52, marginHorizontal: -16, paddingHorizontal: 16, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: pressed || on ? ROW_PRESS : 'transparent' })}>
                        {i ? <Line /> : null}
                        <View style={{ flexShrink: 1 }}>
                          <T s={16} w={600} lh={21}>{`${num(s.w)} ${u} × ${s.r}`}</T>
                          <T s={12} c={C.mute} num="proportional">{sub}</T>
                        </View>
                        <T s={16} w={800} lh={21}>{num(s.est)}</T>
                      </Pressable>
                    );
                  })}
                </Card>
              ) : null}
            </View>
          </ScrollView>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}
