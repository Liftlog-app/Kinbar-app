import { useSyncExternalStore } from 'react';

// Something at the bottom of the Workout tab or History stands where the tab bar is (the number pad
// of the attempts and the meet results, a past workout being changed). The bar floats over every tab, so it has to step aside itself.
let on = false;
const subs = new Set();
export function coverBar(next) {
  if (on === next) return;
  on = next;
  subs.forEach((fn) => fn());
}
// More can have a page of the plan open over it, with the same number pad.
let more = false;
export function coverMore(next) {
  if (more === next) return;
  more = next;
  subs.forEach((fn) => fn());
}
export const useMoreCovered = () => useSyncExternalStore((fn) => { subs.add(fn); return () => subs.delete(fn); }, () => more, () => more);
export const useBarCovered = () => useSyncExternalStore((fn) => { subs.add(fn); return () => subs.delete(fn); }, () => on, () => on);
