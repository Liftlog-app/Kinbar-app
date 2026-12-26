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

const H = 48;
const SAY_MS = 100; // while it spins, the rest of the screen hears this often at most

// The numbers, drawn in one go. Sixty of them as views would each cost something every frame.
const Drum = React.memo(function Drum({ texts, pos, w }) {
  const k = Math.min(1.1, useWindowDimensions().fontScale || 1);
  const big = useSkFont(800, 28 * k);
  const small = useSkFont(800, 20 * k);
  const paint = useMemo(() => {
    const p = Skia.Paint();
    p.setAntiAlias(true);
    p.setColor(Skia.Color(C.ink));
    return p;
  }, []);
  // Each number's letters and where they go, centred, with the design's -0.04 em tracking.
  const rows = useMemo(() => {
    if (!big || !small) return null;
    return texts.map((s) => {
      const long = s.length > 4;
      const font = long ? small : big;
      const gap = -0.04 * (long ? 20 : 28) * k;
      const ids = font.getGlyphIDs(s);
      const wide = font.getGlyphWidths(ids);
      let x = -wide.reduce((a, b) => a + b + gap, 0) / 2;
      const at = wide.map((g) => { const p = { x, y: 0 }; x += g + gap; return p; });
      return { long, ids, at };
    });
  }, [texts, big, small, k]);
  const base = useMemo(() => [big, small].map((f) => { const m = f && f.getMetrics(); return m ? -(m.ascent + m.descent) / 2 : 0; }), [big, small]);
  const picture = useDerivedValue(() => {
    const p = pos.get();
    return createPicture((c) => {
      if (!rows) return;
      for (let i = Math.max(0, Math.ceil(p - 1.5)); i <= Math.min(rows.length - 1, p + 1.5); i++) {
        const d = i - p;
        const a = Math.abs(d);
        const o = 1 - a * 0.68;
        if (o <= 0) continue;
        const { long, ids, at } = rows[i];
        const z = 1 - Math.min(0.45, a * 0.3);
        paint.setAlphaf(o);
        c.save();
        c.translate(w / 2, H * 1.5 + d * H * (1 - Math.min(a, 2) * 0.06));
        c.scale(z, z);
        c.drawGlyphs(ids, at, 0, base[long ? 1 : 0], long ? small : big, paint);
        c.restore();
      }
    }, { width: w, height: H * 3 });
  }, [rows, base, w, big, small]);
  return <Canvas pointerEvents="none" style={{ width: w, height: H * 3 }}><Picture picture={picture} /></Canvas>;
});

// A wheel you spin: drag, flick, or tap a neighbour. `order` delays its little spin on opening.
export function Wheel({ values, value, format = String, label, onPick, still, order = 0, testID }) {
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
    buzz(3);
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
    pos.set(Math.max(0, at - 3) || Math.min(max, at + 2));
    pos.set(withDelay(60 + order * 70, withTiming(at, { duration: 620, easing: OUT4 })));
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
      const to = tap ? p + Math.round((y - H * 1.5) / H) : p - (v * 220) / H;
      roll(to, Math.min(1000, 240 + Math.abs(to - p) * 70));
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
        {w ? <Drum texts={texts} pos={pos} w={w} /> : null}
      </View>
    </GestureDetector>
  );
}
export const WheelBand = () => <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: H, height: H, borderRadius: 16, backgroundColor: C.key }} />;
