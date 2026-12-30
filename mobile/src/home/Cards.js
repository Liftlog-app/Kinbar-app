import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedReaction, useAnimatedStyle } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { boxOf } from '../device/box';
import { C, EASE, T } from '../onboard/parts';
import { HeroLine } from './HeroLine';
import { half } from './lifts';
import { mix, out3, out4, part, stepAt } from './moment';
import { Card, Disc, Down, Go, Label, Line, Push, Row, TapCard, TapRow, TickMark, Unit, Where, deltaInk } from './parts';
import { num, signed } from './today';

// Text that climbs with the moment, one step at a time. It keeps the steps to itself.
function Climb({ moment, text, ...rest }) {
  const { t, tl, owed } = moment;
  const [q, setQ] = useState(owed ? 0 : tl.n || 1);
  const n = tl.n || 1;
  useAnimatedReaction(() => (tl.n ? stepAt(tl, t.get()) : 1), (now, was) => { if (now !== was) scheduleOnRN(setQ, now); }, [tl]);
  return <T {...rest}>{text(Math.min(1, q / n))}</T>;
}

// The number, its card and its line under the hit: lifted for a beat, then set down hard.
function useLanding(moment, up) {
  const { t, tl } = moment;
  const on = tl.kind === 'gain' || tl.kind === 'record';
  const number = useAnimatedStyle(() => {
    if (!on) return { transform: [{ scale: 1 }] };
    const x = t.get();
    const l = part(x, tl.to, tl.to + 190);
    const f = part(x, tl.to + 190, tl.hit);
    const z = part(x, tl.hit, tl.hit + 350);
    return { transform: [{ scale: x < tl.hit ? mix(mix(1, up, out3(l)), 1, f * f) : 1 - 0.03 * Math.sin(z * Math.PI) * (1 - z) }] };
  }, [tl, up, on]);
  const card = useAnimatedStyle(() => {
    const z = on ? part(t.get(), tl.hit, tl.hit + 350) : 1;
    return { transform: [{ translateY: z > 0 && z < 1 ? 3 * Math.sin(Math.PI * Math.min(1, z * 1.6)) * (1 - z) : 0 }] };
  }, [tl, on]);
  const words = useAnimatedStyle(() => ({ opacity: on ? out3(part(t.get(), tl.hit, tl.hit + 350)) : 1 }), [tl, on]);
  return { number, card, words };
}

// ---------- the big number ----------
export const HeroCard = React.memo(function HeroCard({ top, unit, moment, width, tall, numRef }) {
  const rec = top.kind === 'record';
  const gain = top.kind === 'gain';
  const { number, card, words } = useLanding(moment, rec ? 1.16 : 1.08);
  if (!rec && !gain) return <TotalCard top={top} unit={unit} moment={moment} width={width} tall={tall} />;
  const size = rec ? (tall > 700 ? 72 : 56) : 40;
  return (
    <Animated.View style={card} testID="total-card">
      <Card style={rec ? { paddingBottom: 24 } : null}>
        <Label testID="total-cap">{top.cap}</Label>
        <Animated.View ref={numRef} collapsable={false} style={[{ flexDirection: 'row', alignItems: 'baseline', alignSelf: 'flex-start', height: size, marginTop: rec ? 16 : 12, transformOrigin: 'left bottom' }, number]}>
          <Climb moment={moment} s={size} w={800} lh={size} ls={-0.04} c={gain ? C.gain : C.ink} maxFontSizeMultiplier={1} testID="total" text={(k) => (rec ? num(mix(top.from, top.to, k)) : `+${num(half(top.to * k))}`)} />
          <Unit c={gain ? C.gain : C.mute} s={rec ? 16 : 12}>{unit}</Unit>
        </Animated.View>
        <Animated.View style={words}>
          <T s={rec ? 16 : 14} w={600} num="proportional" c={rec ? C.gain : C.ink} style={{ marginTop: rec ? 16 : 8 }} testID="total-delta">{top.sub || ' '}</T>
        </Animated.View>
        {gain ? <HeroLine V={top.line} next={top.next} gain color={C.gain} width={width} height={tall > 700 ? 120 : tall > 600 ? 72 : 36} moment={moment} label={`${top.cap} rising to ${num(top.next)} ${unit}`} /> : null}
      </Card>
    </Animated.View>
  );
});

