import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { Easing, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Modal } from '../components/Modal';
import { Card, Disc, Label, Line, Push, Row, TickMark, Unit } from '../home/parts';
import { half } from '../home/lifts';
import { out4, part } from '../home/moment';
import { C, T } from '../onboard/parts';
import { OUT4 } from '../onboard/frame';
import { fonts } from '../theme';
import { useReducedMotion } from '../device/motion';
import { buzz } from '../device/haptics';
import { Chev, Fold, MOVE } from './FocusList';
import { num } from './logCard';
import { useLand } from './land';
import { nextRoutineName } from './end';

export const FADE_MS = 240;
const TICK = 200; // the tick is drawn from here
const DRAWN = TICK + 240;
const INK = { gain: C.gain, drop: C.drop };

// ---------- the clock: the tick draws, then the maxes roll from what they were to what they are ----------
function useClimb(sum, moves, play) {
  const n = Math.max(1, Math.min(14, Math.round(Math.abs(sum) / 0.5)));
  const to = DRAWN + (moves ? 240 + n * (sum > 0 ? 110 : 50) : 0);
  const t = useSharedValue(play ? 0 : to);
  const loud = useSharedValue(play && sum > 0);
  const { land, thing, card } = useLand({ knock: 16 });
  const done = useCallback(() => { if (moves && sum > 0) land(); }, [land, moves, sum]);
  useEffect(() => {
    if (!play) return undefined;
    // Not in the frame the page is made in, or its first steps are lost.
    let h = requestAnimationFrame(() => {
      h = requestAnimationFrame(() => t.set(withTiming(to, { duration: to, easing: Easing.linear }, (ok) => {
        'worklet';
        if (ok) scheduleOnRN(done);
      })));
    });
    return () => cancelAnimationFrame(h);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const step = useCallback(() => buzz(11), []);
  useAnimatedReaction(() => (moves ? Math.floor(part(t.get(), DRAWN, to) * n + 1e-6) : 0), (now, was) => {
    if (loud.get() && was != null && now > was && now < n) scheduleOnRN(step);
  });
  return useMemo(() => ({ t, to, n, moves, play, thing, card }), [t, to, n, moves, play, thing, card]);
}
// A number that climbs keeps its steps to itself.
function Climb({ clock, text, ...rest }) {
  const { t, to, n, moves, play } = clock;
  const [q, setQ] = useState(play && moves ? 0 : n);
  useAnimatedReaction(() => (moves ? Math.floor(part(t.get(), DRAWN, to) * n + 1e-6) : n), (now, was) => { if (now !== was) scheduleOnRN(setQ, now); });
  return <T {...rest}>{text(q / n)}</T>;
}
// A change shows once the number has got there.
function After({ clock, children }) {
  const { t, to, moves } = clock;
  const on = useAnimatedStyle(() => ({ opacity: !moves || t.get() >= to ? 1 : 0 }));
  return <Animated.View style={on}>{children}</Animated.View>;
}
function Tick({ clock }) {
  const { t } = clock;
  const win = useAnimatedStyle(() => ({ transform: [{ translateX: -24 * (1 - out4(part(t.get(), TICK, DRAWN))) }] }));
  const back = useAnimatedStyle(() => ({ transform: [{ translateX: 24 * (1 - out4(part(t.get(), TICK, DRAWN))) }] }));
  return (
    <View style={{ width: 24, height: 24, overflow: 'hidden', borderRadius: 12 }} testID="finish-tick">
      <Disc />
      <Animated.View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }, win]}><Animated.View style={back}><TickMark /></Animated.View></Animated.View>
    </View>
  );
}

// ---------- the cards ----------
const Title = ({ style, ...p }) => <T s={20} w={700} lh={26} ls={-0.02} accessibilityRole="header" style={[{ marginTop: 4 }, style]} {...p} />;
const Soft = ({ style, ...p }) => <T c={C.soft} num="proportional" style={[{ marginTop: 4 }, style]} {...p} />;
const signed = (d) => `${d > 0 ? '+' : '−'}${num(Math.abs(d))}`;

