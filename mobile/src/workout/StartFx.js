import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { buzz } from '../device/haptics';
import { C, T } from '../onboard/parts';
import { mix, part } from '../home/moment';
import { Shape } from './Grow';

// Starting a workout (the interactive design's `goFx`): lime floods the screen out of the Start
// button, the first weight drops and lands, the lime falls back into the Log button and the number
// flies into its box. One clock, in ms, on the UI thread. It can't be skipped (Nheil 2026-12-27): the
// lime takes every tap, so none lands on what is under it.
export const FX = { flood: 300, drop: 220, hit: 430, hold: 860, end: 1300 };
const SIZE = 128;
const ROUND = 25; // the button's corners, square once the lime fills the screen
const WAIT_MS = 1500; // the longest the lime holds for a slow phone
const LIME = 'rgb(198, 244, 50)';

// The number shrinks when it is too wide for the screen (a six-character one on a small phone).
export const fitSize = (text, w) => Math.min(SIZE, Math.floor((w - 48) / (text.length * 0.6)));

// run({ from, kg, unit, lift, onFull, target, onEnd })
//   from: the button's box. kg: '220' or '' (then the lift's name shows).
//   onFull: the lime covers everything; put the workout under it now.
//   target: () => { dock, cell } once they are laid out (cell may be null), or null: not yet.
//   onEnd(landed): over. landed: the number went into its box.
// intro: { o, cell } shared values the workout under it moves with (see useIntro).
export const StartFx = React.forwardRef(function StartFx({ intro }, ref) {
  const { width: W, height: H } = useWindowDimensions();
  const [on, setOn] = useState(null);
  const t = useSharedValue(0);
  const dock = useSharedValue(null);
  const cell = useSharedValue(null);
  const feel = useSharedValue(false);
  const job = useRef(null);
  const raf = useRef(0);

  useEffect(() => () => { job.current = null; cancelAnimationFrame(raf.current); }, []);

  const finish = useCallback((landed) => {
    const j = job.current;
    if (!j) return;
    job.current = null;
    cancelAnimationFrame(raf.current);
    cancelAnimation(t);
    feel.set(false);
    if (!j.full) j.onFull();
    intro.o.set(1);
    intro.cell.set(1);
    setOn(null);
    j.onEnd(!!landed);
  }, [feel, intro, t]);

  const full = useCallback(() => {
    const j = job.current;
    if (!j || j.full) return;
    j.full = true;
    j.onFull();
  }, []);

  // The second half waits for the workout to be on the glass, so it can aim.
  const fall = useCallback(() => {
    const j = job.current;
    if (!j) return;
    full();
    const at = j.target();
    if (!at && performance.now() - j.t0 < WAIT_MS) {
      raf.current = requestAnimationFrame(fall);
      return;
    }
    dock.set((at && at.dock) || { x: 24, y: H - 74, w: W - 48, h: 50 });
    cell.set(j.kg && at && at.cell ? at.cell : null);
    // Measured where things rest; only now do they step back to come in.
    const landed = !!(j.kg && at && at.cell);
    intro.o.set(0);
    if (landed) intro.cell.set(0);
    t.set(withTiming(FX.end, { duration: FX.end - FX.hold, easing: Easing.linear }, (ok) => {
      'worklet';
      if (ok) {
        intro.cell.set(1); // the box shows its own number in the same frame the flying one goes
        scheduleOnRN(finish, landed);
      }
    }));
  }, [H, W, cell, dock, finish, full, intro, t]);

  useImperativeHandle(ref, () => ({
    run: (j) => {
      if (job.current) return false;
      job.current = { ...j, t0: performance.now() };
      dock.set(null);
      cell.set(null);
      t.set(0);
      setOn({ from: j.from || { x: 24, y: H * 0.7, w: W - 48, h: 50 }, kg: j.kg, unit: j.unit, lift: j.lift, size: j.kg ? fitSize(j.kg, W) : 40 });
      // Not in the frame it is made in, or its first steps are lost.
      raf.current = requestAnimationFrame(() => {
        raf.current = requestAnimationFrame(() => {
          feel.set(true);
          t.set(withTiming(FX.hold, { duration: FX.hold, easing: Easing.linear }, (ok) => {
            'worklet';
            if (ok) scheduleOnRN(fall);
          }));
        });
      });
      return true;
    },
    busy: () => !!job.current,
  }), [H, W, cell, dock, fall, feel, t]);

  useAnimatedReaction(() => {
    const x = t.get();
    return { full: x >= FX.flood, hit: x >= FX.hit, o: part(x, FX.hold, FX.end) };
  }, (is, was) => {
    if (!feel.get()) return;
    if (is.full && !(was && was.full)) scheduleOnRN(full);
    if (is.hit && !(was && was.hit)) scheduleOnRN(buzz, 48);
    if (is.o > 0) intro.o.set(is.o);
  });

  const back = useCallback((ms) => {
    'worklet';
    const o = part(ms, FX.hold, FX.end);
    return o < 0.5 ? 8 * o ** 4 : 1 - (-2 * o + 2) ** 4 / 2;
  }, []);
  const by = useMemo(() => [t, dock], [t, dock]);
  const from = on ? on.from : null; // plain, so the lime is drawn as the button from its first frame
  const box = useCallback(() => {
    'worklet';
    const e = back(t.get());
    const d = dock.get();
    const a = e > 0 && d ? d : from || { x: 0, y: 0, w: W, h: H };
    const i = e > 0 && d ? e : (1 - part(t.get(), 0, FX.flood)) ** 3;
    return { x: a.x * i, y: a.y * i, w: mix(W, a.w, i), h: mix(H, a.h, i), r: Math.min(ROUND, a.h / 2, a.w / 2) * Math.min(1, i * 3) };
  }, [back, dock, from, t, W, H]);
  const ink = useCallback(() => {
    'worklet';
    return LIME;
  }, []);
  const lime = useAnimatedStyle(() => ({ opacity: 1 - part(part(t.get(), FX.hold, FX.end), 0.9, 1) }));

  // The number: drops in from above, squashes as it lands, then flies.
  const size = on ? on.size : SIZE;
  const block = useMemo(() => ({ top: H / 2 - 72, h: on && on.kg ? size : 88 }), [H, on, size]);
  const shake = useAnimatedStyle(() => {
    const s = part(t.get(), FX.hit, FX.hit + 200);
    return { transform: [{ translateY: s > 0 && s < 1 ? 9 * (1 - s) ** 2 * Math.cos(s * 18) : 0 }] };
  });
  const number = useAnimatedStyle(() => {
    const ms = t.get();
    const o = part(ms, FX.hold, FX.end);
    const c = cell.get();
    if (o > 0 && c) {
      // Once landed the box shows its own number, so this one is hidden at once, never both.
      const e = back(ms);
      const m = mix(1, c.font / size, e);
      return { opacity: o < 1 ? 1 : 0, transform: [{ translateX: (c.x + c.w / 2 - W / 2) * e }, { translateY: (c.y + c.h / 2 - (block.top + block.h / 2)) * e }, { scale: m }] };
    }
    const k = part(ms, FX.drop, FX.hit);
    const s = part(ms, FX.hit, FX.hit + 200);
    const b = s > 0 && s < 1 ? Math.sin(s * Math.PI) * (1 - s) : 0;
    const q = 1.9 - 0.9 * k * k;
    // It grows from its feet: the middle moves up by half of what it is taller.
    const sy = q * (1 - 0.1 * b);
    return { opacity: o > 0 ? Math.max(0, 1 - o * 3) : Math.min(1, k * 2.5), transform: [{ translateX: 0 }, { translateY: -90 * (1 - k * k) - (block.h / 2) * (sy - 1) }, { scaleX: q * (1 + 0.05 * b) }, { scaleY: sy }] };
  }, [size, block, W]);
  const light = useAnimatedStyle(() => ({ opacity: cell.get() ? part(back(t.get()), 0.38, 0.52) : 0 }));
  const dark = useAnimatedStyle(() => ({ opacity: cell.get() ? 1 - part(back(t.get()), 0.38, 0.52) : 1 }));
  const words = useAnimatedStyle(() => {
    const o = part(t.get(), FX.hold, FX.end);
    return { opacity: o > 0 ? Math.max(0, 1 - o * 5) : part(t.get(), FX.hit, FX.hit + 200) };
  });

  if (!on) return null;
  const n = { s: size, w: 700, lh: on.kg ? size : 44, ls: on.kg ? -0.05 : -0.02, center: true, num: 'tabular', maxFontSizeMultiplier: 1 };
  const text = on.kg || on.lift;
  return (
    <View
      onStartShouldSetResponder={() => true}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="start-fx"
      style={StyleSheet.absoluteFill}
    >
      <Shape by={by} box={box} ink={ink} style={lime} needsOffscreenAlphaCompositing />
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 24, right: 24, top: block.top }, shake]}>
        <Animated.View style={[{ height: block.h, justifyContent: 'center' }, number]}>
          <Animated.View style={dark}><T {...n} c={C.onLime} numberOfLines={on.kg ? 1 : 2} textBreakStrategy="balanced">{text}</T></Animated.View>
          {on.kg ? <Animated.View style={[StyleSheet.absoluteFill, { justifyContent: 'center' }, light]}><T {...n} c={C.ink} numberOfLines={1}>{text}</T></Animated.View> : null}
        </Animated.View>
        {on.kg ? <Animated.View style={words}><T s={20} w={700} lh={28} c={C.onLime} center maxFontSizeMultiplier={1} style={{ marginTop: 4 }}>{`${on.unit} ${on.lift.toLowerCase()}`}</T></Animated.View> : null}
      </Animated.View>
    </View>
  );
});

