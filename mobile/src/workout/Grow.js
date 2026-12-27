import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { OUT4 } from '../onboard/frame';
import { useReducedMotion } from '../device/motion';
import { mix, out4, part } from '../home/moment';

export const GROW_MS = 420;
export const LEAVE_MS = 240;
const D = 50; // the corner discs, drawn once and scaled
const B = 100; // the two bars, drawn once and stretched
const ORIGIN = 'left top';
const piece = { position: 'absolute', left: 0, top: 0, transformOrigin: ORIGIN };

// A filled, rounded box that can be any size without a layout pass or a clip path: four discs and
// two bars, only moved and stretched. box() is a worklet: { x, y, w, h, r }; ink() its colour.
// by: every shared value box and ink read. Reanimated only looks for them in the style's own
// variables, not inside a function it calls, so without this the shape never moves.
export function Shape({ by, box, ink, style, ...rest }) {
  const disc = (right, low) => () => {
    'worklet';
    const b = box(by);
    const s = (b.r * 2) / D;
    return { backgroundColor: ink(), transform: [{ translateX: right ? b.x + b.w - b.r * 2 : b.x }, { translateY: low ? b.y + b.h - b.r * 2 : b.y }, { scale: Math.max(0.001, s) }] };
  };
  const a = useAnimatedStyle(disc(false, false));
  const b = useAnimatedStyle(disc(true, false));
  const c = useAnimatedStyle(disc(false, true));
  const d = useAnimatedStyle(disc(true, true));
  const tall = useAnimatedStyle(() => {
    const q = box(by);
    return { backgroundColor: ink(), transform: [{ translateX: q.x + q.r }, { translateY: q.y }, { scaleX: Math.max(0.001, (q.w - q.r * 2) / B) }, { scaleY: Math.max(0.001, q.h / B) }] };
  });
  const wide = useAnimatedStyle(() => {
    const q = box(by);
    return { backgroundColor: ink(), transform: [{ translateX: q.x }, { translateY: q.y + q.r }, { scaleX: Math.max(0.001, q.w / B) }, { scaleY: Math.max(0.001, (q.h - q.r * 2) / B) }] };
  });
  const round = [piece, { width: D, height: D, borderRadius: D / 2 }];
  const bar = [piece, { width: B, height: B }];
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, style]} {...rest}>
      <Animated.View style={[round, a]} />
      <Animated.View style={[round, b]} />
      <Animated.View style={[round, c]} />
      <Animated.View style={[round, d]} />
      <Animated.View style={[bar, tall]} />
      <Animated.View style={[bar, wide]} />
    </Animated.View>
  );
}

// A full-screen page that opens out of the card or button you tapped, and leaves in a quick fade.
// from: { x, y, w, h, lime } or null (then it only fades in). ref.leave(then) closes it.
// onOpen is called once it covers the screen.
export const Grow = React.forwardRef(function Grow({ from, onOpen, children, now = false }, ref) {
  const still = useReducedMotion() || globalThis.__kinbarMotion === false;
  const { width: W, height: H } = useWindowDimensions();
  const at = useRef(from).current; // where it came from, for good
  const skip = still || now;
  const t = useSharedValue(skip ? 1 : 0);
  const out = useSharedValue(0);
  const gone = useRef(false);
  const f = useMemo(() => (at ? { x: at.x, y: at.y, w: at.w, h: at.h, lime: !!at.lime, r: Math.min(at.lime ? 25 : 24, at.h / 2, at.w / 2) } : null), [at]);
  const opened = useCallback(() => onOpen && onOpen(), [onOpen]);
  useEffect(() => {
    if (skip) {
      opened();
      return undefined;
    }
    // Not in the frame the page is made in, or its first steps are lost.
    let h = requestAnimationFrame(() => {
      h = requestAnimationFrame(() => t.set(withTiming(1, f ? { duration: GROW_MS, easing: Easing.linear } : { duration: LEAVE_MS, easing: OUT4 }, (ok) => {
        'worklet';
        if (ok) scheduleOnRN(opened);
      })));
    });
    return () => cancelAnimationFrame(h);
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
  }), [out, still]);

  const box = useCallback(() => {
    'worklet';
    const i = 1 - out4(t.get());
    if (!f) return { x: 0, y: 0, w: W, h: H, r: 0 };
    return { x: f.x * i, y: f.y * i, w: mix(W, f.w, i), h: mix(H, f.h, i), r: f.r * i };
  }, [f, W, H, t]);
  const ink = useCallback(() => {
    'worklet';
    const p = t.get();
    if (!f || p >= 1) return 'rgb(0, 0, 0)';
    const g = 20 * (1 - out4(p));
    const c = f.lime ? Math.max(0, 1 - p / 0.16) : 0;
    return `rgb(${Math.round(mix(g, 198, c))}, ${Math.round(mix(g, 244, c))}, ${Math.round(mix(g, 50, c))})`;
  }, [f, t]);
  const by = useMemo(() => [t], [t]);
  const page = useAnimatedStyle(() => ({ opacity: (f ? 1 : t.get()) * (1 - out.get()) }));
  // What's on the page is cut off at the box's edges: two windows that move, with the page inside
  // moved back by as much. Both rest at 0, and own a style there, so taps land where things are.
  const rest = useCallback((x, y, on) => {
    'worklet';
    return on ? { transform: [{ translateX: x }, { translateY: y }] } : { zIndex: 1, transform: [{ translateX: 0 }, { translateY: 0 }] };
  }, []);
  const c1 = useAnimatedStyle(() => { const b = box(); return rest(b.x, b.y, t.get() < 1); });
  const c2 = useAnimatedStyle(() => { const b = box(); return rest(b.w - W, b.h - H, t.get() < 1); });
  const inner = useAnimatedStyle(() => {
    const b = box();
    const p = t.get();
    return { opacity: f ? part(p, 0.08, 0.5) : 1, ...rest(W - b.w - b.x, H - b.h - b.y, p < 1) };
  });
  const cut = { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden' };
  return (
    <Animated.View style={[StyleSheet.absoluteFill, page]}>
      {skip ? <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }]} /> : <Shape by={by} box={box} ink={ink} />}
      <Animated.View style={[cut, c1]}>
        <Animated.View style={[cut, c2]}>
          <Animated.View style={[cut, inner]}>{children}</Animated.View>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
});
