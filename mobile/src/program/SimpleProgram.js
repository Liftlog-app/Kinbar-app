import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Sheet, Text, TopMist } from '../components';
import { tap } from '../device/haptics';
import { useTabSpace } from '../navigation/GlassTabBar';
import { ExercisePicker } from './ExercisePicker';
import { SetupFlow } from './SetupFlow';
import { dayLifts, simpleEdit, simpleModel, stepReps } from './simple';
import { plansModel, resumePlanPatch, startPlanPatch } from './plans';

// Simple Program page (Nheil, 2026-12-04): just your days; tap one for its lifts; tap a lift
// to swap it or change sets and reps. "New plan" runs the guided setup, and "Advanced" opens
// the full builder (blocks, RPE, % of max, rest, progression) for those who want it.
export function SimpleProgram({ coach, save, onAdvanced }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  const dark = t.mode === 'dark';
  const [di, setDi] = useState(null); // open day
  const [lift, setLift] = useState(null); // open lift index
  const [picker, setPicker] = useState(null); // 'swap' | 'add'
  const [setup, setSetup] = useState(false);
  const [armed, setArmed] = useState(false);
  const [flash, setFlash] = useState('');
  const [plansOpen, setPlansOpen] = useState(false); // Your plans page
  const [pick, setPick] = useState(null); // paused plan in the switch sheet
  const [easeOn, setEaseOn] = useState(true);
  const m = simpleModel(coach);
  const day = di != null ? m.days[di] : null;
  const lifts = day ? dayLifts(coach, di) : [];
  const L = lift != null ? lifts[lift] : null;
  const pm = plansModel(coach);
  const P = pick ? pm.paused.find((x) => x.pid === pick) : null;
  const longAway = !!(P && P.away >= 3);
  const switchTo = async (fresh) => {
    const x = P;
    setPick(null);
    setPlansOpen(false);
    setDi(null);
    await save(resumePlanPatch(coach, x.pid, { fresh, ease: longAway && easeOn && !fresh }));
    setFlash(fresh ? `${x.name} starts over at week 1. Your workouts and weights stay.` : `Back on ${x.name}, week ${x.wk}.${longAway && easeOn ? ' This week is lighter to ease you back in.' : ''}`);
  };

  const Row = ({ label, value, onPress, testID }) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={({ pressed }) => ({ minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', opacity: pressed ? 0.6 : 1 })}>
      <Text>{label}</Text>
      <Text tone="muted">{value} ›</Text>
    </Pressable>
  );
  const Step = ({ label, value, onDown, onUp, testID }) => (
    <View style={{ gap: 4 }}>
      <Text variant="eyebrow" tone="muted">{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Pressable onPress={onDown} accessibilityRole="button" accessibilityLabel={`Fewer ${label.toLowerCase()}`} testID={`${testID}-dn`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="remove" size={22} color={t.colors.textMuted} />
        </Pressable>
        <Text variant="stat" style={{ fontSize: 40, lineHeight: 48, minWidth: 30, textAlign: 'center' }} testID={testID}>{String(value)}</Text>
        <Pressable onPress={onUp} accessibilityRole="button" accessibilityLabel={`More ${label.toLowerCase()}`} testID={`${testID}-up`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="add" size={22} color={t.colors.textMuted} />
        </Pressable>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.bg }} testID="screen-Program">
      <TopMist color={dark ? '#ffffff' : '#000000'} inner={dark ? 0.2 : 0.07} mid={dark ? 0.05 : 0.02} />
      <ScrollView testID="program-simple" contentContainerStyle={{ paddingHorizontal: t.space.xl, paddingTop: insets.top + t.space.md, paddingBottom: t.space.xxl + tabSpace }}>
        {plansOpen ? (
          <>
            <Pressable onPress={() => setPlansOpen(false)} accessibilityRole="button" accessibilityLabel="Back to your plan" testID="plans-back" hitSlop={8} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' }}>
              <Ionicons name="chevron-back" size={20} color={t.colors.textMuted} />
              <Text variant="eyebrow" tone="muted">Program</Text>
            </Pressable>
            <Text variant="hero" style={{ fontSize: 40, lineHeight: 46, marginTop: 8 }}>Your plans</Text>
            <View style={{ marginTop: 26 }}>
              <View style={{ minHeight: 80, justifyContent: 'center' }} testID="plans-now">
                <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
                  <Text variant="hero" style={{ fontSize: 28, lineHeight: 34, flexShrink: 1 }}>{pm.now.name}</Text>
                  <Text variant="eyebrow">Now</Text>
                </View>
                <Text tone="muted" style={{ marginTop: 4 }}>{pm.now.meta}</Text>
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
            </View>
          </>
        ) : !day ? (
          <>
            <Text variant="eyebrow" tone="muted" testID="simple-eyebrow">{m.eyebrow}</Text>
            <Text variant="hero" style={{ fontSize: 44, lineHeight: 50, marginTop: 10 }} testID="simple-name">{m.name}</Text>
            <Text tone="muted" style={{ marginTop: 10 }}>{m.sub}</Text>
            {flash ? <Text style={{ marginTop: 14 }} testID="simple-flash" accessibilityLiveRegion="polite">{flash}</Text> : null}
            <View style={{ marginTop: 34 }}>
              {m.days.map((d) => (
                <Pressable
                  key={d.k}
                  onPress={() => {
                    tap();
                    setDi(d.di);
                    setFlash('');
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${d.name}, ${d.meta}`}
                  testID={`simple-day-${d.di}`}
                  style={({ pressed }) => ({ minHeight: 58, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', opacity: pressed ? 0.6 : d.done ? 0.4 : 1 })}
                >
                  <Text variant="hero" style={{ fontSize: 30, lineHeight: 38, flexShrink: 1 }}>{d.name}</Text>
                  <Text variant="eyebrow" tone={d.next ? 'default' : 'muted'}>{d.meta}</Text>
                </Pressable>
              ))}
              {!m.days.length ? <Text tone="muted">No days yet. Start a new plan below.</Text> : null}
            </View>
            <View style={{ marginTop: 40 }}>
              <Row label="Your plans" value={pm.paused.length ? `${pm.paused.length} paused` : 'New plan'} onPress={() => { setFlash(''); setPlansOpen(true); }} testID="program-plans" />
              <Row label="Advanced" value="Blocks, RPE, rest" onPress={onAdvanced} testID="program-advanced" />
            </View>
          </>
        ) : (
          <>
            <Pressable onPress={() => { setDi(null); setLift(null); }} accessibilityRole="button" accessibilityLabel="Back to your days" testID="simple-back" hitSlop={8} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' }}>
              <Ionicons name="chevron-back" size={20} color={t.colors.textMuted} />
              <Text variant="eyebrow" tone="muted">Your days</Text>
            </Pressable>
            <Text variant="hero" style={{ fontSize: 40, lineHeight: 46, marginTop: 8 }} testID="simple-day-title">{day.name}</Text>
            <Text tone="muted" style={{ marginTop: 8 }}>{`${lifts.length} lift${lifts.length === 1 ? '' : 's'}`}{m.auto ? ' · sets and reps shift by block on their own' : ''}</Text>
            <View style={{ marginTop: 26 }}>
              {lifts.map((x) => (
                <Pressable
                  key={`${x.ei}|${x.n}`}
                  onPress={() => {
                    tap();
                    setLift(x.ei);
                    setArmed(false);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${x.n}, ${x.sets} sets of ${x.reps}`}
                  testID={`simple-lift-${x.ei}`}
                  style={({ pressed }) => ({ minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, opacity: pressed ? 0.6 : 1 })}
                >
                  <Text style={{ fontSize: 19, flexShrink: 1 }}>{x.n}</Text>
                  <Text variant="stat" tone="muted" style={{ fontSize: 19, lineHeight: 24 }}>{`${x.sets} × ${x.reps}`}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable onPress={() => setPicker('add')} accessibilityRole="button" testID="simple-add" style={{ minHeight: 44, justifyContent: 'center', marginTop: 10, alignSelf: 'flex-start' }}>
              <Text variant="eyebrow" tone="muted">+ Add exercise</Text>
            </Pressable>
          </>
        )}
      </ScrollView>

      <Sheet visible={!!L && !picker} onClose={() => setLift(null)} title={L ? L.n : ''} testID="simple-sheet">
        {L ? (
          <View style={{ gap: t.space.lg }}>
            <Pressable onPress={() => setPicker('swap')} accessibilityRole="button" accessibilityLabel={`Swap ${L.n}`} testID="simple-swap" style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
              <Text variant="eyebrow">Swap exercise</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 28, flexWrap: 'wrap' }}>
              <Step label="Sets" value={L.sets} testID="simple-sets" onDown={() => +L.sets > 1 && save(simpleEdit.field(coach, di, L.ei, 'sets', String(+L.sets - 1)))} onUp={() => save(simpleEdit.field(coach, di, L.ei, 'sets', String(+L.sets + 1)))} />
              <Step label="Reps" value={L.reps} testID="simple-reps" onDown={() => { const r = stepReps(L.reps, -1); if (r) save(simpleEdit.field(coach, di, L.ei, 'reps', r)); }} onUp={() => { const r = stepReps(L.reps, 1); if (r) save(simpleEdit.field(coach, di, L.ei, 'reps', r)); }} />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Pressable
                onPress={async () => {
                  if (!armed) return setArmed(true);
                  setArmed(false);
                  const ei = L.ei;
                  setLift(null);
                  await save(simpleEdit.remove(coach, di, ei));
                }}
                accessibilityRole="button"
                testID="simple-remove"
                style={{ minHeight: 44, justifyContent: 'center' }}
              >
                <Text variant="eyebrow" tone="danger">{armed ? 'Tap again to remove' : 'Remove'}</Text>
              </Pressable>
              <Pressable onPress={() => { setLift(null); onAdvanced(); }} accessibilityRole="button" testID="simple-lift-advanced" style={{ minHeight: 44, justifyContent: 'center' }}>
                <Text variant="eyebrow" tone="muted">Advanced ›</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </Sheet>

      <ExercisePicker
        coach={coach}
        visible={!!picker}
        current={picker === 'swap' && L ? L.n : null}
        title={picker === 'swap' && L ? `Change ${L.n}` : day ? `Add to ${day.name}` : ''}
        extra={lifts.map((x) => x.n)}
        onClose={() => setPicker(null)}
        onPick={async (n) => {
          const kind = picker;
          setPicker(null);
          await save(kind === 'swap' && L ? simpleEdit.field(coach, di, L.ei, 'n', n) : simpleEdit.add(coach, di, n));
        }}
      />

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
          setDi(null);
          setPlansOpen(false);
          await save({ ...startPlanPatch(coach, patch.program, patch.swaps), setup: patch.setup });
          setFlash('Your new plan starts at week 1. Your workouts and weights stay.');
        }}
      />
    </View>
  );
}
