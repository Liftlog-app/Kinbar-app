import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedReaction, useAnimatedStyle, useFrameCallback, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { buzz } from '../device/haptics';
import { OUT4 } from '../onboard/frame';
import { C, EASE } from '../onboard/parts';
import { Line1 } from './Card';

// While a lift is held every lift is one line, the one you hold follows your finger and the others make
// room. It lies over the cards, which stay as they are underneath, so letting go has nothing to undo.
export const H = 64;
export const STEP = 72; // a line and the space under it
const ROLL = 6; // px a frame, near an edge

// A place in the list for the finger at y, with the list's first line at `base`.
export const slotAt = (y, base, n) => {
  'worklet';
  return Math.max(0, Math.min(n - 1, Math.round((y - base - H / 2) / STEP)));
};

function Item({ coach, name, j, i, n, y, base, to, was, still }) {
  const held = j === i;
  const slot = useSharedValue(j);
  useAnimatedReaction(
    () => { const t = to.get(); return j > i && j <= t ? j - 1 : j < i && j >= t ? j + 1 : j; },
    (at, old) => { if (at !== old) slot.set(still ? at : withTiming(at, { duration: 280, easing: OUT4 })); },
  );
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: held ? y.get() - H / 2 : base.get() + slot.get() * STEP }] }));
  const enter = held || still ? null : { animationName: { from: { opacity: 0.2, transform: [{ translateY: was }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } }, animationDuration: 200, animationTimingFunction: EASE };
  return (
    <Animated.View testID={`mv-${j}`} style={[{ position: 'absolute', left: 0, right: 0, top: 0, zIndex: held ? 2 : 1 }, style]}>
      <Animated.View style={enter}><Line1 coach={coach} name={name} lit={held} /></Animated.View>
    </Animated.View>
  );
}

// held: { i, y0 (where the finger was), tops (the cards' tops) }, all in the page's own px.
// clip: where Cancel and Update end; they stay on top.
// finger: { from, at }. out: a shared value that says where it all stands: { to, base, y }.
export function Mover({ coach, names, held, finger, out, clip, hi, lo, pad, still }) {
  const { i, y0, tops } = held;
  const n = names.length;
  const start = y0 - i * STEP - H / 2;
  const base = useSharedValue(start);
  const y = useSharedValue(y0);
  const to = useSharedValue(i);
  const put = () => {
    'worklet';
    const f = finger.get();
    y.set(y0 + f.at - f.from);
    const next = slotAt(y.get(), base.get(), n);
    if (next !== to.get()) {
      to.set(next);
      scheduleOnRN(buzz, 10);
    }
    out.set({ to: next, base: base.get(), y: y.get() });
  };
  useAnimatedReaction(() => finger.get().at, () => put());
  // Near an edge the lifts that don't fit come into view.
  useFrameCallback(() => {
    'worklet';
    const a = base.get();
    const z = a + n * STEP - 8;
    const at = y.get();
    const d = at < hi + H && a < hi ? Math.min(ROLL, hi - a) : at > lo - H && z > lo ? -Math.min(ROLL, z - lo) : 0;
    if (!d) return;
    base.set(a + d);
    put();
  });
  return (
    <View testID="edit-mover" pointerEvents="none" collapsable={false} style={[StyleSheet.absoluteFill, { top: clip, overflow: 'hidden', backgroundColor: C.bg, zIndex: 1 }]}>
      <View style={{ position: 'absolute', left: pad, right: pad, top: -clip, bottom: 0 }}>
        {names.map((name, j) => <Item key={name} coach={coach} name={name} j={j} i={i} n={n} y={y} base={base} to={to} was={Math.max(-240, Math.min(240, (tops[j] ?? start) - start - j * STEP))} still={still} />)}
      </View>
    </View>
  );
}
