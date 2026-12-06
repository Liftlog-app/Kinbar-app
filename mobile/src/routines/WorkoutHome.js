import React, { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Sheet, Text, ToastIsland, TopMist } from '../components';
import { LiftOrder, useToast } from '../workout/LiftOrder';
import { ordinal } from '../workout/edits';
import { tap } from '../device/haptics';
import { useTabSpace } from '../navigation/GlassTabBar';
import { ExercisePicker } from '../program/ExercisePicker';
import { SetupFlow } from '../program/SetupFlow';
import { simpleModel, stepReps } from '../program/simple';
import { planWeek, plansModel, resumePlanPatch, startPlanPatch } from '../program/plans';
import { isBuilder, totalWeeks } from '../program/builder';
import { addLifts, addRoutine, removeLift, removeRoutine, renameLift, routineById, routineKey, routinesModel, setLift, editRoutine, lastDone, whenText } from './logic';

// Workout tab home (Nheil, 2026-12-04): two lists side by side. Routines are your own
// workouts (play to start, the one you haven't done longest is suggested); Programs are
// the plans you have (the active one with its week and Start, paused ones to resume).
export function WorkoutHome({ coach, data, store, todayIso, live, seg, onSeg, onSession, onRoutine, onEditProgram, onLive }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  const dark = t.mode === 'dark';
  const [setup, setSetup] = useState(false);
  const [pick, setPick] = useState(null); // paused plan in the resume sheet
  const [easeOn, setEaseOn] = useState(true);
  const [flash, setFlash] = useState('');
  const rs = routinesModel(data, todayIso);
  const pm = plansModel(coach);
  const P = pick ? pm.paused.find((x) => x.pid === pick) : null;
  const longAway = !!(P && P.away >= 3);
  const liveName = live ? live[1].dn || 'Workout' : '';

  const newRoutine = async (temp) => {
    tap();
    const n = rs.length + 1;
    const { patch, routine } = addRoutine(data, temp ? { name: 'Quick workout', temp: true } : { name: `Routine ${n}` });
    await store.putProfile(patch);
    onRoutine(routine.id, true);
  };
  const resume = async (fresh) => {
    const x = P;
    setPick(null);
    await store.putProfile(resumePlanPatch(coach, x.pid, { fresh, ease: longAway && easeOn && !fresh }));
    setFlash(fresh ? `${x.name} starts over at week 1.` : `Back on ${x.name}, week ${x.wk}.`);
  };

  const Seg = ({ id, label }) => {
    const on = seg === id;
    return (
      <Pressable
        onPress={() => {
          if (on) return;
          tap();
          onSeg(id);
        }}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        testID={`wk-seg-${id}`}
        style={{ flex: 1, minHeight: 44, borderRadius: t.radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? (dark ? 'rgba(255,255,255,0.14)' : '#ffffff') : 'transparent', boxShadow: on ? (dark ? 'inset 0 1px 0 rgba(255,255,255,0.16)' : '0 1px 3px rgba(0,0,0,0.12)') : undefined }}
      >
        <Text style={{ fontSize: 15, color: on ? t.colors.text : t.colors.textMuted }}>{label}</Text>
      </Pressable>
    );
  };
  const Play = ({ onPress, label, white, testID }) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} hitSlop={6} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: white ? t.colors.text : dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)', opacity: pressed ? 0.7 : 1 })}>
      <Ionicons name="play" size={18} color={white ? t.colors.bg : t.colors.text} style={{ marginLeft: 2 }} />
    </Pressable>
  );
  const AddRow = ({ label, hint, onPress, testID, icon = 'add' }) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={hint ? `${label}. ${hint}` : label} testID={testID} style={({ pressed }) => ({ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, opacity: pressed ? 0.6 : 1 })}>
      <Ionicons name={icon} size={icon === 'add' ? 20 : 16} color={t.colors.textMuted} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, color: t.colors.textMuted }}>{label}</Text>
        {hint ? <Text variant="caption" tone="muted">{hint}</Text> : null}
      </View>
    </Pressable>
  );

  // The active program: week bar for plans with a set length, next day and Start.
  const sm = simpleModel(coach);
  const p = coach.prog();
  const total = isBuilder(p) ? totalWeeks(p) : p.ppl || p.periodize ? 15 : 0;
  const wk = total ? coach.wkOf(coach.curW()) : planWeek(coach);
  const next = p.days.length ? coach.nextDay() : null;
  const nextDay = next ? p.days.find((d) => d.k === next) : null;

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.bg }} testID="wk-home">
      <TopMist color={dark ? '#ffffff' : '#000000'} inner={dark ? 0.16 : 0.06} mid={dark ? 0.04 : 0.02} />
      <ScrollView testID="screen-Workout" contentContainerStyle={{ paddingHorizontal: t.space.xl, paddingTop: insets.top + t.space.lg, paddingBottom: t.space.xxl + tabSpace }}>
        <Text variant="eyebrow" tone="muted">{`Workout · ${dateWord(todayIso)}`}</Text>
        <Text variant="hero" style={{ fontSize: 44, lineHeight: 50, marginTop: 6 }} accessibilityRole="header">Workout</Text>
        {live ? (
          <Pressable onPress={onLive} accessibilityRole="button" testID="wk-live" style={({ pressed }) => ({ marginTop: 16, minHeight: 52, borderRadius: t.radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: t.colors.text, opacity: pressed ? 0.8 : 1 })}>
            <Ionicons name="play" size={16} color={t.colors.bg} />
            <Text style={{ color: t.colors.bg, fontSize: 16 }}>{`Back to ${liveName}`}</Text>
          </Pressable>
        ) : null}
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderRadius: t.radius.pill, padding: 4, marginTop: 20, backgroundColor: dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.05)' }}>
          <Seg id="routines" label="Routines" />
          <Seg id="programs" label="Programs" />
        </View>
        {flash ? <Text style={{ marginTop: 14 }} testID="wk-flash" accessibilityLiveRegion="polite">{flash}</Text> : null}

        {seg === 'routines' ? (
          <View style={{ marginTop: 12 }} testID="wk-routines">
            {rs.map((r) => (
              <View key={r.id} style={{ minHeight: 74, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: t.colors.border }}>
                <Pressable onPress={() => { tap(); onRoutine(r.id); }} accessibilityRole="button" accessibilityLabel={`${r.name}, ${r.meta}. Open`} testID={`wk-r-${r.id}`} style={({ pressed }) => ({ flex: 1, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}>
                  <Text variant="hero" style={{ fontSize: 26, lineHeight: 32 }} numberOfLines={1}>{r.name}</Text>
                  <Text variant="caption" style={{ color: r.suggested ? t.colors.text : t.colors.textMuted, marginTop: 2 }}>{r.meta}</Text>
                </Pressable>
                {r.n ? <Play white={r.suggested} label={`Start ${r.name}`} onPress={() => { tap(); onSession(r.k, true); }} testID={`wk-r-play-${r.id}`} /> : null}
              </View>
            ))}
            {!rs.length ? <Text tone="muted" style={{ marginTop: 10, marginBottom: 6 }}>Make a workout you can repeat any time, in any order. Kinbar still suggests your weights.</Text> : null}
            <AddRow label="New routine" onPress={() => newRoutine(false)} testID="wk-r-new" />
            <AddRow label="Empty workout" hint="Pick lifts and go, save it as a routine after" icon="play" onPress={() => newRoutine(true)} testID="wk-r-empty" />
          </View>
        ) : (
          <View style={{ marginTop: 6 }} testID="wk-programs">
            <View style={{ paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: t.colors.border }}>
              <Pressable onPress={() => { tap(); onEditProgram(); }} accessibilityRole="button" accessibilityLabel={`${sm.name}, active. Open the plan`} testID="wk-p-edit" style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
                  <Text variant="hero" style={{ fontSize: 28, lineHeight: 34, flexShrink: 1 }} testID="wk-p-name">{sm.name}</Text>
                  <Text variant="eyebrow">Active</Text>
                </View>
                <Text variant="caption" tone="muted" style={{ marginTop: 4 }} testID="wk-p-week">{sm.eyebrow}</Text>
              </Pressable>
              {total > 1 ? (
                <View style={{ flexDirection: 'row', gap: 3, marginTop: 12 }} accessible={false}>
                  {Array.from({ length: Math.min(total, 24) }, (_, i) => (
                    <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i < Math.round((wk * Math.min(total, 24)) / total) ? t.colors.text : t.colors.border }} />
                  ))}
                </View>
              ) : null}
              {nextDay ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 }}>
                  <Pressable onPress={() => { tap(); onSession(next, false); }} accessibilityRole="button" accessibilityLabel={`Up next, ${nextDay.n}. Open`} testID="wk-p-open" style={({ pressed }) => ({ flex: 1, minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
                    <Text variant="eyebrow" tone="muted">Up next</Text>
                    <Text style={{ fontSize: 18, marginTop: 2 }} testID="wk-p-next">{nextDay.n}</Text>
                  </Pressable>
                  <Pressable onPress={() => { tap(); onSession(next, true); }} accessibilityRole="button" accessibilityLabel={`Start ${nextDay.n}`} testID="wk-p-start" style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 20, borderRadius: t.radius.pill, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: t.colors.text, opacity: pressed ? 0.8 : 1 })}>
                    <Ionicons name="play" size={14} color={t.colors.bg} />
                    <Text style={{ color: t.colors.bg, fontSize: 15 }}>Start</Text>
                  </Pressable>
                </View>
              ) : (
                <Text tone="muted" style={{ marginTop: 12 }}>No days in this plan yet.</Text>
              )}
            </View>
            {pm.paused.map((x) => (
              <Pressable
                key={x.pid}
                onPress={() => {
                  tap();
                  setEaseOn(true);
                  setFlash('');
                  setPick(x.pid);
                }}
                accessibilityRole="button"
                accessibilityLabel={`${x.name}, paused. ${x.meta}`}
                testID={`wk-p-${x.pid}`}
                style={({ pressed }) => ({ paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: t.colors.border, opacity: pressed ? 0.6 : 1 })}
              >
                <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
                  <Text variant="hero" style={{ fontSize: 28, lineHeight: 34, flexShrink: 1 }}>{x.name}</Text>
                  <Text variant="eyebrow" tone="muted">Paused</Text>
                </View>
                <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>{x.when} · stopped at week {x.wk}</Text>
              </Pressable>
            ))}
            <AddRow label="New program" hint="4 quick questions" onPress={() => { tap(); setSetup(true); }} testID="wk-p-new" />
          </View>
        )}
      </ScrollView>

      <Sheet visible={!!P} onClose={() => setPick(null)} title={P ? P.name : ''} testID="wk-p-sheet">
        {P ? (
          <View style={{ gap: t.space.lg }}>
            <Text variant="eyebrow" tone="muted">{P.when}</Text>
            <Text testID="wk-p-picks">{`${P.picks}\nYour workouts and weights stay.`}</Text>
            {longAway ? (
              <Pressable onPress={() => setEaseOn(!easeOn)} accessibilityRole="switch" accessibilityLabel="Ease back in, one lighter week first" accessibilityState={{ checked: easeOn }} testID="wk-p-ease" style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                <View style={{ flex: 1 }}>
                  <Text>Ease back in</Text>
                  <Text variant="caption" tone="muted">Your first week back is lighter</Text>
                </View>
                <View style={{ width: 50, height: 30, borderRadius: 15, padding: 3, backgroundColor: easeOn ? t.colors.text : dark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.15)', alignItems: easeOn ? 'flex-end' : 'flex-start' }}>
                  <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: easeOn ? t.colors.bg : '#fff' }} />
                </View>
              </Pressable>
            ) : null}
            <Pressable onPress={() => resume(false)} accessibilityRole="button" testID="wk-p-switch" style={({ pressed }) => ({ minHeight: 52, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.text, opacity: pressed ? 0.8 : 1 })}>
              <Text style={{ color: t.colors.bg, fontSize: 16 }}>Switch to this plan</Text>
            </Pressable>
            <Pressable onPress={() => resume(true)} accessibilityRole="button" testID="wk-p-fresh" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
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
          await store.putProfile({ ...startPlanPatch(coach, patch.program, patch.swaps), setup: patch.setup });
          setFlash('Your new program starts at week 1. Your workouts and weights stay.');
        }}
      />
    </View>
  );
}

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function dateWord(iso) {
  const d = new Date(iso + 'T00:00');
  return `${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`;
}

