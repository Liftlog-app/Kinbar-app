import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Path } from 'react-native-svg';
import { fonts, useTheme } from '../theme';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { Card, Label, Line, Push } from '../home/parts';
import { useTabSpace } from '../navigation/GlassTabBar';
import { useDrag } from '../onboard/drag';
import { OUT4 } from '../onboard/frame';
import { C, Count, T, useStable } from '../onboard/parts';
import { AddRow, EDGE, FIELD, Fold, Leaving, Page, Quiet, Sign, WeightBox } from '../plan/parts';
import { LiftPop, swapAsk } from '../program/LiftPop';
import { rowName, useStill } from '../workout/TabCards';
import { ordinal } from '../workout/edits';
import { num } from '../workout/logCard';
import { factLine, stepReps, withKg, withLift, withLifts, withMove, withSwap, without } from './logic';
import { autoWeight, liftWeights } from './weights';

// A routine's lifts, and an empty workout's: the interactive design's #free-lifts and #free-new.
const BIG = [['Squat', 'Squat'], ['Bench press', 'Bench'], ['Deadlift', 'Deadlift']];

const Grip = () => <Svg width={16} height={12} viewBox="0 0 16 12"><Path d="M1 2h14M1 6h14M1 10h14" stroke="#85857f" strokeWidth={1.8} strokeLinecap="round" /></Svg>;

// − 3 + in an outlined box, with its name over it.
function Box({ title, value, less, more, name, onStep, testID, tight }) {
  const side = { width: tight ? 36 : 44, height: 48, alignItems: 'center', justifyContent: 'center' };
  const key = (d, on) => (
    <Pressable disabled={!on} onPressIn={() => buzz(10)} onPress={() => onStep(d)} accessibilityRole="button" accessibilityLabel={`${d < 0 ? 'Fewer' : 'More'} ${title.toLowerCase()}, ${name}`} accessibilityState={{ disabled: !on }} testID={`${testID}-${d < 0 ? 'dn' : 'up'}`} style={({ pressed }) => [side, { borderRadius: 16, opacity: on ? 1 : 0.35, backgroundColor: pressed ? C.chip : 'transparent' }]}>
      <Sign kind={d < 0 ? 'less' : 'more'} size={16} />
    </Pressable>
  );
  return (
    <View style={{ flex: 1 }}>
      <T s={12} c={C.soft} style={{ marginBottom: 4 }}>{title}</T>
      <View style={{ height: 48, borderRadius: 16, backgroundColor: FIELD, flexDirection: 'row', alignItems: 'center' }}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 16, borderWidth: 1, borderColor: EDGE }]} />
        {key(-1, less)}
        <T s={tight ? 14 : 16} w={700} center numberOfLines={1} maxFontSizeMultiplier={1.3} accessibilityLiveRegion="polite" testID={testID} style={{ flex: 1 }}>{String(value)}</T>
        {key(1, more)}
      </View>
    </View>
  );
}

