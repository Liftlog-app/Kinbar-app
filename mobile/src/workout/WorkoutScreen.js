import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { easeWeek } from '../program/plans';
import { Animated, AppState, Easing, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Button, CircleButton, GoButton, KeepIsland, OutlinePill, Sheet, Text, TipIsland, ToastIsland } from '../components';
import { ExercisePicker } from '../program/ExercisePicker';
import { applyEdits, changesFor, keepPatch, listOf, opAdd, opMove, opSwap, opTarget, ordinal, reorderPatch, undoOf } from './edits';
import { LiftOrder, useToast } from './LiftOrder';
import { tap, logged as hapticLogged } from '../device/haptics';
import { useData, useStore } from '../data';
import { createCoach } from '../coach';
import { cardModel, collectEx, endDoc, liveText, painKey, raceTotals, startWorkout, swapPatch, todayWeek, weekDoneModel, workoutDate } from './logic';
import { CardNote } from './coachParts';
import { GhostLine, SwapSheet, WarmUp } from './parts';
import { getRestTimer } from './appRest';
import { closeFocus, focusNow, openFocus, setFocusProgress, useFocus, useWorkoutDayRequest } from './nav';
import { isRoutineKey, keepRoutine, removeRoutine, renameLift, routineFor, routineKey } from '../routines/logic';
import { RoutinePage, RoutinesHome, makeRoutine } from '../routines/RoutinesHome';
import { TabHome } from './TabHome';
import { useStill } from './TabCards';
import { readyModel } from './tab';
import { Grow } from './Grow';
import { StartFx, useIntro } from './StartFx';
import { LogDock } from './LogDock';
import { useLand } from './land';
import { useStable } from '../onboard/parts';
import { logged } from '../home/lifts';
import { askHistory } from '../history/nav';
import { boxOf } from '../device/box';
import { PlanFlow } from '../plan/PlanFlow';
import { restView, useRestState } from './rest';
import { RestBar } from './RestBar';
import { LiftDone, LoggedCard, SetChips, SetLogger } from './FocusPage';
import { FocusList, KeyPad, fitField, keyInto, rpeOk, stepField } from './FocusList';
import { afterToday, finishModel, whyChanged, lastSameDay, liftSummary, nextSet, prefill, setBest, vsLast, vsTarget, weightStep } from './focusLog';
import { FinishView } from './FinishView';
import { isRough } from '../coach/today';
import { isBuilder } from '../program/builder';
import { CuesSheet } from './CuesSheet';
import { addEdits, weekNow } from '../plan/settings';
import { isComp, keepEdits, planKeep } from '../plan/edits';
import { NORMAL, ReadyPage, feelNow, feelPatch, shouldAskFeel } from './FeelSheet';
import { useNewDay } from '../device/newDay';
import { useKeepAwakeWhile } from '../device/keepAwake';
import { appNow } from '../device/clock';
import { Modal } from '../components/Modal';

const NOTHING = () => {}; // Back while the lime plays
const AUTOSAVE_MS = 1200; // same delay as the HTML app

