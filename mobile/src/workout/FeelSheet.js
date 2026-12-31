import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card, Label, Line, Row } from '../home/parts';
import { isRough } from '../coach/today';
import { healthNo } from '../health/consent';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { OUT4 } from '../onboard/frame';
import { C, EASE, T, useStable, useTween } from '../onboard/parts';
import { rowName, Title, useStill } from './TabCards';

// Readiness check, from the interactive Workout design (#readiness): asked at Start. Sleep,
// soreness and energy, three answers each, with today's lifts under them, so you see what a rough
// day takes off before you start. The answers are saved as today's readiness.
export const READY_ROWS = [
  ['sl', 'Sleep', [['Good', 5], ['OK', 4], ['Rough', 2]]],
  ['so', 'Soreness', [['Fresh', 5], ['A bit sore', 4], ['Very sore', 2]]],
  ['en', 'Energy', [['High', 5], ['Normal', 4], ['Low', 2]]],
];
// Picked for you, so a normal day is Start twice (Nheil 2026-12-27). An average of 4 changes nothing.
export const NORMAL = { sl: 4, so: 4, en: 4 };
// Kept for older callers: a single 1–5 answer sets all three.
export const FEELS = [1, 2, 3, 4, 5].map((n) => [n]);

// What the answers do on a program Kinbar doesn't plan (the coach's readyAdj: average ≤ 2 → 1 RPE
// easier, ≤ 3 → half).
export function readyLine(r) {
  if (!r) return '';
  const v = (r.sl + r.so + r.en) / 3;
  if (v <= 2) return 'Lighter day: targets 1 RPE easier. Your maxes won’t drop.';
  if (v <= 3) return 'A bit lighter: targets half an RPE easier. Your maxes won’t drop.';
  return '';
}

// Profile patch for an answer: { sl, so, en }, or one number for all three.
export function feelPatch(date, v) {
  const r = typeof v === 'number' ? { sl: v, so: v, en: v } : v;
  return { ready: { date, sl: r.sl, so: r.so, en: r.en } };
}

// Ask at Start? Every time a workout starts, from Home and from the Workout tab (Nheil 2026-12-27:
// asked once a day, it looked like only Home had it). Not before a Free session on Kinbar's plan
// (PRD 2026-12-13), nor on your own program, which the answers don't change, nor after a no to
// health answers (src/health). Someone who hasn't been asked for those is asked first.
export function shouldAskFeel(coach, free = false) {
  const p = coach.prog() || {};
  return !(p.own || (free && p.kinbar) || healthNo(coach.__data().profile));
}
// What the page opens with: today's answers if you gave them already, else a normal day.
export function feelNow(r) {
  const known = r && READY_ROWS.every(([f, , opts]) => opts.some(([, n]) => n === r[f]));
  return known ? { sl: r.sl, so: r.so, en: r.en } : NORMAL;
}

