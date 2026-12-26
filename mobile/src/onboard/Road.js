import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Canvas, Circle, DashPathEffect, Group, LinearGradient, Path, Skia, vec } from '@shopify/react-native-skia';
import Animated, { useDerivedValue } from 'react-native-reanimated';
import { C } from './parts';
import { useReducedMotion } from '../device/motion';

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
// The line from one point to another, once per size.
function shape(Y, from, to, w, h, s, close) {
  const b = Skia.PathBuilder.Make();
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
  // Nothing is rebuilt while it moves: a window opens over the finished line and its tint.
  const kit = useMemo(() => {
    if (!w) return null;
    const tops = []; // the highest point drawn so far, where the tint starts
    let y = h;
    for (let i = 0; i <= 160; i++) tops.push((y = Math.min(y, pt(Y, i / 160, w, h, s)[1])));
    return { line: shape(Y, 0, 1, w, h, s), area: shape(Y, 0, 1, w, h, s, true), ahead: rest && cut < 1 ? shape(Y, cut, 1, w, h, s) : null, tops };
  }, [Y, cut, rest, w, h, s]);
  const tops = kit ? kit.tops : null;
  const X = (x) => { 'worklet'; return 24 + x * (w - 48); };
  const mine = useDerivedValue(() => ({ x: 0, y: -40, width: p.get() > 0.0005 ? X(Math.min(p.get(), cut)) : 0, height: h + 80 }), [cut, w, h]);
  const more = useDerivedValue(() => ({ x: X(cut), y: -40, width: Math.max(0, p.get() - cut) * (w - 48), height: h + 80 }), [cut, w, h]);
  const under = useDerivedValue(() => ({ x: 0, y: -40, width: p.get() > 0.0005 ? X(p.get()) : 0, height: h + 80 }), [w, h]);
  const top = useDerivedValue(() => vec(0, tops ? tops[Math.min(160, Math.max(0, Math.round(p.get() * 160)))] : 0), [tops]);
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
        {kit ? (
          <Canvas style={{ position: 'absolute', left: 0, right: 0, top: -20, bottom: -20 }}>
            <Shift>
              {kit.ahead ? <Path path={kit.ahead} style="stroke" strokeWidth={3} strokeCap="round" color="#5a5a56" end={restOn}><DashPathEffect intervals={[0.1, 9]} /></Path> : null}
              <Group clip={under}><Path path={kit.area}><LinearGradient start={top} end={vec(0, h)} colors={[`rgba(${rgb},${tint})`, `rgba(${rgb},0)`]} /></Path></Group>
              {cut < 1 ? <Group clip={more}><Path path={kit.line} style="stroke" strokeWidth={4} strokeCap="round" strokeJoin="round" color={C.ink} /></Group> : null}
              <Group clip={mine}><Path path={kit.line} style="stroke" strokeWidth={4} strokeCap="round" strokeJoin="round" color={color} /></Group>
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
