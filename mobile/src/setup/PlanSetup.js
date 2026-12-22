import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Card, Cap, Feather, GoButton, Segmented, Text } from '../components';
import { tap } from '../device/haptics';
import { ImportExport } from '../transfer/ImportExport';
import { blockRuns, dayTemplates } from '../plan/meet';
import { setLine, toUnit } from '../transfer/model';
import { COMP_CHOICES, DOW, LENGTHS, compLine, defaults, fmtDay, maxesOk, meetWeeks, planFrom, setMeetDay, shiftMeet, weightClass } from './model';

// Setup 1-4 in the bento look (wireframes 01-04, render bento-home/setup-flow.png):
// 1 meet or off-season, 2 maxes + comp style, 3 days, session length, bodyweight, 4 the plan.
// One lime button per screen (Next / Start week 1); choices are white when picked.
export function PlanSetup({ coach, store, visible, today, onDone, onOwn, onClose }) {
  const t = useTheme();
  const c = t.colors;
  const L = t.layout;
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const [a, setA] = useState(() => defaults(coach, today));
  const [impx, setImpx] = useState(false); // Strong / Hevy import
  const [from, setFrom] = useState(null); // what the last import found: { app, u, m }
  const set = (p) => setA((x) => ({ ...x, ...p }));
  const plan = useMemo(() => (step === 3 ? planFrom(a, today) : null), [step, a, today]);
  const back = () => (step ? setStep(step - 1) : onClose ? onClose() : null);
  const next = () => {
    tap();
    setStep(step + 1);
  };
  const canNext = step !== 1 || maxesOk(a);

  const step1 = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <Feather size={20} />
        <Text variant="label" style={{ color: c.text, letterSpacing: 2 }}>KINBAR</Text>
      </View>
      <Text variant="caption" tone="muted">1 of 4</Text>
      <Text variant="title" style={{ marginTop: 4 }} testID="setup-question">What are you training for?</Text>
      <View style={{ gap: L.between, marginTop: L.edge }}>
        <Card onPress={() => set({ kind: 'meet' })} testID="setup-kind-meet" accessibilityLabel="A meet" style={{ borderWidth: 2, borderColor: a.kind === 'meet' ? c.text : 'transparent' }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text variant="heading">A meet</Text>
            {a.kind === 'meet' ? <Ionicons name="checkmark-circle" size={24} color={c.text} /> : null}
          </View>
          <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>Pick the date. Kinbar peaks you for it.</Text>
          {a.kind === 'meet' ? (
            <View style={{ marginTop: L.inCard, backgroundColor: c.surfaceAlt, borderRadius: 16, padding: 12, gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text variant="caption" tone="muted">Meet date</Text>
                <Text variant="bodyStrong" testID="setup-meet-date">{`${fmtDay(a.meet)} · ${meetWeeks(today, a.meet)} wk`}</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pick label="− 1 week" on={false} onPress={() => set({ meet: shiftMeet(a.meet, -1, today) })} testID="setup-meet-minus" flex />
                <Pick label="+ 1 week" on={false} onPress={() => set({ meet: shiftMeet(a.meet, 1, today) })} testID="setup-meet-plus" flex />
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {[4, 5, 6].map((d) => (
                  <Pick key={d} label={DOW[d]} on={(new Date(a.meet + 'T00:00:00Z').getUTCDay() + 6) % 7 === d} onPress={() => set({ meet: setMeetDay(a.meet, d, today) })} testID={`setup-meet-dow-${d}`} flex />
                ))}
              </View>
            </View>
          ) : null}
        </Card>
        <Card onPress={() => set({ kind: 'off' })} testID="setup-kind-off" accessibilityLabel="Off-season" style={{ borderWidth: 2, borderColor: a.kind === 'off' ? c.text : 'transparent' }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text variant="heading">Off-season</Text>
            {a.kind === 'off' ? <Ionicons name="checkmark-circle" size={24} color={c.text} /> : null}
          </View>
          <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>No meet yet. Run training blocks and build your total.</Text>
        </Card>
        <Text variant="caption" tone="muted" style={{ textAlign: 'center' }}>You can add or move a meet any time.</Text>
        {onOwn ? (
          <Card onPress={onOwn} testID="setup-own" accessibilityLabel="Already have a program? Use your own">
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text variant="body">Already have a program?</Text>
              <Text variant="caption" tone="muted">Use your own ›</Text>
            </View>
          </Card>
        ) : null}
      </View>
    </>
  );

  // Imported maxes follow the unit. A number you typed yourself stays as typed, since the
  // switch usually means "I meant lb".
  const pickUnit = (unit) => {
    const maxes = { ...a.maxes };
    if (from) for (const [k, x] of Object.entries(from.m)) if (maxes[k] === String(toUnit(x.v, from.u, a.unit))) maxes[k] = String(toUnit(x.v, from.u, unit));
    set({ unit, maxes });
  };
  const LIFTS = [['Squat', 'squat'], ['Bench', 'bench'], ['Deadlift', 'dl']];
  // Under each lift after an import: the set its max came from, or that the file had none.
  const importNote = (label) => {
    const m = from.m[label];
    if (!m) return <Text variant="caption" tone="muted" testID={`setup-from-${label}`}>{`No ${label.toLowerCase()} in your ${from.app} file. Type your best guess, and go low if unsure.`}</Text>;
    const v = String(toUnit(m.v, from.u, a.unit));
    const line = `${from.app}: ${setLine(m, from.u, a.unit, today)}${m.rough ? ', rough guess' : ''}`;
    if (a.maxes[label] === v) return <Text variant="caption" tone="muted" testID={`setup-from-${label}`}>{line}</Text>;
    return (
      <Pressable onPress={() => { tap(); set({ maxes: { ...a.maxes, [label]: v } }); }} accessibilityRole="button" testID={`setup-from-${label}`} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Text variant="caption" tone="muted">{`${line}. Use ${v} ›`}</Text>
      </Pressable>
    );
  };
  const step2 = (
    <>
      <Text variant="caption" tone="muted">2 of 4</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
        <Text variant="title" testID="setup-question">Your lifts</Text>
        <Segmented items={[['kg', 'kg'], ['lb', 'lb']]} value={a.unit} onPick={pickUnit} testIDPrefix="setup-unit-" style={{ width: 120 }} />
      </View>
      <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>Best guess is fine. Kinbar corrects it from your sets.</Text>
      <View style={{ gap: L.between, marginTop: L.edge }}>
        {LIFTS.map(([label, k]) => (
          <Card key={label}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text variant="heading">{label}</Text>
              <NumBox value={a.maxes[label]} onChange={(v) => set({ maxes: { ...a.maxes, [label]: v } })} testID={`setup-max-${label}`} label={`${label} max in ${a.unit}`} />
            </View>
            {from ? importNote(label) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              {COMP_CHOICES[k].map(([v, lab]) => (
                <Pick key={v} label={lab} on={a.comp[k] === v} onPress={() => set({ comp: { ...a.comp, [k]: v } })} testID={`setup-comp-${k}-${v}`} />
              ))}
            </View>
          </Card>
        ))}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pick label="Tested" on={a.maxSrc === 'tested'} onPress={() => set({ maxSrc: 'tested' })} testID="setup-src-tested" />
          <Pick label="Gym estimate" on={a.maxSrc === 'est'} onPress={() => set({ maxSrc: 'est' })} testID="setup-src-est" />
        </View>
        {store ? (
          <Pressable onPress={() => { tap(); setImpx(true); }} accessibilityRole="button" testID="setup-import" style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text variant="caption" tone="muted">Coming from Strong or Hevy? Import ›</Text>
          </Pressable>
        ) : null}
      </View>
    </>
  );

  const wc = weightClass(a.bw, a.unit, a.sex);
  const step3 = (
    <>
      <Text variant="caption" tone="muted">3 of 4</Text>
      <Text variant="title" style={{ marginTop: 4 }} testID="setup-question">Days and bodyweight</Text>
      <View style={{ gap: L.between, marginTop: L.edge }}>
        <Card>
          <Text variant="caption" tone="muted">Training days a week</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            {[3, 4, 5, 6].map((d) => (
              <Pick key={d} big label={String(d)} on={a.days === d} onPress={() => set({ days: d })} testID={`setup-days-${d}`} flex />
            ))}
          </View>
        </Card>
        <Card>
          <Text variant="caption" tone="muted">Session length</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            {LENGTHS.map(([v, lab]) => (
              <Pick key={v} label={lab} on={a.len === v} onPress={() => set({ len: v })} testID={`setup-len-${v}`} flex />
            ))}
          </View>
        </Card>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="caption" tone="muted">Bodyweight</Text>
            {wc ? <Text variant="label" tone="muted" style={{ textTransform: 'none', letterSpacing: 0 }} testID="setup-class">{wc}</Text> : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <NumBox value={a.bw} onChange={(v) => set({ bw: v })} testID="setup-bw" label={`Bodyweight in ${a.unit}`} />
              <Text variant="unit" tone="muted">{a.unit}</Text>
            </View>
            <Segmented items={[['M', 'Male'], ['F', 'Female']]} value={a.sex} onPick={(s) => set({ sex: s })} testIDPrefix="setup-sex-" style={{ width: 160 }} />
          </View>
          <Text variant="caption" tone="muted" style={{ marginTop: 8 }}>For DOTS and IPF GL</Text>
        </Card>
      </View>
    </>
  );

  const runs = plan ? blockRuns(plan) : [];
  const total = plan ? plan.weeks.length : 1;
  const H = { Hypertrophy: 14, Volume: 18, Strength: 28, Peak: 44, 'Peak & test': 44, Taper: 10 };
  const BG = { Hypertrophy: c.border, Volume: c.border, Strength: '#5A5A57', Peak: c.text, 'Peak & test': c.text, Taper: c.border };
  const wk1 = plan ? plan.weeks[0] : null;
  const step4 = plan ? (
    <>
      <Text variant="caption" tone="muted">4 of 4</Text>
      <Text variant="title" style={{ marginTop: 4 }} testID="setup-plan-name">{plan.kind === 'meet' ? 'Your meet plan' : 'Your off-season plan'}</Text>
      <Text variant="caption" tone="muted" style={{ marginTop: 4 }} testID="setup-plan-meta">
        {plan.kind === 'meet'
          ? `${total} ${total === 1 ? 'week' : 'weeks'} to ${fmtDay(plan.meet)} · ${a.days} days · ~${a.len} min`
          : `${total}-week cycle · ${a.days} days · ~${a.len} min`}
      </Text>
      <View style={{ gap: L.between, marginTop: L.edge }}>
        <Card testID="setup-blocks">
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 48 }}>
            {runs.map((r, i) => (
              <View key={i} style={{ flex: r.weeks, height: H[r.name] || 18, borderRadius: 8, backgroundColor: BG[r.name] || c.border }} />
            ))}
            {plan.kind === 'meet' ? <View style={{ width: 6, height: 48, borderRadius: 3, backgroundColor: c.accent }} /> : null}
          </View>
          <View style={{ flexDirection: 'row', gap: 4, marginTop: 8 }}>
            {runs.map((r, i) => (
              <Text key={i} variant="label" tone="muted" numberOfLines={1} style={{ flex: r.weeks, textTransform: 'none', letterSpacing: 0 }}>{r.weeks / total > 0.12 ? r.name : ''}</Text>
            ))}
            {plan.kind === 'meet' ? <Text variant="label" style={{ color: c.accent, textTransform: 'none', letterSpacing: 0 }}>Meet</Text> : null}
          </View>
        </Card>
        <Card testID="setup-week">
          <Text variant="caption" tone="muted">A week looks like</Text>
          {(wk1.days.length ? wk1.days : []).map((d, i) => (
            <View key={d.k} style={{ flexDirection: 'row', gap: 16, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
              <Text variant="bodyStrong" style={{ width: 40 }}>{DOW[(new Date(d.date + 'T00:00:00Z').getUTCDay() + 6) % 7]}</Text>
              <Text variant="body" style={{ flex: 1 }}>{coachDayName(plan, d.k)}</Text>
            </View>
          ))}
        </Card>
        <Text variant="caption" tone="muted" style={{ textAlign: 'center' }}>{compLine(a.comp)}</Text>
      </View>
    </>
  ) : null;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={back} statusBarTranslucent testID="plan-setup">
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={{ paddingTop: insets.top + 8, paddingHorizontal: L.edge, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {step || onClose ? (
            <Pressable onPress={back} accessibilityRole="button" accessibilityLabel={step ? 'Back' : 'Close'} testID="setup-back" hitSlop={8} style={{ width: 32, height: 44, justifyContent: 'center' }}>
              <Ionicons name={step ? 'chevron-back' : 'close'} size={24} color={c.text} />
            </Pressable>
          ) : null}
          <View style={{ flex: 1, flexDirection: 'row', gap: 8 }}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? c.text : c.surfaceAlt }} />
            ))}
          </View>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: L.edge, paddingTop: L.edge, paddingBottom: 120 }}>
          {[step1, step2, step3, step4][step]}
        </ScrollView>
        <View style={{ position: 'absolute', left: L.edge, right: L.edge, bottom: insets.bottom + L.edge }}>
          {step < 3 ? (
            <GoButton label="Next" icon={null} size="lg" disabled={!canNext} onPress={next} testID="setup-next" buzz={false} />
          ) : (
            <GoButton label="Start week 1" icon={null} size="lg" onPress={() => onDone(a)} testID="setup-start" />
          )}
        </View>
        {impx ? (
          <ImportExport
            coach={coach}
            store={store}
            data={store.get()}
            guess={a.unit}
            back="Setup"
            onClose={() => setImpx(false)}
            onMaxes={(m, u, app) => {
              // A number you typed stays. The import fills the empty boxes.
              const maxes = { ...a.maxes };
              for (const [k, x] of Object.entries(m)) if (!maxes[k]) maxes[k] = String(toUnit(x.v, u, a.unit));
              set({ maxSrc: 'est', maxes });
              setFrom({ app, u, m });
              setImpx(false);
            }}
          />
        ) : null}
      </View>
    </Modal>
  );
}