// One routine: its lifts (tap one to change sets, reps, swap or remove it), + Add lifts
// (pick several at once), Start. The name is a text field. An unsaved "Empty workout" goes
// away if you leave without starting it.
export function RoutinePage({ coach, data, store, id, addFirst, todayIso, onBack, onStart }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  const dark = t.mode === 'dark';
  const r = routineById(data, id);
  const [picker, setPicker] = useState(addFirst ? 'add' : null); // 'add' | 'swap'
  const [lift, setLiftI] = useState(null);
  const [armed, setArmed] = useState(false);
  const [delArmed, setDelArmed] = useState(false);
  const [name, setName] = useState(r ? r.name : '');
  const [dragging, setDragging] = useState(false);
  const toast = useToast();
  if (!r) return null;
  const L = lift != null ? r.ex[lift] : null;
  const sets = r.ex.reduce((a, e) => a + (+e.sets || 0), 0);
  const last = lastDone(data, routineKey(id));
  const put = (patch) => store.putProfile(patch);
  const back = async () => {
    if (r.temp) await put(removeRoutine(data, id));
    onBack();
  };
  const commitName = () => {
    const v = name.trim();
    if (v && v !== r.name) put(editRoutine(data, id, (x) => ({ ...x, name: v.slice(0, 40) })));
    else setName(r.name);
  };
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
    <View style={{ flex: 1, backgroundColor: t.colors.bg }} testID="wk-routine">
      <TopMist color={dark ? '#ffffff' : '#000000'} inner={dark ? 0.16 : 0.06} mid={dark ? 0.04 : 0.02} />
      <ScrollView scrollEnabled={!dragging} contentContainerStyle={{ paddingHorizontal: t.space.xl, paddingTop: insets.top + t.space.md, paddingBottom: t.space.xxl + tabSpace }} keyboardShouldPersistTaps="handled">
        <Pressable onPress={back} accessibilityRole="button" accessibilityLabel="Back to routines" testID="wk-r-back" hitSlop={8} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' }}>
          <Ionicons name="chevron-back" size={20} color={t.colors.textMuted} />
          <Text variant="eyebrow" tone="muted">Routines</Text>
        </Pressable>
        <TextInput
          value={name}
          onChangeText={setName}
          onEndEditing={commitName}
          onBlur={commitName}
          accessibilityLabel="Routine name"
          maxLength={40}
          testID="wk-r-name"
          style={{ ...t.type('hero'), fontSize: 44, lineHeight: 52, color: t.colors.text, padding: 0, marginTop: 8 }}
        />
        <Text tone="muted" style={{ marginTop: 4 }} testID="wk-r-meta">
          {`${r.ex.length} lift${r.ex.length === 1 ? '' : 's'} · ${sets} sets${last ? ` · last done ${whenText(last, todayIso)}` : ''}`}
        </Text>
        <View style={{ height: 1, backgroundColor: t.colors.border, marginTop: 16 }} />
        {/* Your order: tap a lift to change it, hold one to move it (saved right away, with Undo). */}
        <View style={{ marginTop: 22 }}>
          <LiftOrder
            testID="wk-r-order"
            rowTestID={(i) => `wk-r-lift-${i}`}
            items={r.ex.map((e, ei) => ({ key: `${e.n}|${ei}`, n: e.n, sub: `${e.sets} × ${e.reps}` }))}
            onDragging={setDragging}
            onPress={(ei) => {
              tap();
              setArmed(false);
              setLiftI(ei);
            }}
            onMove={async (from, to) => {
              const undo = { routines: (data.profile && data.profile.routines) || [] };
              const moved = r.ex[from];
              await put(editRoutine(data, id, (x) => {
                const [e] = x.ex.splice(from, 1);
                x.ex.splice(to, 0, e);
                return x;
              }));
              toast.show(`Saved. ${moved.n} is ${ordinal(to + 1)}`, 'Undo', async () => {
                toast.hide();
                await put(undo);
              });
            }}
          />
        </View>
        <Pressable onPress={() => setPicker('add')} accessibilityRole="button" testID="wk-r-add" style={{ minHeight: 44, justifyContent: 'center', marginTop: 14, alignSelf: 'flex-start' }}>
          <Text variant="eyebrow" tone="muted">+ Add lifts</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            if (!r.ex.length) return setPicker('add');
            tap();
            onStart();
          }}
          accessibilityRole="button"
          accessibilityLabel={r.ex.length ? `Start ${r.name}` : 'Add lifts first'}
          testID="wk-r-start"
          style={({ pressed }) => ({ marginTop: 22, minHeight: 52, borderRadius: t.radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: r.ex.length ? t.colors.text : t.colors.border, opacity: pressed ? 0.8 : 1 })}
        >
          <Ionicons name="play" size={16} color={t.colors.bg} />
          <Text style={{ color: t.colors.bg, fontSize: 16 }}>{r.ex.length ? `Start ${r.name}` : 'Add lifts to start'}</Text>
        </Pressable>
        <Text variant="caption" tone="muted" style={{ textAlign: 'center', marginTop: 12 }}>Any time, any order. Kinbar suggests your weights.</Text>
        {!r.temp ? (
          <Pressable
            onPress={async () => {
              if (!delArmed) return setDelArmed(true);
              await put(removeRoutine(data, id));
              onBack();
            }}
            accessibilityRole="button"
            testID="wk-r-delete"
            style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'center', marginTop: 24 }}
          >
            <Text variant="eyebrow" tone="danger">{delArmed ? 'Tap again to delete. Past workouts stay.' : 'Delete routine'}</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <ToastIsland text={toast.toast && toast.toast.text} action={toast.toast && toast.toast.action} onAction={toast.toast && toast.toast.onAction} color={t.colors.text} bottom={tabSpace + 12} />

      <Sheet visible={!!L && !picker} onClose={() => setLiftI(null)} title={L ? L.n : ''} testID="wk-r-sheet">
        {L ? (
          <View style={{ gap: t.space.lg }}>
            <Pressable onPress={() => setPicker('swap')} accessibilityRole="button" accessibilityLabel={`Swap ${L.n}`} testID="wk-r-swap" style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
              <Text variant="eyebrow">Swap exercise</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 28, flexWrap: 'wrap' }}>
              <Step label="Sets" value={L.sets} testID="wk-r-sets" onDown={() => +L.sets > 1 && put(setLift(data, id, lift, 'sets', +L.sets - 1))} onUp={() => put(setLift(data, id, lift, 'sets', +L.sets + 1))} />
              <Step label="Reps" value={L.reps} testID="wk-r-reps" onDown={() => { const v = stepReps(L.reps, -1); if (v) put(setLift(data, id, lift, 'reps', v)); }} onUp={() => { const v = stepReps(L.reps, 1); if (v) put(setLift(data, id, lift, 'reps', v)); }} />
            </View>
            <Pressable
              onPress={async () => {
                if (!armed) return setArmed(true);
                setArmed(false);
                const ei = lift;
                setLiftI(null);
                await put(removeLift(data, id, ei));
              }}
              accessibilityRole="button"
              testID="wk-r-remove"
              style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}
            >
              <Text variant="eyebrow" tone="danger">{armed ? 'Tap again to remove' : 'Remove'}</Text>
            </Pressable>
          </View>
        ) : null}
      </Sheet>

      <ExercisePicker
        coach={coach}
        visible={!!picker}
        multi={picker === 'add'}
        current={picker === 'swap' && L ? L.n : null}
        title={picker === 'swap' && L ? `Change ${L.n}` : `Add to ${r.name}`}
        extra={r.ex.map((e) => e.n)}
        onClose={() => setPicker(null)}
        onPick={async (v) => {
          const kind = picker;
          setPicker(null);
          if (kind === 'swap' && L) await put(renameLift(data, id, L.n, v));
          else await put(addLifts(data, id, Array.isArray(v) ? v : [v]));
        }}
      />
    </View>
  );
}
