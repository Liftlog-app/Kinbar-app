import { useNavigation } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { easeWeek } from '../program/plans';
import { Animated, AppState, Easing, Modal, PanResponder, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Circle, Line } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Button, CircleButton, GoButton, KeepIsland, OutlinePill, Sheet, Text, TipIsland, ToastIsland } from '../components';
import { ExercisePicker } from '../program/ExercisePicker';
import { applyEdits, changesFor, keepPatch, listOf, opAdd, opMove, opRemove, opSwap, opTarget, ordinal, reorderPatch, undoOf } from './edits';
import { addToDay, blockText, breakSince, dayStatus, easeBackPatch, hasWeeks, liftDays, liftFieldPatch, liftRef, liftRemovePatch, pad2, previewRows, stillToDo, weekGrid, weekPill } from './day';
import { BackIsland, DayCards, LiftIsland, WeekGrid } from './DayParts';
import { stepReps } from '../program/simple';
import { LiftOrder, useToast } from './LiftOrder';
import { tap, logged as hapticLogged } from '../device/haptics';
import { useData, useStore } from '../data';
import { createCoach } from '../coach';
import { cardModel, collectEx, endDoc, liveText, painKey, painStatus, raceTotals, readyChip, readyPatch, startWorkout, swapPatch, todayWeek, weekDoneModel, endWeekMenu } from './logic';
import { CardNote, ReadinessCard, StatusChip } from './coachParts';
import { GhostLine, SwapSheet, WarmUp } from './parts';
import { getRestTimer } from './appRest';
import { closeFocus, countdownPlayed, focusNow, lockPager, openFocus, openProgramView, setFocusProgress, useFocus, useWorkoutDayRequest } from './nav';
import { isRoutineKey, keepRoutine, lastDone, listRoutines, removeRoutine, renameLift, routineFor, routineKey, whenText } from '../routines/logic';
import { RoutinePage, WorkoutHome } from '../routines/WorkoutHome';
import { PlanFlow } from '../plan/PlanFlow';
import { planOf } from '../plan/view';
import { restView, useRestState } from './rest';
import { RestBar } from './RestBar';
import { LiftDone, LoggedCard, SetChips, SetLogger } from './FocusPage';
import { FocusList, KeyPad, fitField, keyInto, rpeOk, stepField } from './FocusList';
import { afterToday, finishModel, whyChanged, lastSameDay, liftSummary, nextSet, prefill, setBest, vsLast, vsTarget, weightStep } from './focusLog';
import { FinishView } from './FinishView';
import { roughLines } from '../coach/today';
import { ruleWeight } from '../program/builder';
import { CuesSheet } from './CuesSheet';
import { addEdits, weekNow } from '../plan/settings';
import { isComp, keepEdits, planKeep } from '../plan/edits';
import { endWeekPatch, reopenWeekPatch } from '../home/logic';

const safeCall = (f) => {
  try {
    return f();
  } catch (e) {
    return null;
  }
};
import { FeelSheet, feelPatch, shouldAskFeel } from './FeelSheet';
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
  useWorkoutDayRequest((k, start) => open(k, start));
  const live = coach.liveSess();
  const hasRoutines = listRoutines(data).length > 0;
  // Wireframe 7 (Nheil 2026-12-20): the tab opens on Up next + your plan + Free session.
  // Older screen tests still start on the old lists (jest.setup.js sets __kinbarTest).
  const segNow = seg || (globalThis.__kinbarTest ? (hasRoutines ? 'routines' : 'programs') : 'plan');
  const back = () => setMode(null);

  // Meet plan (08) / Block plan (32): from "Your plan" when Kinbar made the plan in setup.
  if (mode && mode.plan && planOf(data.profile)) return <PlanFlow coach={coach} store={store} today={todayIso} onBack={back} onDay={(k) => open(k)} />;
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
      onEditProgram={() => (planOf(data.profile) ? setMode({ plan: true }) : open(live && !isRoutineKey(live[1].s) ? live[1].s : coach.nextDay()))}
      onLive={() => {
        open(live[1].s);
        openFocus();
      }}
    />
  );
}