// Three answers with a white thumb that slides to the one you tap.
function Seg3({ f, label, opts, value, onPick }) {
  const at = opts.findIndex(([, n]) => n === value);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ marginTop: 8, padding: 4, borderRadius: 26, backgroundColor: '#0a0a0a' }}>
      <View style={{ flexDirection: 'row' }}>
        <Animated.View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '33.333%', borderRadius: 22, backgroundColor: C.ink, transform: [{ translateX: `${at * 100}%` }], transitionProperty: 'transform', transitionDuration: 280, transitionTimingFunction: EASE }} />
        {opts.map(([word, n], i) => (
          <Pressable
            key={word}
            onPress={() => { if (i !== at) { buzz(10); onPick(f, n); } }}
            accessibilityRole="radio"
            accessibilityLabel={`${label}, ${word}`}
            accessibilityState={{ checked: i === at }}
            testID={`feel-${f}-${n}`}
            style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <T w={600} num="proportional" c={i === at ? '#000' : C.soft} numberOfLines={1} maxFontSizeMultiplier={1.3}>{word}</T>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

// A number that rolls to its new value in 280 ms. It keeps the rolling to itself.
function Roll({ value, step = 1, text, still, ...p }) {
  const tween = useTween(still);
  const [v, setV] = useState(value);
  const last = useRef(value);
  useEffect(() => {
    const a = last.current;
    last.current = value;
    if (a !== value) tween('roll', 280, (t) => setV(t < 1 ? Math.round((a + (value - a) * t) / step) * step : value));
  }, [value, step, tween]);
  return <T {...p}>{text(v)}</T>;
}

// The line through a top single that is off today, drawn from the left.
function Cut() {
  const t = useSharedValue(0);
  useEffect(() => { t.set(withTiming(1, { duration: 300, easing: OUT4 })); }, [t]);
  const s = useAnimatedStyle(() => ({ transform: [{ scaleX: Math.max(0.001, t.get()) }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: '50%', height: 1.5, backgroundColor: C.mute, transformOrigin: 'left center' }, s]} />;
}

const num = (v) => String(Math.round(v * 100) / 100);
function Lift({ r, lite, unit, still, first }) {
  const more = !r.n;
  const off = lite && r.off;
  const less = lite && !r.off && r.lite && r.lite.of !== r.of;
  const w = lite && r.lite ? r.lite.w : r.w;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: more ? 24 : 32, marginTop: more ? -4 : 0, paddingBottom: more ? 4 : 0 }}>
      {first || more ? null : <Line />}
      <T w={600} num="proportional" numberOfLines={1} style={{ flex: 1 }}>{rowName(r.n)}</T>
      <View style={{ minWidth: 80, alignItems: 'flex-end' }}>
        <View>
          <T w={less ? 600 : 500} c={off ? C.mute : less ? C.ink : C.soft} numberOfLines={1}>{lite && !r.off && r.lite ? r.lite.sets : r.sets}</T>
          {off ? <Cut /> : null}
        </View>
      </View>
      {off || !(w > 0) ? (
        <T w={500} c={off ? C.mute : C.soft} numberOfLines={1} style={{ width: 84, textAlign: 'right' }}>{off ? 'Off today' : r.kg}</T>
      ) : (
        <Roll value={w} step={0.5} still={still} text={(v) => `${num(v)} ${unit}`} w={less ? 500 : 700} num="tabular" c={less ? C.soft : C.ink} numberOfLines={1} style={{ width: 84, textAlign: 'right' }} />
      )}
    </View>
  );
}

// model: today's lifts and what a lighter day makes of them (tab.js readyModel). was: the answers
// to open with. onStart(answers,
// lite, button's box); onSkip(button's box): the full session anyway; onClose: nothing starts.
export function ReadyPage({ model, was = NORMAL, dayName, onStart, onSkip, onClose }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const still = useStill();
  const [v, setV] = useState(was);
  const light = isRough(v);
  const cut = light && model.trims;
  const btn = useRef(null);
  const [down, setDown] = useState(false);
  const pick = useStable((f, n) => setV((m) => ({ ...m, [f]: n })));
  const label = light ? 'Start lighter day' : 'Start session';
  return (
    <View testID="feel-sheet" accessibilityViewIsModal style={{ flex: 1 }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 24, paddingBottom: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Label testID="feel-day">{[dayName, model.where].filter(Boolean).join(' · ')}</Label>
            <Title>How are you today?</Title>
          </View>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close without starting" testID="feel-close" style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? '#2b2b2b' : '#1a1a1a' })}>
            <Svg width={14} height={14} viewBox="0 0 14 14"><Path d="M1.5 1.5l11 11M12.5 1.5l-11 11" stroke={C.ink} strokeWidth={2} strokeLinecap="round" /></Svg>
          </Pressable>
        </View>
        <Card style={{ marginTop: 16, gap: 12 }}>
          {READY_ROWS.map(([f, name, opts]) => (
            <View key={f}>
              <Label>{name}</Label>
              <Seg3 f={f} label={name} opts={opts} value={v[f]} onPick={pick} />
            </View>
          ))}
        </Card>
        {model.rows.length ? (
          <Card style={{ marginTop: 12 }} testID={cut ? 'feel-lighter' : 'feel-lifts'}>
            <Row>
              <T s={16} w={700} lh={22} accessibilityLiveRegion="polite" testID="feel-head">{light ? 'Today: lighter day' : 'Today: as planned'}</T>
              <Roll value={cut ? model.less : model.sets} still={still} text={(n) => `${n} sets`} testID="feel-sets" />
            </Row>
            <View style={{ marginTop: 8 }}>
              {model.rows.map((r, i) => <Lift key={i} r={r} first={!i} lite={cut} unit={model.unit} still={still} />)}
            </View>
          </Card>
        ) : null}
        <T c={C.soft} style={{ marginTop: 8, minHeight: 40 }} accessibilityLiveRegion="polite" testID="feel-line">{!light ? '' : model.trims ? 'Your maxes won’t drop' : readyLine(v)}</T>
      </ScrollView>
      <View style={{ paddingTop: 12, paddingHorizontal: 24, paddingBottom: 16 + insets.bottom, backgroundColor: C.bg }}>
        <Animated.View ref={btn} collapsable={false} style={{ height: 50, borderRadius: 25, backgroundColor: C.lime, transform: [{ translateY: down ? 2 : 0 }, { scale: down ? 0.965 : 1 }], transitionProperty: 'transform', transitionDuration: 90, transitionTimingFunction: 'ease-out' }}>
          <Pressable
            onPressIn={() => setDown(true)}
            onPressOut={() => setDown(false)}
            onPress={() => { buzz(30); onStart(v, cut, boxOf(btn, width)); }}
            accessibilityRole="button"
            accessibilityLabel={label}
            testID="feel-start"
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 }}
          >
            <Svg width={14} height={16} viewBox="0 0 14 16"><Path d="M1 1.5v13l12-6.5z" fill={C.onLime} /></Svg>
            <T s={16} w={600} lh={22} c={C.onLime}>{label}</T>
          </Pressable>
        </Animated.View>
        {/* Only a lighter day has anything to skip. Its space stays, so Start never moves. */}
        <View style={{ height: 44, marginTop: 4 }}>
          {light ? (
            <Pressable onPress={() => { buzz(10); onSkip(boxOf(btn, width)); }} accessibilityRole="button" testID="feel-skip" style={{ height: 44, alignItems: 'center', justifyContent: 'center' }}>
              {({ pressed }) => <T w={600} num="proportional" c={pressed ? C.ink : C.soft}>Do the full session anyway</T>}
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}