function TotalCard({ top, unit, moment, width, tall }) {
  const [open, setOpen] = useState(false);
  const [h, setH] = useState(0);
  const g = top.rough;
  const s = top.scores;
  const ink = deltaInk(top.delta);
  const show = (v) => (g ? `~${Math.round(v)}` : v.toFixed(1));
  const height = !top.line ? 24 : tall > 700 ? 104 : tall > 600 ? 56 : 36;
  const cell = (label, v, id) => (
    <View style={{ flex: 1 }}>
      <Label>{label}</Label>
      <T s={20} w={800} lh={25} ls={-0.03} c={g ? C.mute : C.ink} style={{ marginTop: 4 }} testID={id}>{v}</T>
    </View>
  );
  return (
    <TapCard onPress={() => setOpen(!open)} accessibilityState={{ expanded: open }} accessibilityLabel={`${top.cap} ${top.to ? `${g ? 'about ' : ''}${num(top.to)} ${unit}` : 'not known yet'}. ${top.sub}`} testID="total-card" style={{ overflow: 'hidden' }}>
      <Row><Label testID="total-cap">{top.cap}</Label><Down open={open} /></Row>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', height: 40, marginTop: 12 }}>
        <T s={40} w={800} lh={40} ls={-0.04} c={g || !top.to ? C.mute : C.ink} maxFontSizeMultiplier={1} testID="total">{top.to ? `${g ? '~' : ''}${num(top.to)}` : '—'}</T>
        {top.to ? <Unit>{unit}</Unit> : null}
      </View>
      <T w={600} num="proportional" c={ink} style={{ marginTop: 8 }} testID="total-delta">{top.sub}</T>
      {top.to ? <HeroLine V={top.line} color={ink} width={width} height={height} moment={moment} label={top.line ? `Estimated total from ${num(top.line[0])} to ${num(top.to)} ${unit} since you started` : 'No trend yet. It starts with your first heavy sets'} /> : null}
      <Animated.View
        style={{ height: open ? h : 0, opacity: open ? 1 : 0, overflow: 'hidden', transitionProperty: ['height', 'opacity'], transitionDuration: [280, open ? 240 : 200], transitionTimingFunction: EASE }}
        accessibilityElementsHidden={!open}
        importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      >
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0 }} onLayout={(e) => setH(e.nativeEvent.layout.height)} testID="scores-card">
          <View style={{ marginTop: 16, paddingTop: 12 }}>
            <Line />
            {s ? <View style={{ flexDirection: 'row' }}>{cell('DOTS', show(s.dots), 'dots')}{cell('IPF GL', show(s.gl), 'gl')}</View> : <T c={C.mute} testID="scores-none">Add your bodyweight to see DOTS and IPF GL</T>}
          </View>
        </View>
      </Animated.View>
    </TapCard>
  );
}

// ---------- the three lifts ----------
// `bars` off: only the words, to leave room for a change beside the max.
const Pips = ({ check, label, bars = true }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
    {bars && [0, 1].map((i) => <View key={i} style={{ width: 16, height: 6, borderRadius: 3, backgroundColor: i < check.n ? C.ink : '#4a4a4a', marginRight: i ? 4 : 0 }} />)}
    <T s={12} lh={17} c={C.mute} testID={`max-${label}-check`}>{`${check.n} of ${check.of}`}</T>
  </View>
);

