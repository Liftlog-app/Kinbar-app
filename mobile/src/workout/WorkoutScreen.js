import { useNavigation } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { easeWeek } from '../program/plans';
import { Animated, AppState, Easing, Modal, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Button, CornerBloom, Sheet, Text } from '../components';
import { tap } from '../device/haptics';
import { useData, useStore } from '../data';
import { createCoach } from '../coach';
import { cardModel, collectEx, endDoc, liveText, painKey, painStatus, raceTotals, readyChip, readyPatch, startWorkout, swapPatch, todayWeek, weekDays, weekLine } from './logic';
import { CardNote, ReadinessCard, StatusChip } from './coachParts';
import { GhostLine, SwapSheet, WarmUp } from './parts';
import { getRestTimer } from './appRest';
import { closeFocus, countdownPlayed, focusNow, openFocus, setFocusProgress, useFocus, useWorkoutDayRequest } from './nav';
import { isRoutineKey, keepRoutine, lastDone, listRoutines, removeRoutine, renameLift, routineFor, routineKey, whenText } from '../routines/logic';
import { RoutinePage, WorkoutHome } from '../routines/WorkoutHome';
import { restView, useRestState } from './rest';
import { RestBar } from './RestBar';
import { useKeepAwakeWhile } from '../device/keepAwake';
import { useTabSpace } from '../navigation/GlassTabBar';

const AUTOSAVE_MS = 1200; // same delay as the HTML app

// Workout tab (rebuild step S5): pick the day, start the workout, log weight × reps @ RPE,
// see the next-weight suggestion and the workout clock, end the workout. Typed sets save
// automatically, like the HTML app. S6 adds the rest timer (starts when you enter reps),
// keeps the screen on during a workout or rest, and buzzes on presses. Warm-ups, plates,
// ghost race and swaps are S7. S8: the readiness check (lowers targets on a bad day, offers a
// PR set on a great one), plateau fixes (small jumps, back-off set, swap, deload) and
// pain-aware swaps with "Do it anyway". Deload, back-off and pain overrides last for this
// workout only and are not saved, as in the HTML app.
// Workout tab (Nheil, 2026-12-04): a home with Routines | Programs first. Opening a program
// day or a routine shows the workout screen below (WorkoutSession) with a back button.
// Home's Start / Continue and the mini bar still open a day directly (openWorkoutDay).
export function WorkoutScreen({ now = () => Date.now(), restTimer }) {
  const store = useStore();
  const { data } = useData();
  const coach = useMemo(() => createCoach({ now }), [now]);
  coach.set({ data });
  const todayIso = coach.iso(coach.today());
  const focus = useFocus();
  // null = the list; { k, auto, n } = a workout (auto: start it now); { routine, add } = a routine page.
  const [mode, setMode] = useState(null);
  const [seg, setSeg] = useState(null);
  const n = useRef(0);
  const open = (k, auto = false) => setMode({ k, auto, n: ++n.current });
  useWorkoutDayRequest((k) => open(k));
  const live = coach.liveSess();
  const hasRoutines = listRoutines(data).length > 0;
  const segNow = seg || (hasRoutines ? 'routines' : 'programs');
  const back = () => setMode(null);
  const nav = useNavigation();

  if (mode && mode.routine) {
    return (
      <RoutinePage
        key={mode.routine}
        coach={coach}
        data={data}
        store={store}
        id={mode.routine}
        addFirst={mode.add}
        todayIso={todayIso}
        onBack={back}
        onStart={() => open(routineKey(mode.routine), true)}
      />
    );
  }
  const k = mode && mode.k ? mode.k : focus.open && live ? live[1].s : null;
  if (k) {
    return <WorkoutSession key={(mode && mode.n) || 'live'} now={now} restTimer={restTimer} startK={k} autoStart={!!(mode && mode.auto)} onBack={back} />;
  }
  return (
    <WorkoutHome
      coach={coach}
      data={data}
      store={store}
      todayIso={todayIso}
      live={live}
      seg={segNow}
      onSeg={setSeg}
      onSession={open}
      onRoutine={(id, add) => setMode({ routine: id, add: !!add })}
      onEditProgram={() => nav.navigate('Program')}
      onLive={() => {
        open(live[1].s);
        openFocus();
      }}
    />
  );
}

