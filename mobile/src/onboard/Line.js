import React, { useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Canvas, Circle, DashPathEffect, Group, Path, Skia, interpolateColors } from '@shopify/react-native-skia';
import { Easing, useDerivedValue, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { CURVE, N, NOW, ease, graphAhead, graphPt, liftAhead, linePoints, mix } from './geo';

// The line over every onboarding screen, drawn on the GPU and moved on the UI thread. Screens
// only say where it goes next; a new move always starts from where the line is right now.
const LINEAR = { easing: Easing.linear };
const OUT = { easing: (x) => { 'worklet'; return 1 - Math.pow(1 - x, 4); } };
const FADE = 250; // colour changes

function pathOf(P) {
  'worklet';
  const b = Skia.PathBuilder.Make();
  for (let i = 0; i < P.length; i += 2) {
    if (i) b.lineTo(P[i], P[i + 1]);
    else b.moveTo(P[i], P[i + 1]);
  }
  return b.build();
}

export function useLine() {
  const still = useReducedMotion();
  const zero = useMemo(() => new Array(N * 2).fill(0), []);
  const st = useSharedValue({ k: 'mix', a: zero, b: zero });
  const t = useSharedValue(1);
  const op = useSharedValue(0);
  const ink = useSharedValue(['#3ecf6e', '#3ecf6e']);
  const dot = useSharedValue(['#3ecf6e', '#3ecf6e']);
  const inkT = useSharedValue(1);
  const dotT = useSharedValue(1);
  const ah = useSharedValue([]); // the dashed line ahead, when it doesn't move by itself
  const ahOp = useSharedValue(0);
  const ring = useSharedValue([-20, -20]);
  const ringOp = useSharedValue(0);
  // The same state on the JS thread, so the next move can start from here without waiting.
  const js = useRef({ s: { k: 'mix', a: zero, b: zero }, t0: 0, ms: 0, ink: '#3ecf6e', dot: '#3ecf6e' }).current;

  return useMemo(() => {
    const prog = () => (js.ms ? ease((Date.now() - js.t0) / js.ms) : 1);
    const go = (s, ms, wait = 0) => {
      const d = still ? 0 : ms;
      js.s = s;
      js.ms = d;
      js.t0 = Date.now() + wait;
      st.set(s);
      if (!d) {
        t.set(1);
        return;
      }
      t.set(0);
      t.set(wait ? withDelay(wait, withTiming(1, { duration: d, ...LINEAR })) : withTiming(1, { duration: d, ...LINEAR }));
    };
    const fade = (v, to, ms, wait = 0, how = LINEAR) => v.set(still || !ms ? to : withDelay(wait, withTiming(to, { duration: ms, ...how })));
    const api = {
      still,
      // Where the line is now, as points.
      now: () => linePoints(js.s, prog()),
      // ms left of the move under way, 0 when the line stands still.
      left: () => Math.max(0, js.ms ? js.t0 + js.ms - Date.now() : 0),
      draw: (P) => go({ k: 'mix', a: P, b: P }, 0),
      flow: (P, ms, wait) => go({ k: 'mix', a: api.now(), b: P }, ms, wait),
      // A line that redraws itself from numbers: 'graph', 'lift' or 'week'.
      // from: what it showed before, when the line got here as a plain move.
      morph(k, b, box, ms = 0, from = b) {
        const s = js.s;
        const e = prog();
        let a = from;
        if (s.k === k) a = Array.isArray(b) ? b.map((_, i) => s.a[i] + (s.b[i] - s.a[i]) * e) : s.a + (s.b - s.a) * e;
        go({ k, a, b, box, ...(k === 'graph' ? { curve: CURVE } : {}) }, ms);
      },
      paint(c, d = c) {
        if (c !== js.ink) {
          ink.set([js.ink, c]);
          js.ink = c;
          inkT.set(0);
          fade(inkT, 1, FADE);
        }
        if (d !== js.dot) {
          dot.set([js.dot, d]);
          js.dot = d;
          dotT.set(0);
          fade(dotT, 1, FADE);
        }
      },
      show: (on, ms = 0) => fade(op, on ? 1 : 0, ms),
      ahead(P, o = 1, ms = 0, wait = 0) {
        if (P) ah.set(P);
        fade(ahOp, o, ms, wait, OUT);
      },
      ring(o, ms = 0) {
        fade(ringOp, o, ms);
      },
      // Login's graph: the part still ahead, and the ring at meet day.
      scene(box) {
        ah.set(graphAhead(box));
        ring.set(graphPt(1, box, CURVE));
      },
      today: (box) => graphPt(NOW, box, CURVE),
      meetDay: (box) => graphPt(1, box, CURVE),
      sv: { st, t, op, ink, dot, inkT, dotT, ah, ahOp, ring, ringOp },
    };
    return api;
    // Shared values and refs never change identity.
  }, [still]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function LineCanvas({ line, hidden }) {
  const { st, t, op, ink, dot, inkT, dotT, ah, ahOp, ring, ringOp } = line.sv;
  // A plain move builds its two ends once and lets Skia blend them, so a frame costs one call.
  const ends = useDerivedValue(() => {
    const s = st.get();
    return s.k === 'mix' ? [pathOf(s.a), pathOf(s.b)] : null;
  });
  const shape = useDerivedValue(() => {
    const s = st.get();
    const e = ease(t.get());
    const [a, b] = ends.get() || [];
    if (s.k === 'mix' && a && b) {
      const p = e >= 1 ? b : b.interpolate(a, e);
      if (p) return { p, x: mix(s.a[N * 2 - 2], s.b[N * 2 - 2], e), y: mix(s.a[N * 2 - 1], s.b[N * 2 - 1], e) };
    }
    const P = linePoints(s, e);
    return { p: pathOf(P), x: P[N * 2 - 2], y: P[N * 2 - 1] };
  });
  const path = useDerivedValue(() => shape.get().p);
  const cx = useDerivedValue(() => shape.get().x);
  const cy = useDerivedValue(() => shape.get().y);
  const color = useDerivedValue(() => interpolateColors(inkT.get(), [0, 1], ink.get()));
  const dotColor = useDerivedValue(() => interpolateColors(dotT.get(), [0, 1], dot.get()));
  const rest = useDerivedValue(() => pathOf(ah.get()));
  const dash = useDerivedValue(() => (st.get().k === 'lift' ? pathOf(liftAhead(st.get(), ease(t.get()))) : rest.get()));
  const rx = useDerivedValue(() => ring.get()[0]);
  const ry = useDerivedValue(() => ring.get()[1]);
  return (
    // The View lets touches through to the screen below; the canvas alone would catch them.
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, hidden ? { opacity: 0 } : null]}>
      <Canvas style={StyleSheet.absoluteFill} testID="onboard-line">
        <Group opacity={op}>
          <Path path={dash} style="stroke" strokeWidth={2} strokeCap="round" color="#5a5a57" opacity={ahOp}>
            <DashPathEffect intervals={[1, 7]} />
          </Path>
          <Group opacity={ringOp}>
            <Circle cx={rx} cy={ry} r={4.5} color="#000" />
            <Circle cx={rx} cy={ry} r={4.5} color="#c6f432" style="stroke" strokeWidth={2.5} />
          </Group>
          <Path path={path} style="stroke" strokeWidth={2.5} strokeCap="round" strokeJoin="round" color={color} />
          <Circle cx={cx} cy={cy} r={4.5} color={dotColor} />
        </Group>
      </Canvas>
    </View>
  );
}