function WorkoutSession({ now = () => Date.now(), restTimer, startK = null, autoStart = false, onBack }) {
  const nav = useNavigation();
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
  const [dayOpen, setDayOpen] = useState(false); // day cards under the title (tap the title)
  const [peekW, setPeekW] = useState(null); // a week looked ahead to (view only)
  const [weeksOpen, setWeeksOpen] = useState(false); // the week grid (tap the week pill)
  const [menuOpen, setMenuOpen] = useState(false); // ··· : Your plans, Advanced
  const [liftI, setLiftI] = useState(null); // lift island (tap a lift)
  const [addDay, setAddDay] = useState(false); // + Add exercise under the list
  const [backDone, setBackDone] = useState(false);
  coach.set({ data, deloadNow, backoff, painOver, view: { tab: 'today', date: todayIso, k: null, W: null } });
  const days = coach.prog().days;
  // A routine ("r-<id>") has no weeks: its sessions are just dated.
  const routine = isRoutineKey(pickedK) ? routineFor(data, pickedK) : null;
  const k = routine ? pickedK : pickedK && days.some((d) => d.k === pickedK) ? pickedK : coach.nextDay();
  const liveAny = coach.liveSess();
  const peek = !routine && !liveAny && peekW && peekW !== coach.curW() ? peekW : null;
  coach.set({ view: { k, W: routine ? null : peek || todayWeek(coach, todayIso, k) } });
  // Ease back in (plan switching, 2026-12-04): in the chosen week every lift starts deloaded
  // (about 60% weight, half the sets); each lift's Undo deload still works.
  const ease = !routine && easeWeek(coach, coach.vW());
  const dlMap = useMemo(() => (ease ? new Proxy(deloadNow, { get: (m, key) => (key in m ? m[key] : typeof key === 'string' && key.includes('|')) }) : deloadNow), [ease, deloadNow]);
  if (ease) coach.set({ deloadNow: dlMap });

  const id = coach.vid();
  const saved = data.sessions[id];
  // Today's edits in a live workout (swaps, added lifts, a new order) sit on the session
  // until End asks to keep them (build 2, src/workout/edits.js).
  const rawPlan = coach.curPlan();
  const plan = applyEdits(rawPlan, saved && saved.ed);
  const day = days.find((d) => d.k === k);
  const dn = routine ? routine.name : day ? day.n : (saved && saved.dn) || 'Workout';
  // Launch look (Nheil, 2026-12-09): no day colours. Lime is the one accent.
  const color = t.colors.accent;
  const live = !!(saved && saved.live === true);

  // What the lifter typed, per session id and exercise (the HTML app's draft / extra).
  const [drafts, setDrafts] = useState({});
  const [extras, setExtras] = useState({});
  const [armed, setArmed] = useState(null);
  const [flash, setFlash] = useState('');
  const [savedAt, setSavedAt] = useState('');
  const [wuDone, setWuDone] = useState({}); // ticked warm-up sets (not saved, like the HTML app)
  const [swapI, setSwapI] = useState(null); // card whose swap sheet is open
  const [cuesFor, setCuesFor] = useState(null); // lift whose How-to sheet is open
  const [keepOpen, setKeepOpen] = useState(false); // "Save as a routine?" after an empty workout
  const [keepName, setKeepName] = useState('');
  const [keep, setKeep] = useState(null); // { rows, final, wk, title }: "Keep these for next …?"
  const [finish, setFinish] = useState(null); // the finish summary after End
  const [addOpen, setAddOpen] = useState(false); // lift picker from the + in focus
  const [listOpen, setListOpen] = useState(false); // the zoomed-out list of today's lifts
  const [dragging, setDragging] = useState(false);
  const toast = useToast();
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
    const [sid, doc] = c.sessionDoc(ex);
    const old = c.__data().sessions[sid];
    // Nothing typed: no save, unless a deleted set just emptied a saved session.
    if (!Object.keys(ex).length && !(old && old.ex && Object.keys(old.ex).length)) return;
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
  // Kinbar's plan is rebuilt from its recipe, so kept changes are saved there (plan/edits.js).
  const onPlan = () => !routine && !!(coach.prog() || {}).kinbar && !!(data.profile || {}).plan;
  async function doSwap(i, name) {
    flush();
    const x = plan[i];
    setSwapI(null);
    if (!x || !name) return;
    // In a live workout a swap is for today; End asks whether to keep it.
    const patch = live ? null
      : routine ? renameLift(data, routine.id, x.orig || x.n, name)
      : onPlan() ? addEdits(coach, [{ week: weekNow(data.profile.plan, todayIso), k, scope: 'on', op: 'swap', lift: x.n, n: name }])
      : swapPatch(coach, k, x, name);
    if (!live && !patch) return;
    setDrafts((all) => {
      const d = all[id];
      if (!d || !d[x.n] || name === x.n) return all;
      const nd = { ...d, [name]: d[x.n] };
      delete nd[x.n];
      return { ...all, [id]: nd };
    });
    setFlash('');
    if (live) await writeEd(opSwap(listOf(plan, saved && saved.ed), i, name));
    else await store.putProfile(patch);
  }

  // Save today's lift list on the live session (after any typing is saved).
  async function writeEd(list) {
    flush();
    const cur = store.get().sessions[id];
    if (!cur) return;
    await store.putSession(id, { ...cur, ed: { list } });
  }

  // Move a lift. In a live workout: today only (End asks to keep it). Otherwise the plan or
  // routine changes right away, with Undo.
  async function moveLift(from, to) {
    if (from === to) return;
    const x = plan[from];
    if (!x) return;
    if (live) {
      await writeEd(opMove(listOf(plan, saved && saved.ed), from, to));
      return true;
    }
    const patch = reorderPatch(coach, data, k, coach.wkOf(coach.vW()), rawPlan, from, to);
    if (!patch) return;
    const undo = undoOf(data.profile, patch);
    await store.putProfile(patch);
    toast.show(`Saved. ${x.n} is ${ordinal(to + 1)}`, 'Undo', async () => {
      toast.hide();
      await store.putProfile(undo);
    });
    return true;
  }
  const canMove = plan.length > 1 && (live || !(saved && saved.ed));

  // + in focus: the picked lifts go right after the one you're on, so you do them next.
  async function addLifts(names) {
    setAddOpen(false);
    const list = Array.isArray(names) ? names : [names];
    if (!live || !list.length) return;
    await writeEd(opAdd(listOf(plan, saved && saved.ed), page, list));
    const first = list.find((n) => !plan.some((x) => x.n === n));
    if (first) toast.show(`${first} is up next`);
  }

  // ---------- one day screen (2026-12-06) ----------
  // The lift island: in a workout the change is for today (End asks to keep it); outside a
  // workout it changes the plan or routine for good.
  const isLiveEdit = live;
  const islandX = liftI != null ? plan[liftI] : null;
  const ref = islandX && !isLiveEdit ? liftRef(coach, data, k, islandX) : null;
  const islandLift = islandX ? (isLiveEdit ? { n: islandX.n, sets: islandX.sets || 1, reps: islandX.reps } : ref ? ref.lift : null) : null;
  async function liftStep(f, dir) {
    if (!islandX || !islandLift) return;
    const cur = islandLift[f];
    const v = f === 'sets' ? +cur + dir : stepReps(cur, dir);
    if (!v || (f === 'sets' && (v < 1 || v > 10))) return;
    tap();
    if (isLiveEdit) {
      await writeEd(opTarget(listOf(plan, saved && saved.ed), liftI, f, v));
      return;
    }
    if (!ref) return;
    const patch = liftFieldPatch(coach, data, k, ref, f, v);
    if (patch) await store.putProfile(patch);
  }
  async function liftRemove() {
    if (!islandX) return;
    const i = liftI;
    const x = islandX;
    setLiftI(null);
    tap();
    if (isLiveEdit) {
      const before = listOf(plan, saved && saved.ed);
      await writeEd(opRemove(before, i));
      toast.show(`${x.n} is out for today`, 'Undo', async () => {
        toast.hide();
        await writeEd(before);
      });
      return;
    }
    if (!ref) return;
    const patch = liftRemovePatch(coach, data, k, ref);
    if (!patch) return;
    const undo = undoOf(data.profile, patch);
    await store.putProfile(patch);
    toast.show(`Removed ${x.n}`, 'Undo', async () => {
      toast.hide();
      await store.putProfile(undo);
    });
  }
  // + Add exercise under the list: at the end of today's workout, or of the day for good.
  async function addToList(names) {
    setAddDay(false);
    const list = (Array.isArray(names) ? names : [names]).filter(Boolean);
    if (!list.length) return;
    flush();
    if (live) {
      await writeEd(opAdd(listOf(plan, saved && saved.ed), plan.length - 1, list));
      return;
    }
    await addToDay(store, () => {
      const c = createCoach({ now });
      c.set({ data: store.get(), view: { tab: 'today', date: todayIso, k, W: null } });
      return c;
    }, k, list);
    toast.show(list.length === 1 ? `${list[0]} added to ${dn}` : `${list.length} lifts added to ${dn}`);
  }

  // Swipe left or right on the day screen for the next or previous day (programs only).
  const swipeDays = routine ? [] : liftDays(coach, peek || coach.curW());
  const dayIdx = Math.max(0, swipeDays.findIndex((d) => d.k === k));
  const flipRef = useRef(null);
  const dayAnim = useRef(new Animated.Value(0)).current;
  flipRef.current = (dir) => {
    if (swipeDays.length < 2 || dragging) return;
    const nk = swipeDays[(dayIdx + dir + swipeDays.length) % swipeDays.length].k;
    tap();
    pickDay(nk);
    // The new day slides in from the side you swiped toward.
    dayAnim.setValue(dir);
    Animated.timing(dayAnim, { toValue: 0, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  };
  const dayAnimStyle = {
    opacity: dayAnim.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.2, 1, 0.2] }),
    transform: [{ translateX: dayAnim.interpolate({ inputRange: [-1, 1], outputRange: [-48, 48] }) }],
  };
  // Sideways swipes flip the days here, so the tab pager holds still.
  const swipeable = swipeDays.length > 1;
  useEffect(() => (swipeable ? lockPager() : undefined), [swipeable]);
  const swipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 1.8,
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dx) > 60 && flipRef.current) flipRef.current(g.dx < 0 ? 1 : -1);
      },
      onPanResponderTerminationRequest: () => true,
    }),
  ).current;

  // Back after a break: about 10 days off asks once whether to ease back in.
  const brk = !routine && !live && !peek && !backDone ? breakSince(coach) : null;
  async function backAnswer(ease) {
    setBackDone(true);
    if (!brk) return;
    await store.putProfile(ease ? easeBackPatch(coach, brk.last) : { backAt: brk.last });
    if (ease) setFlash('This week runs lighter to ease you back in.');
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
    else if (a === 'deload') {
      // Weights typed or unlogged at the other weight would hide the change: sets not
      // logged yet go back to the coach's number.
      flush();
      const n = c.x.n;
      setPend((m) => Object.fromEntries(Object.entries(m).filter(([p]) => !p.startsWith(`${key}|`))));
      setDrafts((all) => {
        const rows = ((all[id] || {})[n] || []).map((d, j) => (c.rows[j] && c.rows[j].done ? d : undefined));
        while (rows.length && !rows[rows.length - 1]) rows.pop();
        return { ...all, [id]: { ...(all[id] || {}), [n]: rows } };
      });
      setEdit(null);
      setDeloadNow((m) => ({ ...m, [key]: !dlMap[key] }));
    }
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
    setLiftI(null);
    setPickedK(k2);
    setArmed(null);
    setFlash('');
  }

  async function start() {
    flush();
    setFlash('');
    // A routine finished today (before routines moved their runs at End) starts as a new
    // workout with nothing logged; the finished run moves to its own key. Program days keep
    // reopening today's session (Start workout again = carry on).
    if (routine && saved && saved.end && !saved.live) {
      await store.putSession(againId(data.sessions, id), saved);
      await store.delSession(id);
      setExtras((all) => ({ ...all, [id]: {} }));
      setPend({});
      setSel({});
      setLogged(null);
      coach.set({ data: store.get() });
    }
    await startWorkout(store, coach, now());
  }

  // End week N from the ··· menu (Nheil, 2026-12-10): tap twice; Undo on the toast.
  async function endWeekNow() {
    const m = endWeekMenu(coach);
    if (!m) return;
    if (armed !== 'endw') {
      setArmed('endw');
      return;
    }
    setArmed(null);
    setMenuOpen(false);
    flush();
    const r = endWeekPatch(coach, m.W);
    await store.putProfile(r.patch);
    coach.set({ data: store.get() });
    setPickedK(coach.nextDay());
    toast.show(r.msg, 'Undo', async () => {
      await store.putProfile(reopenWeekPatch(coach, m.W).patch);
      coach.set({ data: store.get() });
    });
  }

  const endedKey = useRef(null); // where End saved the workout
  async function end() {
    if (armed !== 'end') {
      setArmed('end');
      return;
    }
    setArmed(null);
    clearTimeout(timer.current);
    timer.current = null;
    rest.stop(); // the rest timer ends with the workout (Nheil, 2026-12-09)
    const ex = collectEx(coach, cards);
    let d = saved;
    if (Object.keys(ex).length) d = coach.sessionDoc(ex)[1];
    clearDraft();
    // What changed today (swaps, added lifts, order, extra sets), for the keep island.
    const p0 = coach.prog();
    const fixedSets = !routine && !!(p0.ppl || p0.periodize); // 15-week plans set sets per week
    const ch0 = live
      ? changesFor(rawPlan, plan, (n) => ((d && d.ex && d.ex[n]) || []).length, (n) => fixedSets || !!backoff[id + '|' + n] || !!dlMap[id + '|' + n], saved && saved.ed)
      : { rows: [] };
    const ch = live && onPlan() ? planKeep(ch0) : ch0;
    const askKeep = ch.rows.length > 0 && !(routine && routine.temp);
    toast.hide();
    if (askKeep) setKeep({ rows: ch.rows, final: ch.final, wk: coach.wkOf(coach.vW()), title: `Keep these for next ${dn}?` });
    if (!d) return;
    const ended = endDoc(d, now());
    endedKey.current = id;
    if (ended && routine && !routine.temp) {
      // Routines repeat any time (Nheil, 2026-12-09): the finished run gets its own key and
      // stays in History, so the routine is ready again at once with nothing logged.
      endedKey.current = againId(store.get().sessions, id);
      await store.putSession(endedKey.current, ended);
      await store.delSession(id);
      setExtras((all) => ({ ...all, [id]: {} }));
      setPend({});
      setSel({});
      setLogged(null);
    } else if (ended) await store.putSession(id, ended);
    else await store.delSession(id);
    // The finish summary (launch look): shown over the overview until Done.
    if (ended) {
      const fm = finishModel(coach, data, id, ended, setsTotal);
      // The week's last workout: a "Week N done" card on the finish screen (Nheil, 2026-12-10).
      if (fm && !routine) {
        coach.set({ data: store.get() });
        fm.week = weekDoneModel(coach, coach.sW(ended));
      }
      if (fm && !routine && p0.kinbar) fm.why = whyChanged(coach, ended.ex, ended.lite);
      setFinish(fm);
    }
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
  function goPage(p, animated = true) {
    setPage(p);
    if (pager.current) pager.current.scrollTo({ x: p * pageW, animated });
  }

  // ☰ chip / hold the name: the page zooms out to a list of today's lifts. Drag to change
  // the order, tap one to jump to it. Closing zooms back in on the lift you were doing.
  const listAnim = useRef(new Animated.Value(0)).current;
  const listMoved = useRef(false);
  const [tipDone, setTipDone] = useState(false);
  function doneTip() {
    if (tipDone) return;
    setTipDone(true);
    if (!(data.profile && data.profile.tipReorder)) store.putProfile({ tipReorder: true });
  }
  function openList() {
    tap();
    flush();
    setArmed(null);
    if (tipShown) doneTip();
    listMoved.current = false;
    setListOpen(true);
    listAnim.setValue(0);
    Animated.timing(listAnim, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }
  function closeList(jump) {
    const p = jump != null ? jump : page;
    setListOpen(false);
    setDragging(false);
    setTimeout(() => goPage(p, false), 0);
    if (jump == null && listMoved.current && cards[p + 1]) toast.show(`${cards[p + 1].x.n} is up next`);
  }
  async function moveInList(from, to) {
    const ok = await moveLift(from, to);
    if (!ok) return;
    listMoved.current = true;
    // Stay on the lift you were doing, wherever it moved to.
    setPage((p) => (from === p ? to : from < p && to >= p ? p - 1 : from > p && to <= p ? p + 1 : p));
  }

  // The mini bar draws its progress line from this.
  useEffect(() => {
    setFocusProgress(live ? { id, done: setsDone, total: setsTotal } : null);
  }, [live, id, setsDone, setsTotal]);

  // Start → a 2-second countdown over the focus view, then the exercises fade and rise in.
  const [cd, setCd] = useState(0); // 2, 1, then 0 (done)
  const [cdShown, setCdShown] = useState(false);
  // Fresh animation values each time focus opens, so nothing from a closed view lingers.
  const { cdBar, cdFade, enter, cdSweep, cdPop, cdIn } = useMemo(
    () => ({ cdBar: new Animated.Value(1), cdFade: new Animated.Value(0), enter: new Animated.Value(1), cdSweep: new Animated.Value(0), cdPop: new Animated.Value(1), cdIn: new Animated.Value(1) }),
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
    cdSweep.setValue(0);
    cdIn.setValue(0);
    enter.setValue(0);
    tap();
    // A moving meter (Nheil, 2026-12-09): the ring eases in, a lime arc with a bright head
    // sweeps round once over the 2 seconds, and each number pops in.
    const pop = () => {
      cdPop.setValue(0);
      Animated.spring(cdPop, { toValue: 1, friction: 6, tension: 140, useNativeDriver: true }).start();
    };
    pop();
    Animated.timing(cdIn, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    Animated.timing(cdBar, { toValue: 0, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }).start();
    Animated.timing(cdSweep, { toValue: 1, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: false }).start();
    const h1 = setTimeout(() => {
      setCd(1);
      pop();
      tap();
    }, 1000);
    const h2 = setTimeout(() => {
      countdownPlayed(cdNow);
      setCd(0);
      pop();
      tap();
      Animated.parallel([
        Animated.timing(cdFade, { toValue: 0, duration: 520, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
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
      cdSweep.stopAnimation();
      cdFade.stopAnimation();
      enter.stopAnimation();
      setCd(0);
      setCdShown(false);
    };
  }, [focus.open, focus.cd]); // eslint-disable-line react-hooks/exhaustive-deps

  // The one-time tip (first workout only): the ☰ chip glows and an island explains it.
  const tipShown = !LIST_MODE() && focusShown && live && !cdShown && !listOpen && !addOpen && plan.length > 1 && !tipDone && !(data.profile && data.profile.tipReorder);

  async function startFocus() {
    openFocus({ countdown: true, page: 0 });
    await start();
  }
  // Start asks "How do you feel today?" once a day (launch look, 2026-12-09), then goes.
  const [feelOpen, setFeelOpen] = useState(false);
  function beginStart() {
    flush();
    if (!focusNow().open && shouldAskFeel(coach, data.profile, todayIso, !!routine)) setFeelOpen(true);
    else startFocus();
  }
  async function feelAnswer(v) {
    setFeelOpen(false);
    await store.putProfile(v ? feelPatch(todayIso, v) : { feelSkip: todayIso });
    // The coach reads readiness for today's targets from the saved profile.
    coach.set({ data: store.get() });
    await startFocus();
  }
  // Play on a routine or Start on the Workout home: begin right away.
  useEffect(() => {
    if (autoStart && !live && plan.some((z) => !z.skip)) beginStart();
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

  // The keep island's answers. Keep writes today's list into the plan (or routine) and the
  // session drops its edits; Just today leaves the plan as it was.
  async function keepChanges(yes) {
    const kp = keep;
    setKeep(null);
    if (!kp || !yes) return;
    const patch = onPlan() ? addEdits(coach, keepEdits(kp.final, weekNow(data.profile.plan, todayIso), k)) : keepPatch(coach, data, k, kp.wk, kp.final, kp.rows);
    if (patch) await store.putProfile(patch);
    const sid = endedKey.current || id; // a routine run moved to its own key at End
    const cur = store.get().sessions[sid];
    if (cur && cur.ed) {
      const doc = { ...cur };
      delete doc.ed;
      await store.putSession(sid, doc);
    }
    setFlash((f) => (f ? `${f} · changes kept for next time` : 'Changes kept for next time'));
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
  // No colour bloom in the launch look (Nheil, 2026-12-08: "no more colour bloom").
  const glow = () => null;

  const swapSheet = (
    <>
    <SwapSheet
      coach={coach}
      x={swapI != null ? plan[swapI] : null}
      dayName={dn}
      today={live}
      visible={swapI != null && !!plan[swapI]}
      onClose={() => setSwapI(null)}
      onSwap={(name) => doSwap(swapI, name)}
    />
    <CuesSheet coach={coach} name={cuesFor} note={((data.profile || {}).liftNotes || {})[cuesFor] || ''} onClose={() => setCuesFor(null)} onNote={(text) => store.putProfile({ liftNotes: { ...((data.profile || {}).liftNotes || {}), [cuesFor]: text } })} />
    </>
  );

  // ---------- one-tap logging (launch look, 2026-12-09) ----------
  // Each set is pre-filled (typed value, else the coach's suggestion); Log set writes it in
  // one tap. −/+ and typing change a pending value that is only saved on Log set, so a
  // set never counts as done until you log it.
  const [sel, setSel] = useState({}); // lift name -> set picked with a chip
  const [pend, setPend] = useState({}); // "<session>|<lift>|<set>" -> { w, r }
  const [logged, setLogged] = useState(null); // { n, k, w, r, e, best, vs }: the card after Log set
  // Last time: on Kinbar's plan, the last time you did this same day (its days differ on purpose).
  const lastOf = (n) => {
    const p = coach.prog() || {};
    return p.kinbar ? lastSameDay(coach.__data().sessions, coach.__view().k, n, id, todayIso) : coach.lastFor(n, id, todayIso);
  };
  const [tableOpen, setTableOpen] = useState({}); // lift name -> set details unfolded
  const [dialHold, setDialHold] = useState(false);
  const [edit, setEdit] = useState(null); // focus list: { i, k, f, fresh } the cell on the keypad
  const [loggedVis, setLoggedVis] = useState(false); // the floating set-logged card
  useEffect(() => {
    if (!logged) return undefined;
    setLoggedVis(true);
    const h = setTimeout(() => setLoggedVis(false), LIST_MODE() ? NOTE_MS : logged.best ? 6000 : 4000);
    return () => clearTimeout(h);
  }, [logged]); // a finger on the weight dial: no paging
  const selOf = (c) => {
    const s = sel[c.x.n];
    return s != null && c.rows[s] ? s : nextSet(c);
  };
  const pendKey = (c, k) => `${id}|${c.x.n}|${k}`;
  const valOf = (c, row) => pend[pendKey(c, row.k)] || prefill(row);
  function setVal(c, k, v) {
    setPend((m) => ({ ...m, [pendKey(c, k)]: v }));
    setLogged(null);
  }
  function pickSet(c, k) {
    setSel((m) => ({ ...m, [c.x.n]: k }));
    setLogged(null);
  }
  // Delete set (Nheil, 2026-12-10): tap a logged set, then Delete set. The whole set goes
  // (4 sets become 3, later sets move up), and the coach refills what's left from the sets
  // still logged. Undo on the island puts every set back as it was.
  function setRows(n, rows, extra) {
    setDrafts((all) => ({ ...all, [id]: { ...(all[id] || {}), [n]: rows } }));
    setExtras((all) => ({ ...all, [id]: { ...(all[id] || {}), [n]: extra } }));
  }
  async function deleteSet(c, k) {
    const row = c.rows[k];
    if (!row || !row.done) return;
    const n = c.x.n;
    const before = c.rows.map((r) => ({ w: r.w, r: r.r, e: r.e }));
    const only = c.rows.length < 2; // a lift's only set is cleared, not removed
    const after = only ? [{ w: '', r: '', e: '' }] : before.filter((_, j) => j !== k);
    const ex0 = (extras[id] && extras[id][n]) || 0;
    tap();
    clearTimeout(timer.current);
    timer.current = null;
    setPend((m) => {
      const nm = {};
      for (const [key, v] of Object.entries(m)) if (!key.startsWith(`${id}|${n}|`)) nm[key] = v;
      return nm;
    });
    setSel((m) => ({ ...m, [n]: undefined }));
    setLogged(null);
    const cur = store.get().sessions[id];
    if (live && cur) {
      // In a live workout the set count is today's edit, saved on the session with the
      // sets themselves, so the deleted set stays gone after a restart.
      const rows2 = only ? [] : c.rows.filter((_, j) => j !== k).map((r, j) => ({ ...r, k: j }));
      const sets = collectEx(coach, [{ ...c, rows: rows2 }])[n] || [];
      const ex = { ...(cur.ex || {}) };
      if (sets.length) ex[n] = sets;
      else delete ex[n];
      setRows(n, after, 0);
      await store.putSession(id, { ...cur, ex, ed: { list: opTarget(listOf(plan, cur.ed), c.i, 'sets', after.length) } });
      toast.show(`Set ${row.label} deleted`, 'Undo', async () => {
        setRows(n, before, ex0);
        await store.putSession(id, { ...store.get().sessions[id], ex: cur.ex, ed: cur.ed });
      });
      return;
    }
    setRows(n, after, only ? ex0 : ex0 - 1);
    timer.current = setTimeout(autosave, AUTOSAVE_MS);
    toast.show(`Set ${row.label} deleted`, 'Undo', () => {
      setRows(n, before, ex0);
      clearTimeout(timer.current);
      timer.current = setTimeout(autosave, AUTOSAVE_MS);
    });
  }
  // Unlog: the set goes back to not done, its numbers kept ready to log again.
  function unlogSet(c, k) {
    const row = c.rows[k];
    if (!row || !row.done) return;
    tap();
    setPend((m) => ({ ...m, [pendKey(c, k)]: { w: String(row.w !== '' ? row.w : row.phW), r: String(row.r), e: String(row.e || '') } }));
    onType(c.x.n, k, 'r', '');
    onType(c.x.n, k, 'e', '');
    setLogged(null);
    if (restT.i === c.i && restT.k === k) rest.stop(); // the rest this set started
    toast.show(`Set ${row.label} unlogged`, undefined, undefined, NOTE_MS);
  }
  function logSet(c, k) {
    const row = c.rows[k];
    if (!row) return;
    const typed = valOf(c, row);
    // A blank (or half-typed) RPE is logged as the recommended one shown in grey.
    const v = LIST_MODE() ? { ...typed, e: rpeOk(typed.e) || rpeOk(row.phE) } : typed;
    if (!(+v.r > 0)) {
      toast.show('Add reps first');
      return;
    }
    if (v.w === '' && !row.phW) {
      toast.show('Enter a weight first (0 for body weight)');
      return;
    }
    const w = v.w !== '' ? v.w : row.phW;
    // NEW BEST on this set, against every earlier workout and today's earlier sets.
    const earlier = c.rows.filter((r2) => r2.done && r2.k !== k).map((r2) => ({ w: r2.w !== '' ? r2.w : r2.phW, r: r2.r, e: r2.e }));
    const best = setBest(coach, data, id, c.x.n, todayIso, { w, r: v.r, e: LIST_MODE() ? rpeOk(typed.e) : v.e }, earlier); // a filled-in RPE never makes a best
    hapticLogged(!!best);
    onType(c.x.n, k, 'w', w);
    onType(c.x.n, k, 'r', v.r);
    if (!row.done) onSetDone(c.i, k, 'r', v.r);
    // RPE (optional) after the reps, so the rest length adapts to it like the HTML app.
    if ((v.e || '') !== (row.e || '')) {
      onType(c.x.n, k, 'e', v.e || '');
      // Only an RPE you typed changes the rest length.
      if (v.e && (!LIST_MODE() || rpeOk(typed.e))) onSetDone(c.i, k, 'e', v.e);
    }
    setPend((m) => {
      const nm = { ...m };
      delete nm[pendKey(c, k)];
      return nm;
    });
    setSel((m) => ({ ...m, [c.x.n]: undefined }));
    toast.hide();
    setLogged({ n: c.x.n, k, w, r: v.r, e: v.e || '', best, vs: (c.planned && vsTarget(row, w, v.r, u)) || vsLast(lastOf(c.x.n), k, w, v.r, u) });
  }
  function renderCard(c, n) {
    if (c.skipped) {
      return (
        <View testID={`card-${c.i}`} style={{ gap: t.space.sm }}>
          <Text variant="hero" tone="muted" accessibilityRole="header" style={{ fontSize: 28, lineHeight: 32 }}>{c.x.n}</Text>
          <CardNote kind="pain" text={c.x.pain} action="Do it anyway" onAction={() => painOverride(c.x)} testID={`pain-${c.i}`} />
        </View>
      );
    }
    const k = selOf(c);
    const row = k >= 0 ? c.rows[k] : null;
    const val = row ? valOf(c, row) : null;
    const isLogged = !!(logged && logged.n === c.x.n && c.rows[logged.k]);
    const last = coach.lastFor(c.x.n, id, todayIso);
    const lastSet = last && last.sets ? last.sets[k >= 0 ? k : 0] || last.sets[0] : null;
    const sub = !row
      ? `All ${c.rows.length} sets done`
      : isLogged && resting && !row.done
      ? `Set ${row.label} of ${c.rows.length} · rest first`
      : `Set ${row.label} of ${c.rows.length} · ${c.target}`;
    const hold = plan.length > 1 ? openList : undefined;
    return (
      <View testID={`card-${c.i}`}>
        {hold ? (
          // Hold the name: a shortcut to the list of today's lifts (same as the ☰ chip).
          <Pressable onLongPress={hold} delayLongPress={450} accessibilityRole="header" accessibilityHint="Hold to see all of today's lifts" testID={`name-${c.i}`}>
            <Text variant="hero" style={{ fontSize: 28, lineHeight: 32 }}>{c.x.n}</Text>
          </Pressable>
        ) : (
          <Text variant="hero" accessibilityRole="header" style={{ fontSize: 28, lineHeight: 32 }}>{c.x.n}</Text>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4, minHeight: 32 }}>
          <Text tone="muted" style={{ fontSize: 14, flex: 1 }} testID={`sub-${c.i}`}>
            {row && row.done && sel[c.x.n] === k ? `Set ${row.label} · logged ${row.w || row.phW} × ${row.r}${row.e ? ` @ ${row.e}` : ''}` : sub}
            {c.x.orig ? ` · swapped from ${c.x.orig}` : ''}
          </Text>
          {row && row.done && sel[c.x.n] === k ? (
            <Pressable
              onPress={() => deleteSet(c, k)}
              accessibilityRole="button"
              accessibilityLabel={`Delete set ${row.label}`}
              testID={`delete-set-${c.i}`}
              hitSlop={8}
              style={({ pressed }) => ({ height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: t.colors.danger, flexDirection: 'row', alignItems: 'center', gap: 5, opacity: pressed ? 0.6 : 1 })}
            >
              <Ionicons name="trash-outline" size={14} color={t.colors.danger} />
              <Text style={{ fontSize: 12, color: t.colors.danger }}>Delete set</Text>
            </Pressable>
          ) : null}
        </View>
        <ExerciseCard
          card={c}
          part="notes"
          onPlateau={() => plateauAction(c)}
          onPainOverride={() => painOverride(c.x)}
        />
        <View style={{ marginTop: 16 }}>
          <SetChips card={c} sel={k} unit={u} valOf={(r) => (r.done ? { w: r.w !== '' ? r.w : r.phW, r: r.r } : valOf(c, r))} onPick={(k2) => pickSet(c, k2)}
            onAdd={() =>
              setExtras((all) => {
                const e = { ...(all[id] || {}) };
                e[c.x.n] = (e[c.x.n] || 0) + 1;
                return { ...all, [id]: e };
              })
            }
          />
        </View>
        {row ? (
          <SetLogger
            key={`${c.x.n}|${k}`}
            card={c}
            k={k}
            val={val}
            unit={u}
            step={weightStep(coach, c.x.n)}
            lastW={lastSet && +lastSet.w > 0 ? +lastSet.w : null}
            width={pageW - 30}
            readyText={isLogged && !row.done ? `${u} · set ${row.label} is ready` : ''}
            rpeTarget={c.rows.length ? String(coach.rpeFor(c.x)) : ''}
            onVal={(v) => setVal(c, k, v)}
            onHold={setDialHold}
          />
        ) : null}
        {!row ? <LiftDone card={c} unit={u} sum={liftSummary(coach, data, id, c, todayIso)} /> : null}
        {/* Under the logger only the warm-up list and plate maths, folded behind one quiet
            link (Nheil, 2026-12-09: no extra set table in focus; sets are logged above).
            The old set table is kept only for the older screen tests (jest.setup.js). */}
        {legacyTable() ? (
          <ExerciseCard
            card={c}
            part="table"
            unit={u}
            color={color}
            wuDone={wuDone}
            onToggleWu={(key) => setWuDone((m) => ({ ...m, [key]: !m[key] }))}
            onType={onType}
            onSetDone={onSetDone}
            onAddSet={() =>
              setExtras((all) => {
                const e = { ...(all[id] || {}) };
                e[c.x.n] = (e[c.x.n] || 0) + 1;
                return { ...all, [id]: e };
              })
            }
          />
        ) : c.warm || (c.suggestion && c.suggestion.plates) ? (
          <>
            <Pressable
              onPress={() => {
                tap();
                setTableOpen((m) => ({ ...m, [c.x.n]: !m[c.x.n] }));
              }}
              accessibilityRole="button"
              accessibilityState={{ expanded: !!tableOpen[c.x.n] }}
              testID={`edit-sets-${c.i}`}
              style={{ marginTop: 56, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <Text tone="muted" style={{ fontSize: 14 }}>{c.warm ? 'Warm-ups and plates' : 'Plates'}</Text>
              <Ionicons name={tableOpen[c.x.n] ? 'chevron-up' : 'chevron-down'} size={14} color={t.colors.textMuted} />
            </Pressable>
            {tableOpen[c.x.n] ? (
              <ExerciseCard card={c} part="warm" unit={u} wuDone={wuDone} onToggleWu={(key) => setWuDone((m) => ({ ...m, [key]: !m[key] }))} />
            ) : null}
          </>
        ) : null}
      </View>
    );
  }

  // The one main button in the thumb zone: Log set → (rest pill) → Next lift → Finish.
  const curCard = cards[page];
  const curK = curCard && !curCard.skipped ? selOf(curCard) : -1;
  let action = null;
  if (focusShown && LIST_MODE() && !listOpen) {
    // Focus list: the ticks and the keypad log sets; the lime Finish shows once every set is in.
    if (live && !edit && setsTotal && setsDone >= setsTotal) {
      action = <GoButton size="lg" icon={null} label={armed === 'end' ? 'Tap again to finish' : 'Finish workout'} onPress={endFocus} testID="finish" />;
    }
  } else if (focusShown && curCard && !resting && !listOpen) {
    const nextCard = cards[page + 1];
    if (curK >= 0) {
      const row = curCard.rows[curK];
      const v = valOf(curCard, row);
      const w = v.w !== '' ? v.w : row.phW;
      action = (
        <GoButton
          size="lg"
          icon="checkmark"
          label={`${row.done ? 'Update' : 'Log'} set ${row.label}`}
          detail={w !== '' || v.r !== '' ? `${w || '–'} × ${v.r || '–'}` : ''}
          onPress={() => logSet(curCard, curK)}
          buzz={false}
          testID="log-set"
        />
      );
    } else if (nextCard) {
      action = <GoButton size="lg" icon="arrow-forward" label={`Next: ${nextCard.x.n}`} onPress={() => goPage(page + 1)} testID="next-lift" />;
    } else if (live) {
      action = <GoButton size="lg" icon="flag" label={armed === 'end' ? 'Tap again to finish' : 'Finish workout'} onPress={endFocus} testID="finish" />;
    }
  }

  // Focus list (bento): keypad typing into the cell being edited.
  const editCard = edit ? cards.find((x) => x.i === edit.i) : null;
  const editRow = editCard ? editCard.rows[edit.k] : null;
  function editPatch(fn) {
    if (!editRow) return;
    const v = valOf(editCard, editRow);
    const want = fn(v[edit.f], v);
    const got = fitField(edit.f, want, v[edit.f]);
    if (got === v[edit.f] && got !== want) return; // a key that doesn't fit changes nothing
    setVal(editCard, edit.k, { ...v, [edit.f]: got });
    setEdit((e) => (e ? { ...e, fresh: false } : e));
  }
  // Close the number pad without logging. What you typed stays in the box.
  const closePad = () => setEdit(null);
  function editNext() {
    if (!editRow) return;
    const fi = ['w', 'r', 'e'].indexOf(edit.f);
    if (fi < 2) setEdit({ ...edit, f: ['w', 'r', 'e'][fi + 1], fresh: true });
    else if (editCard.rows[edit.k + 1]) setEdit({ i: edit.i, k: edit.k + 1, f: 'w', fresh: true });
    else setEdit(null);
  }
  function editDone() {
    if (editCard && editRow) logSet(editCard, edit.k);
    setEdit(null);
  }
  const volume = shown.reduce((n, cd) => n + cd.rows.filter((r) => r.done).reduce((a, r) => a + (+(r.w !== '' ? r.w : r.phW) || 0) * (+r.r || 0), 0), 0);
  const listView = focusShown && LIST_MODE() ? (
    <FocusList
      cards={cards}
      selOf={selOf}
      valOf={valOf}
      unit={u}
      lastFor={lastOf}
      onCues={(cd) => {
        tap();
        flush();
        setEdit(null);
        setCuesFor(cd.x.n);
      }}
      edit={edit}
      onAway={edit ? closePad : null}
      onEdit={(e) => {
        flush();
        setEdit(e);
      }}
      onLog={(cd, k) => {
        setEdit(null);
        // A logged set's green ✓ unlogs it, unless you've just edited it (then it saves the edit).
        if (cd.rows[k] && cd.rows[k].done && !pend[pendKey(cd, k)]) unlogSet(cd, k);
        else logSet(cd, k);
      }}
      onDelete={(cd, k) => deleteSet(cd, k)}
      onAddSet={(cd) =>
        setExtras((all) => {
          const e = { ...(all[id] || {}) };
          e[cd.x.n] = (e[cd.x.n] || 0) + 1;
          return { ...all, [id]: e };
        })
      }
      onSwap={(cd) => {
        tap();
        flush();
        setSwapI(cd.i);
      }}
      summary={[
        ['Time', live ? () => (
          <LiveClock coach={coach} start={saved.start} now={now}>
            {(clock) => <Text variant="stat" style={{ marginTop: t.space.xs }} testID="list-clock">{clock}</Text>}
          </LiveClock>
        ) : '—', 'list-time'],
        ['Volume', Math.round(volume).toLocaleString('en-US'), 'list-volume'],
        ['Sets', `${setsDone}/${setsTotal}`, 'list-sets'],
      ]}
      bottomPad={insets.bottom + (edit ? 380 : 140)}
      renderNotes={(cd) => <ExerciseCard card={cd} part="notes" onPlateau={() => plateauAction(cd)} onPainOverride={() => painOverride(cd.x)} />}
    />
  ) : null;

  // Entering the workout: the exercises fade in and slide up. Only translate and opacity
  // are animated, on the native driver, so it stays smooth on any phone (no live blur, no
  // scaling, which makes text soft).
  const enterStyle = {
    opacity: enter.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
    transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [56, 0] }) }],
  };

  const focusView = focusShown ? (
    <Modal visible transparent={false} animationType="fade" onRequestClose={edit ? closePad : listOpen ? () => closeList() : closeFocus} statusBarTranslucent supportedOrientations={['portrait']}>
      <View testID="focus" style={{ flex: 1, backgroundColor: t.colors.bg }}>
        {glow(0.55, 'glow-focus')}
        {/* Top bar: get out (the workout keeps going), the day and its clock, End. Rare and
            final actions sit up here, away from the thumb. */}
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
            style={({ pressed }) => ({ width: t.tap, height: t.tap, borderRadius: t.tap / 2, borderWidth: 1, borderColor: t.colors.line, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
          >
            <Ionicons name="close" size={22} color={t.colors.text} />
          </Pressable>
          {live ? <View style={{ width: t.tap }} /> : null}
          <View style={{ flex: 1, alignItems: 'center' }}>
            {LIST_MODE() ? <Text variant="bodyStrong" numberOfLines={1} testID="list-title">{dn}</Text> : <Text variant="eyebrow" tone="muted" numberOfLines={1}>{dn}</Text>}
            {LIST_MODE() ? null : live ? (
              <LiveClock coach={coach} start={saved.start} now={now}>
                {(clock) => (
                  <Text variant="figure" testID="live-clock" accessibilityLiveRegion="polite" accessibilityLabel={`Workout time ${clock}`} style={{ fontSize: 28, lineHeight: 32, fontVariant: ['tabular-nums'] }}>{clock}</Text>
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
                flush();
                setArmed(null);
                setAddOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={cards[page] ? `Add a lift after ${cards[page].x.n}` : 'Add a lift'}
              testID="focus-add"
              hitSlop={4}
              style={({ pressed }) => ({ width: t.tap, height: t.tap, borderRadius: t.tap / 2, borderWidth: 1, borderColor: t.colors.line, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
            >
              <Ionicons name="add" size={22} color={t.colors.text} />
            </Pressable>
          ) : null}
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
              style={({ pressed }) => ({ minWidth: t.tap, height: t.tap, paddingHorizontal: t.space.md, borderRadius: t.tap / 2, borderWidth: 1, borderColor: armed === 'end' ? t.colors.danger : t.colors.line, backgroundColor: armed === 'end' ? t.colors.danger : 'transparent', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
            >
              <Text variant="eyebrow" style={{ color: armed === 'end' ? t.colors.onDanger : t.colors.text }}>{armed === 'end' ? 'Sure?' : LIST_MODE() ? 'Finish' : 'End'}</Text>
            </Pressable>
          ) : (
            <View style={{ width: t.tap }} />
          )}
        </View>
        {/* Hairline progress: sets logged of sets planned, in the day's colour. */}
        <View accessible={false} style={{ height: 3, backgroundColor: t.colors.fill }}>
          <View testID="focus-progress" style={{ height: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2, width: `${setsTotal ? Math.round((setsDone / setsTotal) * 100) : 0}%`, backgroundColor: color }} />
        </View>

        <Animated.View style={[{ flex: 1 }, enterStyle]}>
          {listView || (
          <ScrollView
            ref={pager}
            horizontal
            pagingEnabled
            scrollEnabled={!dialHold}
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
                  contentContainerStyle={{ paddingHorizontal: t.space.xl, paddingTop: t.space.lg, paddingBottom: insets.bottom + 140, gap: t.space.lg }}
                  keyboardShouldPersistTaps="handled"
                  automaticallyAdjustKeyboardInsets
                  nestedScrollEnabled
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <ListChip n={n + 1} of={cards.length} color={color} glow={tipShown} onPress={plan.length > 1 ? openList : undefined} testID={`page-${n}`} />
                    {!c.skipped && c.canSwap && (live || !onPlan() || !isComp(c.x.n)) ? (
                      <CircleButton
                        icon="swap-horizontal"
                        size={46}
                        label={`Swap ${c.x.n}`}
                        testID={`swap-${c.i}`}
                        onPress={() => {
                          tap();
                          flush();
                          setSwapI(c.i);
                        }}
                      />
                    ) : null}
                  </View>
                  {renderCard(c, n)}
                  {last ? (
                    <View style={{ gap: t.space.md, paddingTop: t.space.lg }}>
                      {race ? (
                        <Text variant="eyebrow" testID="ghost-race">Ghost race: {race.win} won · {race.tie} tied · {race.lose} behind</Text>
                      ) : null}
                      {/* End workout lives on END and the Finish button only (no second pill here). */}
                      {live ? null : <OutlinePill label={`Save ${dn}`} onPress={saveNow} testID="save" height={52} />}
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
          )}
        </Animated.View>

        {/* A black strip behind the thumb-zone button so the page never shows through. */}
        {action || resting ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: insets.bottom + 104, backgroundColor: t.colors.bg }} /> : null}
        {action ? <View style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 16 }}>{action}</View> : null}
        {edit && editRow ? (
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
            <KeyPad
              label={`${editCard.x.n} · set ${editRow.label} · ${edit.f === 'w' ? u : edit.f === 'r' ? 'reps' : 'RPE'}`}
              value={String(valOf(editCard, editRow)[edit.f] || '')}
              plates={edit.f === 'w' && editCard.suggestion && editCard.suggestion.plates ? editCard.suggestion.plates : ''}
              step={edit.f === 'w' ? weightStep(coach, editCard.x.n) : edit.f === 'r' ? 1 : 0.5}
              onKey={(k) => editPatch((val) => keyInto(val, k, edit.fresh))}
              onStep={(dir) => editPatch((val) => stepField(edit.f, val || (edit.f === 'w' ? editRow.phW : ''), weightStep(coach, editCard.x.n), dir))}
              onNext={editNext}
              onDone={editDone}
              onClose={closePad}
              bottomInset={insets.bottom}
            />
          </View>
        ) : null}
        {edit ? null : <RestBar timer={rest} now={now} coach={coach} bottomInset={insets.bottom} />}
        {/* The set-logged card floats just above the thumb zone, so the reward is seen at
            once, then slides away after a few seconds. */}
        {(() => {
          const lc = LIST_MODE() && logged ? cards.find((x) => x.x.n === logged.n) : curCard;
          return loggedVis && logged && lc && !edit && logged.n === lc.x.n && lc.rows[logged.k] && !listOpen ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 16 + 72 + 12 + (resting && restView(restT, now()).why ? 22 : 0) }}>
            <LoggedCard card={lc} k={logged.k} w={logged.w} r={logged.r} vs={logged.vs} unit={u} rpe={logged.e} best={logged.best} style={{ marginTop: 0 }} />
          </View>
        ) : null;
        })()}

        {listOpen ? (
          <Animated.View
            testID="focus-list"
            style={{
              position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: t.colors.bg,
              opacity: listAnim,
              transform: [{ scale: listAnim.interpolate({ inputRange: [0, 1], outputRange: [1.06, 1] }) }],
            }}
          >
            {glow(0.35, undefined, false)}
            <ScrollView
              scrollEnabled={!dragging}
              contentContainerStyle={{ paddingHorizontal: t.space.xl, paddingTop: insets.top + t.space.lg, paddingBottom: insets.bottom + 120 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.md, minHeight: t.tap }}>
                <View style={{ flex: 1 }}>
                  <Text variant="eyebrow" style={{ color: t.colors.text }}>{dn} · order</Text>
                  <Text tone="muted" style={{ fontSize: 14, marginTop: 2 }}>{canMove ? 'Hold one to move it. Tap one to jump to it.' : 'Tap one to jump to it.'}</Text>
                </View>
              </View>
              <View style={{ marginTop: t.space.lg }}>
                <LiftOrder
                  header={false}
                  color={color}
                  canMove={canMove}
                  testID="focus-order"
                  items={cards.map((c, i) => {
                    const done = c.skipped ? 0 : c.rows.filter((r) => r.done).length;
                    const sets = c.skipped ? 0 : c.rows.length;
                    return {
                      key: c.x.n + '|' + i,
                      n: c.x.n,
                      dim: c.skipped,
                      done: sets > 0 && done === sets,
                      sub: c.skipped ? 'Skipped for pain' : i === page ? `${done} of ${sets} sets · you're here` : done ? `${done} of ${sets} sets` : `${sets} sets`,
                    };
                  })}
                  onMove={moveInList}
                  onDragging={setDragging}
                  onPress={(i) => {
                    tap();
                    closeList(i);
                  }}
                />
              </View>
            </ScrollView>
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 24, alignItems: 'center' }}>
              <Button label="Back to the workout" variant="outline" onPress={() => closeList()} testID="focus-list-close" style={{ alignSelf: 'center', borderRadius: t.radius.pill, borderColor: t.colors.text, backgroundColor: t.colors.bg }} />
            </View>
          </Animated.View>
        ) : null}

        <ToastIsland text={toast.toast && toast.toast.text} action={toast.toast && toast.toast.action} onAction={toast.toast && toast.toast.onAction} color={color} bottom={insets.bottom + (resting ? 112 : action ? 100 : 28)} />
        <TipIsland
          visible={tipShown}
          color={color}
          bottom={insets.bottom + (resting ? 112 : 28)}
          text={`Tap ☰ ${page + 1} of ${cards.length} to see all your lifts. Hold one to change the order. Or hold an exercise name.`}
          onDone={doneTip}
        />
        <ExercisePicker
          coach={coach}
          visible={addOpen}
          multi
          title={cards[page] ? `Add after ${cards[page].x.n}` : 'Add lifts'}
          extra={plan.map((x) => x.n)}
          onClose={() => setAddOpen(false)}
          onPick={addLifts}
        />

        {cdShown ? (
          <Animated.View testID="countdown" accessibilityLiveRegion="assertive" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: t.colors.bg, alignItems: 'center', justifyContent: 'center', opacity: cdFade }}>
            <Animated.View
              style={{
                width: 300, height: 300, alignItems: 'center', justifyContent: 'center',
                opacity: cdIn,
                // In: grows from 0.86. Out: keeps growing as it fades (cdFade 1 → 0).
                transform: [
                  { scale: cdIn.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) },
                  { scale: cdFade.interpolate({ inputRange: [0, 1], outputRange: [1.14, 1] }) },
                ],
              }}
            >
              <TickRing size={300} />
              <Svg width={300} height={300} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
                <AnimatedCircle
                  cx={150}
                  cy={150}
                  r={CD_R}
                  fill="none"
                  stroke={t.colors.accent}
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeDasharray={`${CD_LEN} ${CD_LEN}`}
                  strokeDashoffset={cdSweep.interpolate({ inputRange: [0, 1], outputRange: [CD_LEN, 0] })}
                />
              </Svg>
              {/* The meter's head: a lime dot riding the ring (native driver). */}
              <Animated.View
                pointerEvents="none"
                style={{ position: 'absolute', width: 300, height: 300, transform: [{ rotate: cdBar.interpolate({ inputRange: [0, 1], outputRange: ['360deg', '0deg'] }) }] }}
              >
                <View style={{ position: 'absolute', left: 150 - 7, top: 150 - CD_R - 7, width: 14, height: 14, borderRadius: 7, backgroundColor: t.colors.accent, boxShadow: '0 0 12px rgba(198,244,50,0.7)' }} />
              </Animated.View>
              <Animated.Text
                testID="countdown-n"
                style={{
                  position: 'absolute', ...t.type('big'), fontSize: 200, lineHeight: 220, color: t.colors.text,
                  opacity: cdPop.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
                  transform: [{ scale: cdPop.interpolate({ inputRange: [0, 1], outputRange: [1.35, 1] }) }],
                }}
              >
                {cd > 0 ? String(cd) : 'Go'}
              </Animated.Text>
            </Animated.View>
            <Text variant="eyebrow" tone="muted" style={{ marginTop: 48 }}>Starting</Text>
            <Text variant="hero" style={{ marginTop: 6 }}>{dn}</Text>
            {cards[0] && !cards[0].skipped ? (
              <Text tone="muted" style={{ fontSize: 14, marginTop: 8 }}>{`First up · ${cards[0].x.n}${cards[0].x.reps ? ` · ${cards[0].x.sets} × ${cards[0].x.reps}` : ''}`}</Text>
            ) : null}
          </Animated.View>
        ) : null}
        {swapSheet}
      </View>
    </Modal>
  ) : null;

  // Day screen header (2026-12-06).
  const allDays = coach.prog().days;
  const dayNo = Math.max(0, allDays.findIndex((d) => d.k === k));
  const canPeek = !routine && !live && hasWeeks(coach);
  const pillText = routine ? '' : weekPill(coach, peek || coach.curW());
  const bText = routine ? '' : blockText(coach, peek || coach.curW());
  const upNext = routine ? null : coach.nextDay();
  // Today's workout finished the week: say so, and what starts the next one.
  const dayWeekDone = !routine && saved && saved.end && !saved.live ? safeCall(() => weekDoneModel(coach, coach.sW(saved))) : null;
  const ewm = routine || live ? null : safeCall(() => endWeekMenu(coach));
  // The week strip shows the week of the day on screen (a finished week stays in view).
  const stripW = routine ? null : peek || safeCall(() => coach.vW()) || coach.curW();
  const stripDays = routine || !stripW ? [] : safeCall(() => liftDays(coach, stripW)) || [];
  const stripDone = stripDays.filter((d) => coach.doneThisWeek(d.k, stripW)).length;
  const upNextName = upNext ? (allDays.find((d) => d.k === upNext) || {}).n : '';
  const autoPlan = !routine && hasWeeks(coach);
  const st = routine || peek ? null : dayStatus(coach, k);
  const metaText = setsDone
    ? `${setsDone} of ${setsTotal} sets${saved && saved.dur ? ` · ${saved.dur} min` : ''}`
    : peek
    ? `Week ${coach.wkOf(peek)}${bText ? ` · ${bText}` : ''} · ${setsTotal} sets`
    : `${shown.length} lift${shown.length === 1 ? '' : 's'} · ${setsTotal} sets${st && st.long && !live ? ` · ${st.long}` : ''}`;
  const still = routine || peek || live ? '' : stillToDo(coach, k);

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.bg }}>
      {/* The day's plate colour glows behind the header, like Open's soft colour fields. */}
      {/* Corner bloom only during a live workout (Nheil, 2026-12-06). */}
      {live ? glow(1, 'glow-day') : null}
      <ScrollView
        testID="screen-Workout"
        style={{ flex: 1 }}
        scrollEnabled={!dragging}
        contentContainerStyle={{ paddingHorizontal: t.space.xl, paddingTop: insets.top + t.space.lg, paddingBottom: t.space.xxl + tabSpace + 80 + (resting && !focusShown ? 96 : 0), gap: t.space.xl }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top row: back, the week pill (tap to look ahead), readiness, ··· */}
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
              style={({ pressed }) => ({ height: t.tap, marginLeft: -6, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 2, opacity: pressed ? 0.6 : 1 })}
            >
              <Ionicons name="chevron-back" size={20} color={t.colors.textMuted} />
              <Text tone="muted" style={{ fontSize: 14 }}>Workout</Text>
            </Pressable>
          ) : null}
          <View style={{ flex: 1, flexDirection: 'row' }}>
            {routine ? (
              <Text variant="eyebrow" tone="muted" testID="week-line" numberOfLines={1}>{routineLine(data, k, todayIso)}</Text>
            ) : (
              <Pressable
                onPress={() => {
                  if (!canPeek) return;
                  tap();
                  setWeeksOpen((o) => !o);
                }}
                disabled={!canPeek}
                accessibilityRole={canPeek ? 'button' : 'text'}
                accessibilityLabel={canPeek ? `${pillText}. Look ahead at other weeks` : pillText}
                accessibilityState={canPeek ? { expanded: weeksOpen } : undefined}
                testID="week-pill"
                hitSlop={6}
                style={({ pressed }) => ({ minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: weeksOpen || peek ? t.colors.text : t.colors.lineSoft, opacity: pressed ? 0.6 : 1 })}
              >
                <Text variant="eyebrow" tone="muted" testID="week-line" numberOfLines={1}>{pillText}</Text>
                {canPeek ? <Ionicons name={weeksOpen ? 'chevron-up' : 'chevron-down'} size={14} color={t.colors.textMuted} /> : null}
              </Pressable>
            )}
          </View>
          {plan.length && !peek ? (
            <Pressable
              onPress={() => {
                tap();
                setRdOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={askReady ? 'How ready are you today?' : rchip ? rchip.text : 'Readiness'}
              testID="ready-open"
              hitSlop={4}
              style={({ pressed }) => ({ width: t.tap, height: t.tap, borderRadius: t.tap / 2, borderWidth: 1, borderColor: t.colors.line, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
            >
              {/* Readiness keeps its own button (Nheil, 2026-12-10). */}
              <Ionicons name="flash-outline" size={20} color={rchip || pains ? t.colors.text : t.colors.hint} />
              {pains ? <View style={{ position: 'absolute', top: 9, right: 9, width: 7, height: 7, borderRadius: 4, backgroundColor: t.colors.warn }} /> : null}
            </Pressable>
          ) : null}
          {peek || routine ? null : (
            <Pressable
              onPress={() => {
                tap();
                setMenuOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Plan options"
              testID="program-menu"
              hitSlop={4}
              style={({ pressed }) => ({ width: t.tap, height: t.tap, borderRadius: t.tap / 2, borderWidth: 1, borderColor: t.colors.line, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
            >
              <Ionicons name="ellipsis-horizontal" size={18} color={t.colors.text} />
            </Pressable>
          )}
        </View>

        {weeksOpen && canPeek ? (
          <WeekGrid
            groups={weekGrid(coach)}
            selectedW={peek || coach.curW()}
            onPick={(W) => {
              flush();
              setWeeksOpen(false);
              setLiftI(null);
              setPeekW(W === coach.curW() ? null : W);
            }}
          />
        ) : null}

        {/* The week at a glance (Nheil, 2026-12-10: progress and End week must be obvious):
            "Week 2 of 15 · 2 of 6 done", a bar per day (done lime, this day white; tap one to
            open it) and End week right there while days are left. */}
        {stripDays.length && !weeksOpen ? (
          <View testID="week-strip" style={{ marginTop: 28 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 }}>
              <Text style={{ flexShrink: 1 }} numberOfLines={1} testID="week-strip-text">
                <Text variant="figure" style={{ fontSize: 28, lineHeight: 32 }}>{coach.wkLabel(stripW)}</Text>
                <Text tone="muted" style={{ fontSize: 14 }}>{`  ${stripDone} of ${stripDays.length} done`}</Text>
              </Text>
              {ewm && ewm.W === stripW && !peek ? (
                <OutlinePill
                  label={armed === 'endw' ? 'Tap again to end' : 'End week'}
                  accessibilityLabel={`${ewm.title}. ${ewm.sub}`}
                  onPress={endWeekNow}
                  testID="strip-end-week"
                  height={44}
                  style={armed === 'endw' ? { borderColor: t.colors.danger, paddingHorizontal: 14 } : { paddingHorizontal: 14 }}
                />
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 5, marginTop: 10 }}>
              {stripDays.map((d) => {
                const done = !!coach.doneThisWeek(d.k, stripW);
                const on = d.k === k;
                return (
                  <Pressable
                    key={d.k}
                    onPress={() => {
                      if (on || live) return;
                      tap();
                      pickDay(d.k);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${d.n}${done ? ', done' : ''}${on ? ', open' : ''}`}
                    testID={`strip-${d.k}`}
                    hitSlop={{ top: 8, bottom: 8 }}
                    style={{ flex: 1, alignItems: 'center', minHeight: 44 }}
                  >
                    <View style={{ alignSelf: 'stretch', height: 6, borderRadius: 3, backgroundColor: done ? t.colors.accent : on ? t.colors.text : t.colors.fillOn }} />
                    <Text numberOfLines={1} style={{ fontSize: 12, marginTop: 6, color: on ? t.colors.text : done ? t.colors.accentText : t.colors.hint, fontWeight: on ? '600' : '400' }}>
                      {`${done ? '✓ ' : ''}${d.n}`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* The day, big. Swipe for the other days, or tap the name for the day cards. */}
        <Animated.View {...(swipeable ? swipe.panHandlers : null)} testID="day-body" style={[{ gap: t.space.xl }, dayAnimStyle]}>
        <View testID="day-head" style={{ gap: t.space.sm, marginTop: weeksOpen ? 0 : stripDays.length ? 24 : 40 }}>
          {!routine && swipeDays.length ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <Text variant="eyebrow" tone="muted" testID="day-line" numberOfLines={1} style={{ flexShrink: 1 }}>
                {`Day ${pad2(dayNo + 1)} of ${pad2(allDays.length)}${bText ? ` · ${bText}` : ''}`}
              </Text>
            </View>
          ) : null}
          <Pressable
            onPress={() => {
              if (routine) return;
              tap();
              setDayOpen((o) => !o);
            }}
            disabled={!!routine}
            accessibilityRole={routine ? 'header' : 'button'}
            accessibilityLabel={routine ? dn : `${dn}. Change day`}
            accessibilityState={routine ? undefined : { expanded: dayOpen }}
            testID="day-pick"
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: t.space.sm, alignSelf: 'flex-start', minHeight: t.tap, opacity: pressed ? 0.7 : 1 })}
          >
            <Text variant="hero" testID="day-title" style={{ fontSize: 28, lineHeight: 32 }}>{dn}</Text>
            {routine ? null : <Ionicons name={dayOpen ? 'chevron-up' : 'chevron-down'} size={22} color={t.colors.textMuted} style={{ marginTop: 8 }} />}
          </Pressable>
          {dayOpen && !routine ? (
            <DayCards
              days={swipeDays.map((d) => ({ k: d.k, n: d.n, i: allDays.findIndex((z) => z.k === d.k), status: peek ? '' : dayStatus(coach, d.k).text }))}
              selected={k}
              onPick={(k2) => {
                setDayOpen(false);
                pickDay(k2);
              }}
            />
          ) : null}
          {plan.length ? (
            <Text tone="muted" style={{ fontSize: 14 }} testID="meta-line">{metaText}</Text>
          ) : null}
          {still ? <Text variant="caption" tone="muted" testID="still-line">{still}</Text> : null}
        </View>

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

        {/* Looking ahead: that week's plan, view only, with what each lift was this week. */}
        {plan.length && peek ? (
          <View style={{ marginTop: t.space.sm }} testID="peek-list">
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
              <Text variant="eyebrow" style={{ color: t.colors.text }}>{`Week ${coach.wkOf(peek)} plan`}</Text>
              <Text variant="eyebrow" tone="muted">vs this week</Text>
            </View>
            {previewRows(coach, k, peek).map((r, i) => (
              <View key={r.n + i} testID={`peek-${i}`} accessible accessibilityLabel={`${i + 1}. ${r.n}, ${r.target}${r.was ? `, was ${r.was}` : ''}`} style={{ minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomWidth: 1, borderBottomColor: t.colors.border }}>
                <Text variant="heading" style={{ width: 26, color: t.colors.hint, fontVariant: ['tabular-nums'] }}>{pad2(i + 1)}</Text>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={{ fontSize: 16, lineHeight: 22, color: t.colors.text }}>{r.n}</Text>
                  <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: t.colors.textMuted }}>{r.was ? `${r.target} · was ${r.was}` : r.target}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {/* Your order: number, name with sets × reps, and a grip. Tap one to edit it in an
            island; hold one to move it. */}
        {plan.length && !peek ? (
          <View style={{ marginTop: t.space.sm }}>
            <LiftOrder
              color={color}
              canMove={canMove}
              header={false}
              testID="order"
              rowTestID={(i) => `ex-${i}`}
              items={cards.map((c) => {
                const done = c.skipped ? 0 : c.rows.filter((r) => r.done).length;
                const sets = c.skipped ? 0 : c.rows.length;
                return {
                  key: c.x.n + '|' + c.i,
                  n: c.x.n,
                  dim: c.skipped,
                  done: sets > 0 && done === sets,
                  sub: c.skipped ? 'Skipped for pain' : done ? `${done} of ${sets} sets` : shortTarget(c.x),
                };
              })}
              onMove={moveLift}
              onDragging={setDragging}
              onPress={(i) => {
                tap();
                flush();
                if (plan[i] && plan[i].skip) {
                  openFocus({ page: i });
                  return;
                }
                setLiftI(i);
              }}
            />
          </View>
        ) : null}
        {!peek ? (
          <Pressable
            onPress={() => {
              tap();
              flush();
              setAddDay(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={live ? 'Add an exercise to today' : `Add an exercise to ${dn}`}
            testID="day-add"
            style={({ pressed }) => ({ minHeight: t.tap, justifyContent: 'center', alignSelf: 'flex-start', marginTop: -t.space.md, opacity: pressed ? 0.6 : 1 })}
          >
            <Text variant="eyebrow" tone="muted">+ Add exercise</Text>
          </Pressable>
        ) : null}
        {plan.length && !peek && canMove ? (
          <Text variant="caption" style={{ color: t.colors.hint, textAlign: 'center', marginTop: -t.space.sm }}>Hold a lift to move it · tap to edit</Text>
        ) : null}
        {peek ? (
          <Button
            label={`Preview of week ${coach.wkOf(peek)} · Back to this week`}
            variant="outline"
            block
            onPress={() => {
              tap();
              setPeekW(null);
            }}
            testID="peek-back"
            style={{ ...pill, borderColor: t.colors.text }}
          />
        ) : null}

        </Animated.View>
      </ScrollView>
      {/* The main button stays in the thumb zone above the tab pill (launch look). */}
      {/* While live, the timer in the tab pill is the way back (no "Back to workout" button here). */}
      {!peek && !live && (canStart || canAgain) ? (
        <View testID="day-go" style={{ position: 'absolute', left: 16, right: 16, bottom: tabSpace + 4 + (resting ? 100 : 0) }}>
          {dayWeekDone ? (
            <Text tone="muted" style={{ fontSize: 14, textAlign: 'center', marginBottom: 12 }} testID="day-week-done">
              {`${dayWeekDone.label} · `}
              <Text style={{ fontSize: 14, color: t.colors.accentText }}>{dayWeekDone.next}</Text>
            </Text>
          ) : null}
          {canStart ? (
            <GoButton
              label={saved ? 'Start timing this workout' : !routine && upNext && upNext !== k && !liveAny ? `Start ${dn} instead` : 'Start workout'}
              onPress={beginStart}
              testID="start"
            />
          ) : canAgain ? (
            <OutlinePill label="Start workout again" onPress={beginStart} testID="start-again" height={52} style={{ backgroundColor: t.colors.bg }} />
          ) : null}
        </View>
      ) : null}
      {focusShown ? null : swapSheet}
      {focusShown ? null : (
        <ToastIsland text={toast.toast && toast.toast.text} action={toast.toast && toast.toast.action} onAction={toast.toast && toast.toast.onAction} color={color} bottom={tabSpace + 76} />
      )}
      <KeepIsland visible={!!keep && !focusShown} title={keep ? keep.title : ''} rows={keep ? keep.rows : []} color={color} onKeep={() => keepChanges(true)} onToday={() => keepChanges(false)} />
      <Sheet visible={menuOpen} onClose={() => { setMenuOpen(false); if (armed === 'endw') setArmed(null); }} title={routine ? dn : coach.prog().name ? String(coach.prog().name).replace(/ · 15-week blocks/, '') : 'Your plan'} testID="program-menu-sheet">
        <View>
          {(routine ? [] : [
            ['program-plans', 'Your plans', 'Switch or start a plan', 'plans'],
            ['program-advanced', 'Advanced', 'Blocks, RPE, rest', 'advanced'],
          ]).map(([id2, label, value, v]) => (
            <Pressable
              key={id2}
              onPress={() => {
                setMenuOpen(false);
                flush();
                openProgramView(v);
                nav.navigate('Program');
              }}
              accessibilityRole="button"
              accessibilityLabel={label}
              testID={id2}
              style={({ pressed }) => ({ minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', opacity: pressed ? 0.6 : 1 })}
            >
              <Text>{label}</Text>
              <Text tone="muted">{value} ›</Text>
            </Pressable>
          ))}
        </View>
      </Sheet>
      <LiftIsland
        lift={focusShown ? null : islandLift}
        eyebrow={islandX ? `Lift ${pad2(liftI + 1)} · ${isLiveEdit ? 'today only' : routine ? `every ${dn}` : `every ${dn}`}` : ''}
        note={isLiveEdit ? 'Changes are for today. End workout asks if you want to keep them.' : autoPlan ? 'Your plan still shifts sets and reps by block on its own.' : ''}
        onSets={(d) => liftStep('sets', d)}
        onReps={(d) => liftStep('reps', d)}
        onSwap={islandX && !islandX.extra && !islandX.added ? () => {
          const i = liftI;
          setLiftI(null);
          setSwapI(i);
        } : null}
        onRemove={liftRemove}
        onOpen={() => {
          const i = liftI;
          setLiftI(null);
          openFocus({ page: i });
        }}
        openLabel={live ? 'Go to this lift ›' : 'Log sets ›'}
        onClose={() => setLiftI(null)}
        bottom={tabSpace + 8}
      />
      <ExercisePicker
        coach={coach}
        visible={addDay && !focusShown}
        multi
        title={live ? 'Add to today' : `Add to ${dn}`}
        extra={plan.map((x) => x.n)}
        onClose={() => setAddDay(false)}
        onPick={addToList}
      />
      <BackIsland
        visible={!!brk && !keep && !focusShown}
        title="Pick up where you left off?"
        text={brk ? `It's been ${brk.days} days. You're on ${pillText.toLowerCase()}${upNextName ? `, ${upNextName} up next` : ''}. Ease back in makes this week lighter: about 60% weight and half the sets.` : ''}
        onEase={() => backAnswer(true)}
        onFull={() => backAnswer(false)}
      />
      <Sheet visible={keepOpen && !focusShown && !finish} onClose={() => keepAsRoutine(false)} title="Save as a routine?" testID="wk-save-sheet">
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
      {finish && !focusShown ? (
        <FinishView
          model={finish}
          week={finish.week}
          dayName={dn}
          next={
            routine
              ? { title: `Next ${dn}`, sub: 'Kinbar set your weights from today’s sets' }
              : upNextName
              ? { title: `${afterToday(coach, k, upNextName)} is up next`, sub: 'Kinbar set your weights from today’s sets' }
              : null
          }
          onDone={() => setFinish(null)}
        />
      ) : null}
      <FeelSheet visible={feelOpen && !focusShown} dayName={dn} onAnswer={feelAnswer} onSkip={() => feelAnswer(null)} lines={onPlan() ? () => roughLines(coach.fullPlan().filter((x) => !x.skip && !x.extra), (x) => (ruleWeight(coach, x) || {}).w, u) : null} />
      {focusView}
    </View>
  );
}

// "☰ 2 of 5" above the lift's name in focus: tap it to see all of today's lifts. It glows in
// the day's colour while the one-time tip points at it.
function ListChip({ n, of, color, glow, onPress, testID }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={`Exercise ${n} of ${of}${onPress ? '. Show all lifts' : ''}`}
      testID={testID}
      hitSlop={6}
      style={({ pressed }) => ({
        alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36, paddingLeft: 12, paddingRight: 14,
        borderRadius: 999, borderWidth: 1, borderColor: glow ? color : t.colors.line,
        ...(glow ? { boxShadow: `0 0 18px ${alpha(color, 0.55)}` } : null),
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Ionicons name="reorder-three-outline" size={16} color={t.colors.text} />
      <Text variant="eyebrow" style={{ color: t.colors.text }}>{`${n} of ${of}`}</Text>
    </Pressable>
  );
}

// The older screen tests type straight into the old set table; jest.setup.js turns it on
// with this global (the launch-look tests turn it off). The app never shows it.
const legacyTable = () => !!globalThis.__kinbarDetailsOpen;
// Focus as one list of set tables (bento, 2026-12-19). Older screen tests keep the paged
// one-lift focus through this flag (jest.setup.js); focuslist.test.js turns it off.
const LIST_MODE = () => !globalThis.__kinbarPagedFocus;
// "Set logged" and "Set unlogged" replace each other and stay 1 second (Nheil 2026-12-21).
const NOTE_MS = 1000;

// "<date>_r-<id>_2", "_3", …: where a finished routine run moves when it's started again.
function againId(sessions, id) {
  let n = 2;
  while (sessions[`${id}_${n}`]) n++;
  return `${id}_${n}`;
}

// The countdown's ring of 60 quiet ticks (every 5th one longer), drawn once; the lime
// arc and its head sweep over it.
const CD_R = 150 - 26;
const CD_LEN = 2 * Math.PI * CD_R;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const TickRing = React.memo(function TickRing({ size }) {
  const t = useTheme();
  const c = size / 2;
  const r1 = c - 4;
  return (
    <Svg width={size} height={size} style={{ position: 'absolute' }}>
      {Array.from({ length: 60 }, (_, i) => {
        const a = -Math.PI / 2 + (i / 60) * Math.PI * 2;
        const big = i % 5 === 0;
        const r2 = r1 - (big ? 16 : 9);
        return (
          <Line
            key={i}
            x1={c + Math.cos(a) * r1}
            y1={c + Math.sin(a) * r1}
            x2={c + Math.cos(a) * r2}
            y2={c + Math.sin(a) * r2}
            stroke="rgba(255,255,255,0.2)"
            strokeWidth={big ? 2 : 1.3}
            strokeLinecap="round"
          />
        );
      })}
    </Svg>
  );
});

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

// A lift's coach notes and its full set table. part 'notes': pain, plateau, "add weight"
// and PR chance notes (under the lift's name in focus). part 'table': the suggestion,
// warm-ups and every set as weight / reps / RPE fields, to fix a logged set or type one
// (under "All sets · edit"). Logged sets take the lime accent.
function ExerciseCard({ card, part, unit, color, wuDone, onToggleWu, onType, onSetDone, onAddSet, onPlateau, onPainOverride }) {
  const t = useTheme();
  const { x, rows, suggestion, needsFirstSet, warm, ghostLabel, plat, up, pr } = card;
  if (part === 'notes') {
    // The target line already says the plain percentage.
    const note = x.note && x.note !== `${x.pct}% of max` ? x.note : null;
    if (!x.pain && !plat && !up && !pr && !note) return null;
    return (
      <View style={{ gap: t.space.sm, marginTop: t.space.md }}>
        {note ? <Text variant="caption" tone="muted">{note}</Text> : null}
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
        {pr ? <CardNote kind="pr" title="PR chance:" text={pr.text.replace(/^PR chance: /, '')} testID={`pr-${card.i}`} /> : null}
      </View>
    );
  }
  if (part === 'warm') {
    return (
      <View style={{ gap: t.space.sm, marginTop: t.space.xs }}>
        {suggestion && suggestion.plates ? <Text tone="muted" testID={`plates-${card.i}`}>{`Load: ${suggestion.plates}`}</Text> : null}
        {warm ? <WarmUp warm={warm} unit={unit} done={wuDone} onToggle={onToggleWu} testID={`warm-${card.i}`} /> : null}
      </View>
    );
  }
  return (
    <View style={{ gap: t.space.sm, marginTop: t.space.sm }}>
      {ghostLabel ? <Text variant="caption" tone="muted">{`Ghost: ${ghostLabel}`}</Text> : null}
      {suggestion ? (
        <Text tone="muted" testID={`suggest-${card.i}`}>
          Suggested: <Text variant="bodyStrong">{suggestion.w} {unit} × {suggestion.reps}</Text>
          {suggestion.multi ? ' (per-set targets below)' : ''}
          {suggestion.plates ? <Text tone="muted">{'\n'}Load: {suggestion.plates}</Text> : null}
          {suggestion.why ? <Text tone="muted" testID={`why-${card.i}`}>{'\n'}{suggestion.why}</Text> : null}
        </Text>
      ) : needsFirstSet ? (
        <Text tone="muted">Log one set and the rest get weight suggestions.</Text>
      ) : null}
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
          <Text variant="bodyStrong" style={{ width: 28, paddingBottom: t.space.sm, color: row.done ? t.colors.accentText : t.colors.hint }}>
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
        <Text variant="eyebrow" tone="muted">+ Add set</Text>
      </Pressable>
    </View>
  );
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
