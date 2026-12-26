import React, { useMemo } from 'react';
import { View } from 'react-native';
import { Canvas, Circle, DashPathEffect, Line, Path, Skia, vec } from '@shopify/react-native-skia';
import { useDerivedValue } from 'react-native-reanimated';
import { C } from '../onboard/parts';
import { out3, part } from './moment';

export function pathOf(P) {
  'worklet';
  const b = Skia.PathBuilder.Make();
  for (let i = 0; i < P.length; i++) {
    if (i) b.lineTo(P[i][0], P[i][1]);
    else b.moveTo(P[i][0], P[i][1]);
  }
  return b.build();
}

// The line's points when `k` (0 to 1) of the new session has been drawn: it makes room on the
// right and grows one more point.
export function lineAt(V, next, k, W, H) {
  'worklet';
  const w = W - 8;
  const n = V.length - 1 + (next == null ? 0 : k);
  const last = V[V.length - 1];
  const v1 = next == null ? last : last + (next - last) * k;
  const lo = Math.min(...V, v1);
  const hi = Math.max(...V, v1);
  const y = (v) => 5 + (H - 10) * (1 - (v - lo) / (hi - lo || 1));
  const P = V.map((v, i) => [1.5 + (n ? (i * w) / n : 0), y(v)]);
  if (next != null && k > 0) P.push([1.5 + w, y(v1)]);
  return P;
}

// The line under the number on top. `gain`: the last session is drawn thick and green, the rest grey.
export function HeroLine({ V, next = null, gain, color, width, height, moment, label }) {
  const { t, tl } = moment;
  const pts = useDerivedValue(() => (V ? lineAt(V, next, next == null ? 1 : part(t.get(), tl.from, tl.to), width, height) : null), [V, next, width, height, tl]);
  const base = useDerivedValue(() => {
    const P = pts.get();
    if (!P) return pathOf([]);
    return pathOf(gain && P.length > V.length ? P.slice(0, -1) : P);
  }, [V, gain]);
  const fresh = useDerivedValue(() => {
    const P = pts.get();
    return pathOf(P && gain && P.length > V.length ? P.slice(-2) : []);
  }, [V, gain]);
  const cx = useDerivedValue(() => { const P = pts.get(); return P ? P[P.length - 1][0] : 0; });
  const cy = useDerivedValue(() => { const P = pts.get(); return P ? P[P.length - 1][1] : 0; });
  const r = useDerivedValue(() => {
    if (!gain) return 4.5;
    const z = part(t.get(), tl.hit, tl.hit + 350);
    return 4.5 + 2.5 * out3(z) + 4 * Math.sin(Math.PI * z) * (1 - z);
  }, [gain, tl]);
  const ends = useMemo(() => [vec(12, height / 2), vec(width - 4.5, height / 2)], [width, height]);
  return (
    // The dot may reach past the graph's own edge, so the canvas is a little bigger than it.
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ height, marginTop: 16 }} testID="total-line">
      <Canvas pointerEvents="none" style={{ position: 'absolute', left: -8, right: -8, top: -8, height: height + 16 }}>
        {V ? (
          <>
            <Path path={base} transform={PAD} style="stroke" strokeWidth={2.5} strokeCap="round" strokeJoin="round" color={gain ? '#6e6e69' : color} />
            <Path path={fresh} transform={PAD} style="stroke" strokeWidth={4} strokeCap="round" strokeJoin="round" color={color} />
            <Circle cx={cx} cy={cy} r={r} transform={PAD} color={color} />
          </>
        ) : (
          <>
            <Line p1={ends[0]} p2={ends[1]} transform={PAD} color="#4a4a4a" style="stroke" strokeWidth={2} strokeCap="round"><DashPathEffect intervals={[1, 7]} /></Line>
            <Circle cx={4.5} cy={height / 2} r={4.5} transform={PAD} color={C.mute} />
          </>
        )}
      </Canvas>
    </View>
  );
}
const PAD = [{ translateX: 8 }, { translateY: 8 }];