function WorkoutSession({ now = () => Date.now(), restTimer, startK = null, autoStart = false, onBack }) {
  const rest = restTimer || getRestTimer();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  const store = useStore();
  const { data } = useData();
  const coach = useMemo(() => createCoach({ now }), [now]);
  const todayIso = coach.iso(coach.today());

  // HTML app view state: today, and the day the lifter picked (default: the next day due).
  const [pickedK, setPickedK] = useState(startK);
  // The HTML app's in-memory deloadNow / backoff / painOver maps ("<session id>|<exercise>").
  const [deloadNow, setDeloadNow] = useState({});
  const [backoff, setBackoff] = useState({});
  const [painOver, setPainOver] = useState({});
  const [rd, setRd] = useState(null); // readiness answers before "Set my targets"
  const [rdSkip, setRdSkip] = useState(false);
  const [rdOpen, setRdOpen] = useState(false); // readiness sheet (pulse icon)
  const [dayOpen, setDayOpen] = useState(false); // day picker sheet (tap the title)
  coach.set({ data, deloadNow, backoff, painOver, view: { tab: 'today', date: todayIso, k: null, W: null } });
  const days = coach.prog().days;
  // A routine ("r-<id>") has no weeks: its sessions are just dated.
  const routine = isRoutineKey(pickedK) ? routineFor(data, pickedK) : null;
  const k = routine ? pickedK : pickedK && days.some((d) => d.k === pickedK) ? pickedK : coach.nextDay();
  coach.set({ view: { k, W: routine ? null : todayWeek(coach, todayIso, k) } });
  // Ease back in (plan switching, 2026-12-04): in the chosen week every lift starts deloaded
  // (about 60% weight, half the sets); each lift's Undo deload still works.
  const ease = !routine && easeWeek(coach, coach.vW());
  const dlMap = useMemo(() => (ease ? new Proxy(deloadNow, { get: (m, key) => (key in m ? m[key] : typeof key === 'string' && key.includes('|')) }) : deloadNow), [ease, deloadNow]);
  if (ease) coach.set({ deloadNow: dlMap });

  const id = coach.vid();
  const saved = data.sessions[id];
  const plan = coach.curPlan();
  const day = days.find((d) => d.k === k);
  const dn = routine ? routine.name : day ? day.n : (saved && saved.dn) || 'Workout';
  const color = coach.dayColor(k);
  const live = !!(saved && saved.live === true);

  // What the lifter typed, per session id and exercise (the HTML app's draft / extra).
  const [drafts, setDrafts] = useState({});
  const [extras, setExtras] = useState({});
  const [armed, setArmed] = useState(null);
  const [flash, setFlash] = useState('');
  const [savedAt, setSavedAt] = useState('');
  const [wuDone, setWuDone] = useState({}); // ticked warm-up sets (not saved, like the HTML app)
  const [swapI, setSwapI] = useState(null); // card whose swap sheet is open
  const [keepOpen, setKeepOpen] = useState(false); // "Save as a routine?" after an empty workout
  const [keepName, setKeepName] = useState('');
  const draft = drafts[id] || {};
  const extra = extras[id] || {};

  const cards = plan.map((x, i) =>
    x.skip
      ? { i, x, skipped: true }
      : cardModel(coach, x, i, id, saved, draft[x.n], extra[x.n] || 0, { ease: ease && !(id + '|' + x.n in deloadNow), dl: !!dlMap[id + '|' + x.n], bo: !!backoff[id + '|' + x.n] }),
  );

  // Autosave, as in the HTML app: 1.2 s after the last keystroke, if any set has reps.
  const timer = useRef(null);
  const latest = useRef(null);
  latest.current = { coach, cards, id };
  const autosave = useCallback(() => {
    timer.current = null;
    const { coach: c, cards: cs } = latest.current;
    const ex = collectEx(c, cs);
    if (!Object.keys(ex).length) return;
    const [sid, doc] = c.sessionDoc(ex);
    const old = c.__data().sessions[sid];
    if (old && JSON.stringify(old.ex) === JSON.stringify(ex) && old.start === doc.start) return;
    store.putSession(sid, doc);
    setSavedAt(new Date(now()).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  }, [store, now]);
  const flush = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      autosave();
    }
  }, [autosave]);
  // Save pending typing when the app goes to the background or the screen closes.
  // Through a ref, so this runs once and not after every render.
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s !== 'active' && flushRef.current());
    return () => {
      sub.remove();
      flushRef.current();
    };
  }, []);

  function onType(exName, k2, field, value) {
    setDrafts((all) => {
      const d = { ...(all[id] || {}) };
      const arr = [...(d[exName] || [])];
      arr[k2] = { ...(arr[k2] || {}), [field]: value };
      d[exName] = arr;
      return { ...all, [id]: d };
    });
    setFlash('');
    clearTimeout(timer.current);
    timer.current = setTimeout(autosave, AUTOSAVE_MS);
  }

  // Swap an exercise (or back to the original) for every workout of this day, as the
  // HTML app's swapgo / swapreset: typed sets move to the new name; past logs stay.
  async function doSwap(i, name) {
    flush();
    const x = plan[i];
    setSwapI(null);
    if (!x || !name) return;
    const patch = routine ? renameLift(data, routine.id, x.orig || x.n, name) : swapPatch(coach, k, x, name);
    if (!patch) return;
    setDrafts((all) => {
      const d = all[id];
      if (!d || !d[x.n] || name === x.n) return all;
      const nd = { ...d, [name]: d[x.n] };
      delete nd[x.n];
      return { ...all, [id]: nd };
    });
    setFlash('');
    await store.putProfile(patch);
  }

  // Readiness: "Set my targets" saves today's answers to the profile; tapping the chip
  // clears them and shows the questions again with the old answers picked.
  async function saveReady() {
    const patch = readyPatch(todayIso, rd);
    if (!patch) return;
    setRd(null);
    await store.putProfile(patch);
  }
  async function changeReady() {
    const r = coach.readyToday();
    setRd(r ? { sl: r.sl, so: r.so, en: r.en } : {});
    setRdSkip(false);
    await store.putProfile({ ready: null });
  }

  // Plateau fixes and pain overrides, for this workout only (not saved).
  function plateauAction(c) {
    const key = id + '|' + c.x.n;
    const a = c.plat && c.plat.action;
    if (a === 'backoff') setBackoff((m) => ({ ...m, [key]: true }));
    else if (a === 'deload') setDeloadNow((m) => ({ ...m, [key]: !dlMap[key] }));
    else if (a === 'swap') {
      flush();
      setSwapI(c.i);
    }
  }
  function painOverride(x) {
    flush();
    setPainOver((m) => ({ ...m, [painKey(id, x)]: true }));
  }

  function pickDay(k2) {
    flush();
    setSwapI(null);
    setPickedK(k2);
    setArmed(null);
    setFlash('');
  }

  async function start() {
    flush();
    setFlash('');
    await startWorkout(store, coach, now());
  }

  async function end() {
    if (armed !== 'end') {
      setArmed('end');
      return;
    }
    setArmed(null);
    clearTimeout(timer.current);
    timer.current = null;
    const ex = collectEx(coach, cards);
    let d = saved;
    if (Object.keys(ex).length) d = coach.sessionDoc(ex)[1];
    clearDraft();
    if (!d) return;
    const ended = endDoc(d, now());
    if (ended) await store.putSession(id, ended);
    else await store.delSession(id);
    setFlash(ended ? `Workout saved · ${ended.dur} min` : 'Workout ended. No sets were logged, so nothing was saved.');
    // An empty workout: offer to keep it as a routine (Nheil, 2026-12-04).
    if (routine && routine.temp && ended) {
      setKeepName('');
      setKeepOpen(true);
    }
  }

  async function saveNow() {
    clearTimeout(timer.current);
    timer.current = null;
    const ex = collectEx(coach, cards);
    if (!Object.keys(ex).length) {
      setFlash('Enter reps for at least one set first.');
      return;
    }
    const [sid, doc] = coach.sessionDoc(ex);
    clearDraft();
    setFlash('Saved.');
    await store.putSession(sid, doc);
  }

  function clearDraft() {
    setDrafts((all) => ({ ...all, [id]: undefined }));
    setExtras((all) => ({ ...all, [id]: undefined }));
  }

  // The workout clock ticks inside <LiveClock>, so the whole screen (every exercise card)
  // no longer re-renders once a second during a workout.

  // Rest timer: entering reps for a set starts it (if "auto" is on, the default), and an RPE
  // typed for that set within a minute makes it longer or shorter. As the HTML app's
  // change handler; a field "changes" when you leave it.
  const restT = useRestState(rest);
  const resting = restView(restT, now()).running || restView(restT, now()).alarm;
  function onSetDone(i, k2, field, value) {
    const card = cards[i];
    if (!card || card.skipped) return;
    if (field === 'r' && +value > 0 && coach.tm().auto) rest.afterSet(coach, i, k2, card.rows[k2] && card.rows[k2].e, card.x);
    if (field === 'e') rest.readapt(coach, i, k2, value);
  }

  // Screen stays on while a workout is live or rest is counting down.
  useKeepAwakeWhile(live || restT.end > 0);

  const canStart = !live && !(saved && saved.end) && plan.some((z) => !z.skip);
  const canAgain = !live && !!(saved && saved.end) && plan.some((z) => !z.skip);
  const race = raceTotals(cards);
  const u = coach.unit();
  const rchip = readyChip(coach);
  const pains = painStatus(coach);
  const askReady = !coach.readyToday() && !rdSkip && plan.length > 0;

  // Header numbers: exercises, sets and sets logged today.
  const shown = cards.filter((c) => !c.skipped);
  const setsTotal = shown.reduce((n, c) => n + c.rows.length, 0);
  const setsDone = shown.reduce((n, c) => n + c.rows.filter((r) => r.done).length, 0);
  const pill = { borderRadius: t.radius.pill };

  // Focus ("lock") mode: only this workout's exercises, one per page. Closing it never
  // ends the workout; the mini bar above the tab bar keeps the clock in view.
  const focus = useFocus();
  const focusShown = focus.open && plan.length > 0;
  const { width: pageW } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const pager = useRef(null);
  useEffect(() => {
    if (!focus.open) return;
    const p = Math.max(0, Math.min(focus.page || 0, Math.max(0, cards.length - 1)));
    setPage(p);
    // After the pages have laid out.
    const h = setTimeout(() => pager.current && pager.current.scrollTo({ x: p * pageW, animated: false }), 0);
    return () => clearTimeout(h);
  }, [focus.open, focus.page]); // eslint-disable-line react-hooks/exhaustive-deps
  function goPage(p) {
    setPage(p);
    if (pager.current) pager.current.scrollTo({ x: p * pageW, animated: true });
  }

  // The mini bar draws its progress line from this.
  useEffect(() => {
    setFocusProgress(live ? { id, done: setsDone, total: setsTotal } : null);
  }, [live, id, setsDone, setsTotal]);

  // Start → a 2-second countdown over the focus view, then the exercises fade and rise in.
  const [cd, setCd] = useState(0); // 2, 1, then 0 (done)
  const [cdShown, setCdShown] = useState(false);
  // Fresh animation values each time focus opens, so nothing from a closed view lingers.
  const { cdBar, cdFade, enter } = useMemo(
    () => ({ cdBar: new Animated.Value(1), cdFade: new Animated.Value(0), enter: new Animated.Value(1) }),
    [focus.open], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => {
    if (!focus.open) return undefined;
    if (focus.cd <= countdownPlayed()) {
      // Opened without a countdown (Continue, an exercise, the mini bar): just rise in.
      enter.setValue(0);
      Animated.timing(enter, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      return () => enter.stopAnimation();
    }
    const cdNow = focus.cd;
    setCd(2);
    setCdShown(true);
    cdFade.setValue(1);
    cdBar.setValue(1);
    enter.setValue(0);
    tap();
    Animated.timing(cdBar, { toValue: 0, duration: 2000, easing: Easing.linear, useNativeDriver: true }).start();
    const h1 = setTimeout(() => {
      setCd(1);
      tap();
    }, 1000);
    const h2 = setTimeout(() => {
      countdownPlayed(cdNow);
      setCd(0);
      tap();
      Animated.parallel([
        Animated.timing(cdFade, { toValue: 0, duration: 380, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(enter, { toValue: 1, duration: 620, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ]).start(({ finished }) => finished && setCdShown(false));
    }, 2000);
    return () => {
      // Leaving focus mid-countdown (Android back, ✕) must not leave it frozen: the
      // workout has already started, so drop the countdown and show the exercises next time.
      // A remount while focus stays open (Home's Start opening the day) plays it again.
      if (!focusNow().open) countdownPlayed(cdNow);
      clearTimeout(h1);
      clearTimeout(h2);
      cdBar.stopAnimation();
      cdFade.stopAnimation();
      enter.stopAnimation();
      setCd(0);
      setCdShown(false);
    };
  }, [focus.open, focus.cd]); // eslint-disable-line react-hooks/exhaustive-deps

  async function startFocus() {
    openFocus({ countdown: true, page: 0 });
    await start();
  }
  // Play on a routine or Start on the Workout home: begin right away.
  useEffect(() => {
    if (autoStart && !live && plan.some((z) => !z.skip)) startFocus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function keepAsRoutine(yes) {
    setKeepOpen(false);
    if (!routine) return;
    if (yes) {
      await store.putProfile(keepRoutine(data, routine.id, keepName.trim() || `Routine ${((data.profile || {}).routines || []).filter((r) => !r.temp).length + 1}`));
      setFlash(`Saved as a routine. Find it under Routines.`);
    } else {
      await store.putProfile(removeRoutine(data, routine.id));
      onBack && onBack();
    }
  }

  // End inside focus: the second tap ends it and returns to the overview with the result.
  async function endFocus() {
    const wasArmed = armed === 'end';
    await end();
    if (wasArmed) closeFocus();
  }

  // The day's plate colour as a soft field behind the header (SVG, so phones and web agree).
  // Corner bloom (Nheil, 2026-12-03): the day's plate colour lights the screen from the
  // top-right corner and fades out across it. A square box centred on that corner.
  // breathe: the colour slowly fades in and out (Nheil, 2026-12-03). Not on the 2 s countdown.
  const glow = (strength, testID, breathe = true) => (
    <CornerBloom
      testID={testID}
      breathe={breathe}
      color={color}
      inner={Math.min(1, (t.mode === 'dark' ? 0.72 : 0.3) * strength)}
      mid={(t.mode === 'dark' ? 0.18 : 0.08) * strength}
    />
  );

  const swapSheet = (
    <SwapSheet
      coach={coach}
      x={swapI != null ? plan[swapI] : null}
      dayName={dn}
      visible={swapI != null && !!plan[swapI]}
      onClose={() => setSwapI(null)}
      onSwap={(name) => doSwap(swapI, name)}
    />
  );

  function renderCard(c) {
    if (c.skipped) {
      return (
        <View testID={`card-${c.i}`} style={{ gap: t.space.sm }}>
          <Text variant="name" tone="muted" accessibilityRole="header">{c.x.n}</Text>
          <CardNote kind="pain" text={c.x.pain} action="Do it anyway" onAction={() => painOverride(c.x)} testID={`pain-${c.i}`} />
        </View>
      );
    }
    return (
      <ExerciseCard
        card={c}
        coach={coach}
        unit={u}
        color={color}
        bare
        wuDone={wuDone}
        onToggleWu={(key) => setWuDone((m) => ({ ...m, [key]: !m[key] }))}
        onSwap={() => {
          flush();
          setSwapI(c.i);
        }}
        onType={onType}
        onSetDone={onSetDone}
        onPlateau={() => plateauAction(c)}
        onPainOverride={() => painOverride(c.x)}
        onAddSet={() =>
          setExtras((all) => {
            const e = { ...(all[id] || {}) };
            e[c.x.n] = (e[c.x.n] || 0) + 1;
            return { ...all, [id]: e };
          })
        }
      />
    );
  }

  // Entering the workout: the exercises fade in and slide up. Only translate and opacity
  // are animated, on the native driver, so it stays smooth on any phone (no live blur, no
  // scaling, which makes text soft).
  const enterStyle = {
    opacity: enter.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
    transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [56, 0] }) }],
  };

  const focusView = focusShown ? (
    <Modal visible transparent={false} animationType="fade" onRequestClose={closeFocus} statusBarTranslucent supportedOrientations={['portrait']}>
      <View testID="focus" style={{ flex: 1, backgroundColor: t.colors.bg }}>
        {glow(0.55, 'glow-focus')}
        {/* Top bar: get out (the workout keeps going), the day and its clock, End. */}
        <View style={{ paddingTop: insets.top + t.space.sm, paddingHorizontal: t.space.lg, paddingBottom: t.space.sm, flexDirection: 'row', alignItems: 'center', gap: t.space.md }}>
          <Pressable
            onPress={() => {
              tap();
              flush();
              setArmed(null);
              closeFocus();
            }}
            accessibilityRole="button"
            accessibilityLabel={live ? 'Leave focus mode. The workout keeps running.' : 'Close'}
            testID="focus-exit"
            hitSlop={4}
            style={({ pressed }) => ({ width: t.tap, height: t.tap, borderRadius: t.tap / 2, borderWidth: 1, borderColor: t.colors.border, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
          >
            <Ionicons name="close" size={22} color={t.colors.text} />
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text variant="eyebrow" tone="muted" numberOfLines={1}>{dn}</Text>
            {live ? (
              <LiveClock coach={coach} start={saved.start} now={now}>
                {(clock) => (
                  <Text variant="stat" testID="live-clock" accessibilityLiveRegion="polite" accessibilityLabel={`Workout time ${clock}`} style={{ fontVariant: ['tabular-nums'] }}>{clock}</Text>
                )}
              </LiveClock>
            ) : (
              <Text variant="caption" tone="muted">Not timed</Text>
            )}
          </View>
          {live ? (
            <Pressable
              onPress={() => {
                tap();
                endFocus();
              }}
              accessibilityRole="button"
              accessibilityLabel={armed === 'end' ? 'Tap again to end the workout' : 'End workout'}
              testID="end-top"
              hitSlop={4}
              style={({ pressed }) => ({ minWidth: t.tap, height: t.tap, paddingHorizontal: t.space.md, borderRadius: t.tap / 2, borderWidth: 1, borderColor: armed === 'end' ? t.colors.danger : t.colors.border, backgroundColor: armed === 'end' ? t.colors.danger : 'transparent', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
            >
              <Text variant="eyebrow" style={{ color: armed === 'end' ? t.colors.onDanger : t.colors.text }}>{armed === 'end' ? 'Sure?' : 'End'}</Text>
            </Pressable>
          ) : (
            <View style={{ width: t.tap }} />
          )}
        </View>
        {/* Hairline progress: sets logged of sets planned, in the day's colour. */}
        <View accessible={false} style={{ height: 2, backgroundColor: t.colors.border }}>
          <View testID="focus-progress" style={{ height: 2, width: `${setsTotal ? Math.round((setsDone / setsTotal) * 100) : 0}%`, backgroundColor: color, boxShadow: `0 0 8px ${alpha(color, 0.8)}` }} />
        </View>

        <Animated.View style={[{ flex: 1 }, enterStyle]}>
          <ScrollView
            ref={pager}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / pageW))}
            testID="focus-pager"
          >
            {cards.map((c, n) => {
              const next = cards[n + 1];
              const last = n === cards.length - 1;
              return (
                <ScrollView
                  key={c.i + '|' + c.x.n}
                  style={{ width: pageW }}
                  contentContainerStyle={{ paddingHorizontal: t.space.xl, paddingTop: t.space.xl, paddingBottom: t.space.xxl + insets.bottom + (resting ? 120 : 0), gap: t.space.lg }}
                  keyboardShouldPersistTaps="handled"
                  automaticallyAdjustKeyboardInsets
                  nestedScrollEnabled
                >
                  <Text variant="eyebrow" tone="muted" testID={`page-${n}`}>Exercise {n + 1} of {cards.length}</Text>
                  {renderCard(c)}
                  {next ? (
                    <Pressable
                      onPress={() => goPage(n + 1)}
                      accessibilityRole="button"
                      accessibilityLabel={`Up next: ${next.x.n}`}
                      testID={`up-next-${n}`}
                      style={({ pressed }) => ({ borderTopWidth: 1, borderTopColor: t.colors.border, paddingTop: t.space.lg, marginTop: t.space.md, flexDirection: 'row', alignItems: 'center', gap: t.space.md, opacity: pressed ? 0.6 : 1 })}
                    >
                      <View style={{ flex: 1, gap: t.space.xs }}>
                        <Text variant="eyebrow" tone="muted">Up next</Text>
                        <Text variant="name" tone="muted" numberOfLines={1}>{next.x.n}</Text>
                      </View>
                      <Ionicons name="arrow-forward" size={22} color={t.colors.hint} />
                    </Pressable>
                  ) : null}
                  {last ? (
                    <View style={{ gap: t.space.md, borderTopWidth: 1, borderTopColor: t.colors.border, paddingTop: t.space.lg, marginTop: t.space.md }}>
                      {race ? (
                        <Text variant="eyebrow" testID="ghost-race">Ghost race: {race.win} won · {race.tie} tied · {race.lose} behind</Text>
                      ) : null}
                      {live ? (
                        <Button label={armed === 'end' ? 'End workout: tap again to confirm' : 'End workout'} variant={armed === 'end' ? 'danger' : 'primary'} block onPress={endFocus} testID="end-bottom" style={pill} />
                      ) : (
                        <Button label={`Save ${dn}`} variant="outline" block onPress={saveNow} testID="save" style={pill} />
                      )}
                      <Text variant="caption" tone="muted" testID="save-note" accessibilityLiveRegion="polite">
                        {flash || (savedAt ? `Saves automatically as you type · last saved ${savedAt}` : 'Saves automatically as you type')}
                      </Text>
                      <Text variant="caption" tone="muted">
                        RPE is how hard a set felt: 10 = no reps left, 9 = 1 left, 8 = 2 left. Suggested weights come from your estimated max and each set's target RPE, and update as you log. Leave weight blank to use the suggestion.
                      </Text>
                    </View>
                  ) : null}
                </ScrollView>
              );
            })}
          </ScrollView>
        </Animated.View>

        <RestBar timer={rest} now={now} coach={coach} bottomInset={insets.bottom} />

        {cdShown ? (
          <Animated.View testID="countdown" accessibilityLiveRegion="assertive" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: t.colors.bg, alignItems: 'center', justifyContent: 'center', opacity: cdFade }}>
            {glow(1.25, undefined, false)}
            <Text variant="eyebrow" tone="muted">{dn}</Text>
            <Text testID="countdown-n" style={{ ...t.type('hero'), fontSize: 168, lineHeight: 180, letterSpacing: -4, color: t.colors.text, marginTop: t.space.md }}>
              {cd > 0 ? String(cd) : 'Go'}
            </Text>
            <View style={{ width: 120, height: 3, borderRadius: 2, backgroundColor: t.colors.border, overflow: 'hidden', marginTop: t.space.sm }}>
              <Animated.View style={{ height: 3, width: 120, backgroundColor: color, transform: [{ translateX: cdBar.interpolate({ inputRange: [0, 1], outputRange: [-60, 0] }) }, { scaleX: cdBar }] }} />
            </View>
            <Text variant="eyebrow" tone="muted" style={{ marginTop: t.space.lg }}>Get set</Text>
          </Animated.View>
        ) : null}
        {swapSheet}
      </View>
    </Modal>
  ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.bg }}>
      {/* The day's plate colour glows behind the header, like Open's soft colour fields. */}
      {glow(1, 'glow-day')}
      <ScrollView
        testID="screen-Workout"
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: t.space.xl, paddingTop: insets.top + t.space.lg, paddingBottom: t.space.xxl + tabSpace + (resting && !focusShown ? 96 : 0), gap: t.space.xl }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top row: the week line, and readiness behind a small pulse icon. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: t.tap, gap: t.space.sm }}>
          {onBack ? (
            <Pressable
              onPress={() => {
                tap();
                flush();
                onBack();
              }}
              accessibilityRole="button"
              accessibilityLabel={live ? 'Back to the Workout list. The workout keeps running.' : 'Back to the Workout list'}
              testID="wk-back"
              hitSlop={4}
              style={({ pressed }) => ({ width: t.tap, height: t.tap, marginLeft: -10, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
            >
              <Ionicons name="chevron-back" size={24} color={t.colors.text} />
            </Pressable>
          ) : null}
          <Text variant="eyebrow" tone="muted" testID="week-line" style={{ flex: 1 }} numberOfLines={1}>{routine ? routineLine(data, k, todayIso) : weekLine(coach, saved, true)}</Text>
          {plan.length ? (
            <Pressable
              onPress={() => {
                tap();
                setRdOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={askReady ? 'How ready are you today?' : rchip ? rchip.text : 'Readiness'}
              testID="ready-open"
              hitSlop={4}
              style={({ pressed }) => ({ width: t.tap, height: t.tap, borderRadius: t.tap / 2, borderWidth: 1, borderColor: t.colors.border, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
            >
              <Ionicons name={rchip && rchip.tone === 'good' ? 'flash-outline' : 'pulse-outline'} size={20} color={rchip || pains ? t.colors.text : t.colors.hint} />
              {askReady || pains ? (
                <View style={{ position: 'absolute', top: 9, right: 9, width: 7, height: 7, borderRadius: 4, backgroundColor: pains ? t.colors.warn : color }} />
              ) : null}
            </Pressable>
          ) : null}
        </View>

        {/* The day, big; tap it to pick another day of the week. */}
        <View style={{ gap: t.space.sm, marginTop: 112 }}>
          <Pressable
            onPress={() => {
              if (routine) return;
              tap();
              setDayOpen(true);
            }}
            disabled={!!routine}
            accessibilityRole={routine ? 'header' : 'button'}
            accessibilityLabel={routine ? dn : `${dn}. Change day`}
            testID="day-pick"
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: t.space.sm, alignSelf: 'flex-start', minHeight: t.tap, opacity: pressed ? 0.7 : 1 })}
          >
            <Text variant="hero" testID="day-title">{dn}</Text>
            {routine ? null : <Ionicons name="chevron-down" size={24} color={t.colors.hint} style={{ marginTop: 6 }} />}
          </Pressable>
          {plan.length ? (
            <Text tone="muted" testID="meta-line">
              {setsDone
                ? `${setsDone} of ${setsTotal} sets${saved && saved.dur ? ` · ${saved.dur} min` : ''}`
                : `${shown.length} exercise${shown.length === 1 ? '' : 's'} · ${setsTotal} sets`}
            </Text>
          ) : null}
        </View>

        {live ? (
          <LiveClock coach={coach} start={saved.start} now={now}>
            {(clock) => (
              <Button
                label={`Back to workout · ${clock}`}
                icon={<Ionicons name="play" size={16} color={t.colors.onPrimary} />}
                block
                onPress={() => openFocus()}
                testID="resume"
                style={pill}
              />
            )}
          </LiveClock>
        ) : canStart ? (
          <Button
            label={saved ? 'Start timing this workout' : 'Start workout'}
            icon={<Ionicons name="play" size={16} color={t.colors.onPrimary} />}
            block
            onPress={startFocus}
            testID="start"
            style={pill}
          />
        ) : canAgain ? (
          <Button
            label="Start workout again"
            icon={<Ionicons name="refresh" size={18} color={t.colors.text} />}
            variant="outline"
            block
            onPress={startFocus}
            testID="start-again"
            style={{ ...pill, borderColor: t.colors.text }}
          />
        ) : null}

        {flash && !focusShown ? (
          <Text variant="caption" tone="muted" testID="save-note" accessibilityLiveRegion="polite">{flash}</Text>
        ) : null}

        {!plan.length ? (
          <Text tone="muted">
            {coach.prog().periodize && coach.wkOf(coach.vW()) === 15
              ? 'Test week: no lifting on this day. Do light cardio or technique work.'
              : 'No exercises on this day yet.'}
          </Text>
        ) : null}

        {/* The plan as names only; tap one to open it in focus mode. */}
        {plan.length ? (
          <View style={{ marginTop: t.space.lg }}>
            {cards.map((c) => {
              const done = c.skipped ? 0 : c.rows.filter((r) => r.done).length;
              const sets = c.skipped ? 0 : c.rows.length;
              return (
                <Pressable
                  key={c.i + '|' + c.x.n}
                  onPress={() => {
                    tap();
                    flush();
                    openFocus({ page: c.i });
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${c.x.n}${c.skipped ? ', skipped for pain' : `, ${done} of ${sets} sets done`}`}
                  testID={`ex-${c.i}`}
                  style={({ pressed }) => ({ minHeight: t.tap, flexDirection: 'row', alignItems: 'center', gap: t.space.sm, opacity: pressed ? 0.6 : 1 })}
                >
                  <Text style={{ flex: 1, color: c.skipped ? t.colors.border : done && done === sets ? t.colors.text : t.colors.hint, fontSize: 17, lineHeight: 22 }} numberOfLines={1}>
                    {c.x.n}
                  </Text>
                  {done ? <Ionicons name="checkmark" size={16} color={color} /> : null}
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </ScrollView>
      {focusShown ? null : <RestBar timer={rest} now={now} coach={coach} bottomInset={tabSpace} />}
      {focusShown ? null : swapSheet}
      <Sheet visible={dayOpen} onClose={() => setDayOpen(false)} title="This week" testID="day-sheet">
        <View accessibilityRole="radiogroup">
          {weekDays(coach, k).map((d) => (
            <DayDot
              key={d.k}
              day={d}
              color={coach.dayColor(d.k)}
              selected={d.k === k}
              status={dayStatus(coach, d.k, todayIso)}
              onPress={() => {
                setDayOpen(false);
                pickDay(d.k);
              }}
            />
          ))}
        </View>
      </Sheet>
      <Sheet visible={keepOpen && !focusShown} onClose={() => keepAsRoutine(false)} title="Save as a routine?" testID="wk-save-sheet">
        <Text tone="muted">Do this workout again any time from Routines. Kinbar remembers your weights.</Text>
        <TextInput
          value={keepName}
          onChangeText={setKeepName}
          placeholder={`Routine ${((data.profile || {}).routines || []).filter((r) => !r.temp).length + 1}`}
          placeholderTextColor={t.colors.hint}
          maxLength={40}
          accessibilityLabel="Routine name"
          testID="wk-save-name"
          style={{ ...t.type('name'), color: t.colors.text, borderBottomWidth: 1, borderBottomColor: t.colors.border, paddingVertical: t.space.sm, minHeight: t.tap }}
        />
        <Button label="Save routine" block onPress={() => keepAsRoutine(true)} testID="wk-save-routine" style={pill} />
        <Button label="Not now" variant="outline" block onPress={() => keepAsRoutine(false)} testID="wk-discard-routine" style={pill} />
      </Sheet>
      <Sheet visible={rdOpen} onClose={() => setRdOpen(false)} title="Readiness" testID="ready-sheet">
        {rchip ? (
          <StatusChip
            text={rchip.text}
            tone={rchip.tone}
            icon={rchip.tone === 'good' ? 'flash-outline' : 'pulse-outline'}
            onPress={changeReady}
            hint="Answer the readiness questions again"
            testID="ready-chip"
          />
        ) : null}
        {pains ? <StatusChip text={`${pains} · adjusted`} tone="warn" icon="bandage-outline" testID="pain-chip" /> : null}
        {askReady ? (
          <ReadinessCard
            value={rd || {}}
            color={color}
            onPick={(k2, v) => setRd((r) => ({ ...(r || {}), [k2]: v }))}
            onSave={saveReady}
            onSkip={() => {
              setRdSkip(true);
              setRdOpen(false);
            }}
          />
        ) : !rchip && !pains ? (
          <Text tone="muted">Skipped for today.</Text>
        ) : null}
      </Sheet>
      {focusView}
    </View>
  );
}

// "Routine · last done Tuesday" under a routine's name.
function routineLine(data, k, todayIso) {
  const last = lastDone(data, k);
  return last ? `Routine · last done ${whenText(last, todayIso)}` : 'Routine';
}

// "4 × 8–10" from the plan (no RPE), for the overview list.
function shortTarget(x) {
  return x.reps ? `${x.sets} × ${x.reps}` : `${x.sets || 1} sets`;
}

// The workout clock on its own: only this re-renders each second, not the workout.
function LiveClock({ coach, start, now, children }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const h = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(h);
  }, []);
  return children(clockText(coach, start, now()));
}

// Focus-mode clock: m:ss (h:mm:ss past an hour), or the "still going?" nudge after 4 h.
function clockText(coach, startMs, nowMs) {
  const age = Math.max(0, nowMs - startMs);
  if (age > 4 * 36e5) return liveText(coach, startMs, nowMs);
  const s = Math.floor(age / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

// "#d8342c" + alpha 0.5 → "#d8342c80". Other colour formats pass through unchanged.
function alpha(c, a) {
  if (!/^#[0-9a-f]{6}$/i.test(c || '')) return c;
  return c + Math.round(a * 255).toString(16).padStart(2, '0');
}

// One day in the day picker: a dot in its plate colour, the name, and its status.
function DayDot({ day, color, selected, status, onPress }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityLabel={status ? `${day.n}, ${status}` : day.n}
      accessibilityState={{ checked: selected }}
      testID={`day-${day.k}`}
      style={({ pressed }) => ({ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: t.space.md, borderBottomWidth: 1, borderBottomColor: t.colors.border, opacity: pressed ? 0.7 : 1 })}
    >
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color, ...(selected ? { boxShadow: `0 0 8px ${alpha(color, 0.9)}` } : null) }} />
      <Text variant="name" style={{ flex: 1, color: selected ? t.colors.text : t.colors.textMuted }} numberOfLines={1}>{day.n}</Text>
      {status ? <Text variant="eyebrow" tone="muted">{status}</Text> : null}
    </Pressable>
  );
}

// "Done" when this day has a finished session this week, "Up next" for the coach's next day.
function dayStatus(coach, k, todayIso) {
  try {
    if (coach.nextDay() === k) return 'Up next';
    const data = coach.__data();
    const W = coach.vW();
    const done = Object.values(data.sessions || {}).some((d) => d && d.s === k && !d.live && d.W === W && d.ex && Object.keys(d.ex).length);
    return done ? 'Done' : '';
  } catch (e) {
    return '';
  }
}

// Exercise section, Open style: no filled card, a hairline on top, the name in light
// type, small capitals for the target, underline fields for the sets. Logged sets take
// the day's plate colour.
function ExerciseCard({ card, coach, unit, color, bare, wuDone, onToggleWu, onSwap, onType, onSetDone, onAddSet, onPlateau, onPainOverride }) {
  const t = useTheme();
  const { x, rows, suggestion, needsFirstSet, target, warm, ghostLabel, canSwap, plat, up, pr } = card;
  return (
    <View testID={`card-${card.i}`} style={bare ? { gap: t.space.sm } : { gap: t.space.sm, borderTopWidth: 1, borderTopColor: t.colors.border, paddingTop: t.space.lg, marginTop: t.space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.md }}>
        <Text variant={bare ? 'hero' : 'name'} accessibilityRole="header" style={bare ? { flex: 1, fontSize: 34, lineHeight: 38 } : { flex: 1 }}>{x.n}</Text>
        {canSwap ? (
          <Pressable
            onPress={onSwap}
            accessibilityRole="button"
            accessibilityLabel={`Swap ${x.n}`}
            testID={`swap-${card.i}`}
            hitSlop={4}
            style={({ pressed }) => ({ width: t.tap, height: t.tap, alignItems: 'center', justifyContent: 'center', borderRadius: t.tap / 2, borderWidth: 1, borderColor: alpha(color, 0.45), opacity: pressed ? 0.6 : 1 })}
          >
            <Ionicons name="swap-horizontal" size={20} color={t.colors.text} />
          </Pressable>
        ) : null}
      </View>
      <Text variant="eyebrow" tone="muted">
        {target}
        {x.note ? ' · ' + x.note : ''}
        {x.orig ? ' · swapped from ' + x.orig : ''}
        {ghostLabel ? ' · ghost: ' + ghostLabel : ''}
      </Text>
      {x.pain ? (
        <CardNote
          kind="pain"
          text={x.pain}
          action={x.mild ? '' : x.porig ? `Use ${x.porig} anyway` : 'Ignore'}
          onAction={onPainOverride}
          testID={`pain-${card.i}`}
        />
      ) : null}
      {plat ? (
        <CardNote kind="plat" title={plat.title} text={plat.fix} action={plat.actionLabel} onAction={onPlateau} testID={`plat-${card.i}`} />
      ) : up ? (
        <CardNote kind="up" text={up} testID={`up-${card.i}`} />
      ) : null}
      {suggestion ? (
        <Text tone="muted" testID={`suggest-${card.i}`}>
          Suggested: <Text variant="bodyStrong" style={{ color: t.mode === 'dark' ? lift(color) : t.colors.text }}>{suggestion.w} {unit} × {suggestion.reps}</Text>
          {suggestion.multi ? ' (per-set targets below)' : ''}
          {suggestion.plates ? <Text tone="muted">{'\n'}Load: {suggestion.plates}</Text> : null}
          {suggestion.why ? <Text tone="muted" testID={`why-${card.i}`}>{'\n'}{suggestion.why}</Text> : null}
        </Text>
      ) : needsFirstSet ? (
        <Text tone="muted">Log one set and the rest get weight suggestions.</Text>
      ) : null}
      {pr ? <CardNote kind="pr" title="PR chance:" text={pr.text.replace(/^PR chance: /, '')} testID={`pr-${card.i}`} /> : null}
      {warm ? <WarmUp warm={warm} unit={unit} done={wuDone} onToggle={onToggleWu} testID={`warm-${card.i}`} /> : null}
      <View style={{ flexDirection: 'row', gap: t.space.lg, alignItems: 'center', marginTop: t.space.xs }}>
        <Text variant="eyebrow" tone="muted" style={{ width: 28 }}>Set</Text>
        <Text variant="eyebrow" tone="muted" style={{ flex: 1 }} accessibilityLabel={`Weight (${unit})`}>{unit}</Text>
        <Text variant="eyebrow" tone="muted" style={{ flex: 1 }}>Reps</Text>
        <Text variant="eyebrow" tone="muted" style={{ flex: 1 }}>RPE</Text>
      </View>
      {rows.map((row) => (
        <React.Fragment key={row.k}>
        <View style={{ flexDirection: 'row', gap: t.space.lg, alignItems: 'flex-end' }}>
          <Text variant="bodyStrong" style={{ width: 28, paddingBottom: t.space.sm, color: row.done ? color : t.colors.hint }}>
            {row.done ? '✓' : row.label}
          </Text>
          <SetField
            label={`${x.n}, set ${row.k + 1} weight`}
            value={row.w}
            placeholder={row.phW}
            keyboardType="decimal-pad"
            done={row.done}
            color={color}
            onChangeText={(v) => onType(x.n, row.k, 'w', v)}
            testID={`w-${card.i}-${row.k}`}
          />
          <SetField
            label={`${x.n}, set ${row.k + 1} reps`}
            value={row.r}
            placeholder={row.phR}
            keyboardType="number-pad"
            done={row.done}
            color={color}
            onChangeText={(v) => onType(x.n, row.k, 'r', v)}
            onEndEditing={(v) => onSetDone(card.i, row.k, 'r', v)}
            testID={`r-${card.i}-${row.k}`}
          />
          <SetField
            label={`${x.n}, set ${row.k + 1} RPE`}
            value={row.e}
            placeholder={row.phE}
            keyboardType="decimal-pad"
            done={row.done}
            color={color}
            onChangeText={(v) => onType(x.n, row.k, 'e', v)}
            onEndEditing={(v) => onSetDone(card.i, row.k, 'e', v)}
            testID={`e-${card.i}-${row.k}`}
          />
        </View>
        <GhostLine ghost={row.ghost} testID={`ghost-${card.i}-${row.k}`} />
        </React.Fragment>
      ))}
      <Pressable
        onPress={() => {
          tap();
          onAddSet();
        }}
        accessibilityRole="button"
        accessibilityLabel="+ Add set"
        testID={`add-${card.i}`}
        style={({ pressed }) => ({ minHeight: t.tap, justifyContent: 'center', alignSelf: 'flex-start', opacity: pressed ? 0.6 : 1 })}
      >
        <Text variant="eyebrow">+ Add set</Text>
      </Pressable>
    </View>
  );
}

// Plate colours are dark-ish for text on black; this lifts them toward white so the
// suggested weight stays readable (red #d8342c → about #ff6a60).
function lift(c) {
  if (!/^#[0-9a-f]{6}$/i.test(c || '')) return c;
  const n = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const m = Math.max(...n) || 1;
  return '#' + n.map((v) => Math.min(255, Math.round((v / m) * 255 * 0.85 + 45)).toString(16).padStart(2, '0')).join('');
}

// Set field, Open style: an underline instead of a box, 44 px tall. The suggestion (from
// the last weight lifted) is only a placeholder hint: dim and regular weight, so it never
// looks typed. Nothing is filled in until the lifter types; a blank weight still logs the
// hint. The underline turns the day's colour while focused or once the set is logged.
function SetField({ label, value, placeholder, keyboardType, done, color, onChangeText, onEndEditing, testID }) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const lit = focused || done;
  return (
    <TextInput
      testID={testID}
      accessibilityLabel={label}
      value={value}
      placeholder={placeholder}
      placeholderTextColor={t.colors.hint}
      keyboardType={keyboardType}
      onChangeText={onChangeText}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onEndEditing={onEndEditing ? (e) => onEndEditing(e && e.nativeEvent ? e.nativeEvent.text : value) : undefined}
      maxFontSizeMultiplier={1.4}
      selectTextOnFocus
      style={{
        flex: 1,
        flexBasis: 0,
        minWidth: 0,
        minHeight: t.tap,
        borderBottomWidth: lit ? 2 : 1,
        borderBottomColor: lit ? color : t.colors.border,
        color: t.colors.text,
        paddingVertical: t.space.xs,
        paddingHorizontal: 0,
        ...t.type(value ? 'fieldStrong' : 'field'),
      }}
    />
  );
}
