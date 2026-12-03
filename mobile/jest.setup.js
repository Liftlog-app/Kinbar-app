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
