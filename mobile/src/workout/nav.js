import { useEffect, useRef, useSyncExternalStore } from 'react';

// Which day the Workout tab should show, set from other tabs (Home's Start / Preview /
// Continue). Each request gets a new seq so asking for the same day twice still works.
let req = { k: null, seq: 0 };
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
  const seen = useRef(cur.seq);
  useEffect(() => {
    if (cur.seq !== seen.current) {
      seen.current = cur.seq;
      if (cur.k) onRequest(cur.k);
    }
  });
}