// Workout tab (rebuild step S5): start the workout, log weight × reps @ RPE,
// see the next-weight suggestion and the workout clock, end the workout. Typed sets save
// automatically, like the HTML app. S6 adds the rest timer (starts when you enter reps),
// keeps the screen on during a workout or rest, and buzzes on presses. Warm-ups, plates,
// ghost race and swaps are S7. S8: the readiness check (lowers targets on a bad day, offers a
// PR set on a great one), plateau fixes (small jumps, back-off set, swap, deload) and
// pain-aware swaps with "Do it anyway". Deload, back-off and pain overrides last for this
// workout only and are not saved, as in the HTML app.
// The tab opens on your plan, the week and Free session (TabHome). Start asks how you are
// (readiness), then the workout opens over everything (WorkoutSession); there is no day page behind
// it. Home's Start / Continue and the tab bar timer open a day directly.
export function WorkoutScreen({ now = appNow, restTimer }) {
  const store = useStore();
  const { data } = useData();
  const nav = useNavigation();
  const onScreen = useIsFocused();
  useNewDay(now);
  const coach = useMemo(() => createCoach({ now }), [now]);
  coach.set({ data });
  const todayIso = coach.iso(coach.today());
  const focus = useFocus();
  // null = the tab itself; { plan, page } or { routine, add } = a page of it; { k, auto, at, under }
  // = a workout over the page it was opened from (auto: start it now, at: where the tap was).
  const [mode, setMode] = useState(null);
  const [covered, setCovered] = useState(false); // the workout hides the tab: nothing under it is drawn
  const [free, setFree] = useState(false); // the list of routines
  const n = useRef(0);
  const [flash, setFlash] = useState(''); // the last workout's result, on the tab's home
  const open = useStable((k, auto = false, at = null, onGo = null) => {
    setFlash('');
    setCovered(false);
    setMode((m) => ({ k, auto, at, onGo, n: ++n.current, under: m && m.k ? m.under : m }));
  });
  // Back into the workout that's running.
  const openLive = useStable((k, at = null, onGo = null) => {
    open(k, false, at, onGo);
    openFocus();
  });
  const openPage = useStable((page) => {
    setFlash('');
    setMode({ plan: true, page, n: ++n.current });
  });
  useWorkoutDayRequest((k, start, at, onGo) => (start || !at ? open(k, start, at, onGo) : openLive(k, at, onGo)), openPage);
  const live = coach.liveSess();
  useEffect(() => {
    if (!flash) return undefined;
    const h = setTimeout(() => setFlash(''), 8000);
    return () => clearTimeout(h);
  }, [flash]);
  // The workout that just ended: its day gets its tick on the tab before the week moves on.
  const [fresh, setFresh] = useState(null);
  const lastLive = useRef(null);
  if (live) lastLive.current = live[0];
  const back = useStable((msg) => {
    setMode(null);
    setCovered(false);
    setFlash(typeof msg === 'string' ? msg : '');
    const d = lastLive.current && store.get().sessions[lastLive.current];
    if (d && !d.live && logged(d)) setFresh(lastLive.current);
    lastLive.current = null;
  });
  // Closed before it started: the page you were on is still there.
  const cancel = useStable(() => setMode((m) => (m ? m.under : null)));
  const cover = useStable(() => {
    setCovered(true);
    if (mode && mode.onGo) mode.onGo();
  });
  // The workout is on its way out: the tab goes under it first.
  const reveal = useStable(() => {
    setMode((m) => (m ? { ...m, under: null } : m));
    setCovered(false);
  });
  const onFresh = useStable(() => setFresh(null));
  const onSee = useStable((id) => {
    askHistory({ id });
    nav.navigate('History');
  });
  const onFree = useStable(async () => {
    if (((data.profile || {}).routines || []).length) setFree(true);
    else setMode({ routine: await makeRoutine(data, store, true), add: true });
  });
  const onLive = useStable((_, at) => openLive(live[1].s, at));

  const k = mode && mode.k ? mode.k : focus.open && live ? live[1].s : null;
  const page = mode && mode.k ? mode.under : mode;
  const tab = () => {
    // Meet plan / Block plan from your plan; with your own program running, Your programs.
    if (page && page.plan) return <PlanFlow key={page.n || 'plan'} start={page.page} coach={coach} store={store} today={todayIso} onBack={back} onDay={(d) => (live && live[1].s === d ? openLive(d) : open(d, true))} />;
    if (page && page.routine) return <RoutinePage key={page.routine} coach={coach} data={data} store={store} id={page.routine} addFirst={page.add} todayIso={todayIso} onBack={back} onStart={(at) => open(routineKey(page.routine), true, at)} />;
    if (free) return <RoutinesHome data={data} store={store} todayIso={todayIso} live={live} onBack={() => setFree(false)} onSession={open} onRoutine={(id, add) => setMode({ routine: id, add: !!add })} onLive={() => openLive(live[1].s)} />;
    return <TabHome coach={coach} data={data} store={store} now={now} front={onScreen && !k} flash={flash} fresh={fresh} onFresh={onFresh} onSession={open} onLive={onLive} onPage={openPage} onSee={onSee} onFree={onFree} />;
  };
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {k && covered ? null : (
        <View style={{ flex: 1 }} accessibilityElementsHidden={!!k} importantForAccessibility={k ? 'no-hide-descendants' : 'auto'}>{tab()}</View>
      )}
      {k ? <WorkoutSession key={(mode && mode.n) || 'live'} now={now} restTimer={restTimer} startK={k} autoStart={!!(mode && mode.auto)} at={(mode && mode.at) || null} covered={covered} onCover={cover} onReveal={reveal} onCancel={cancel} onBack={back} /> : null}
    </View>
  );
}

