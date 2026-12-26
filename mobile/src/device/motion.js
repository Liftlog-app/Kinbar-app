import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useReducedMotion as usePhone } from 'react-native-reanimated';

// The phone's "reduce motion" setting. The debug menu can pretend it is on or off.
let forced = null; // null: follow the phone
const subs = new Set();
export const forcedMotion = () => forced;
export function forceReducedMotion(v) {
  forced = v == null ? null : !!v;
  subs.forEach((fn) => fn());
}
const sub = (fn) => {
  subs.add(fn);
  return () => subs.delete(fn);
};
export function useReducedMotion() {
  const phone = usePhone();
  const f = useSyncExternalStore(sub, forcedMotion, forcedMotion);
  return f == null ? phone : f;
}
export function isReduceMotionEnabled() {
  if (forced != null) return Promise.resolve(forced);
  return AccessibilityInfo.isReduceMotionEnabled ? AccessibilityInfo.isReduceMotionEnabled() : null;
}
