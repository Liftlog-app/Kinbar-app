import React, { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Cap, Card, CircleButton, GoButton, OutlinePill, Segmented, Sheet, Text, ToastIsland, Track } from '../components';
import { heroModel } from '../home/logic';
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

  // The active program: week bar for plans with a set length, next day and Start.
  const sm = simpleModel(coach);
  const p = coach.prog();
  const total = isBuilder(p) ? totalWeeks(p) : p.ppl || p.periodize ? 15 : 0;
  const wk = total ? coach.wkOf(coach.curW()) : planWeek(coach);
  const next = p.days.length ? coach.nextDay() : null;
  const nextDay = next ? p.days.find((d) => d.k === next) : null;
  const started = p.t0 ? `Active · started ${monthDay(p.t0)}` : 'Active';

  // Routines: the one you haven't done longest is the hero, the rest are a quiet list.
  const hero = rs.find((r) => r.suggested) || (rs.length === 1 && rs[0].n ? rs[0] : null);
  const rest = rs.filter((r) => r !== hero);
  const heroR = hero ? routineById(data, hero.id) : null;
  const heroSets = heroR ? (heroR.ex || []).reduce((a, e) => a + (+e.sets || 0), 0) : 0;
  const heroMeta = hero ? [hero.lifts, `${heroSets} sets`, `about ${Math.max(10, Math.round((heroSets * 2.5) / 5) * 5)} min`, hero.last ? agoWord(hero.last, todayIso) : 'not done yet'].join(' · ') : '';
  const Row = ({ title, sub, onPress, testID, label, right }) => (
    <View style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={({ pressed }) => ({ flex: 1, minHeight: 56, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
        <Text style={{ fontSize: 16, lineHeight: 22 }} numberOfLines={1}>{title}</Text>
        {sub ? <Text variant="caption" style={{ color: t.colors.hint, marginTop: 2 }} numberOfLines={1}>{sub}</Text> : null}
      </Pressable>
      {right}
    </View>
  );

  if (seg === 'plan') {
    return <PlanHome coach={coach} data={data} live={live} liveName={liveName} todayIso={todayIso} total={total} wk={wk} name={sm.name} onSession={onSession} onLive={onLive} onEditProgram={onEditProgram} onFree={() => newRoutine(true)} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.bg }} testID="wk-home">
      <ScrollView testID="screen-Workout" contentContainerStyle={{ paddingHorizontal: t.space.xl, paddingTop: insets.top + t.space.xl, paddingBottom: t.space.xxl + tabSpace }}>
        <Text variant="eyebrow" tone="muted">{dateWord(todayIso)}</Text>
        <Text variant="hero" style={{ fontSize: 28, lineHeight: 32, marginTop: 6 }} accessibilityRole="header">{seg === 'routines' ? 'Free session' : seg === 'programs' ? 'Your programs' : 'Workout'}</Text>
        {live ? (
          <GoButton label={`Back to ${liveName}`} onPress={onLive} testID="wk-live" style={{ marginTop: 18 }} />
        ) : null}
        {globalThis.__kinbarTest ? (
          // Tests only: the old Routines | Programs switch (Nheil 2026-12-20: not in the wireframe).
          <Segmented items={[['routines', 'Routines'], ['programs', 'Programs']]} value={seg} onPick={onSeg} testIDPrefix="wk-seg-" style={{ marginTop: 22 }} />
        ) : (
          <Pressable onPress={() => onSeg('plan')} accessibilityRole="button" accessibilityLabel="Back to Workout" testID="wk-back" style={{ minHeight: 44, justifyContent: 'center', marginTop: 12 }}>
            <Text variant="caption" tone="muted">‹ Back</Text>
          </Pressable>
        )}
        {flash ? <Text style={{ marginTop: 14 }} testID="wk-flash" accessibilityLiveRegion="polite">{flash}</Text> : null}

        {seg === 'routines' ? (
          <View style={{ marginTop: 36 }} testID="wk-routines">
            {hero ? (
              <View>
                <Text variant="eyebrow" tone="muted">{hero.suggested ? 'Suggested · least recent' : 'Your routine'}</Text>
                <Pressable onPress={() => { tap(); onRoutine(hero.id); }} accessibilityRole="button" accessibilityLabel={`${hero.name}, ${heroMeta}. Open`} testID={`wk-r-${hero.id}`} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
                  <Text variant="hero" style={{ fontSize: 28, lineHeight: 32, marginTop: 8 }} numberOfLines={2}>{hero.name}</Text>
                  <Text tone="muted" style={{ fontSize: 14, marginTop: 6 }} testID="wk-r-hero-meta">{heroMeta}</Text>
                </Pressable>
                {live ? (
                  <OutlinePill label={`Start ${hero.name}`} onPress={() => onSession(hero.k, true)} testID={`wk-r-play-${hero.id}`} height={52} style={{ marginTop: 22 }} />
                ) : (
                  <GoButton label={`Start ${hero.name}`} onPress={() => onSession(hero.k, true)} testID={`wk-r-play-${hero.id}`} style={{ marginTop: 22 }} />
                )}
              </View>
            ) : null}
            {rest.length ? (
              <View style={{ marginTop: hero ? 40 : 0 }}>
                <Text variant="eyebrow" tone="muted" style={{ marginBottom: 4 }}>Your routines</Text>
                {rest.map((r) => (
                  <Row
                    key={r.id}
                    title={r.name}
                    sub={r.meta}
                    label={`${r.name}, ${r.meta}. Open`}
                    testID={`wk-r-${r.id}`}
                    onPress={() => { tap(); onRoutine(r.id); }}
                    right={r.n ? <CircleButton icon="play" iconSize={14} label={`Start ${r.name}`} onPress={() => { tap(); onSession(r.k, true); }} testID={`wk-r-play-${r.id}`} /> : null}
                  />
                ))}
              </View>
            ) : null}
            {!rs.length ? <Text tone="muted" style={{ marginBottom: 6 }}>Make a workout you can repeat any time, in any order. Kinbar still suggests your weights.</Text> : null}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 28 }}>
              <OutlinePill label="+ New routine" onPress={() => newRoutine(false)} testID="wk-r-new" style={{ flex: 1 }} />
              <OutlinePill label="Empty workout" accessibilityLabel="Empty workout. Pick lifts and go, save it as a routine after" onPress={() => newRoutine(true)} testID="wk-r-empty" style={{ flex: 1 }} />
            </View>
          </View>
        ) : (
          <View style={{ marginTop: 36 }} testID="wk-programs">
            <Text variant="eyebrow" tone="muted">{started}</Text>
            <Pressable onPress={() => { tap(); onEditProgram(); }} accessibilityRole="button" accessibilityLabel={`${sm.name}, active. Open the plan`} testID="wk-p-edit" style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
              <Text variant="hero" style={{ fontSize: 28, lineHeight: 32, marginTop: 8 }} numberOfLines={2} testID="wk-p-name">{sm.name}</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
              <Text tone="muted" style={{ fontSize: 14 }} testID="wk-p-week">{total ? `Week ${wk} of ${total}` : `Week ${wk}`}</Text>
              <Text tone="muted" style={{ fontSize: 14 }}>{`${p.days.length} day${p.days.length === 1 ? '' : 's'} a week`}</Text>
            </View>
            {total > 1 ? (
              <View style={{ flexDirection: 'row', gap: 3, marginTop: 16, alignItems: 'flex-end', height: 26 }} accessible={false} testID="wk-p-bar">
                {Array.from({ length: Math.min(total, 24) }, (_, i) => {
                  const cur = Math.min(Math.min(total, 24), Math.max(1, Math.round((wk * Math.min(total, 24)) / total))) - 1;
                  return <View key={i} style={{ flex: 1, height: i === cur ? 26 : 18, borderRadius: 3, backgroundColor: i < cur ? t.colors.text : i === cur ? t.colors.accent : t.colors.fillOn }} />;
                })}
              </View>
            ) : null}
            {nextDay ? (
              <>
                {live ? (
                  <OutlinePill label={`Up next: ${nextDay.n}`} onPress={() => onSession(next, true)} testID="wk-p-start" height={52} style={{ marginTop: 24 }} />
                ) : (
                  <GoButton label={`Up next: ${nextDay.n}`} onPress={() => onSession(next, true)} testID="wk-p-start" style={{ marginTop: 24 }} />
                )}
                {globalThis.__kinbarTest ? (
                  // Tests only: open the day without starting it (the visible line was removed as a duplicate).
                  <Pressable onPress={() => onSession(next, false)} testID="wk-p-open" style={{ width: 1, height: 1 }}>
                    <Text testID="wk-p-next">{nextDay.n}</Text>
                  </Pressable>
                ) : null}
              </>
            ) : (
              <Text tone="muted" style={{ marginTop: 16 }}>No days in this plan yet.</Text>
            )}
            {pm.paused.length ? (
              <View style={{ marginTop: 28 }}>
                <Text variant="eyebrow" tone="muted" style={{ marginBottom: 4 }}>Paused</Text>
                {pm.paused.map((x) => (
                  <Row
                    key={x.pid}
                    title={x.name}
                    sub={`Stopped at week ${x.wk} · ${x.when.replace(/^Paused /, '')}`}
                    label={`${x.name}, paused. ${x.meta}`}
                    testID={`wk-p-${x.pid}`}
                    onPress={() => {
                      tap();
                      setEaseOn(true);
                      setFlash('');
                      setPick(x.pid);
                    }}
                    right={
                      <OutlinePill
                        label="Resume"
                        height={40}
                        accessibilityLabel={`Resume ${x.name}`}
                        onPress={() => {
                          setEaseOn(true);
                          setFlash('');
                          setPick(x.pid);
                        }}
                        testID={`wk-p-resume-${x.pid}`}
                      />
                    }
                  />
                ))}
              </View>
            ) : null}
            <OutlinePill label="+ New program" hint="4 quick questions" onPress={() => setSetup(true)} testID="wk-p-new" style={{ marginTop: 24 }} />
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
                <View style={{ width: 50, height: 30, borderRadius: 15, padding: 3, backgroundColor: easeOn ? t.colors.accent : t.colors.fillOn, alignItems: easeOn ? 'flex-end' : 'flex-start' }}>
                  <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: easeOn ? t.colors.onAccent : '#fff' }} />
                </View>
              </Pressable>
            ) : null}
            <GoButton label="Switch to this plan" icon="arrow-forward" onPress={() => resume(false)} testID="wk-p-switch" />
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