// One lift. drag: { at, to, dy, h, gen } shared by all rows; while one is held the others make room.
// gen: the order it was drawn in. After a drop the rows are made again in their new order, so what
// the drag had moved can't show for a frame on top of it.
function LiftRow({ e, i, n, gen, drag, w, auto, unit, tight, first, open, fresh, gone, onGone, onOpen, onMove, onDrag, on }) {
  const still = useStill();
  const { at, to, dy, h, gen: held } = drag;
  const grab = useDrag({
    axis: 'y',
    grab: () => {
      'worklet';
      held.set(gen);
      at.set(i);
      to.set(i);
      dy.set(0);
      scheduleOnRN(onDrag, true);
    },
    move: (by) => {
      'worklet';
      const y = Math.max(-i * h.get(), Math.min((n - 1 - i) * h.get(), by));
      dy.set(y);
      const next = Math.max(0, Math.min(n - 1, i + Math.round(y / h.get())));
      if (next !== to.get()) {
        to.set(next);
        scheduleOnRN(buzz, 10);
      }
    },
    let_: () => {
      'worklet';
      const goal = to.get();
      const done = () => {
        'worklet';
        if (goal === i) at.set(-1);
        scheduleOnRN(onDrag, false);
        if (goal !== i) scheduleOnRN(onMove, i, goal, true);
      };
      if (still) done();
      else dy.set(withTiming((goal - i) * h.get(), { duration: 90, easing: OUT4 }, done));
    },
  });
  const move = useAnimatedStyle(() => {
    if (at.get() < 0 || held.get() !== gen) return { zIndex: 0, transform: [{ translateY: 0 }] };
    if (at.get() === i) return { zIndex: 2, transform: [{ translateY: dy.get() }] };
    const by = i > at.get() && i <= to.get() ? -h.get() : i < at.get() && i >= to.get() ? h.get() : 0;
    return { zIndex: 1, transform: [{ translateY: still ? by : withTiming(by, { duration: 280, easing: OUT4 }) }] };
  });
  const lifted = useAnimatedStyle(() => ({ opacity: at.get() === i && held.get() === gen ? 1 : 0 }));
  const name = rowName(e.n);
  const kg = w.w ? `${num(w.w)} ${unit}` : w.word;
  return (
    <Animated.View style={move} collapsable={false}>
      <Leaving gone={gone} onGone={onGone} fresh={fresh}>
        <View style={{ marginHorizontal: -16, paddingHorizontal: 16, backgroundColor: C.card }}>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: C.seg }, lifted]} />
          {first ? null : <Line />}
          <View onLayout={(ev) => h.set(ev.nativeEvent.layout.height)} style={{ minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 8, marginRight: -12 }}>
            <Pressable
              onPress={() => { buzz(10); onOpen(i); }}
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              accessibilityLabel={`${name}, ${e.sets} × ${e.reps}, ${kg}`}
              accessibilityActions={[...(i ? [{ name: 'moveUp', label: 'Move up' }] : []), ...(i < n - 1 ? [{ name: 'moveDown', label: 'Move down' }] : [])]}
              onAccessibilityAction={(ev) => {
                const d = { moveUp: -1, moveDown: 1 }[ev.nativeEvent.actionName];
                if (d && i + d >= 0 && i + d < n) onMove(i, i + d);
              }}
              testID={`wk-r-lift-${i}`}
              style={{ flex: 1, minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 8 }}
            >
              <View style={{ flex: 1 }}>
                <T s={16} w={600} num="proportional" numberOfLines={1}>{name}</T>
                <T c={C.soft} testID={`wk-r-line-${i}`}>{`${e.sets} × ${e.reps}`}</T>
              </View>
              {w.w ? <Count s={16} w={700} value={Math.round(w.w * 4)} ms={280} reset={unit} still={still} text={(v) => `${num(v === Math.round(w.w * 4) ? w.w : Math.round(v / 2) / 2)} ${unit}`} testID={`wk-r-kg-${i}`} /> : <T c={C.soft} testID={`wk-r-kg-${i}`}>{w.word}</T>}
            </Pressable>
            {n > 1 ? (
              <GestureDetector gesture={grab}>
                <View collapsable={false} testID={`wk-r-grip-${i}`} importantForAccessibility="no" accessible={false} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Grip /></View>
              </GestureDetector>
            ) : <View style={{ width: 12 }} />}
          </View>
          <Fold open={open}>
            <View style={{ paddingBottom: 16 }}>
              <View style={{ flexDirection: 'row', gap: tight ? 8 : 12, paddingTop: 4, marginBottom: 12 }}>
                <Box title="Sets" value={e.sets} name={name} less={e.sets > 1} more={e.sets < 10} onStep={(d) => on.lift(i, { sets: +e.sets + d })} testID={open ? 'wk-r-sets' : ''} tight={tight} />
                <Box title="Reps" value={e.reps} name={name} less={!!stepReps(e.reps, -1)} more={!!stepReps(e.reps, 1)} onStep={(d) => on.lift(i, { reps: stepReps(e.reps, d) })} testID={open ? 'wk-r-reps' : ''} tight={tight} />
              </View>
              {open ? <WeightBox value={w.w} auto={auto} unit={unit} name={name} step={unit === 'kg' ? 2.5 : 5} onSet={(v) => on.kg(i, v)} /> : null}
              <View style={{ flexDirection: 'row', gap: tight ? 8 : 12 }}>
                <Quiet label="Swap" onPress={() => on.swap(i)} testID={open ? 'wk-r-swap' : undefined} style={{ flex: 1 }} />
                <Quiet label="Remove" onPress={() => on.remove(i)} testID={open ? 'wk-r-remove' : undefined} style={{ flex: 1 }} />
              </View>
            </View>
          </Fold>
        </View>
      </Leaving>
    </Animated.View>
  );
}

