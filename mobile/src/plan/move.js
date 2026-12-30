import React, { createContext, useCallback, useContext, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { boxOf } from '../device/box';
import { OUT4 } from '../onboard/frame';
import { Grow } from '../workout/Grow';
import { useStill } from '../workout/TabCards';

// How the plan's pages come and go, from the interactive design. Each page sits in a Layer with two
// clocks: `t` runs 0 to 1 as it opens, `out` as it leaves. The page's own parts read them.
//   rise   it covers the page under it at once, its parts follow and the body comes up 16 px
//   slide  Advanced: 32 px in from the side (dir)
//   swap   the same page with more on it: it stands there at once, only what is new fades in
//   fade   all of it at once, in place
//   bar    the plan page out of the Workout card: only the bar is there at first, and it travels
const OPEN_MS = 420;
const SLIDE_MS = 280;
const LEAVE_MS = 240;
const FADE_MS = 240;
export const clamp01 = (x) => {
  'worklet';
  return Math.max(0, Math.min(1, x));
};

// What is inside is drawn again only while it isn't held: a page under another one stays as it was.
export const Held = React.memo(function Held({ children }) { return children; }, (was, now) => now.hold);

const Move = createContext(null);
export const useMove = () => useContext(Move);

// covered: another page is over this one, so it is kept as it is and not drawn.
// onOpen: it covers the page under it. ready: it stands there already, it doesn't open. ref.leave(then) closes it; ref.enter(dir) slides it in again.
export const Layer = React.forwardRef(function Layer({ how = 'rise', dir = 0, covered, ready, onOpen, children }, ref) {
  const still = useStill();
  const t = useSharedValue(still || ready ? 1 : 0);
  const out = useSharedValue(0);
  const side = useSharedValue(how === 'slide' && !ready ? dir : 0);
  const gone = useRef(false);
  const opened = useRef(onOpen);
  opened.current = onOpen;
  const tell = useCallback(() => opened.current && opened.current(), []);
  const run = useCallback((ms) => {
    // Not in the frame the page is made in, or its first steps are lost.
    let h = requestAnimationFrame(() => {
      h = requestAnimationFrame(() => t.set(withTiming(1, { duration: ms, easing: OUT4 }, (ok) => {
        'worklet';
        if (ok) scheduleOnRN(tell);
      })));
    });
    return () => cancelAnimationFrame(h);
  }, [t, tell]);
  useEffect(() => {
    if (still || ready) {
      tell();
      return undefined;
    }
    return run(how === 'slide' ? SLIDE_MS : how === 'fade' ? FADE_MS : OPEN_MS);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useImperativeHandle(ref, () => ({
    leave: (then) => {
      if (gone.current) return;
      gone.current = true;
      if (still) {
        then();
        return;
      }
      out.set(withTiming(1, { duration: LEAVE_MS, easing: OUT4 }, (ok) => {
        'worklet';
        if (ok) scheduleOnRN(then);
      }));
    },
    enter: (d) => {
      if (still) return;
      side.set(d);
      t.set(0);
      run(SLIDE_MS);
    },
  }), [out, run, side, still, t]);
  const move = useMemo(() => ({ t, out, side, bar: how === 'bar', swap: how === 'swap', plain: how === 'fade', still }), [t, out, side, how, still]);
  return (
    <Animated.View collapsable={false} pointerEvents={covered ? 'none' : 'auto'} accessibilityElementsHidden={!!covered} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'} style={[StyleSheet.absoluteFill, { opacity: covered === 'gone' ? 0 : 1 }]}>
      <Move.Provider value={move}>{children}</Move.Provider>
    </Animated.View>
  );
});

// A page that opens out of what you tapped (from: its place, { x, y, w, h }; without one it fades in).
// Its parts stand still inside it.
export const GrowLayer = React.forwardRef(function GrowLayer({ from, covered, onOpen, children }, ref) {
  const still = useStill();
  const t = useSharedValue(1);
  const none = useSharedValue(0);
  const move = useMemo(() => ({ t, out: none, side: none, bar: false, swap: false, plain: true, still }), [t, none, still]);
  const grow = useRef(null);
  useImperativeHandle(ref, () => ({ leave: (then) => grow.current.leave(then), enter: () => {} }), []);
  return (
    <Animated.View collapsable={false} pointerEvents={covered ? 'none' : 'auto'} accessibilityElementsHidden={!!covered} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'} style={[StyleSheet.absoluteFill, { opacity: covered === 'gone' ? 0 : 1 }]}>
      <Grow ref={grow} from={from} onOpen={onOpen}><Move.Provider value={move}>{children}</Move.Provider></Grow>
    </Animated.View>
  );
});

// The black under a page, its parts, and the body that comes up. from: where a travelling title
// starts, which the other parts wait for.
export function usePageMove({ late = false } = {}) {
  const { t, out, side, bar, swap, plain, still } = useMove();
  const back = useAnimatedStyle(() => ({ opacity: side.get() || bar ? 1 : swap ? Math.min(1, 2 - out.get() * 2) : Math.min(clamp01(t.get() * (plain ? 1 : 3)), 2 - out.get() * 2) }));
  const parts = useAnimatedStyle(() => {
    const x = t.get();
    const s = side.get();
    const o = bar ? clamp01((x - 0.15) / 0.7) * clamp01((1 - out.get() - 0.15) / 0.7) : s ? x : swap || plain ? x * clamp01(1 - out.get() * 2.4) : clamp01(late ? (x - 0.62) / 0.38 : (x - 0.3) / 0.5) * clamp01(1 - out.get() * 2.4);
    // At rest it owns a style that isn't a move, so taps land where things are.
    return x >= 1 ? { opacity: o, zIndex: 1, transform: [{ translateX: 0 }] } : { opacity: o, transform: [{ translateX: s * 32 * (1 - x) }] };
  });
  const rise = useAnimatedStyle(() => {
    const x = t.get();
    return x >= 1 || side.get() || bar || swap || plain ? { zIndex: 1, transform: [{ translateY: 0 }] } : { transform: [{ translateY: 16 * (1 - x) }] };
  });
  // Only its light, for something that stands behind the parts and must stay there.
  const light = useAnimatedStyle(() => ({ opacity: clamp01((t.get() - 0.3) / 0.5) * clamp01(1 - out.get() * 2.4) }));
  return { back, parts, rise, light, still, t, out, bar, swap };
}

// ---------- what you picked travels to its place ----------
// The page you leave says what flies and from where; the page it lands on has a place for it
// (useLanding; text: what it says there, if that isn't the same). FlyOver, above both, draws it.
let job = null;
let draw = null;
export const flyTo = (next) => {
  job = next;
  // Where it should land may not come (another card stands there): then it doesn't fly later on.
  setTimeout(() => { if (job === next) job = null; }, 1500);
};
export function useLanding(id, { onHide, onLand, on = true, text }) {
  const place = useRef(null);
  const cb = useRef(null);
  cb.current = { onHide, onLand, text };
  useLayoutEffect(() => {
    if (!on || !job || job.to !== id || !draw) return;
    const j = job;
    job = null;
    cb.current.onHide(true);
    // No clean-up: hiding the words draws this page again, and the flight must still start.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => (draw || (() => {}))({ ...j, text: cb.current.text || j.text, place, done: () => { cb.current.onHide(false); cb.current.onLand(); } }));
    });
  });
  return place;
}
export const FlyOver = React.memo(function FlyOver({ Text }) {
  const [f, setF] = React.useState(null);
  // The newest one draws: More has its own while a page of the plan is open over it.
  useEffect(() => {
    const was = draw;
    draw = setF;
    return () => { if (draw === setF) draw = was; job = null; };
  }, []);
  return f ? <Flying key={f.key} f={f} Text={Text} onDone={() => setF(null)} /> : null;
});
// from: { x, y, h } of the words, s and w their size and weight; at the landing they are `size` tall.
// right: the words are the end of a longer line, so they land on its right edge.
function Flying({ f, Text, onDone }) {
  const { width } = useWindowDimensions();
  const me = useRef(null);
  const t = useSharedValue(0);
  const to = useSharedValue(null);
  useEffect(() => {
    const a = boxOf(f.place, width);
    const b = boxOf(me, width);
    const end = () => { f.done(); onDone(); };
    if (!a || !b || a.y < 0 || (f.max && a.y + a.h > f.max)) {
      end();
      return undefined;
    }
    const k = f.size / f.s;
    to.set({ x: f.right ? a.x + a.w - b.w * k : a.x, y: a.y + a.h / 2 - (b.h * k) / 2, k });
    t.set(withTiming(1, { duration: OPEN_MS, easing: OUT4 }, (ok) => {
      'worklet';
      if (ok) scheduleOnRN(end);
    }));
    // If the page goes away meanwhile, the words are still shown in their place.
    return undefined;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => {
    const z = to.get() || { x: f.from.x, y: f.from.y, k: 1 };
    const p = t.get();
    return { transform: [{ translateX: f.from.x + (z.x - f.from.x) * p }, { translateY: f.from.y + (z.y - f.from.y) * p }, { scale: 1 + (z.k - 1) * p }] };
  });
  return (
    <Animated.View ref={me} pointerEvents="none" collapsable={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[{ position: 'absolute', left: 0, top: 0, transformOrigin: 'left top' }, style]}>
      <Text s={f.s} w={f.w} lh={f.lh} ls={f.ls || 0} num="proportional" numberOfLines={1}>{f.text}</Text>
    </Animated.View>
  );
}
