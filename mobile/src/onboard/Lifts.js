import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { tap } from '../device/haptics';
import { COMP_CHOICES } from '../setup/model';
import { setLine, toUnit } from '../transfer/model';
import { LIFTS, fmtN, num } from './model';
import { Dock, DockGraph, DockNext, Slot } from './Goal';
import { mix } from './geo';
import { C, Card, EASE, H, LinkRow, Names, NumField, Seg, Steps, T, useRoom } from './parts';

const KEY = { Squat: 'squat', Bench: 'bench', Deadlift: 'dl' };

// Your competition style, folded under each lift.
function styleRow({ k, tight, value, open, onOpen, onPick }) {
  const items = COMP_CHOICES[k];
  return { button: (
    <Pressable onPress={() => { tap(); onOpen(!open); }} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${k === 'dl' ? 'Deadlift' : k} style, ${items.find((x) => x[0] === value)[1]}`} testID={`setup-style-${k}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, marginTop: -6, marginBottom: -14, paddingRight: 12, alignSelf: 'flex-start' }}>
      <T c={C.soft}>{items.find((x) => x[0] === value)[1]}</T>
      <Animated.View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }], transitionProperty: 'transform', transitionDuration: 250, transitionTimingFunction: EASE }}>
        <Svg width={10} height={6} viewBox="0 0 12 7"><Path d="M1 1l5 5 5-5" fill="none" stroke={C.soft} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" /></Svg>
      </Animated.View>
    </Pressable>
  ), chips: (
    <Animated.View pointerEvents={open ? 'auto' : 'none'} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'} style={{ height: open ? 56 : 0, overflow: 'hidden', transitionProperty: 'height', transitionDuration: 250, transitionTimingFunction: EASE }}>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 8, paddingTop: 12 }}>
        {items.map(([v, lab]) => (
          <Animated.View key={v} style={{ borderRadius: 22, backgroundColor: v === value ? C.ink : C.chip, transitionProperty: 'backgroundColor', transitionDuration: 150 }}>
            <Pressable onPress={() => { tap(); onPick(v); }} accessibilityRole="radio" accessibilityState={{ checked: v === value }} accessibilityLabel={lab} testID={`setup-comp-${k}-${v}`} style={{ height: 44, paddingHorizontal: tight ? 10 : 16, justifyContent: 'center' }}>
              <T w={600} c={v === value ? '#000' : C.ink}>{lab}</T>
            </Pressable>
          </Animated.View>
        ))}
      </View>
    </Animated.View>
  ) };
}