// The day's name from the plan's day templates (e.g. "Heavy squat · bench").
function coachDayName(plan, k) {
  const tpl = dayTemplates(plan.daysPerWeek).find((x) => x[0] === k);
  return tpl ? tpl[1] : k;
}

// A choice: white when picked, grey otherwise.
export function Pick({ on, label, onPress, testID, flex, big }) {
  const t = useTheme();
  const c = t.colors;
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      testID={testID}
      style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: big ? 16 : 999, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.text : c.surfaceAlt, ...(flex ? { flex: 1 } : null) }}
    >
      <Text variant={big ? 'heading' : 'caption'} style={{ color: on ? c.bg : c.textSoft }}>{label}</Text>
    </Pressable>
  );
}

// A number field (maxes, bodyweight).
function NumBox({ value, onChange, testID, label }) {
  const t = useTheme();
  const c = t.colors;
  return (
    <TextInput
      value={value}
      onChangeText={(v) => onChange(v.replace(/[^0-9.,]/g, '').slice(0, 6))}
      keyboardType="decimal-pad"
      accessibilityLabel={label}
      placeholder="0"
      placeholderTextColor={c.textMuted}
      selectionColor={c.accent}
      testID={testID}
      style={[t.type('heading'), { width: 112, height: 44, borderRadius: 16, paddingHorizontal: 12, backgroundColor: c.surfaceAlt, color: c.text, textAlign: 'right' }]}
    />
  );
}
