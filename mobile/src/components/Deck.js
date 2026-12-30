import React, { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { buzz } from '../device/haptics';
import { useReducedMotion } from '../device/motion';
import { OUT4 } from '../onboard/frame';
import { useStable } from '../onboard/parts';

// Cards you swipe through, one in front (Nheil 2026-12-30): the week's workouts as a stack, and the
// plan's weeks side by side. Only the card in front and its two neighbours exist.
//
// Every card has a number of its own (its key) that never changes, and `pos` says which number is in
// front. A swipe only moves `pos`, so when it ends nothing has to be put back: no frame can show the
// old card in the new card's place.
const SLOP = 6; // before a ScrollView (8) takes the touch, or the tabs would swipe too
const MS = 280;
const mod = (a, n) => ((a % n) + n) % n;

const Slide = React.memo(function Slide({ v, pos, o, step, stack, front, z, inset, children }) {
  const move = useAnimatedStyle(() => {
    const r = v - pos.get();
    // At rest it also sets a style that doesn't move, so the phone knows where the buttons are now.
    if (r === 0) return stack ? { opacity: o.get(), zIndex: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] } : { opacity: o.get(), zIndex: 1, transform: [{ translateX: 0 }] };
    if (!stack) return { opacity: 1, transform: [{ translateX: r * step }] };
    const back = Math.max(0, Math.min(1, r));
    return { opacity: r >= 1 || r <= -1 ? 0 : 1, transform: [{ translateX: Math.min(0, r) * step }, { translateY: 8 * back }, { scale: 1 - 0.06 * back }] };
  });
  return (
    <View
      collapsable={false}
      pointerEvents={front ? 'auto' : 'none'}
      accessibilityElementsHidden={!front}
      importantForAccessibility={front ? 'auto' : 'no-hide-descendants'}
      style={front ? { zIndex: z } : { position: 'absolute', top: 0, left: inset, right: inset, zIndex: z }}
    >
      <Animated.View style={move}>{children}</Animated.View>
    </View>
  );
});

// i: the card in front (0 to n - 1); change it and that card is there at once. loop: after the last
// comes the first. tag: what
// the cards are of; another one fades in. step: how far a card travels. inset: room at both sides that belongs to it too.
// render(i, front) draws a card. onPick(i): a swipe, or go(i) on the ref, has come to rest there.
export const Deck = React.forwardRef(function Deck({ i, n, loop = false, stack = false, step, inset = 0, tag, render, onPick, onLayout, style, testID, children }, ref) {
  const still = useReducedMotion() || globalThis.__kinbarMotion === false;
  const [at, setAt] = useState({ v: 0, i });
  const [jump, setJump] = useState(null); // { v, i }: the next card is one from further away
  const pos = useSharedValue(0);
  const busy = useSharedValue(false);
  const from = useSharedValue(0);
  const on = useSharedValue(false);
  if (at.i !== i && !jump) setAt({ v: at.v, i }); // it was changed from outside
  const near = (d) => (jump && jump.v === at.v + d ? jump.i : loop ? (n > 1 ? mod(at.i + d, n) : -1) : at.i + d >= 0 && at.i + d < n ? at.i + d : -1);
  const prev = near(-1);
  const next = near(1);
  // Another card without a swipe: it fades in where it stands.
  const o = useSharedValue(1);
  const was = useRef({ v: at.v, i: at.i, tag });
  useLayoutEffect(() => {
    const w = was.current;
    was.current = { v: at.v, i: at.i, tag };
    if (still || (w.tag === tag && (w.i === at.i || w.v !== at.v))) return;
    o.set(0);
    o.set(withTiming(1, { duration: 240, easing: OUT4 }));
  }, [at, tag, o, still]);

  const landed = useStable((v) => {
    const to = v === at.v ? at.i : near(v - at.v);
    if (v !== at.v && to >= 0) {
      setAt({ v, i: to });
      onPick(to);
    } else busy.set(false);
    if (jump) setJump(null);
  });
  // Only once the new card is the one in front can the next swipe begin.
  useLayoutEffect(() => { busy.set(false); }, [at.v, busy]);
  const slide = useStable((v) => {
    busy.set(true);
    if (still) {
      pos.set(v);
      landed(v);
      return;
    }
    pos.set(withTiming(v, { duration: MS, easing: OUT4 }, (done) => {
      'worklet';
      if (done) scheduleOnRN(landed, v);
    }));
  });
  // Further than the next card: that card takes the neighbour's place first.
  useEffect(() => { if (jump) slide(jump.v); }, [jump, slide]);
  const go = useStable((to, dir) => {
    if (busy.get() || on.get() || to === at.i || to < 0 || to >= n) return;
    const d = dir || (to < at.i ? -1 : 1);
    if (near(d) === to) slide(at.v + d);
    else {
      busy.set(true);
      setJump({ v: at.v + d, i: to });
    }
  });
  useImperativeHandle(ref, () => ({ go }), [go]);
  const buzzed = useStable(() => buzz(10));

  const { v } = at;
  const hasPrev = prev >= 0;
  const hasNext = next >= 0;
  const pan = usePanGesture({
    enabled: n > 1,
    activeOffsetX: [-SLOP, SLOP],
    failOffsetY: [-10, 10],
    maxPointers: 1,
    onActivate: (e) => {
      'worklet';
      if (busy.get()) return;
      on.set(true);
      cancelAnimation(pos);
      from.set(e.translationX > 0 ? SLOP : -SLOP);
    },
    onUpdate: (e) => {
      'worklet';
      if (!on.get()) return;
      const x = (e.translationX - from.get()) / step;
      const free = x > 0 ? hasPrev : hasNext;
      pos.set(v - Math.max(-1, Math.min(1, free ? x : x * 0.2)));
    },
    onFinalize: (e) => {
      'worklet';
      if (!on.get()) return;
      on.set(false);
      busy.set(true);
      const gone = v - pos.get(); // to the right: the card before
      const speed = (e.velocityX || 0) / 1000;
      const d = gone > 0 ? -1 : 1;
      const fast = -d * speed;
      const leave = !e.canceled && gone !== 0 && (d < 0 ? hasPrev : hasNext) && fast > -0.2 && (fast > 0.35 || Math.abs(gone) > 0.3);
      const to = leave ? v + d : v;
      if (leave) scheduleOnRN(buzzed);
      pos.set(withTiming(to, { duration: MS, easing: OUT4 }, (done) => {
        'worklet';
        if (done) scheduleOnRN(landed, to);
      }));
    },
  });

  const cards = [[v - 1, prev, 3], [v, at.i, 2], [v + 1, next, 1]].filter((c) => c[1] >= 0);
  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false} onLayout={onLayout} testID={testID} style={[{ marginHorizontal: -inset, paddingHorizontal: inset }, style]}>
        {children}
        {cards.map(([k, j, z]) => <Slide key={k} v={k} pos={pos} o={o} step={step} stack={stack} front={k === v} z={z} inset={inset}>{render(j, k === v)}</Slide>)}
      </View>
    </GestureDetector>
  );
});
