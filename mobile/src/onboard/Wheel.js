import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { Canvas, Picture, Skia, createPicture } from '@shopify/react-native-skia';
import { GestureDetector } from 'react-native-gesture-handler';
import { cancelAnimation, useAnimatedReaction, useDerivedValue, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { buzz } from '../device/haptics';
import { useDrag } from './drag';
import { OUT4 } from './frame';
import { C, useStable } from './parts';
import { useSkFont } from './skFont';

// How a wheel looks and turns, from the design. The setup's, and the smaller one of the program
// builder (each in a box of its own).
//   h      a row's height;  spin  how it rolls to its number on opening: [from below, from above, ms, first wait, wait per wheel]
//   roll   [ms at least, ms per row, ms at most];  fling  px a flick goes on per px/ms
const SETUP = { h: 48, big: 28, small: 20, weight: 800, track: -0.04, far: 1.5, fade: (a) => { 'worklet'; return 1 - a * 0.68; }, shrink: [0.45, 0.3], pack: 0.06, spin: [3, 2, 620, 60, 70], roll: [240, 70, 1000], fling: 220, tick: 3 };
export const BOXED = { h: 44, big: 20, small: 20, weight: 700, track: 0, far: 1.8, fade: (a) => { 'worklet'; return a < 0.5 ? 1 : 1.12 - a * 0.6; }, shrink: [0.3, 0.24], pack: 0.08, spin: [2, 1, 280, 40, 60], roll: [200, 40, 420], fling: 160, tick: 10 };
const SAY_MS = 100; // while it spins, the rest of the screen hears this often at most

// The numbers, drawn in one go. Sixty of them as views would each cost something every frame.
const Drum = React.memo(function Drum({ texts, pos, w, look }) {
  const { h: H, far, fade, shrink, pack, track } = look;
  const k = Math.min(1.1, useWindowDimensions().fontScale || 1);
  const big = useSkFont(look.weight, look.big * k);
  const small = useSkFont(look.weight, look.small * k);
  const paint = useMemo(() => {
    const p = Skia.Paint();
    p.setAntiAlias(true);
    p.setColor(Skia.Color(C.ink));
    return p;
  }, []);
  // Each number's letters and where they go, centred, with the design's tracking.
  const rows = useMemo(() => {
    if (!big || !small) return null;
    return texts.map((s) => {
      const long = s.length > 4;
      const font = long ? small : big;
      const gap = track * (long ? look.small : look.big) * k;
      const ids = font.getGlyphIDs(s);
      const wide = font.getGlyphWidths(ids);
      let x = -wide.reduce((a, b) => a + b + gap, 0) / 2;
      const at = wide.map((g) => { const p = { x, y: 0 }; x += g + gap; return p; });
      return { long, ids, at };
    });
  }, [texts, big, small, k, look, track]);
  const base = useMemo(() => [big, small].map((f) => { const m = f && f.getMetrics(); return m ? -(m.ascent + m.descent) / 2 : 0; }), [big, small]);
  const picture = useDerivedValue(() => {
    const p = pos.get();
    return createPicture((c) => {
      if (!rows) return;
      for (let i = Math.max(0, Math.ceil(p - far)); i <= Math.min(rows.length - 1, p + far); i++) {
        const d = i - p;
        const a = Math.abs(d);
        const o = fade(a);
        if (o <= 0) continue;
        const { long, ids, at } = rows[i];
        const z = 1 - Math.min(shrink[0], a * shrink[1]);
        paint.setAlphaf(o);
        c.save();
        c.translate(w / 2, H * 1.5 + d * H * (1 - Math.min(a, 2) * pack));
        c.scale(z, z);
        c.drawGlyphs(ids, at, 0, base[long ? 1 : 0], long ? small : big, paint);
        c.restore();
      }
    }, { width: w, height: H * 3 });
  }, [rows, base, w, big, small, look]);
  return <Canvas pointerEvents="none" style={{ width: w, height: H * 3 }}><Picture picture={picture} /></Canvas>;
});

// A wheel you spin: drag, flick, or tap a neighbour. `order` delays its little spin on opening.
export function Wheel({ values, value, format = String, label, onPick, still, order = 0, look = SETUP, testID }) {
  const { h: H, spin, roll: pace, fling } = look;
  const texts = useMemo(() => values.map((v) => format(v)), [values]); // eslint-disable-line react-hooks/exhaustive-deps
  const [w, setW] = useState(0);
  const at = Math.max(0, values.indexOf(value));
  const pos = useSharedValue(at);
  const quiet = useSharedValue(true); // moving by itself: nothing is picked and nothing buzzes
  const last = useRef(at); // the number under the band
  const told = useRef(at); // the one the screen knows
  const wait = useRef(null);
  const max = values.length - 1;
  const tell = useStable(() => {
    clearTimeout(wait.current);
    wait.current = null;
    if (told.current === last.current) return;
    told.current = last.current;
    onPick(values[last.current]);
  });
  const pass = useStable((n) => {
    if (n === last.current) return;
    last.current = n;
    buzz(look.tick);
    if (!wait.current) wait.current = setTimeout(tell, SAY_MS);
  });
  const land = useStable((n) => { pass(n); tell(); });
  useEffect(() => () => clearTimeout(wait.current), []);
  useAnimatedReaction(() => Math.max(0, Math.min(max, Math.round(pos.get()))), (n, was) => { if (was !== null && n !== was && !quiet.get()) scheduleOnRN(pass, n); }, [max]);
  // Opening, or a new kind of target: it rolls the last few steps to its number.
  useEffect(() => {
    last.current = at;
    told.current = at;
    quiet.set(true);
    if (still) {
      pos.set(at);
      return;
    }
    pos.set(Math.max(0, at - spin[0]) || Math.min(max, at + spin[1]));
    pos.set(withDelay(spin[3] + order * spin[4], withTiming(at, { duration: spin[2], easing: OUT4 })));
  }, [values]); // eslint-disable-line react-hooks/exhaustive-deps
  const roll = (to, ms) => {
    'worklet';
    const n = Math.max(0, Math.min(max, Math.round(to)));
    quiet.set(false);
    if (still) {
      pos.set(n);
      scheduleOnRN(land, n);
      return;
    }
    pos.set(withTiming(n, { duration: ms, easing: OUT4 }, (ok) => {
      'worklet';
      if (ok) scheduleOnRN(land, n);
    }));
  };
  const from = useSharedValue(0);
  const drag = useDrag({
    axis: 'y',
    grab: () => {
      'worklet';
      cancelAnimation(pos);
      quiet.set(false);
      from.set(pos.get());
    },
    move: (by) => {
      'worklet';
      pos.set(Math.max(-0.4, Math.min(max + 0.4, from.get() - by / H)));
    },
    let_: ({ tap, v, at: y }) => {
      'worklet';
      const p = pos.get();
      const to = tap ? p + Math.round((y - H * 1.5) / H) : p - (v * fling) / H;
      roll(to, Math.min(pace[2], pace[0] + Math.abs(to - p) * pace[1]));
    },
  });
  return (
    <GestureDetector gesture={drag}>
      <View
        collapsable={false}
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: texts[at] }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => roll(last.current + (e.nativeEvent.actionName === 'increment' ? 1 : -1), 160)}
        testID={testID}
        style={{ flex: 1, height: H * 3, overflow: 'hidden', borderRadius: 16 }}
      >
        {w ? <Drum texts={texts} pos={pos} w={w} look={look} /> : null}
      </View>
    </GestureDetector>
  );
}
export const WheelBand = () => <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: SETUP.h, height: SETUP.h, borderRadius: 16, backgroundColor: C.key }} />;