function WorkoutSession({ now = appNow, restTimer, startK = null, autoStart = false, at = null, covered, onCover, onReveal, onCancel, onBack }) {
  const rest = restTimer || getRestTimer();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const store = useStore();
  const { data } = useData();
  const coach = useMemo(() => createCoach({ now }), [now]);

  // The day this workout is for (default: the next day due).
  const [pickedK] = useState(startK);
  // The HTML app's in-memory deloadNow / backoff / painOver maps ("<session id>|<exercise>").
  const [deloadNow, setDeloadNow] = useState({});
  const [backoff, setBackoff] = useState({});
  const [painOver, setPainOver] = useState({});
  coach.set({ data, deloadNow, backoff, painOver, view: { tab: 'today', date: coach.iso(coach.today()), k: null, W: null } });
  const days = coach.prog().days;
  // A routine ("r-<id>") has no weeks: its sessions are just dated.
  const routine = isRoutineKey(pickedK) ? routineFor(data, pickedK) : null;
  const k = routine ? pickedK : pickedK && days.some((d) => d.k === pickedK) ? pickedK : coach.nextDay();
  // The day the workout was started, also after midnight: one workout, not two.
  const onScreen = useRef(null);
  const todayIso = workoutDate(coach, k, coach.iso(coach.today()), now(), onScreen.current);
  coach.set({ view: { k, date: todayIso, W: routine ? null : todayWeek(coach, todayIso, k) } });
  // Ease back in (plan switching, 2026-12-04): in the chosen week every lift starts deloaded
  // (about 60% weight, half the sets); each lift's Undo deload still works.
  const ease = !routine && easeWeek(coach, coach.vW());
  const dlMap = useMemo(() => (ease ? new Proxy(deloadNow, { get: (m, key) => (key in m ? m[key] : typeof key === 'string' && key.includes('|')) }) : deloadNow), [ease, deloadNow]);
  if (ease) coach.set({ deloadNow: dlMap });

  const id = coach.vid();
  onScreen.current = id;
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
      : isBuilder(coach.prog()) ? keepPatch(coach, data, k, coach.wkOf(coach.vW()), opSwap(listOf(plan), i, name))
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

  const race = raceTotals(cards);
  const u = coach.unit();

  // Header numbers: exercises, sets and sets logged today.
  const shown = cards.filter((c) => !c.skipped);
  const setsTotal = shown.reduce((n, c) => n + c.rows.length, 0);
  const setsDone = shown.reduce((n, c) => n + c.rows.filter((r) => r.done).length, 0);
  const pill = { borderRadius: t.radius.pill };

  // Focus ("lock") mode: only this workout's exercises, one per page. Closing it never
  // ends the workout; the mini bar above the tab bar keeps the clock in view.
  const focus = useFocus();
  const [up, setUp] = useState(false); // stays on while the workout fades away
  const focusShown = (focus.open || up) && plan.length > 0;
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

  // The one-time tip (first workout only): the ☰ chip glows and an island explains it.
  const tipShown = !LIST_MODE() && focusShown && live && !listOpen && !addOpen && plan.length > 1 && !tipDone && !(data.profile && data.profile.tipReorder);

  // ---------- starting ----------
  // Start asks how you are, then lime floods the screen from the button, the workout is
  // made under it, and the first weight flies into its box (StartFx). Nothing is saved before the
  // lime covers the screen; closing the questions starts nothing.
  const still = useStill();
  const [feelOpen, setFeelOpen] = useState(false);
  const [flood, setFlood] = useState(null); // { from, kg, lift }
  const entered = useRef(false); // the workout came in under the lime
  const answer = useRef(null);
  const readyRef = useRef(null);
  const logRef = useRef(null);
  const fx = useRef(null);
  const dockRef = useRef(null);
  const cellRef = useRef(null);
  const intro = useIntro();
  const { land, thing: landing } = useLand({ up: 1.15, lift: 60, knock: 16 });
  const ready = useMemo(() => (feelOpen ? readyModel(coach, k, todayIso, coach.__view().W) : null), [feelOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  async function enter() {
    entered.current = true;
    if (answer.current) {
      await store.putProfile(answer.current);
      answer.current = null;
      // The coach reads readiness for today's targets from the saved profile.
      coach.set({ data: store.get() });
    }
    openFocus({ page: 0 });
    setFeelOpen(false);
    onCover();
    await start();
  }
  // up: the first set, { n, w }.
  function go(from, first) {
    if (flood || entered.current) return;
    if (still) {
      enter();
      return;
    }
    setFlood({ from, kg: first && first.w > 0 ? String(first.w) : '', lift: (first && first.n) || dn });
  }
  useEffect(() => {
    if (!flood || !fx.current) return;
    fx.current.run({
      ...flood,
      unit: u,
      onFull: enter,
      target: () => {
        const dock = boxOf(dockRef, pageW);
        if (!dock) return null;
        const c = boxOf(cellRef, pageW);
        return { dock, cell: c && c.y + c.h < dock.y ? { ...c, font: 16 } : null };
      },
      onEnd: (landed) => {
        setFlood(null);
        if (landed) land();
      },
    });
  }, [flood]); // eslint-disable-line react-hooks/exhaustive-deps
  function beginStart() {
    if (!focusNow().open && shouldAskFeel(coach, !!routine)) {
      setFeelOpen(true);
      return;
    }
    const c = cards.find((x) => !x.skipped);
    go(at && (at.button || at.card), c && { n: c.x.n, w: +(c.rows[0].w !== '' ? c.rows[0].w : c.rows[0].phW) });
  }
  function feelAnswer(v, lite, from) {
    // The full session anyway: a rough answer from earlier today must not trim it either.
    answer.current = v ? feelPatch(todayIso, v) : { feelSkip: todayIso, ...(coach.readyToday() ? feelPatch(todayIso, NORMAL) : null) };
    const R = ready.rows;
    const r = R.find((x) => !(lite && x.off));
    // On a program Kinbar doesn't plan, a rough day changes the weight in its own way.
    const known = r && (ready.trims || !v || !isRough(v));
    go(from, r && { n: r.n || R[0].n, w: known ? (lite ? r.lite.w : r.w) : 0 });
  }
  const closeReady = () => {
    if (flood) return;
    if (readyRef.current) readyRef.current.leave(onCancel);
    else onCancel();
  };
  useEffect(() => {
    if (focusNow().open) return;
    if (live) openFocus();
    else if (autoStart && plan.some((z) => !z.skip)) beginStart();
    else if (onBack) onBack('No lifts on this day.');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // There is no day page behind the workout: closing it (or ending it, once its questions are
  // answered) goes back to the Workout tab. The workout keeps running until you finish it.
  const asked = finish || keep || keepOpen;
  useEffect(() => {
    if (focus.open) {
      setUp(true);
      return;
    }
    if (!up) return;
    if (asked || !logRef.current) {
      setUp(false);
      return;
    }
    onReveal();
    logRef.current.leave(() => onBack(flash));
  }, [focus.open]); // eslint-disable-line react-hooks/exhaustive-deps
  const wasShown = useRef(false);
  useEffect(() => {
    if (focusShown) wasShown.current = true;
    else if (wasShown.current && !asked && onBack) onBack(flash);
  }, [focusShown, asked]); // eslint-disable-line react-hooks/exhaustive-deps

  async function keepAsRoutine(yes) {
    setKeepOpen(false);
    if (!routine) return;
    if (yes) {
      await store.putProfile(keepRoutine(data, routine.id, keepName.trim() || `Routine ${((data.profile || {}).routines || []).filter((r) => !r.temp).length + 1}`));
      setFlash(`Saved as a routine. Find it under Routines.`);
    } else {
      await store.putProfile(removeRoutine(data, routine.id));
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
    return p.kinbar || p.own ? lastSameDay(coach.__data().sessions, coach.__view().k, n, id, todayIso) : coach.lastFor(n, id, todayIso);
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
      await store.putSession(id, { ...cur, ex, ed: { list: opTarget(listOf(plan, cur.ed), c.i, 'sets', Math.max(1, after.length - (c.rows[0] && c.rows[0].label === 'Top' ? 1 : 0))) } });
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
  // Unlog: the set goes back to not done, its numbers kept ready to log again. miss: a logged
  // set corrected to 0 reps (that 0 stays in the box).
  function unlogSet(c, k, miss) {
    const row = c.rows[k];
    if (!row || !row.done) return;
    tap();
    setPend((m) => ({ ...m, [pendKey(c, k)]: miss || { w: String(row.w !== '' ? row.w : row.phW), r: String(row.r), e: String(row.e || '') } }));
    onType(c.x.n, k, 'r', '');
    onType(c.x.n, k, 'e', '');
    setLogged(null);
    if (restT.i === c.i && restT.k === k) rest.stop(); // the rest this set started
    toast.show(miss ? `Set ${row.label} taken out, 0 reps doesn’t count` : `Set ${row.label} unlogged`, undefined, undefined, NOTE_MS);
  }
  function logSet(c, k) {
    const row = c.rows[k];
    if (!row) return;
    const typed = valOf(c, row);
    // A blank (or half-typed) RPE is logged as the recommended one shown in grey.
    const v = LIST_MODE() ? { ...typed, e: rpeOk(typed.e) || rpeOk(row.phE) } : typed;
    if (!(+v.r > 0)) {
      // A missed lift is not a rep. A set already logged is taken out, so its old reps can't
      // stay behind the 0 and count toward a max.
      if (row.done && v.r !== '') unlogSet(c, k, typed);
      else toast.show(v.r === '' ? 'Add reps first' : '0 reps doesn’t count as a set');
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
  let dock = null; // the set up next, with Log
  if (focusShown && LIST_MODE() && !listOpen) {
    // Focus list: the ticks and the keypad log sets; the lime Finish shows once every set is in.
    if (live && !edit && setsTotal && setsDone >= setsTotal) {
      action = <GoButton size="lg" icon={null} label={armed === 'end' ? 'Tap again to finish' : 'Finish workout'} onPress={endFocus} testID="finish" />;
    }
    const c = cards.find((x) => !x.skipped && nextSet(x) >= 0);
    if (live && !edit && !resting && !action && c) dock = { c, row: c.rows[nextSet(c)] };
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
      intro={intro}
      landing={landing}
      cellRef={cellRef}
      bottomPad={insets.bottom + (edit ? 380 : 140)}
      renderNotes={(cd) => <ExerciseCard card={cd} part="notes" onPlateau={() => plateauAction(cd)} onPainOverride={() => painOverride(cd.x)} />}
    />
  ) : null;

  // Where this page opens from: the card you tapped, or a button on its own (lime at first).
  const grown = at && (at.card ? { ...at.card } : at.button ? { ...at.button, lime: true } : null);

  const focusView = focusShown ? (
    <Grow key="log" ref={logRef} from={grown} now={entered.current} onOpen={entered.current ? undefined : onCover}>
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

        <View style={{ flex: 1 }}>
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
        </View>

        {/* A black strip behind the thumb-zone button so the page never shows through. */}
        {action || resting ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: insets.bottom + 104, backgroundColor: t.colors.bg }} /> : null}
        {action ? <View style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 16 }}>{action}</View> : null}
        {dock ? (
          <LogDock
            ref={dockRef}
            card={dock.c}
            row={dock.row}
            val={valOf(dock.c, dock.row)}
            coach={coach}
            bottom={insets.bottom}
            onLog={(ok) => (ok ? logSet(dock.c, dock.row.k) : setEdit({ i: dock.c.i, k: dock.row.k, f: 'w', fresh: true }))}
          />
        ) : null}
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
          <View pointerEvents="none" style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + (dock ? 134 : 16 + 72 + 12) + (resting && restView(restT, now()).why ? 22 : 0) }}>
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

        <ToastIsland text={toast.toast && toast.toast.text} action={toast.toast && toast.toast.action} onAction={toast.toast && toast.toast.onAction} color={color} bottom={insets.bottom + (resting ? 112 : dock ? 134 : action ? 100 : 28)} />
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

        {swapSheet}
      </View>
    </Grow>
  ) : null;

  const upNext = routine ? null : coach.nextDay();
  const upNextName = upNext ? (days.find((d) => d.k === upNext) || {}).n : '';

  return (
    <View collapsable={false} pointerEvents={covered ? 'auto' : 'box-none'} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: covered ? t.colors.bg : 'transparent' }} testID="workout-session">
      <KeepIsland visible={!!keep && !focusShown} title={keep ? keep.title : ''} rows={keep ? keep.rows : []} color={color} onKeep={() => keepChanges(true)} onToday={() => keepChanges(false)} />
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
      {feelOpen || flood || focusShown ? (
        <Modal
          visible
          transparent
          animationType="none"
          onRequestClose={flood ? NOTHING : feelOpen ? closeReady : edit ? closePad : listOpen ? () => closeList() : closeFocus}
          statusBarTranslucent
          supportedOrientations={['portrait']}
        >
          {feelOpen && ready ? (
            <Grow key="ready" ref={readyRef} from={grown}>
              <ReadyPage model={ready} was={feelNow(coach.readyToday())} dayName={dn} onStart={feelAnswer} onSkip={(from) => feelAnswer(null, false, from)} onClose={closeReady} />
            </Grow>
          ) : null}
          {focusView}
          {still ? null : <StartFx ref={fx} intro={intro} />}
        </Modal>
      ) : null}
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

// "Routine · last done Tuesday" under a routine's name.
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
