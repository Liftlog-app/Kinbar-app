import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Canvas, Circle, DashPathEffect, Group, LinearGradient, Path, Skia, vec } from '@shopify/react-native-skia';
import Animated, { useDerivedValue, useReducedMotion } from 'react-native-reanimated';
import { C } from './parts';

const at = (Y, x) => {
  'worklet';
  const i = Math.min(Y.length - 1, Math.max(0, x) * (Y.length - 1));
  const a = Math.floor(i);
  return Y[a] + ((Y[a + 1] === undefined ? Y[a] : Y[a + 1]) - Y[a]) * (i - a);
};
const pt = (Y, x, w, h, s) => {
  'worklet';
  return [24 + x * (w - 48), h - s.low - at(Y, x) * (h - s.high)];
};
function run(Y, from, to, w, h, s, close) {
  'worklet';
  const b = Skia.PathBuilder.Make();
  if (to <= from + 0.0005) return b.build();
  const n = Math.max(2, Math.ceil((to - from) * 160));
  if (close) b.moveTo(24, h);
  for (let i = 0; i <= n; i++) {
    const p = pt(Y, from + ((to - from) * i) / n, w, h, s);
    if (i || close) b.lineTo(p[0], p[1]);
    else b.moveTo(p[0], p[1]);
  }
  if (close) {
    b.lineTo(24 + to * (w - 48), h);
    b.close();
  }
  return b.build();
}

// A line that climbs from left to right with a big head, on Welcome back and Trial ended.
//   Y      heights from 0 to 1, evenly spread      p     shared: how far it is drawn, 0 to 1
//   cut    up to here in `color`, white after      rest  dots for what is still ahead
//   done   the head sends out a ring               low, high  room under and around the line
export function Road({ Y, p, cut = 1, color = C.ink, tint = 0.22, rest, restOn, done, low = 8, high = 20, label, onSize, children, style }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const { w, h } = size;
  const still = useReducedMotion();
  const s = useMemo(() => ({ low, high }), [low, high]);
  const mine = useDerivedValue(() => run(Y, 0, Math.min(p.get(), cut), w, h, s), [Y, cut, w, h, s]);
  const more = useDerivedValue(() => run(Y, cut, p.get(), w, h, s), [Y, cut, w, h, s]);
  const area = useDerivedValue(() => run(Y, 0, p.get(), w, h, s, true), [Y, w, h, s]);
  // The tint starts at the highest point drawn so far.
  const top = useDerivedValue(() => {
    let y = h;
    for (let i = 0; i <= 40; i++) y = Math.min(y, pt(Y, (p.get() * i) / 40, w, h, s)[1]);
    return vec(0, y);
  }, [Y, w, h, s]);
  const ahead = useMemo(() => (rest && w ? run(Y, cut, 1, w, h, s) : null), [rest, Y, cut, w, h, s]);
  const cx = useDerivedValue(() => 24 + p.get() * (w - 48), [w]);
  const cy = useDerivedValue(() => pt(Y, p.get(), w, h, s)[1], [Y, w, h, s]);
  const head = useDerivedValue(() => (p.get() > cut + 0.001 ? C.ink : color), [cut, color]);
  const rgb = color === C.gain ? '62,207,110' : '242,242,238';
  const [end, setEnd] = useState(null); // where the ring sits, once the head has stopped
  useEffect(() => {
    if (done && w) setEnd(pt(Y, p.get(), w, h, s));
    else setEnd(null);
  }, [done, Y, w, h, s]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={[{ flex: 1, minHeight: 104, maxHeight: 260, marginHorizontal: -24, paddingBottom: 28 }, style]}>
      <View
        pointerEvents="none"
        style={{ flex: 1 }}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setSize({ w: width, h: height });
          if (onSize) onSize(width);
        }}
      >
        {w ? (
          <Canvas style={{ position: 'absolute', left: 0, right: 0, top: -20, bottom: -20 }}>
            <Shift>
              {ahead ? <Path path={ahead} style="stroke" strokeWidth={3} strokeCap="round" color="#5a5a56" end={restOn}><DashPathEffect intervals={[0.1, 9]} /></Path> : null}
              <Path path={area}><LinearGradient start={top} end={vec(0, h)} colors={[`rgba(${rgb},${tint})`, `rgba(${rgb},0)`]} /></Path>
              <Path path={more} style="stroke" strokeWidth={4} strokeCap="round" strokeJoin="round" color={C.ink} />
              <Path path={mine} style="stroke" strokeWidth={4} strokeCap="round" strokeJoin="round" color={color} />
              <Circle cx={cx} cy={cy} r={8} color={head} />
            </Shift>
          </Canvas>
        ) : null}
        {end && !still ? <Animated.View style={{ position: 'absolute', left: end[0] - 16, top: end[1] - 16, width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: done === 'full' ? C.ink : color, opacity: 0, animationName: { from: { opacity: 0.8, transform: [{ scale: 0.5 }] }, to: { opacity: 0, transform: [{ scale: 2.4 }] } }, animationDuration: 1800, animationTimingFunction: 'ease-out', animationIterationCount: 'infinite' }} /> : null}
      </View>
      {children}
    </View>
  );
}
// The canvas is 20 px taller each way, so a head at the very top isn't cut.
const Shift = ({ children }) => <Group transform={[{ translateY: 20 }]}>{children}</Group>;
