// Safe-area insets are measured natively; use the library's Jest mock so screens render.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// SQLite storage is native; tests use an in-memory key-value store with the same API.
jest.mock('expo-sqlite/kv-store', () => {
  const mem = new Map();
  const api = {
    getItem: async (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: async (k, v) => void mem.set(k, v),
    removeItem: async (k) => void mem.delete(k),
    clear: async () => mem.clear(),
  };
  return { __esModule: true, default: api, Storage: api, AsyncStorage: api };
});

// Phone features (S6): haptics, keep-awake and notifications are native; tests record calls.
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => {}),
  notificationAsync: jest.fn(async () => {}),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
}));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(async () => {}),
  deactivateKeepAwake: jest.fn(),
}));
jest.mock('expo-notifications', () => {
  let n = 0;
  return {
    setNotificationHandler: jest.fn(),
    setNotificationChannelAsync: jest.fn(async () => null),
    getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
    requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
    scheduleNotificationAsync: jest.fn(async () => `n${++n}`),
    cancelScheduledNotificationAsync: jest.fn(async () => {}),
    AndroidImportance: { HIGH: 4, DEFAULT: 3 },
    AndroidNotificationVisibility: { PUBLIC: 1 },
    IosAuthorizationStatus: { PROVISIONAL: 3 },
    SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
  };
});

// Breathing glows loop forever; with fake timers that makes long time jumps slow. Tests run
// as if the phone asked for reduced motion (glows stay still); glow.test.js turns it back on.
const { AccessibilityInfo } = require('react-native');
jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockImplementation(async () => true);

// The orb is a Skia GPU shader animated by Reanimated (2026-12-07). Both are native; tests get
// small stubs of the parts the orb uses; Skia's Canvas is a plain View.
jest.mock('react-native-reanimated', () => {
  const { useRef } = require('react');
  return {
    useSharedValue: (v) => useRef({ value: v }).current,
    useDerivedValue: (fn) => ({ value: fn() }),
    withTiming: (to) => to,
    withRepeat: (a) => a,
    cancelAnimation: () => {},
    Easing: { linear: (x) => x },
  };
});
jest.mock('@shopify/react-native-skia', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    Canvas: ({ children, ...p }) => React.createElement(View, p, children),
    Fill: ({ children }) => React.createElement(React.Fragment, null, children),
    Shader: () => null,
    Skia: { RuntimeEffect: { Make: (src) => (typeof src === 'string' && src.includes('half4 main') ? { mock: true } : null) } },
  };
});

// Older screen tests type straight into the focus page's set table, which the launch look
// folds behind "Set details". Unfold it for them; launchlook.test.js folds it again.
globalThis.__kinbarDetailsOpen = true;
// Tests only: hidden hooks for controls removed from the screen as duplicates (wk-p-open).
globalThis.__kinbarTest = true;
// Older focus tests drive the paged one-lift focus; the bento list is tested in focuslist.test.js.
globalThis.__kinbarPagedFocus = true;
// Setup 1-4 shows on its own for a profile without a plan; older tests start past it.
globalThis.__kinbarNoSetup = true;