// r: the routine, saved or a draft; put(fn) changes it. temp: an empty workout. isNew: made just now.
export function RoutineEdit({ coach, clock, data, r, put, temp, isNew, start, fly, back, live, say, onBack, onStart, onDelete, onLive }) {
  const t = useTheme();
  const still = useStill();
  const tabs = useTabSpace();
  const { width, height } = useWindowDimensions();
  const [open, setOpen] = useState(start === 'open' && r.ex.length > 1 ? 0 : -1);
  const [ask, setAsk] = useState(start === 'add' ? { title: 'Add lifts', has: [] } : null);
  const [fresh, setFresh] = useState([]);
  const [going, setGoing] = useState(-1);
  const [gen, setGen] = useState(0);
  const [name, setName] = useState(r.name);
  const [typing, setTyping] = useState(false);
  const scroll = useRef(null);
  const at = useRef(0);
  const list = useRef(null);
  const unit = coach.unit();
  const weights = useMemo(() => liftWeights(coach, clock, r), [coach, clock, r]);
  const auto = useMemo(() => (open >= 0 && r.ex[open] ? autoWeight(coach, clock, r, open) : null), [coach, clock, r, open]);
  const a = useSharedValue(-1);
  const to = useSharedValue(-1);
  const dy = useSharedValue(0);
  const h = useSharedValue(60);
  const held = useSharedValue(0);
  const drag = useMemo(() => ({ at: a, to, dy, h, gen: held }), [a, to, dy, h, held]);

  // Undo puts the lifts back as they were, not the name you may have typed since.
  const undo = (was) => () => { setOpen(-1); setGen((g) => g + 1); put((x) => ({ ...x, ex: was })); };
  const add = (names) => {
    setOpen(-1);
    setFresh(names.filter((n) => !r.ex.some((e) => e.n === n)));
    put((x) => withLifts(x, names));
  };
  const onMove = useStable((from, goal, dropped) => {
    const was = r.ex;
    if (dropped) buzz(16);
    setOpen(-1);
    setFresh([]);
    setGen((g) => g + 1);
    put((x) => withMove(x, from, goal));
    say(`${rowName(was[from].n)} is now ${ordinal(goal + 1)}`, undo(was));
  });
  const onDrag = useStable((on) => { if (on) { buzz(10); Keyboard.dismiss(); setOpen(-1); } });
  const unfold = useStable((i) => {
    setFresh([]);
    setOpen((o) => (o === i ? -1 : i));
    if (open === i) return;
    // What unfolded under the dock comes up.
    setTimeout(() => {
      const b = boxOf(list, 0);
      if (!b || !scroll.current) return;
      const over = b.y + h.get() * (i + 1) + 236 - (height - tabs - 50);
      if (over > 0) scroll.current.scrollTo({ y: at.current + over, animated: !still });
    }, still ? 0 : 300);
  });
  const on = {
    lift: (i, more) => put((x) => withLift(x, i, more)),
    kg: (i, v) => put((x) => withKg(x, i, v)),
    swap: (i) => setAsk({ ...swapAsk(coach, r.ex[i].n, { has: r.ex.map((e) => e.n) }), i }),
    remove: (i) => { setOpen(-1); setGoing(i); },
  };
  const removed = (i) => {
    const was = r.ex;
    setGoing(-1);
    put((x) => without(x, i));
    say(`${rowName(was[i].n)} removed`, undo(was));
  };
  const picked = (v) => {
    const { i } = ask;
    setAsk(null);
    if (i == null) return add(v);
    const was = r.ex;
    if (v === was[i].n || was.some((e) => e.n === v)) return undefined;
    setFresh([v]);
    put((x) => withSwap(x, i, v));
    return say(`${rowName(v)} instead of ${rowName(was[i].n)}`, undo(was));
  };

  const keep = useStable(() => {
    const v = name.trim();
    if (!temp && v && v !== r.name) put((x) => ({ ...x, name: v.slice(0, 40) }));
    else if (!v) setName(r.name);
  });
  useEffect(() => () => keep(), [keep]);
  const left = BIG.filter(([n]) => !r.ex.some((e) => e.n === n));
  const quick = left.length > 0 && (temp || !r.ex.length);
  const some = r.ex.length > 0;
  const said = temp ? 'workout' : name.trim() || r.name;
  const openAdd = () => { Keyboard.dismiss(); setAsk({ title: 'Add lifts', has: r.ex.map((e) => e.n) }); };
  const dock = live ? <Push top={0} label={`Back to ${live}`} onPress={onLive} testID="wk-live" />
    : some ? <Push top={0} play label={`Start ${said}`} onPress={(b) => { keep(); onStart(b); }} testID="wk-r-start" />
    : <Push top={0} lime={false} label="Add lifts to start" onPress={openAdd} testID="wk-r-start" />;
  const seen = {};
  return (
    <View style={{ flex: 1 }} collapsable={false}>
      <Page
        back={back}
        onBack={onBack}
        title={temp ? 'Empty workout' : null}
        sub={factLine(r) || 'Pick your lifts'}
        top={12}
        fly={fly}
        dock={dock}
        testID="wk-routine"
        scroll={scroll}
        onScroll={(e) => { at.current = e.nativeEvent.contentOffset.y; }}
        headAt={temp ? null : { x: 16, y: 16, s: 20 }}
        under={temp ? null : <View style={{ height: 52, marginTop: 4, borderRadius: 16, backgroundColor: FIELD, borderWidth: typing ? 2 : 1, borderColor: typing ? C.ink : EDGE }} />}
        head={temp ? null : (
          <TextInput
            value={name}
            onChangeText={setName}
            onFocus={() => setTyping(true)}
            onBlur={() => { setTyping(false); keep(); }}
            maxLength={40}
            returnKeyType="done"
            selectionColor={C.lime}
            maxFontSizeMultiplier={1.3}
            accessibilityLabel="Routine name"
            testID="wk-r-name"
            style={[{ height: 52, marginTop: 4, marginBottom: 4, paddingHorizontal: 16, paddingVertical: 0, color: C.ink, fontSize: 20, letterSpacing: -0.4 }, t.fontsLoaded ? { fontFamily: fonts.bold } : { fontWeight: '700' }]}
          />
        )}
      >
        <View style={{ gap: 12 }}>
          <Card style={{ paddingVertical: 0, overflow: 'hidden' }}>
            <View ref={list} collapsable={false} testID="wk-r-order">
              {r.ex.map((e, i) => {
                const k = (seen[e.n] = (seen[e.n] || 0) + 1);
                return (
                  <LiftRow
                    key={`${gen}|${e.n}|${k}`}
                    e={e}
                    i={i}
                    n={r.ex.length}
                    gen={gen}
                    drag={drag}
                    w={weights[i] || { w: 0, word: '' }}
                    auto={open === i ? auto : null}
                    unit={unit}
                    tight={width <= 350}
                    first={!i}
                    open={open === i}
                    fresh={fresh.includes(e.n)}
                    gone={going === i}
                    onGone={() => removed(i)}
                    onOpen={unfold}
                    onMove={onMove}
                    onDrag={onDrag}
                    on={on}
                  />
                );
              })}
            </View>
            {quick ? (
              <View style={{ marginHorizontal: -16, paddingHorizontal: 16, paddingVertical: some ? 12 : 16 }}>
                {some ? <Line /> : <Label style={{ marginBottom: 12 }}>Start with</Label>}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {left.map(([n, short]) => (
                    <Pressable key={n} onPressIn={() => buzz(10)} onPress={() => add([n])} accessibilityRole="button" accessibilityLabel={`Add ${short}`} testID={`wk-r-big-${short}`} style={({ pressed }) => ({ flex: 1, height: 48, borderRadius: 16, backgroundColor: pressed ? '#333' : C.seg, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.97 : 1 }] })}>
                      <T w={600} num="proportional" numberOfLines={1} maxFontSizeMultiplier={1.3}>{`${some ? '+ ' : ''}${short}`}</T>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}
            <AddRow label={some ? 'Add lifts' : 'Pick other lifts'} onPress={openAdd} testID="wk-r-add" />
          </Card>
          {temp || isNew ? null : (
            <Pressable onPress={onDelete} accessibilityRole="button" testID="wk-r-delete" style={{ alignSelf: 'center', minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' }}><T w={600} c={C.drop}>Delete routine</T></Pressable>
          )}
        </View>
      </Page>
      <LiftPop ask={ask} coach={coach} data={data} onPick={picked} onClose={() => setAsk(null)} />
    </View>
  );
}
