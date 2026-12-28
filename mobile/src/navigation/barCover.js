import { useSyncExternalStore } from 'react';

// Something at the bottom of the Workout tab stands where the tab bar is (the number pad of the
// attempts and the meet results). The bar floats over every tab, so it has to step aside itself.
let on = false;
const subs = new Set();
export function coverBar(next) {
  if (on === next) return;
  on = next;
  subs.forEach((fn) => fn());
}
export const useBarCovered = () => useSyncExternalStore((fn) => { subs.add(fn); return () => subs.delete(fn); }, () => on, () => on);
