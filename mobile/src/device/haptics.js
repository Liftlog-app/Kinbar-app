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