function MaxRow({ r, unit, clock, still, line }) {
  const [open, setOpen] = useState(false);
  const why = !!r.why;
  const about = r.rough ? '~' : '';
  return (
    <Animated.View layout={still ? undefined : MOVE}>
      {line ? <Line /> : null}
      <Pressable
        disabled={!why}
        onPress={() => { buzz(10); setOpen(!open); }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${r.label} max ${r.rough ? 'about ' : ''}${num(r.v)} ${unit}${r.d ? `, ${signed(r.d)}` : ''}${why ? '. Why' : ''}`}
        testID={`why-${r.label}`}
        style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8 }}
      >
        <T s={16} w={600} lh={22} numberOfLines={1} style={{ flex: 1 }}>{r.label}</T>
        {r.d ? <After clock={clock}><T w={600} num="proportional" c={r.d > 0 ? C.gain : C.drop} testID={`max-d-${r.label}`}>{signed(r.d)}</T></After> : null}
        <Climb clock={clock} s={16} w={700} lh={22} testID={`max-v-${r.label}`} text={(k) => `${about}${num(half(r.was + r.d * k))}`} />
        {why ? <View style={{ width: 16, alignItems: 'flex-end' }}><Chev up={open} /></View> : null}
      </Pressable>
      {why ? <Fold open={open} still={still}><T c={C.soft} num="proportional" style={{ paddingBottom: 12 }} testID={`why-text-${r.label}`}>{r.why}</T></Fold> : null}
    </Animated.View>
  );
}
function MaxCard({ m, unit, clock, still }) {
  const { total, sum, rows, rough } = m;
  return (
    <Animated.View style={clock.card}>
      <Card style={{ paddingBottom: 8 }} testID="finish-maxes">
        <Label>{total ? 'Est. total' : `Est. maxes · ${unit}`}</Label>
        {total ? (
          <Animated.View style={[{ flexDirection: 'row', alignItems: 'baseline', alignSelf: 'flex-start', height: 40, marginTop: 8, transformOrigin: 'left bottom' }, clock.thing]}>
            <Climb clock={clock} s={40} w={800} lh={40} ls={-0.04} maxFontSizeMultiplier={1} testID="finish-total" text={(k) => `${rough ? '~' : ''}${num(half(total - sum * (1 - k)))}`} />
            <Unit>{unit}</Unit>
          </Animated.View>
        ) : null}
        <After clock={sum ? clock : { ...clock, moves: false }}><T w={600} num="proportional" c={sum > 0 ? C.gain : sum < 0 ? C.drop : C.mute} style={{ marginTop: 8 }} testID="finish-delta">{m.words}</T></After>
        <View style={{ marginTop: 16 }}>{rows.map((r) => <MaxRow key={r.label} r={r} unit={unit} clock={clock} still={still} line />)}</View>
      </Card>
    </Animated.View>
  );
}
function BestCard({ m }) {
  return (
    <Card testID="finish-best" style={{ paddingBottom: 4 }}>
      <Row style={{ marginBottom: 4 }}>
        <Label>{`Best sets · ${m.unit}`}</Label>
        {m.any ? <T s={12} lh={17} c={C.mute} num="proportional">vs last time</T> : null}
      </Row>
      {m.best.map((b, i) => (
        <View key={b.n} testID={`finish-lift-${b.n}`} accessible accessibilityLabel={`${b.n}, ${b.set}${b.top ? ', new best' : ''}${b.delta ? `, ${b.delta}` : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
          {i ? <Line /> : null}
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T s={16} w={600} lh={22} numberOfLines={1} style={{ flexShrink: 1 }}>{b.n}</T>
            {b.top ? <View style={{ backgroundColor: C.ink, borderRadius: 12, paddingHorizontal: 8 }}><T s={12} w={600} lh={16} c="#000" num="proportional" testID={`new-best-${b.n}`}>New best</T></View> : null}
          </View>
          {b.delta && (m.any || b.delta !== 'First time') ? <T w={600} num="proportional" c={INK[b.tone] || C.mute} testID={`finish-delta-${b.n}`}>{b.delta}</T> : null}
          <T s={16} w={700} lh={22} style={{ minWidth: 80, textAlign: 'right' }}>{b.set}</T>
        </View>
      ))}
    </Card>
  );
}
// What you changed today and the plan could keep. Not answering means just today.
function KeepCard({ name, ch, onKeep }) {
  const [said, setSaid] = useState('');
  if (said) return <Card testID="finish-keep"><T s={16} w={600} lh={22} num="proportional">{said}</T></Card>;
  return (
    <Card testID="finish-keep">
      <Title style={{ marginTop: 0 }}>{`Keep these for next ${name}?`}</Title>
      {ch.rows.map((r) => <Soft key={r.k + r.text}>{`${r.k}: ${r.text}`}</Soft>)}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Push top={12} lime={false} label="Just today" onPress={() => setSaid('Your plan stays as it was')} testID="keep-today" /></View>
        <View style={{ flex: 1 }}><Push top={12} lime={false} label="Keep" onPress={() => { setSaid('Kept for next time'); onKeep(); }} testID="keep-yes" /></View>
      </View>
    </Card>
  );
}
function SaveCard({ data, onSave, onType }) {
  const [name, setName] = useState('');
  const [said, setSaid] = useState('');
  if (said) {
    return (
      <Card testID="finish-saved">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Title style={{ marginTop: 0, flexShrink: 1 }}>{`${said} saved`}</Title><View style={{ width: 24, height: 24 }}><Disc /><View style={StyleSheet.absoluteFill}><TickMark /></View></View></View>
        <Soft>Find it under Free session.</Soft>
      </Card>
    );
  }
  return (
    <Card testID="finish-save">
      <Title style={{ marginTop: 0 }}>Do this again?</Title>
      <Soft>Save it as a routine. Kinbar remembers your weights.</Soft>
      <TextInput value={name} onChangeText={setName} onFocus={onType} maxLength={40} placeholder={nextRoutineName(data)} placeholderTextColor={C.mute} accessibilityLabel="Routine name" returnKeyType="done" testID="wk-save-name" style={{ height: 48, marginTop: 12, borderRadius: 16, borderWidth: 1, borderColor: '#62625e', backgroundColor: '#0a0a0a', color: C.ink, fontFamily: fonts.medium, fontSize: 16, paddingHorizontal: 16 }} />
      <Push top={12} lime={false} label="Save as a routine" onPress={() => { Keyboard.dismiss(); setSaid(name.trim() || nextRoutineName(data)); onSave(name); }} testID="wk-save-routine" />
    </Card>
  );
}

