import React, { useEffect, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { GoButton, Text } from '../components';
import { tap } from '../device/haptics';

// "How do you feel today?" (launch look, Nheil 2026-12-09): asked once a day, at Start,
// instead of the three readiness questions. One tap, 1 to 5, or Skip. The answer is saved
// as the readiness check (sleep, soreness and energy all set to it), so the coach lowers
// today's targets on a rough day exactly as before.
export const FEELS = [
  [1, 'Rough', 'Lighter today · targets 1 RPE easier'],
  [2, 'Meh', 'Lighter today · targets 1 RPE easier'],
  [3, 'OK', 'A bit lighter · targets half an RPE easier'],
  [4, 'Good', 'Good · normal weights today'],
  [5, 'Great', 'Great · normal weights, go for a best if it moves well'],
];

// Profile patch for an answer (readyPatch's shape).
export function feelPatch(date, v) {
  return { ready: { date, sl: v, so: v, en: v } };
}

// Ask at Start? Not when today's readiness is in (here or on Home), or it was skipped today.
export function shouldAskFeel(coach, profile, todayIso) {
  return !coach.readyToday() && !(profile && profile.feelSkip === todayIso);
}

export function FeelSheet({ visible, dayName, onAnswer, onSkip }) {
  const t = useTheme();
  const c = t.colors;
  const insets = useSafeAreaInsets();
  const [v, setV] = useState(null);
  useEffect(() => {
    if (visible) setV(null);
  }, [visible]);
  const line = v ? FEELS[v - 1][2] : 'Kinbar sets today’s weights from this. Asked once, at the start.';
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onSkip} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.62)' }} onPress={onSkip} accessibilityRole="button" accessibilityLabel="Skip" />
        <View
          testID="feel-sheet"
          accessibilityViewIsModal
          style={{ marginHorizontal: 8, marginBottom: insets.bottom + 8, borderRadius: 34, backgroundColor: c.sheet, borderWidth: 1, borderColor: c.lineSoft, paddingHorizontal: 22, paddingTop: 12, paddingBottom: 18 }}
        >
          <View style={{ alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: c.line, marginBottom: 18 }} />
          <Text variant="eyebrow" tone="muted">Before you start</Text>
          <Text variant="hero" style={{ fontSize: 34, lineHeight: 40, marginTop: 6 }} accessibilityRole="header">How do you feel today?</Text>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 24 }}>
            {FEELS.map(([n, word]) => {
              const on = v === n;
              return (
                <Pressable
                  key={n}
                  onPress={() => {
                    tap();
                    setV(n);
                  }}
                  accessibilityRole="radio"
                  accessibilityLabel={`${n}, ${word}`}
                  accessibilityState={{ selected: on }}
                  testID={`feel-${n}`}
                  style={{ alignItems: 'center', gap: 8 }}
                >
                  <View style={{ width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.text : 'transparent', borderWidth: on ? 0 : 1, borderColor: c.line }}>
                    <Text variant="figure" style={{ fontSize: 28, lineHeight: 32, color: on ? c.bg : c.text }}>{String(n)}</Text>
                  </View>
                  <Text variant="caption" style={{ fontSize: 13, color: on ? c.text : c.hint }}>{word}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text variant="caption" tone="muted" style={{ textAlign: 'center', marginTop: 18 }} testID="feel-line" accessibilityLiveRegion="polite">{line}</Text>
          <GoButton label={`Start ${dayName}`} onPress={() => (v ? onAnswer(v) : onSkip())} testID="feel-start" style={{ marginTop: 16 }} />
          <Pressable onPress={onSkip} accessibilityRole="button" testID="feel-skip" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
            <Text tone="muted" style={{ fontSize: 15 }}>Skip</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