// Screen 3. from: what the last import found, { app, u, m }. The number boxes are filled one by
// one after an import, so `ref.focus(i)` and `faded` come from the flow.
export const Lifts = React.forwardRef(function Lifts({ a, set, today, W, from, faded, slotRef, onBack, onNext, onImport, onToast, tween }, ref) {
  const inputs = [useRef(null), useRef(null), useRef(null)];
  const [open, setOpen] = useState(null);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  useImperativeHandle(ref, () => ({ fold: () => setOpen(null) }));

  const { small, typing } = useRoom();
  const { fontScale } = useWindowDimensions();
  // Not enough width for the label and both choices side by side: the label goes on top.
  const stack = W - 32 < 300 * fontScale;
  // The lift you're typing stays in view above the number pad.
  const scroll = useRef(null);
  const spot = useRef({ on: -1, card: 0, rows: [], h: 0, y: 0 }).current;
  const reveal = () => {
    const r = spot.rows[spot.on];
    if (!r || !typing || !scroll.current) return;
    const top = spot.card + r.y;
    const y = top < spot.y ? top : Math.max(spot.y, top + r.height - spot.h);
    if (y !== spot.y) scroll.current.scrollTo({ y, animated: true });
  };
  useEffect(reveal, [typing]); // eslint-disable-line react-hooks/exhaustive-deps

  const v = LIFTS.map((k) => num(a.maxes[k]));
  const total = v.reduce((x, y) => x + y, 0);
  const all = v.every(Boolean);
  const [shown, setShown] = useState(total);
  const last = useRef({ total, unit: a.unit, src: a.maxSrc });
  useEffect(() => {
    const was = last.current;
    last.current = { total, unit: a.unit, src: a.maxSrc };
    if (was.total && total && was.total !== total && was.unit === a.unit) tween('tot', 320, (t) => setShown(t < 1 ? Math.round(mix(was.total, total, t)) : total));
    else {
      tween.stop('tot');
      setShown(total);
    }
  }, [total, a.unit]); // eslint-disable-line react-hooks/exhaustive-deps

  const sum = total ? `${fmtN(shown || total)} ${a.unit}` : 'Your total';
  const sumNote = total ? `${a.maxSrc === 'tested' ? 'Tested total' : 'Est. total'}${all ? '' : ' so far'}` : '';

  const max = (k, x) => set((s) => ({ ...s, maxes: { ...s.maxes, [k]: x } }));
  // Imported numbers follow the unit. One you typed stays, since switching usually means "I meant lb".
  const pickUnit = (unit) =>
    set((s) => {
      const maxes = { ...s.maxes };
      if (from) for (const [k, x] of Object.entries(from.m)) if (maxes[k] === String(toUnit(x.v, from.u, s.unit))) maxes[k] = String(toUnit(x.v, from.u, unit));
      return { ...s, unit, maxes };
    });
  const note = (k) => {
    const m = from.m[k];
    if (!m) return <T c={C.soft} style={{ marginTop: 8 }} testID={`setup-from-${k}`}>{`No ${k.toLowerCase()} in your ${from.app} file. Type your best guess, and go low if unsure.`}</T>;
    const x = String(toUnit(m.v, from.u, a.unit));
    const line = `${from.app}: ${setLine(m, from.u, a.unit, today)}${m.rough ? ', rough guess' : ''}`;
    if (a.maxes[k] === x) return <T c={C.soft} style={{ marginTop: 8 }} testID={`setup-from-${k}`}>{line}</T>;
    return (
      <Pressable onPress={() => { tap(); max(k, x); }} accessibilityRole="button" testID={`setup-from-${k}`} style={{ minHeight: 44, justifyContent: 'center', marginTop: -4, marginBottom: -12 }}>
        <T c={C.soft}>{`${line}. `}<T w={600}>{`Use ${x}`}</T></T>
      </Pressable>
    );
  };
  const next = () => {
    const i = v.findIndex((x) => !x);
    if (i < 0) return onNext();
    onToast(`Add your ${LIFTS[i].toLowerCase()} first`);
    if (inputs[i].current) inputs[i].current.focus();
    return undefined;
  };

  return (
    <View style={{ flex: 1 }}>
      <Steps at={2} onBack={onBack} />
      <ScrollView ref={scroll} scrollEventThrottle={32} onScroll={(e) => { spot.y = e.nativeEvent.contentOffset.y; }} onLayout={(e) => { spot.h = e.nativeEvent.layout.height; reveal(); }} style={{ marginHorizontal: -24, marginTop: 6 }} contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <H testID="setup-question">Your lifts</H>
          <Seg items={[['kg', 'kg'], ['lb', 'lb']]} value={a.unit} onPick={pickUnit} label="Unit" prefix="setup-unit-" style={{ width: 112 }} />
        </View>
        <T c={C.soft} style={{ marginTop: 4 }}>Best guess is fine. Kinbar corrects it from your sets.</T>
        <Card style={{ marginTop: 16, paddingVertical: 0 }} onLayout={(e) => { spot.card = e.nativeEvent.layout.y; }}>
          {LIFTS.map((k, i) => {
            const c = KEY[k];
            const s = styleRow({
              k: c,
              tight: W < 300,
              value: a.comp[c],
              open: open === k,
              onOpen: (o) => setOpen(o ? k : null),
              onPick: (x) => {
                set((q) => ({ ...q, comp: { ...q.comp, [c]: x } }));
                clearTimeout(timer.current);
                timer.current = setTimeout(() => setOpen((o) => (o === k ? null : o)), 220);
              },
            });
            return (
              <View key={k} onLayout={(e) => { spot.rows[i] = e.nativeEvent.layout; }} style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.rule }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <View style={{ flexShrink: 1 }}>
                    <T s={20} w={800} lh={24} ls={-0.03}>{k}</T>
                    {s.button}
                  </View>
                  <NumField ref={inputs[i]} value={a.maxes[k]} onChange={(x) => max(k, x)} unit={a.unit} label={`${k} max in ${a.unit}`} testID={`setup-max-${k}`} style={W < 300 ? { width: 112 } : null} next={i < 2} onFocus={() => { spot.on = i; reveal(); }} onSubmit={() => (i < 2 && inputs[i + 1].current ? inputs[i + 1].current.focus() : null)} opacity={faded && faded.k === k ? faded.o : 1} />
                </View>
                {s.chips}
                {from ? note(k) : null}
              </View>
            );
          })}
          <View style={{ flexDirection: stack ? 'column' : 'row', justifyContent: 'space-between', alignItems: stack ? 'stretch' : 'center', gap: stack ? 8 : 12, paddingVertical: 12 }} testID="setup-src">
            <T c={C.soft}>These are</T>
            <Seg items={[['est', 'Gym estimate'], ['tested', 'Tested']]} value={a.maxSrc} onPick={(x) => set((s) => ({ ...s, maxSrc: x }))} label="Where the numbers come from" prefix="setup-src-" style={stack ? null : { flex: 1, maxWidth: 232 }} />
          </View>
        </Card>
        {onImport ? <LinkRow text="Coming from Strong or Hevy?" link="Import" onPress={() => { setOpen(null); onImport(); }} testID="setup-import" style={{ marginTop: 8 }} /> : null}
      </ScrollView>
      <Dock>
        <DockGraph>
          <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <T s={20} w={800} lh={24} ls={-0.03} testID="setup-total">{sum}</T>
            <T c={C.soft}>{sumNote}</T>
          </View>
          <Slot slotRef={slotRef} cuts={[1 / 3, 2 / 3]} />
          <Names items={[['Squat', 0], ['Bench', 1 / 3], ['Deadlift', 2 / 3]]} width={W} style={{ marginTop: 4, marginBottom: small ? 8 : 16 }} />
        </DockGraph>
        <DockNext title={sum} note={sumNote} off={!all} onPress={next} />
      </Dock>
    </View>
  );
});