// What the workout under the lime moves with: o runs 0 to 1 while the lime falls away, cell is 0
// while the flying number stands in for the one in the box.
export function useIntro() {
  const o = useSharedValue(1);
  const cell = useSharedValue(1);
  return useMemo(() => ({ o, cell }), [o, cell]);
}
// One card of the list: up 24 px and in, each a little after the one before.
export function IntroItem({ intro, i, style, children, ...p }) {
  const move = useAnimatedStyle(() => {
    const o = intro ? intro.o.get() : 1;
    if (o >= 1) return { opacity: 1, zIndex: 0, transform: [{ translateY: 0 }] };
    const a = part(o, 0.25 + Math.min(i, 7) * 0.08, 0.85 + Math.min(i, 3) * 0.05);
    return { opacity: i > 0 ? a : 1, transform: [{ translateY: 24 * (1 - a) ** 3 }] };
  });
  return <Animated.View style={[style, move]} {...p}>{children}</Animated.View>;
}
// The first weight's box: empty while its number is in the air, then it takes the landing.
export const IntroNumber = React.forwardRef(function IntroNumber({ intro, landing, children }, ref) {
  const show = useAnimatedStyle(() => ({ opacity: intro.cell.get() }));
  return <Animated.View ref={ref} collapsable={false} style={show}><Animated.View style={landing}>{children}</Animated.View></Animated.View>;
});