// m: sumModel. end: you just finished, so it plays. changes: what the plan could keep.
// data: for the next routine's name. onGoOn: only when sets were left and it can go on.
export const Summary = React.memo(function Summary({ m, end, changes, data, onKeep, onSave, onGoOn, onDone }) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion() || globalThis.__kinbarMotion === false;
  const moves = !!(m.maxes && m.maxes.rows.some((r) => r.d));
  const clock = useClimb(m.maxes ? m.maxes.sum : 0, moves, !!end && !still);
  const scroll = useRef(null);
  const [keys, setKeys] = useState(0);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', (e) => { setKeys((e.endCoordinates && e.endCoordinates.height) || 0); setTimeout(() => scroll.current && scroll.current.scrollToEnd({ animated: true }), 50); });
    const b = Keyboard.addListener('keyboardDidHide', () => setKeys(0));
    return () => { a.remove(); b.remove(); };
  }, []);
  const next = m.week ? (
    <Card key="week" testID="finish-week-done">
      <Label>{m.week.label}</Label>
      <Title>{m.week.line}</Title>
      {m.week.up ? <Soft c={C.ink}>{m.week.up}</Soft> : null}
      <Soft>{m.week.next}</Soft>
    </Card>
  ) : m.next ? (
    <Card key="next" testID="finish-next">
      <Row><Label>Next</Label><T c={C.mute}>{m.next.when}</T></Row>
      <Title>{m.next.name}</Title>
      {m.next.line ? <Soft c={C.ink}>{m.next.line}</Soft> : null}
    </Card>
  ) : null;
  const plan = m.plan ? (
    <Card key="plan" testID="finish-plan">
      <Label>Your plan</Label>
      <Title>{m.plan.title}</Title>
      <Soft c={C.ink}>{m.plan.line}</Soft>
      {m.plan.light ? <Soft>{m.plan.light}</Soft> : null}
    </Card>
  ) : null;
  const maxes = m.maxes ? <MaxCard key="maxes" m={m.maxes} unit={m.unit} clock={clock} still={still} /> : null;
  const best = m.best.length ? <BestCard key="best" m={m} /> : null;
  const keep = changes ? <KeepCard key="keep" name={m.name} ch={changes} onKeep={onKeep} /> : null;
  const save = end && m.free && m.routine && onSave ? <SaveCard key="save" data={data} onSave={onSave} /> : null;
  const cards = (m.free ? [maxes, best, plan, keep, save] : [maxes, next, keep, best]).filter(Boolean);
  return (
    <View testID="finish-view" accessibilityViewIsModal style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView ref={scroll} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 24, paddingBottom: 12 }}>
        <T c={C.soft} num="proportional" testID="finish-cap">{`Workout done · ${m.date}`}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
          <T s={28} w={800} lh={31} ls={-0.04} accessibilityRole="header" testID="finish-title" style={{ flexShrink: 1 }}>{m.name}</T>
          <Tick clock={clock} />
        </View>
        <T c={C.soft} style={{ marginTop: 8 }} testID="finish-facts">{m.mins ? <T w={600}>{m.mins}</T> : null}{`${m.mins ? ' · ' : ''}${m.sets} · ${m.lifted}`}</T>
        <View style={{ gap: 12, marginTop: 16 }}>{cards.map((c) => <Animated.View key={c.key} layout={still ? undefined : MOVE}>{c}</Animated.View>)}</View>
      </ScrollView>
      <View style={{ paddingTop: 12, paddingHorizontal: 24, paddingBottom: keys ? keys + 12 : 24 + insets.bottom, backgroundColor: C.bg }}>
        {onGoOn ? <Push top={0} lime={false} label="Keep going" onPress={onGoOn} testID="keep-going" /> : null}
        <Push top={onGoOn ? 8 : 0} label="Done" onPress={onDone} testID="finish-done" />
      </View>
    </View>
  );
});

