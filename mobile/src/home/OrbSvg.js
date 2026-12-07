import React from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import Svg, { Circle, Defs, G, RadialGradient, Stop } from 'react-native-svg';

// The orb (Nheil, 2026-12-04/07): a sphere of glowing particles, drawn once with SVG and
// moved only with native-driver transforms and opacity, so it costs the JS thread nothing:
//   - two copies of the sphere seen from slightly different angles cross-fade, so the
//     particles seem to shimmer and turn,
//   - the whole orb slowly spins and breathes (scale),
//   - a loose ring of dust turns the other way.
// Reduced motion: it stands still. Since 2026-12-07 phones draw SkiaOrb.js instead; this SVG
// orb stays for the web previews and as a fallback if the shader cannot be made.

const N = 340;
const DUST = 70;
const GA = Math.PI * (3 - Math.sqrt(5));

// Fibonacci sphere, lightly bumped with noise, turned by `rot` around the vertical axis and
// projected flat. Points at the back are smaller and dimmer.
function sphere(R, rot, seed) {
  const out = [];
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = GA * i;
    const x = Math.cos(th) * r;
    const z = Math.sin(th) * r;
    const n = 1 + 0.08 * Math.sin(3 * x + 2 * y + seed) + 0.05 * Math.cos(5 * z - y);
    const xr = x * Math.cos(rot) - z * Math.sin(rot);
    const zr = x * Math.sin(rot) + z * Math.cos(rot);
    const d = (zr + 1) / 2;
    out.push({ x: xr * R * n, y: y * R * n * 0.96, r: 0.9 + 1.3 * d, o: 0.14 + 0.78 * d });
  }
  return out;
}
function dust(R) {
  // Fixed pseudo-random ring (same every render).
  let s = 7;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  return Array.from({ length: DUST }, () => {
    const a = rnd() * Math.PI * 2;
    const d = R * (1.14 + rnd() * 0.5);
    return { x: Math.cos(a) * d, y: Math.sin(a) * d, o: 0.08 + rnd() * 0.24 };
  });
}

function useLoop(on, ms, make) {
  const v = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    if (!on) return undefined;
    let loop = null;
    let live = true;
    const go = (reduce) => {
      if (!live || reduce) return;
      loop = Animated.loop(make(v, ms));
      loop.start();
    };
    let p = null;
    try {
      p = AccessibilityInfo.isReduceMotionEnabled && AccessibilityInfo.isReduceMotionEnabled();
    } catch {
      p = null;
    }
    if (p && typeof p.then === 'function') p.then(go, () => go(false));
    else go(false);
    return () => {
      live = false;
      if (loop) loop.stop();
    };
  }, [on, ms, v, make]);
  return v;
}
const spin = (v, ms) => Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true });
const wave = (v, ms) =>
  Animated.sequence([
    Animated.timing(v, { toValue: 1, duration: ms / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    Animated.timing(v, { toValue: 0, duration: ms / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
  ]);

const Layer = React.memo(function Layer({ pts, size, color }) {
  const c = size / 2;
  return (
    <Svg width={size} height={size} style={{ position: 'absolute' }}>
      <G>
        {pts.map((p, i) => (
          <Circle key={i} cx={c + p.x} cy={c + p.y} r={p.r || 1.2} fill={color} fillOpacity={p.o} />
        ))}
      </G>
    </Svg>
  );
});

const Halo = React.memo(function Halo({ size, color, strength }) {
  const id = React.useMemo(() => `orbhalo${Math.round(Math.random() * 1e9)}`, []);
  return (
    <Svg width={size} height={size} style={{ position: 'absolute' }}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0" stopColor={color} stopOpacity={0.34 * strength} />
          <Stop offset="0.32" stopColor={color} stopOpacity={0.1 * strength} />
          <Stop offset="0.7" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
    </Svg>
  );
});

// size: the orb's box (the sphere's radius is about a third of it, leaving room for the
// dust and the halo). color: white, or the day's plate colour while a workout is live.
export const Orb = React.memo(function Orb({ size = 300, color = '#ffffff', halo = 1, animate = true, testID }) {
  const R = size * 0.34;
  const a = React.useMemo(() => sphere(R, 0.5, 0), [R]);
  const b = React.useMemo(() => sphere(R, 0.95, 1.3), [R]);
  const d = React.useMemo(() => dust(R), [R]);
  const turn = useLoop(animate, 90000, spin);
  const back = useLoop(animate, 140000, spin);
  const breath = useLoop(animate, 6000, wave);
  const shimmer = useLoop(animate, 9000, wave);
  return (
    <View style={{ width: size, height: size }} pointerEvents="none" testID={testID}>
      <Animated.View style={{ position: 'absolute', width: size, height: size, opacity: breath.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] }) }}>
        <Halo size={size} color={color} strength={halo} />
      </Animated.View>
      <Animated.View
        style={{ position: 'absolute', width: size, height: size, transform: [{ rotate: back.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-360deg'] }) }] }}
      >
        <Layer pts={d} size={size} color={color} />
      </Animated.View>
      <Animated.View
        style={{
          position: 'absolute',
          width: size,
          height: size,
          transform: [
            { rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) },
            { scale: breath.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1.03] }) },
          ],
        }}
      >
        <Animated.View style={{ position: 'absolute', opacity: shimmer.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }) }}>
          <Layer pts={a} size={size} color={color} />
        </Animated.View>
        <Animated.View style={{ position: 'absolute', opacity: shimmer }}>
          <Layer pts={b} size={size} color={color} />
        </Animated.View>
      </Animated.View>
    </View>
  );
});

// The glass ↓ arrow at the bottom of the orb page: bobs gently (still under reduced motion).
export function useBob() {
  return useLoop(true, 2400, wave);
}
