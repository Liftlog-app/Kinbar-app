import { Platform, Vibration } from 'react-native';
import * as Haptics from 'expo-haptics';

// Haptics (rebuild step S6). The HTML app gives a short buzz on every button press and a
// long pattern when rest is over, unless the lifter turned haptics off (profile.haptics
// === false). The app keeps the flag in sync from the saved profile (see bindHaptics).
let enabled = true;

export function setHapticsEnabled(on) {
  enabled = on !== false;
}

// Follow the saved profile's switch. Returns the unsubscribe function.
export function bindHaptics(store) {
  const sync = () => setHapticsEnabled(!(store.get().profile && store.get().profile.haptics === false));
  sync();
  return store.subscribe(sync);
}

export function tap() {
  if (!enabled) return;
  Haptics.selectionAsync().catch(() => {});
}

// Rest over: three strong pulses, like the HTML app's vibrate([250,120,250,120,400]).
export function alarm() {
  if (!enabled) return;
  const pulse = () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  pulse();
  setTimeout(pulse, 370);
  setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}), 740);
}

// Set logged: a firm, satisfying tap. A new best gets the success pattern.
export function logged(best = false) {
  if (!enabled) return;
  if (best) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

// A buzz measured in milliseconds, as the interactive designs write it: 10, or
// [on, off, on, …]. Android plays it exactly. iPhone has no timed buzz for apps, so it gets the
// closest tap: light, medium or heavy by the longest pulse.
export function buzz(pattern) {
  if (!enabled) return;
  const p = Array.isArray(pattern) ? pattern : [pattern];
  if (Platform.OS === 'android') {
    Vibration.vibrate(p.length > 1 ? [0, ...p] : p[0]);
    return;
  }
  const top = Math.max(...p.filter((_, i) => i % 2 === 0));
  const { Light, Medium, Heavy } = Haptics.ImpactFeedbackStyle;
  Haptics.impactAsync(top < 12 ? Light : top < 30 ? Medium : Heavy).catch(() => {});
}
