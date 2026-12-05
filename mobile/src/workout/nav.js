import { useEffect, useRef, useSyncExternalStore } from 'react';

// Which day the Workout tab should show, set from other tabs (Home's Start / Preview /
// Continue). Each request gets a new seq so asking for the same day twice still works.
let req = { k: null, seq: 0 };
let handled = 0; // last request a Workout tab acted on
const subs = new Set();
export function openWorkoutDay(k) {
  req = { k, seq: req.seq + 1 };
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
      if (cur.k) onRequest(cur.k);
    }
  });
}

// Focus ("lock") mode: the full-screen workout view that shows only the day's exercises.
// It is app-wide state so Home's Start / Continue and the mini bar can open it, and
// closing it never ends the workout. cd: a new countdown was asked for (Start pressed).
// prog: sets logged / planned for the live workout, published by the Workout tab so the
// mini bar can draw its progress line.
let focus = { open: false, cd: 0, page: 0, prog: null };
const fsubs = new Set();
function setFocus(patch) {
  focus = { ...focus, ...patch };
  fsubs.forEach((fn) => fn());
}
export function openFocus({ countdown = false, page } = {}) {
  setFocus({ open: true, ...(countdown ? { cd: focus.cd + 1 } : null), ...(page != null ? { page } : null) });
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
  handled = req.seq;
}
