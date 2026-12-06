import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Sheet, Text, TopMist } from '../components';
import { tap } from '../device/haptics';
import { useTabSpace } from '../navigation/GlassTabBar';
import { SetupFlow } from './SetupFlow';
import { plansModel, resumePlanPatch, startPlanPatch } from './plans';

// Program screen, simple page. The day pages that used to live here (the "magazine", PR 43)
// moved into the Workout tab's day screen (one day screen, Nheil 2026-12-06): opening a
// program goes straight to its up-next day. What stays here is Your plans (the current plan,
// paused ones, New plan) and the way into Advanced (blocks, RPE, % of max, rest).
export function SimpleProgram({ coach, save, onAdvanced }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  const dark = t.mode === 'dark';
  const [setup, setSetup] = useState(false);
  const [flash, setFlash] = useState('');
  const [pick, setPick] = useState(null); // paused plan in the switch sheet
  const [easeOn, setEaseOn] = useState(true);
  const pm = plansModel(coach);
  const P = pick ? pm.paused.find((x) => x.pid === pick) : null;
  const longAway = !!(P && P.away >= 3);
  const switchTo = async (fresh) => {
    const x = P;
    setPick(null);
    await save(resumePlanPatch(coach, x.pid, { fresh, ease: longAway && easeOn && !fresh }));
    setFlash(fresh ? `${x.name} starts over at week 1. Your workouts and weights stay.` : `Back on ${x.name}, week ${x.wk}.${longAway && easeOn ? ' This week is lighter to ease you back in.' : ''}`);
  };

  const Row = ({ label, value, onPress, testID }) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={({ pressed }) => ({ minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', opacity: pressed ? 0.6 : 1 })}>
      <Text>{label}</Text>
      <Text tone="muted">{value} ›</Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.bg }} testID="screen-Program">
      <TopMist color={dark ? '#ffffff' : '#000000'} inner={dark ? 0.2 : 0.07} mid={dark ? 0.05 : 0.02} />
      <ScrollView testID="program-simple" contentContainerStyle={{ paddingHorizontal: t.space.xl, paddingTop: insets.top + t.space.md, paddingBottom: t.space.xxl + tabSpace }}>
        <Text variant="hero" style={{ fontSize: 40, lineHeight: 46, marginTop: 8 }}>Your plans</Text>
        {flash ? <Text style={{ marginTop: 10 }} testID="simple-flash" accessibilityLiveRegion="polite">{flash}</Text> : null}
        <View style={{ marginTop: 26 }}>
          <View style={{ minHeight: 80, justifyContent: 'center' }} testID="plans-now">
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
              <Text variant="hero" style={{ fontSize: 28, lineHeight: 34, flexShrink: 1 }} testID="simple-name">{pm.now.name}</Text>
              <Text variant="eyebrow">Now</Text>
            </View>
            <Text tone="muted" style={{ marginTop: 4 }} testID="simple-eyebrow">{pm.now.meta}</Text>
          </View>
          {pm.paused.map((x) => (
            <Pressable
              key={x.pid}
              onPress={() => {
                tap();
                setEaseOn(true);
                setPick(x.pid);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${x.name}, paused. ${x.meta}`}
              testID={`plans-${x.pid}`}
              style={({ pressed }) => ({ minHeight: 80, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
            >
              <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
                <Text variant="hero" style={{ fontSize: 28, lineHeight: 34, flexShrink: 1 }}>{x.name}</Text>
                <Text variant="eyebrow" tone="muted">Paused</Text>
              </View>
              <Text tone="muted" style={{ marginTop: 4 }}>{x.meta}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ marginTop: 30 }}>
          <Row label="New plan" value="4 quick questions" onPress={() => setSetup(true)} testID="program-new" />
          <Row label="Advanced" value="Blocks, RPE, rest" onPress={onAdvanced} testID="plans-advanced" />
        </View>
      </ScrollView>

      <Sheet visible={!!P} onClose={() => setPick(null)} title={P ? P.name : ''} testID="plans-sheet">
        {P ? (
          <View style={{ gap: t.space.lg }}>
            <Text variant="eyebrow" tone="muted">{P.when}</Text>
            <Text testID="plans-picks">{`${P.picks}\nYour workouts and weights stay.`}</Text>
            {longAway ? (
              <Pressable
                onPress={() => setEaseOn(!easeOn)}
                accessibilityRole="switch"
                accessibilityLabel="Ease back in, one lighter week first"
                accessibilityState={{ checked: easeOn }}
                testID="plans-ease"
                style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 16 }}
              >
                <View style={{ flex: 1 }}>
                  <Text>Ease back in</Text>
                  <Text variant="caption" tone="muted">Your first week back is lighter</Text>
                </View>
                <View style={{ width: 50, height: 30, borderRadius: 15, padding: 3, backgroundColor: easeOn ? t.colors.text : dark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.15)', alignItems: easeOn ? 'flex-end' : 'flex-start' }}>
                  <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: easeOn ? t.colors.bg : '#fff' }} />
                </View>
              </Pressable>
            ) : null}
            <Pressable onPress={() => switchTo(false)} accessibilityRole="button" testID="plans-switch" style={({ pressed }) => ({ minHeight: 52, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.text, opacity: pressed ? 0.8 : 1 })}>
              <Text style={{ color: t.colors.bg, fontSize: 16 }}>Switch to this plan</Text>
            </Pressable>
            <Pressable onPress={() => switchTo(true)} accessibilityRole="button" testID="plans-fresh" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Text variant="eyebrow" tone="muted">Start it over from week 1</Text>
            </Pressable>
          </View>
        ) : null}
      </Sheet>

      <SetupFlow
        coach={coach}
        visible={setup}
        onClose={() => setSetup(false)}
        onStart={async (patch) => {
          setSetup(false);
          await save({ ...startPlanPatch(coach, patch.program, patch.swaps), setup: patch.setup });
          setFlash('Your new plan starts at week 1. Your workouts and weights stay.');
        }}
      />
    </View>
  );
}