export const LiftsCard = React.memo(function LiftsCard({ lifts, unit, gains, moment, onOpen, isNew }) {
  const rough = lifts.some((l) => l.check);
  return (
    <Card style={{ paddingBottom: 0, overflow: 'hidden' }} testID="lifts-card">
      <Row style={{ marginBottom: 4 }}>
        <Label>{`Est. maxes · ${unit}`}</Label>
        <T s={12} lh={17} c={C.mute} testID="rough-note">{rough ? 'Confirmed by 2 heavy sets' : 'Since you started'}</T>
      </Row>
      {lifts.map((l, i) => {
        const d = (gains && gains[l.label]) || 0;
        const about = l.check ? 'about ' : '';
        const say = l.max ? `${l.label}, ${about}${num(l.max)} ${unit}${l.check ? `, ${l.check.n} of ${l.check.of} heavy sets` : ''}${l.check && !l.delta ? '' : `, ${signed(l.delta)} since you started`}` : `${l.label}, not logged yet`;
        const inside = (
          <>
            <T s={16} w={600} lh={22} numberOfLines={1} style={{ flex: 1 }}>{l.label}</T>
            {l.check ? <Pips check={l.check} label={l.label} bars={!l.delta} /> : null}
            {(l.check && !l.delta) || !l.max || isNew ? (
              <T s={16} w={800} lh={22} ls={-0.02} c={l.check || !l.max ? C.mute : C.ink} style={{ minWidth: 64, textAlign: 'right' }} testID={`max-${l.label}-v`}>{l.max ? `${l.check ? '~' : ''}${num(l.max)}` : '—'}</T>
            ) : (
              <>
                <Climb moment={moment} s={16} w={800} lh={22} ls={-0.02} c={l.check ? C.mute : C.ink} testID={`max-${l.label}-v`} text={(k) => (l.check ? '~' : '') + num(half(l.max - d * (1 - k)))} />
                <Climb moment={moment} w={600} num="proportional" c={deltaInk(l.delta)} style={{ width: 48, textAlign: 'right' }} testID={`max-${l.label}-d`} text={(k) => signed(half(l.delta - d * (1 - k)))} />
              </>
            )}
            {l.opens ? <View style={{ width: 16, alignItems: 'flex-end' }}><Go /></View> : null}
          </>
        );
        return l.opens ? (
          <TapRow key={l.label} h={48} line={i > 0} onPress={() => onOpen(l.label)} accessibilityLabel={`${say}. Open`} testID={`max-${l.label}`} style={{ gap: 4 }}>{inside}</TapRow>
        ) : (
          <View key={l.label} accessible accessibilityLabel={say} testID={`max-${l.label}`} style={{ height: 48, flexDirection: 'row', alignItems: 'center', gap: 4, marginHorizontal: -16, paddingHorizontal: 16 }}>{i > 0 ? <Line /> : null}{inside}</View>
        );
      })}
    </Card>
  );
});

// ---------- today's session ----------
const Title = (p) => <T s={28} w={800} lh={31} ls={-0.04} accessibilityRole="header" testID="orb-title" {...p} />;
const Top = (p) => <T s={16} w={600} lh={22} num="proportional" style={{ marginTop: 8 }} testID="hero-meta" {...p} />;

function Clock({ start, now, sets, mmss }) {
  const [, bump] = useState(0);
  useEffect(() => {
    const h = setInterval(() => bump((n) => n + 1), 1000);
    return () => clearInterval(h);
  }, []);
  return <Top testID="hero-live">{`${mmss((now() - start) / 1000)} · ${sets} set${sets === 1 ? '' : 's'} logged`}</Top>;
}

function Tick({ moment }) {
  const { t, tl } = moment;
  const on = tl.kind === 'gain' || tl.kind === 'record';
  // The tick is drawn from left to right: a window slides open over it.
  const win = useAnimatedStyle(() => ({ transform: [{ translateX: on ? -24 * (1 - part(t.get(), tl.tick, tl.tick + 240)) : 0 }] }), [tl, on]);
  const back = useAnimatedStyle(() => ({ transform: [{ translateX: on ? 24 * (1 - part(t.get(), tl.tick, tl.tick + 240)) : 0 }] }), [tl, on]);
  return (
    <View style={{ width: 24, height: 24, overflow: 'hidden', borderRadius: 12 }} testID="done-tick">
      <Disc />
      <Animated.View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }, win]}><Animated.View style={back}><TickMark /></Animated.View></Animated.View>
    </View>
  );
}

