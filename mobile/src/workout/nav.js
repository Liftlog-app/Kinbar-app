import { useEffect, useRef, useSyncExternalStore } from 'react';

// Which day the Workout tab should show, set from other tabs (Home's Start / Preview /
// Continue). Each request gets a new seq so asking for the same day twice still works.
let req = { k: null, seq: 0 };
let handled = 0; // last request a Workout tab acted on
const subs = new Set();
// start: begin the workout right away (Home's Start session). at: { card, button }, where the tap
// was, so the next page can open out of it. onGo: called once that page covers the screen; Home
// changes tabs under it then.
export function openWorkoutDay(k, start = false, { at = null, onGo = null } = {}) {
  req = { k, start, at, onGo, seq: req.seq + 1 };
  subs.forEach((fn) => fn());
}
// A page of the plan (Meet results, Move date, Next block) opened from Home.
export function openPlanPage(page) {
  req = { page, seq: req.seq + 1 };
  subs.forEach((fn) => fn());
}
// Is there a Workout tab to answer right now? (The tabs mount a moment after Home.)
let answering = 0;
export const workoutReady = () => answering > 0;
export function useWorkoutDayRequest(onRequest, onPage) {
  useEffect(() => {
    answering++;
    return () => { answering--; };
  }, []);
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
      if (cur.k) onRequest(cur.k, !!cur.start, cur.at || null, cur.onGo || null);
      else if (cur.page && onPage) onPage(cur.page);
    }
  });
}

// Focus ("lock") mode: the full-screen workout view that shows only the day's exercises.
// It is app-wide state so Home's Start / Continue and the mini bar can open it, and
// closing it never ends the workout.
// prog: sets logged / planned for the live workout, published by the Workout tab so the
// mini bar can draw its progress line.
let focus = { open: false, page: 0, prog: null };
const fsubs = new Set();
function setFocus(patch) {
  focus = { ...focus, ...patch };
  fsubs.forEach((fn) => fn());
}
export function openFocus({ page } = {}) {
  setFocus({ open: true, ...(page != null ? { page } : null) });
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
// Only whether it is open: for pages that needn't hear about every set.
export function useFocusOpen() {
  return useSyncExternalStore(
    (fn) => {
      fsubs.add(fn);
      return () => fsubs.delete(fn);
    },
    () => focus.open,
    () => focus.open,
  );
}
// Tests start each app from a closed focus view.
export function resetFocus() {
  focus = { open: false, page: 0, prog: null };
  handled = req.seq;
}
