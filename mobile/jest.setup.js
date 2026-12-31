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
    getAllKeys: async () => [...mem.keys()],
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
  const React = require('react');
  const { useRef } = React;
  const { View } = require('react-native');
  const shared = (v) => {
    const s = { value: v, get: () => s.value, set: (x) => void (s.value = typeof x === 'function' ? x(s.value) : x) };
    return s;
  };
  // Animated.View is a View without the CSS transition / animation props.
  const AView = React.forwardRef(({ style, ...p }, ref) => {
    const flat = Object.assign({}, ...[style].flat(9).filter(Boolean));
    for (const k of Object.keys(flat)) if (/^(transition|animation)/.test(k)) delete flat[k];
    return React.createElement(View, { ...p, ref, style: flat });
  });
  return {
    __esModule: true,
    default: { View: AView, createAnimatedComponent: (X) => X },
    // An animated number lands at once, so a reaction to it runs after the render that moved it.
    useAnimatedReaction: (read, act) => {
      const was = useRef(null);
      React.useEffect(() => {
        const v = read();
        if (v !== was.current) {
          const old = was.current;
          was.current = v;
          act(v, old);
        }
      }); // after every draw: the number may have moved between the draw and this
    },
    LinearTransition: { duration: () => ({ easing: () => undefined }) },
    FadeInDown: { duration: () => undefined },
    FadeOut: { duration: () => undefined },
    useSharedValue: (v) => {
      const r = useRef(null);
      if (!r.current) r.current = shared(v);
      return r.current;
    },
    useDerivedValue: (fn) => shared(fn()),
    useAnimatedStyle: (fn) => fn(),
    useFrameCallback: () => ({ setActive: () => {} }),
    useReducedMotion: () => globalThis.__kinbarMotion !== true,
    withTiming: (to, o, done) => { if (done) setTimeout(() => done(true), 0); return to; },
    withDelay: (_, a) => a,
    withRepeat: (a) => a,
    cancelAnimation: () => {},
    cubicBezier: () => 'ease',
    ReduceMotion: { System: 'system', Always: 'always', Never: 'never' },
    Easing: { linear: (x) => x, quad: (x) => x, out: (f) => f, inOut: (f) => f, poly: () => (x) => x, bezier: () => (x) => x },
  };
});
jest.mock('react-native-worklets', () => ({ __esModule: true, scheduleOnRN: (f, ...a) => f(...a) }));
// Gestures are native. A test reaches a ruler's or wheel's callbacks through its `gesture` prop.
jest.mock('react-native-gesture-handler', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    GestureHandlerRootView: (p) => React.createElement(View, p),
    usePanGesture: (config) => config,
    GestureDetector: ({ gesture, children }) => React.cloneElement(children, { gesture }),
  };
});
jest.mock('@shopify/react-native-skia', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    Canvas: ({ children, ...p }) => React.createElement(View, p, children),
    Fill: ({ children }) => React.createElement(React.Fragment, null, children),
    Shader: () => null,
    Path: () => null,
    Circle: () => null,
    Line: () => null,
    Picture: () => null,
    LinearGradient: () => null,
    vec: (x, y) => ({ x, y }),
    useFont: () => null,
    useTypeface: () => null,
    createPicture: () => null,
    DashPathEffect: () => null,
    Group: ({ children }) => React.createElement(React.Fragment, null, children),
    interpolateColors: (t, i, o) => o[o.length - 1],
    Skia: { Path: { MakeFromSVGString: () => null }, Paint: () => new Proxy({}, { get: () => () => {} }), Color: (c) => c, Shader: { MakeRadialGradient: () => null }, RRectXY: () => null, XYWHRect: () => null, PathBuilder: { Make: () => { const b = { moveTo: () => b, lineTo: () => b, close: () => b, build: () => null }; return b; } }, RuntimeEffect: { Make: (src) => (typeof src === 'string' && src.includes('half4 main') ? { mock: true } : null) } },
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
// The app opens on the login; tests of everything behind it start logged in (account.test.js and
// onboarding.test.js pass their own account).
globalThis.__kinbarNoLogin = true;
// Everyone has agreed to health answers; health.test.js asks the question.
globalThis.__kinbarHealthOk = true;
// Setup starts on kilograms; a phone set to the United States starts on pounds.
globalThis.__kinbarLocale = 'en-GB';