export function SessionCard({ m, moment, now, mmss, onStart, onContinue, onBuild, onSee, onNext, onPain }) {
  const { state, session: s, done, hero } = m;
  const card = useRef(null);
  const { width } = useWindowDimensions();
  // The next page opens out of this card.
  const at = (button) => ({ card: boxOf(card, width), button });
  if (done) {
    return (
      <Card style={{ overflow: 'hidden', paddingBottom: 0 }} testID="hero-card">
        <TapRow h={0} line={false} onPress={() => onSee(done.id)} accessibilityLabel={`${done.late ? 'Just finished' : 'Done today'}, ${done.name}. ${done.top}. See the workout`} testID="hero-see" style={{ marginTop: -16, padding: 16, display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 0 }}>
          <Row><Label testID="hero-eyebrow">{done.late ? 'Just finished' : 'Done today'}</Label><Go /></Row>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
            <Title style={{ flexShrink: 1 }}>{done.name}</Title>
            <Tick moment={moment} />
          </View>
          {done.top ? <Top>{done.top}</Top> : null}
        </TapRow>
        {done.next ? (
          <TapRow onPress={onNext} accessibilityLabel={`Next: ${done.next.name}${done.next.when ? `, ${done.next.when}` : ''}`} testID="hero-next">
            <T w={600} style={{ flexShrink: 1 }} numberOfLines={1}>{`Next: ${done.next.name}`}</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{done.next.when ? <T c={C.mute}>{done.next.when}</T> : null}<Go /></View>
          </TapRow>
        ) : null}
      </Card>
    );
  }
  const live = state === 'live';
  const rest = state === 'rest';
  if (state === 'empty') {
    return (
      <Card testID="hero-card">
        <Label>Get started</Label>
        <Title style={{ marginTop: 8 }}>Set up your plan</Title>
        <Push label="Build your plan" onPress={onBuild} testID="hero-build" />
      </Card>
    );
  }
  return (
    <Card ref={card} collapsable={false} testID="hero-card" style={{ overflow: 'hidden' }}>
      <Row><Label testID="hero-eyebrow">{live ? 'In progress' : 'Today'}</Label>{m.where && !live ? <Where>{m.where}</Where> : null}</Row>
      <Title style={{ marginTop: 8 }}>{live ? hero.name : rest ? 'Rest day' : s.name}</Title>
      {live ? <Clock start={hero.start} sets={hero.sets} now={now} mmss={mmss} /> : null}
      {rest ? <Top testID="hero-rest">{`${s.name} ${s.when}`}</Top> : null}
      {!live && s.top ? rest ? <T c={C.mute} style={{ marginTop: 4 }} testID="hero-meta">{s.top}</T> : <Top>{s.top}</Top> : null}
      {live ? <Push label="Continue workout" onPress={(b) => onContinue(at(b))} testID="hero-continue" /> : rest ? <Push label="Train today instead" lime={false} onPress={(b) => onStart(s.k, at(b))} testID="hero-early" /> : <Push label="Start session" play onPress={(b) => onStart(s.k, at(b))} testID="hero-start" hint="Starts today's workout" />}
      {!live && s.pain ? (
        <TapRow h={44} line={false} onPress={onPain} testID="hero-pain" style={{ marginTop: 12, marginBottom: -12 }}><T w={600} c="#d5d5d0" style={{ flexShrink: 1 }}>{s.pain}</T><Go /></TapRow>
      ) : null}
    </Card>
  );
}

// ---------- weeks on plan ----------
export const WeekCard = React.memo(function WeekCard({ weeks, week, moment, width, onPress }) {
  const { days, full, count } = week;
  const { t, tl } = moment;
  const n = days.length;
  const w = n ? (width - 8 * (n - 1)) / n : width;
  const lock = full && tl.kind === 'week';
  // The bar this session filled: the last one done.
  const mine = tl.kind ? days.reduce((a, d, i) => (d.done ? i : a), -1) : -1;
  const card = useAnimatedStyle(() => {
    const z = lock ? part(t.get(), tl.lock + 450, tl.lock + 1000) : 1;
    return { transform: [{ translateY: z > 0 && z < 1 ? 4 * Math.sin(Math.PI * Math.min(1, z * 2)) * (1 - z) : 0 }] };
  }, [tl, lock]);
  const one = useAnimatedStyle(() => {
    if (!lock) return { opacity: 1, transform: [{ scaleX: 1 }, { scaleY: 1 }] };
    const z = part(t.get(), tl.lock + 450, tl.lock + 1000);
    return { opacity: t.get() >= tl.lock + 450 ? 1 : 0, transform: [{ scaleX: 1 - 0.02 * Math.sin(Math.PI * Math.min(1, z * 2)) * (1 - z) }, { scaleY: 1 + 0.5 * Math.sin(Math.PI * Math.min(1, z * 2.4)) * (1 - z) }] };
  }, [tl, lock]);
  const turn = useCallback((x) => {
    'worklet';
    return lock ? out4(part(x, tl.lock + 450, tl.lock + 780)) : 1;
  }, [tl, lock]);
  const all = useAnimatedStyle(() => ({ opacity: turn(t.get()) }), [turn]);
  const roll = useAnimatedStyle(() => ({ transform: [{ translateY: -48 * turn(t.get()) }] }), [turn]);
  const big = full && weeks > 0;
  const place = useRef(null);
  const { width: W } = useWindowDimensions();
  return (
    <Animated.View ref={place} collapsable={false} style={card}>
      <TapCard onPress={() => onPress(boxOf(place, W))} accessibilityLabel={`${weeks ? `${weeks} week${weeks === 1 ? '' : 's'} on plan. ` : ''}${count} of ${n} sessions done this week. Open history`} testID="week-card">
        <Row>
          <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
            {big ? (
              <View style={{ height: 48, overflow: 'hidden', marginRight: 8 }}>
                <Animated.View style={[{ height: 96 }, roll]}>
                  <T s={40} w={800} lh={48} ls={-0.03} maxFontSizeMultiplier={1} style={{ height: 96 }}>{`${weeks - 1}\n${weeks}`}</T>
                </Animated.View>
              </View>
            ) : null}
            <T s={20} w={800} lh={28} ls={-0.03} testID="week-title">{weeks ? `${big ? '' : `${weeks} `}week${weeks === 1 ? '' : 's'} on plan` : 'Your first week'}</T>
          </View>
          <Go />
        </Row>
        {n ? (
          <View style={{ flexDirection: 'row', gap: 8, height: 40, marginTop: 12 }}>
            {full && !lock ? null : days.map((d, i) => <Bar key={d.k} d={d} i={i} n={n} w={w} moment={moment} mine={i === mine} lock={lock} />)}
            {full ? (
              <>
                <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, height: 16, borderRadius: 8, backgroundColor: C.ink }, one]} />
                <Animated.View style={[{ position: 'absolute', left: 0, top: 24 }, all]}><T s={12} w={600} lh={16} num="proportional" c={C.soft} testID="week-count">{`${count} of ${n} sessions`}</T></Animated.View>
              </>
            ) : null}
          </View>
        ) : null}
      </TapCard>
    </Animated.View>
  );
});

