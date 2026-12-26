import React, { useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Canvas, Circle, DashPathEffect, Group, Path, Skia, interpolateColors } from '@shopify/react-native-skia';
import { Easing, useDerivedValue, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { CURVE, N, ease, graphAhead, graphPt, linePoints, mix } from './geo';
import { useReducedMotion } from '../device/motion';

// The line that runs through the login, drawn on the GPU and moved on the UI thread. The screen
// only says where it goes next; a new move always starts from where the line is right now.
const LINEAR = { easing: Easing.linear };
const OUT = { easing: (x) => { 'worklet'; return 1 - Math.pow(1 - x, 4); } };
const FADE = 250; // colour changes
const ALL = { x: -20, y: -20, width: 4000, height: 4000 };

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
  const dotOp = useSharedValue(1);
  const ink = useSharedValue(['#3ecf6e', '#3ecf6e']);
  const dot = useSharedValue(['#3ecf6e', '#3ecf6e']);
  const inkT = useSharedValue(1);
  const dotT = useSharedValue(1);
  const box = useSharedValue(null); // the login graph's box: its line is built once from this
  const ahOp = useSharedValue(0);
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
      // The training graph, drawn up to b (0 to 1).
      graph(b, at, ms = 0, wait = 0) {
        const s = js.s;
        const e = prog();
        const a = s.k === 'graph' ? s.a + (s.b - s.a) * e : b;
        go({ k: 'graph', a, b, box: at, curve: CURVE }, ms, wait);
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
      dot: (on) => dotOp.set(on ? 1 : 0),
      // The road still ahead: the dashes and the ring at meet day.
      ahead(on, ms = 0) {
        fade(ahOp, on ? 1 : 0, ms, 0, OUT);
      },
      // Login's graph: the part still ahead, and the ring at meet day.
      scene: (at) => box.set(at),
      graphPts: (to, at) => linePoints({ k: 'graph', a: to, b: to, box: at, curve: CURVE }, 1),
      sv: { st, t, dotOp, ink, dot, inkT, dotT, box, ahOp },
    };
    return api;
    // Shared values and refs never change identity.
  }, [still]); // eslint-disable-line react-hooks/exhaustive-deps
}

// height: how much of the screen the line can reach, so the canvas is no bigger than it needs to be.
export function LineCanvas({ line, height }) {
  const { st, t, dotOp, ink, dot, inkT, dotT, box, ahOp } = line.sv;
  // The graph never changes shape: it is built once per size, and a window over it opens as it
  // grows. Rebuilding it every frame made its corners crawl.
  const graph = useDerivedValue(() => {
    const b = box.get();
    if (!b) return null;
    const P = [];
    for (let i = 0; i < CURVE.length; i++) P.push(...graphPt(CURVE[i][0], b, CURVE));
    return pathOf(P);
  });
  // A plain move builds its two ends once and lets Skia blend them, so a frame costs one call.
  const ends = useDerivedValue(() => {
    const s = st.get();
    return s.k === 'mix' ? [pathOf(s.a), pathOf(s.b)] : null;
  });
  const head = useDerivedValue(() => {
    const s = st.get();
    const e = ease(t.get());
    if (s.k === 'graph') return graphPt(mix(s.a, s.b, e), s.box, s.curve);
    return [mix(s.a[N * 2 - 2], s.b[N * 2 - 2], e), mix(s.a[N * 2 - 1], s.b[N * 2 - 1], e)];
  });
  const path = useDerivedValue(() => {
    const s = st.get();
    if (s.k === 'graph') return graph.get() || pathOf([0, 0]);
    const e = ease(t.get());
    const [a, b] = ends.get() || [];
    return (a && b && (e >= 1 ? b : b.interpolate(a, e))) || pathOf(linePoints(s, e));
  });
  const clip = useDerivedValue(() => (st.get().k === 'graph' ? { x: -20, y: -20, width: head.get()[0] + 20, height: 4000 } : ALL));
  const cx = useDerivedValue(() => head.get()[0]);
  const cy = useDerivedValue(() => head.get()[1]);
  const color = useDerivedValue(() => interpolateColors(inkT.get(), [0, 1], ink.get()));
  const dotColor = useDerivedValue(() => interpolateColors(dotT.get(), [0, 1], dot.get()));
  const dash = useDerivedValue(() => pathOf(box.get() ? graphAhead(box.get()) : [0, 0]));
  const ring = useDerivedValue(() => (box.get() ? graphPt(1, box.get(), CURVE) : [-20, -20]));
  const rx = useDerivedValue(() => ring.get()[0]);
  const ry = useDerivedValue(() => ring.get()[1]);
  const fill = height ? { position: 'absolute', left: 0, right: 0, top: 0, height } : StyleSheet.absoluteFill;
  return (
    // The View lets touches through to the screen below; the canvas alone would catch them.
    <View pointerEvents="none" style={fill}>
      <Canvas style={StyleSheet.absoluteFill} testID="onboard-line">
        <Path path={dash} style="stroke" strokeWidth={2} strokeCap="round" color="#5a5a57" opacity={ahOp}>
          <DashPathEffect intervals={[1, 7]} />
        </Path>
        <Group opacity={ahOp}>
          <Circle cx={rx} cy={ry} r={4.5} color="#000" />
          <Circle cx={rx} cy={ry} r={4.5} color="#c6f432" style="stroke" strokeWidth={2.5} />
        </Group>
        <Group clip={clip}>
          <Path path={path} style="stroke" strokeWidth={2.5} strokeCap="round" strokeJoin="round" color={color} />
        </Group>
        <Circle cx={cx} cy={cy} r={4.5} color={dotColor} opacity={dotOp} />
      </Canvas>
    </View>
  );
}