// Comes and goes in a quick fade. ref.leave(then).
export const Fade = React.forwardRef(function Fade({ children }, ref) {
  const still = useReducedMotion() || globalThis.__kinbarMotion === false;
  const o = useSharedValue(still ? 1 : 0);
  const gone = useRef(false);
  useEffect(() => {
    if (still) return undefined;
    let h = requestAnimationFrame(() => { h = requestAnimationFrame(() => o.set(withTiming(1, { duration: FADE_MS, easing: OUT4 }))); });
    return () => cancelAnimationFrame(h);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useImperativeHandle(ref, () => ({
    leave: (then) => {
      if (gone.current) return;
      gone.current = true;
      if (still) { then(); return; }
      o.set(withTiming(0, { duration: FADE_MS, easing: OUT4 }, (ok) => {
        'worklet';
        if (ok) scheduleOnRN(then);
      }));
    },
  }), [o, still]);
  const look = useAnimatedStyle(() => ({ opacity: o.get() }));
  return <Animated.View collapsable={false} testID="summary-page" style={[StyleSheet.absoluteFill, { zIndex: 3 }, look]}>{children}</Animated.View>;
});

// The summary opened again from Home or the Workout tab. onGoOn(k): carry on with it.
export function SummaryModal({ m, onGoOn, onClosed }) {
  const fade = useRef(null);
  const close = () => fade.current && fade.current.leave(onClosed);
  return (
    <Modal visible transparent animationType="none" onRequestClose={close} statusBarTranslucent supportedOrientations={['portrait']}>
      <Fade ref={fade}><Summary m={m} onDone={close} onGoOn={onGoOn} /></Fade>
    </Modal>
  );
}