function Bar({ d, i, n, w, moment, mine, lock }) {
  const { t, tl } = moment;
  const fill = useAnimatedStyle(() => {
    const f = mine ? part(t.get(), tl.fill, tl.fill + 200) : d.done ? 1 : 0;
    return { transform: [{ translateX: -(w + 1) * (1 - f * f * (3 - 2 * f)) }] };
  }, [tl, mine, d.done, w]);
  // The bars draw apart, then slam together in the middle.
  const slide = useAnimatedStyle(() => {
    if (!lock) return { opacity: 1, transform: [{ translateX: 0 }] };
    const x = t.get();
    const pull = out3(part(x, tl.lock + 60, tl.lock + 330));
    const s = part(x, tl.lock + 330, tl.lock + 450);
    const off = i - (n - 1) / 2;
    return { opacity: x >= tl.lock + 450 ? 0 : 1, transform: [{ translateX: mix(off * 3 * pull, -off * 8, s * s * s) }] };
  }, [tl, lock, i, n]);
  const name = useAnimatedStyle(() => ({ opacity: lock ? 1 - part(t.get(), tl.lock + 330, tl.lock + 450) : 1 }), [tl, lock]);
  return (
    <View style={{ width: w }} testID={`week-${d.k}`} accessibilityState={{ checked: d.done }}>
      <Animated.View style={[{ height: 16, borderRadius: 8, overflow: 'hidden', backgroundColor: d.now ? '#000' : C.key, borderWidth: d.now ? 2 : 0, borderColor: C.lime }, slide]}>
        {d.done ? <Animated.View testID={`week-${d.k}-fill`} style={[{ width: w, height: 16, borderRadius: 8, backgroundColor: C.ink }, fill]} /> : null}
      </Animated.View>
      <Animated.View style={name}><T s={12} w={600} lh={16} num="proportional" center c={d.now ? C.ink : C.mute} numberOfLines={1} style={{ marginTop: 8 }}>{d.short}</T></Animated.View>
    </View>
  );
}

// ---------- readiness and the pain check ----------
export function BodyCards({ ready, painLine, onPain }) {
  const pain = (
    <TapCard onPress={onPain} accessibilityLabel={`Body, pain check. ${painLine}`} testID="pain-row" style={{ flex: ready ? 1 : undefined }}>
      <Row><Label numberOfLines={1} style={{ flexShrink: 1 }}>Body · pain check</Label><Go /></Row>
      <T w={600} style={{ marginTop: 4 }} testID="pain-row-text">{painLine}</T>
    </TapCard>
  );
  if (!ready) return pain;
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <Card style={{ flex: 1 }} testID="ready-card"><Label>Readiness</Label><T w={600} style={{ marginTop: 4 }}>{ready.word}</T></Card>
      {pain}
    </View>
  );
}
