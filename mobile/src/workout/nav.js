import { useEffect, useRef, useSyncExternalStore } from 'react';

// Which day the Workout tab should show, set from other tabs (Home's Start / Preview /
// Continue). Each request gets a new seq so asking for the same day twice still works.
let req = { k: null, seq: 0 };
let handled = 0; // last request a Workout tab acted on
const subs = new Set();
// start: begin the workout right away (Home's Start session, wireframe 5 → 10a).
export function openWorkoutDay(k, start = false) {
  req = { k, start, seq: req.seq + 1 };
  subs.forEach((fn) => fn());
}
export function useWorkoutDayRequest(onRequest) {
  const cur = useSyncExternalStore(
    (fn) => {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    () => req,
    () => req,
  );
  // A request made before the Workout tab first mounted (Home's Preview) still counts.
  const seen = useRef(handled);
  useEffect(() => {
    if (cur.seq !== seen.current) {
      seen.current = cur.seq;
      handled = cur.seq;
      if (cur.k) onRequest(cur.k, !!cur.start);
    }
  });
}

// Focus ("lock") mode: the full-screen workout view that shows only the day's exercises.
// It is app-wide state so Home's Start / Continue and the mini bar can open it, and
// closing it never ends the workout. cd: a new countdown was asked for (Start pressed).
// prog: sets logged / planned for the live workout, published by the Workout tab so the
// mini bar can draw its progress line.
let focus = { open: false, cd: 0, page: 0, prog: null };
// The last countdown a workout screen played. Kept here, not in the screen, because the
// screen remounts (the mini bar opens the day afresh) and must not replay an old Start's
// countdown: only a new Start counts down (Nheil, 2026-12-06).
let cdPlayed = 0;
export function countdownPlayed(cd) {
  if (cd != null) cdPlayed = Math.max(cdPlayed, cd);
  return cdPlayed;
}
const fsubs = new Set();
function setFocus(patch) {
  focus = { ...focus, ...patch };
  fsubs.forEach((fn) => fn());
}
export function openFocus({ countdown = false, page } = {}) {
  setFocus({ open: true, ...(countdown ? { cd: focus.cd + 1 } : null), ...(page != null ? { page } : null) });
}
export function focusNow() {
  return focus;
}
export function closeFocus() {
  if (focus.open) setFocus({ open: false });
}
export function setFocusProgress(prog) {
  const p = focus.prog;
  if (p === prog || (p && prog && p.done === prog.done && p.total === prog.total)) return;
  setFocus({ prog });
}
export function useFocus() {
  return useSyncExternalStore(
    (fn) => {
      fsubs.add(fn);
      return () => fsubs.delete(fn);
    },
    () => focus,
    () => focus,
  );
}
// Tests start each app from a closed focus view.
export function resetFocus() {
  focus = { open: false, cd: 0, page: 0, prog: null };
  cdPlayed = 0;
  handled = req.seq;
}

// Which page the Program screen should show when it opens: 'plans' (Your plans) or
// 'advanced' (the full builder). Set by the day screen's ··· menu (2026-12-06).
let progView = { v: 'plans', seq: 0 };
const progSubs = new Set();
export function openProgramView(v) {
  progView = { v, seq: progView.seq + 1 };
  progSubs.forEach((fn) => fn());
}
export function useProgramView() {
  return useSyncExternalStore(
    (fn) => {
      progSubs.add(fn);
      return () => progSubs.delete(fn);
    },
    () => progView,
    () => progView,
  );
}

// The tab pager's swipe is switched off while a program day screen is open, because there a
// sideways swipe flips between the program's days (2026-12-06). A count, so overlapping
// screens can't unlock each other.
let pagerLocks = 0;
const pagerSubs = new Set();
export function lockPager() {
  pagerLocks++;
  pagerSubs.forEach((fn) => fn());
  return () => {
    pagerLocks = Math.max(0, pagerLocks - 1);
    pagerSubs.forEach((fn) => fn());
  };
}
export function usePagerLocked() {
  return useSyncExternalStore(
    (fn) => {
      pagerSubs.add(fn);
      return () => pagerSubs.delete(fn);
    },
    () => pagerLocks > 0,
    () => pagerLocks > 0,
  );
}
