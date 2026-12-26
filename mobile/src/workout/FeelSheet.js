import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Cap, Card, GoButton, Text } from '../components';
import { tap } from '../device/haptics';
import { isRough } from '../coach/today';
import { Modal } from '../components/Modal';

// Readiness check (wireframe 10a, bento render bento-ready.png; Nheil 2026-12-13: wellness
// only, asked at Start). Sleep, soreness and energy, three answers each, then Start. The
// answers are saved as today's readiness, so the coach lowers today's targets on a rough
// day. "Do the full session anyway" skips it for today.
export const READY_ROWS = [
  ['sl', 'Sleep', [['Good', 5], ['OK', 4], ['Rough', 2]]],
  ['so', 'Soreness', [['Fresh', 5], ['A bit sore', 4], ['Very sore', 2]]],
  ['en', 'Energy', [['High', 5], ['Normal', 4], ['Low', 2]]],
];
// Kept for older callers: a single 1–5 answer sets all three.
export const FEELS = [1, 2, 3, 4, 5].map((n) => [n]);

// What the answers do today (the coach's readyAdj: average ≤ 2 → 1 RPE easier, ≤ 3 → half).
export function readyLine(r) {
  if (!r) return '';
  const v = (r.sl + r.so + r.en) / 3;
  if (v <= 2) return 'Lighter day: targets 1 RPE easier. Your maxes don\'t drop for this.';
  if (v <= 3) return 'A bit lighter: targets half an RPE easier. Your maxes don\'t drop for this.';
  return 'Normal day: today\'s weights as planned.';
}

// Profile patch for an answer: { sl, so, en }, or one number for all three.
export function feelPatch(date, v) {
  const r = typeof v === 'number' ? { sl: v, so: v, en: v } : v;
  return { ready: { date, sl: r.sl, so: r.so, en: r.en } };
}

// Ask at Start? Not when today's readiness is in, or it was skipped today.
// Nor before a Free session on Kinbar's plan (PRD 2026-12-13), nor on your own program, which
// the answers don't change.
export function shouldAskFeel(coach, profile, todayIso, free = false) {
  const p = coach.prog() || {};
  if (p.own || (free && p.kinbar)) return false;
  return !coach.readyToday() && !(profile && profile.feelSkip === todayIso);
}

// lines(): what a rough day changes in this workout (Kinbar's plan), else null.
export function FeelSheet({ visible, dayName, onAnswer, onSkip, lines }) {
  const t = useTheme();
  const c = t.colors;
  const insets = useSafeAreaInsets();
  const [v, setV] = useState({});
  useEffect(() => {
    if (visible) setV({});
  }, [visible]);
  const all = READY_ROWS.every(([f]) => v[f]);
  const light = all && isRough(v);
  const what = light && lines ? lines() : null;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onSkip} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.62)' }} onPress={onSkip} accessibilityRole="button" accessibilityLabel="Do the full session anyway" />
        <View
          testID="feel-sheet"
          accessibilityViewIsModal
          style={{ backgroundColor: c.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 24, paddingTop: 24, paddingBottom: insets.bottom + 24, gap: 12 }}
        >
          <Cap>{dayName}</Cap>
          <Text variant="title" accessibilityRole="header">How are you today?</Text>
          <Text variant="caption" tone="muted" style={{ marginBottom: 4 }}>Kinbar sets today's weights from this.</Text>
          {READY_ROWS.map(([f, label, opts]) => (
            <Card key={f}>
              <Cap>{label}</Cap>
              <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                {opts.map(([word, n]) => {
                  const on = v[f] === n;
                  return (
                    <Pressable
                      key={word}
                      onPress={() => {
                        tap();
                        setV((m) => ({ ...m, [f]: n }));
                      }}
                      accessibilityRole="radio"
                      accessibilityLabel={`${label}, ${word}`}
                      accessibilityState={{ checked: on }}
                      testID={`feel-${f}-${n}`}
                      style={{ flex: 1, minHeight: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.text : c.surfaceAlt }}
                    >
                      <Text variant="caption" style={{ color: on ? c.bg : c.textSoft }}>{word}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>
          ))}
          {what ? (
            <Card testID="feel-lighter">
              <Text variant="heading">Today: lighter day</Text>
              {what.map((l) => (
                <Text key={l} variant="caption" style={{ marginTop: 8, color: c.textSoft }}>{l}</Text>
              ))}
              <Text variant="caption" tone="muted" style={{ marginTop: 8 }}>Your maxes don't drop for this. Next session goes back to plan.</Text>
            </Card>
          ) : all ? <Text variant="caption" style={{ color: c.textSoft }} testID="feel-line" accessibilityLiveRegion="polite">{lines ? 'Normal day: today\'s weights as planned.' : readyLine(v)}</Text> : null}
          <GoButton label={light ? 'Start lighter day' : 'Start session'} disabled={!all} onPress={() => onAnswer(v)} testID="feel-start" style={{ marginTop: 4 }} />
          <Pressable onPress={onSkip} accessibilityRole="button" testID="feel-skip" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="caption" tone="muted">Do the full session anyway</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
