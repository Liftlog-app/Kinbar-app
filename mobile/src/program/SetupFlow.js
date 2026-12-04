import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Text, TopMist } from '../components';
import { tap } from '../device/haptics';
import { QUESTIONS, makePlan } from './setup';

// Guided setup (Nheil, 2026-12-04, mock program-setup-flow-mock.png): four questions, one per
// screen, then the plan Kinbar made from them and one button to start it.
export function SetupFlow({ coach, visible, onClose, onStart }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const dark = t.mode === 'dark';
  const [step, setStep] = useState(0);
  const [ans, setAns] = useState({});
  const done = step >= QUESTIONS.length;
  const plan = useMemo(() => (done ? makePlan(coach, ans) : null), [done, ans, coach]);
  const q = QUESTIONS[step];

  const close = () => {
    setStep(0);
    setAns({});
    onClose();
  };
  const answer = (v) => {
    tap();
    setAns({ ...ans, [q.id]: v });
    setStep(step + 1);
  };
  const back = () => (step ? setStep(step - 1) : close());
  const chip = (on) => ({ backgroundColor: on ? (dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)') : dark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)' });

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={back} statusBarTranslucent testID="setup">
      <View style={{ flex: 1, backgroundColor: t.colors.bg }}>
        <TopMist color={dark ? '#ffffff' : '#000000'} inner={dark ? 0.2 : 0.07} mid={dark ? 0.05 : 0.02} />
        <View style={{ paddingTop: insets.top + t.space.sm, paddingHorizontal: t.space.xl, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={back} accessibilityRole="button" accessibilityLabel={step ? 'Back' : 'Close'} testID="setup-back" hitSlop={8} style={{ width: 44, height: 44, justifyContent: 'center' }}>
            <Ionicons name={step ? 'chevron-back' : 'close'} size={26} color={t.colors.text} />
          </Pressable>
          {!done ? <Text variant="eyebrow" tone="muted" testID="setup-step">{`${step + 1} of ${QUESTIONS.length}`}</Text> : null}
        </View>
        {!done ? (
          <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: t.space.xl, marginTop: t.space.sm }}>
            {QUESTIONS.map((x, i) => (
              <View key={x.id} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= step ? t.colors.text : dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.1)' }} />
            ))}
          </View>
        ) : null}

        {!done ? (
          <ScrollView contentContainerStyle={{ paddingHorizontal: t.space.xl, paddingTop: 44, paddingBottom: 60 }}>
            <Text variant="hero" style={{ fontSize: 36, lineHeight: 42 }} testID="setup-question">{q.title}</Text>
            {q.id === 'days' ? (
              <>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 40 }} accessibilityRole="radiogroup">
                  {q.options.map((o) => {
                    const on = ans.days === o.v;
                    return (
                      <Pressable
                        key={o.v}
                        onPress={() => answer(o.v)}
                        accessibilityRole="radio"
                        accessibilityLabel={`${o.label} days`}
                        accessibilityState={{ checked: on }}
                        testID={`setup-days-${o.v}`}
                        style={{ width: 70, height: 70, borderRadius: 35, alignItems: 'center', justifyContent: 'center', ...(on ? { backgroundColor: t.colors.text } : chip(false)) }}
                      >
                        <Text variant="stat" style={{ fontSize: 32, lineHeight: 38, color: on ? t.colors.bg : t.colors.text }}>{o.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text tone="muted" style={{ marginTop: 28 }}>{q.hint}</Text>
              </>
            ) : (
              <View style={{ marginTop: 34, gap: 12 }} accessibilityRole="radiogroup">
                {q.options.map((o) => {
                  const on = ans[q.id] === o.v;
                  return (
                    <Pressable
                      key={o.v}
                      onPress={() => answer(o.v)}
                      accessibilityRole="radio"
                      accessibilityLabel={`${o.label}. ${o.sub}`}
                      accessibilityState={{ checked: on }}
                      testID={`setup-${q.id}-${o.v}`}
                      style={({ pressed }) => ({ minHeight: 76, borderRadius: 22, paddingHorizontal: 20, justifyContent: 'center', opacity: pressed ? 0.7 : 1, ...chip(on) })}
                    >
                      <Text style={{ fontSize: 20 }}>{o.label}</Text>
                      <Text variant="caption" tone="muted" style={{ marginTop: 3 }}>{o.sub}</Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={{ paddingHorizontal: t.space.xl, paddingTop: 20, paddingBottom: insets.bottom + 40 }} testID="setup-plan">
            <Text variant="eyebrow" tone="muted">Made for you</Text>
            <Text variant="hero" style={{ fontSize: 44, lineHeight: 50, marginTop: 10 }} testID="setup-plan-name">{plan.name}</Text>
            <Text tone="muted" style={{ marginTop: 10 }}>{plan.meta}</Text>
            <View style={{ marginTop: 30 }}>
              {plan.days.map((d) => (
                <View key={d.k} style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', minHeight: 56 }}>
                  <Text variant="hero" style={{ fontSize: 26, lineHeight: 32 }}>{d.n}</Text>
                  <Text variant="eyebrow" tone="muted">{`${d.lifts} lifts`}</Text>
                </View>
              ))}
            </View>
            {plan.note ? <Text tone="muted" style={{ marginTop: 16 }} testID="setup-note">{plan.note}</Text> : null}
            <Text variant="caption" tone="muted" style={{ marginTop: 16 }}>
              Weights go up on their own: Kinbar sets your next weight from how your last sets felt.
            </Text>
            <View style={{ alignItems: 'center', marginTop: 36, gap: 18 }}>
              <Pressable
                onPress={async () => {
                  tap();
                  const p = plan;
                  setStep(0);
                  setAns({});
                  await onStart(p.patch);
                }}
                accessibilityRole="button"
                testID="setup-start"
                style={({ pressed }) => ({ minHeight: 52, paddingHorizontal: 40, borderRadius: 999, justifyContent: 'center', backgroundColor: t.colors.text, opacity: pressed ? 0.8 : 1 })}
              >
                <Text style={{ color: t.colors.bg, fontSize: 16 }}>Start this plan</Text>
              </Pressable>
              <Pressable onPress={() => setStep(0)} accessibilityRole="button" testID="setup-redo" hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
                <Text variant="eyebrow" tone="muted">Change my answers</Text>
              </Pressable>
            </View>
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}