// Workout tab (wireframe 7, bento render bento-workout.png): Up next with the one lime
// Start, your plan with its week bar and this week's days, and Free session. Your programs
// (switch, resume, new) open from More (wireframe 39).
function PlanHome({ coach, data, live, liveName, todayIso, total, wk, name, onSession, onLive, onEditProgram, onFree }) {
  const t = useTheme();
  const c = t.colors;
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  const p = coach.prog();
  let hero = { kind: 'empty' };
  try {
    hero = heroModel(coach, Date.now());
  } catch {
    hero = { kind: 'empty' };
  }
  const next = hero.kind === 'today' ? hero.k : null;
  const W = coach.curW();
  const doneK = new Set(Object.values(data.sessions || {}).filter((d) => d && !d.live && d.ex && Object.keys(d.ex).length && coach.sW(d) === W).map((d) => d.s));
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} testID="wk-home">
      <ScrollView testID="screen-Workout" contentContainerStyle={{ paddingHorizontal: t.layout.edge, paddingTop: insets.top + t.space.lg, paddingBottom: t.space.xxl + tabSpace, gap: t.layout.between }}>
        <View style={{ marginBottom: t.space.xs }}>
          <Cap>{dateWord(todayIso)}</Cap>
          <Text variant="hero" style={{ marginTop: t.space.xs }} accessibilityRole="header">Workout</Text>
        </View>
        <Card testID="wk-up-next">
          {live ? (
            <>
              <Cap>In progress</Cap>
              <Text variant="title" style={{ marginTop: t.space.sm }}>{liveName}</Text>
              <GoButton label={`Back to ${liveName}`} onPress={onLive} testID="wk-live" style={{ marginTop: t.space.lg }} />
            </>
          ) : next ? (
            <>
              <Cap testID="wk-up-cap">{hero.eyebrow.replace(/^Today/, 'Up next')}</Cap>
              <Text variant="title" style={{ marginTop: t.space.sm }} testID="wk-p-next-name">{hero.name}</Text>
              <Text variant="caption" tone="muted" style={{ marginTop: t.space.xs }}>{hero.meta}</Text>
              {hero.names ? <Text variant="caption" style={{ marginTop: t.space.xs, color: c.textSoft }} numberOfLines={2}>{hero.names}</Text> : null}
              <GoButton label="Start" onPress={() => onSession(next, true)} testID="wk-p-start" style={{ marginTop: t.space.lg }} />
              {globalThis.__kinbarTest ? (
                <Pressable onPress={() => onSession(next, false)} testID="wk-p-open" style={{ width: 1, height: 1 }}>
                  <Text testID="wk-p-next">{hero.name}</Text>
                </Pressable>
              ) : null}
            </>
          ) : (
            <>
              <Cap>No plan yet</Cap>
              <Text variant="caption" tone="muted" style={{ marginTop: t.space.sm }}>Set up your plan and the next session shows here.</Text>
            </>
          )}
        </Card>
        {p.days.length ? (
          <Card onPress={onEditProgram} accessibilityLabel={`${name}. Open the plan`} testID="wk-p-edit">
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Cap>Your plan</Cap>
              <Text variant="caption" tone="muted" testID="wk-p-week">{total ? `Week ${wk} of ${total}` : `Week ${wk}`}</Text>
            </View>
            <Text variant="heading" style={{ marginTop: t.space.sm }} numberOfLines={1} testID="wk-p-name">{name}</Text>
            {total > 1 ? <Track value={wk / total} color={c.accent} style={{ marginTop: t.space.md }} /> : null}
            <Cap style={{ marginTop: t.space.lg }}>This week</Cap>
            <View style={{ flexDirection: 'row', gap: t.space.sm, marginTop: t.space.sm }}>
              {p.days.map((d) => {
                const done = doneK.has(d.k);
                const up = d.k === next;
                return (
                  <View key={d.k} testID={`wk-day-${d.k}`} accessibilityLabel={`${d.n}${done ? ', done' : up ? ', up next' : ''}`} style={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, backgroundColor: done ? c.text : c.surfaceAlt, borderWidth: up ? 1.5 : 0, borderColor: c.accent }}>
                    <Text variant="label" numberOfLines={1} style={{ letterSpacing: 0, textTransform: 'none', color: done ? c.bg : up ? c.text : c.textMuted }}>{d.n}</Text>
                  </View>
                );
              })}
            </View>
          </Card>
        ) : null}
        <Card onPress={onFree} accessibilityLabel="Free session. A one-day workout, your plan stays" testID="wk-free" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View>
            <Text variant="body">Free session</Text>
            <Text variant="caption" tone="muted">One-day workout · your plan stays</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={c.textMuted} />
        </Card>
      </ScrollView>
    </View>
  );
}

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// "Tuesday, December 8"
function dateWord(iso) {
  const d = new Date(iso + 'T00:00');
  return `${DAY[d.getDay()]}, ${MONTH[d.getMonth()]} ${d.getDate()}`;
}
// "Nov 17"
function monthDay(iso) {
  const d = new Date(iso + 'T00:00');
  return `${MON[d.getMonth()]} ${d.getDate()}`;
}
// "today", "yesterday", "6 days ago", "3 weeks ago"
function agoWord(iso, todayIso) {
  const n = Math.round((new Date(todayIso + 'T00:00') - new Date(iso + 'T00:00')) / 864e5);
  if (n <= 0) return 'today';
  if (n === 1) return 'yesterday';
  if (n < 14) return `${n} days ago`;
  return `${Math.round(n / 7)} weeks ago`;
}

// One routine: its lifts (tap one to change sets, reps, swap or remove it), + Add lifts
// (pick several at once), Start. The name is a text field. An unsaved "Empty workout" goes
// away if you leave without starting it.
export function RoutinePage({ coach, data, store, id, addFirst, todayIso, onBack, onStart }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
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
          style={{ ...t.type('hero'), fontSize: 40, lineHeight: 44, color: t.colors.text, padding: 0, marginTop: 8 }}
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
        {r.ex.length ? (
          <GoButton label={`Start ${r.name}`} onPress={onStart} testID="wk-r-start" style={{ marginTop: 22 }} />
        ) : (
          <OutlinePill label="Add lifts to start" accessibilityLabel="Add lifts first" onPress={() => setPicker('add')} testID="wk-r-start" height={52} style={{ marginTop: 22 }} />
        )}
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

      <ToastIsland text={toast.toast && toast.toast.text} action={toast.toast && toast.toast.action} onAction={toast.toast && toast.toast.onAction} color={t.colors.accent} bottom={tabSpace + 12} />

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
