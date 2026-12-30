import React, { useCallback, useImperativeHandle, useMemo } from 'react';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { cancelAnimation, useAnimatedReaction, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Canvas, Picture, Skia, createPicture } from '@shopify/react-native-skia';
import { buzz } from '../device/haptics';
import { OUT4 } from '../onboard/frame';
import { useSkFont } from '../onboard/skFont';
import { N } from './lifts';
import { mix } from './moment';
import { useReducedMotion } from '../device/motion';

// The graph on a lift's page. One picture, drawn on the UI thread from a few shared values:
//   a, b, p   the range it came from, the range it shows, and how far it has changed (0 to 1)
//   m, g      where the marker came from and goes to, and how far it has got
//   cur       the point under the finger, -1 when nobody is reading
export const H = 200;
const TOP = 14;
const BOT = 8;
const GUT = 40; // room for the scale on the right
const PAD = 8; // the marker may reach past the graph's edge
const END = { i0: N - 1, e0: 0, i1: N - 1, e1: 0 };
const COLORS = { up: [62, 207, 110], down: [255, 90, 82], same: [150, 150, 145] };
const colorOf = (d) => (d > 0 ? COLORS.up : d < 0 ? COLORS.down : COLORS.same);

function lineAt(v, i) {
  'worklet';
  const a = Math.max(0, Math.min(N - 1, Math.floor(i)));
  const b = Math.min(N - 1, a + 1);
  return mix(v[a], v[b], i - a);
}
function yAt(v, d) {
  'worklet';
  return TOP + (H - TOP - BOT) * (1 - (v - d[0]) / (d[1] - d[0]));
}
const show = (r) => ({ vals: r.vals, dom: r.scale, c: colorOf(r.delta), marks: r.marks });

// `intro` (0 to 1) opens the page: the line rises out of a flat one and the number counts up.
// onNumber(v) the number to show, onDelta(d) the change in this range, onAt(i) the point being read (-1: none).
export const LiftChart = React.forwardRef(function LiftChart({ page, range, intro, width, onNumber, onDelta, onAt, label }, ref) {
  const still = useReducedMotion();
  const font = useSkFont(500, 12);
  const now = page.ranges[range];
  const a = useSharedValue(show(now));
  const b = useSharedValue(show(now));
  const p = useSharedValue(1);
  const m = useSharedValue(END);
  const g = useSharedValue(1);
  const cur = useSharedValue(-1);
  const big = useSharedValue(false);
  const ring = useSharedValue(false);
  const from = useSharedValue(now.delta);
  const to = useSharedValue(now.delta);
  const w = width - GUT;
  const step = (w - 6) / (N - 1);

  const glide = useCallback((i1, e1) => {
    'worklet';
    const s = m.get();
    const q = g.get();
    const i0 = cur.get() >= 0 ? cur.get() : mix(s.i0, s.i1, q);
    const e0 = cur.get() >= 0 ? 0 : mix(s.e0, s.e1, q);
    cancelAnimation(g);
    m.set({ i0, e0, i1, e1 });
    g.set(0);
    g.set(withTiming(1, { duration: still ? 0 : 340, easing: OUT4 }));
  }, [cur, g, m, still]);
  const settle = useCallback(() => {
    'worklet';
    cancelAnimation(p);
    p.set(1);
  }, [p]);
  // Which sessions sit under the finger: a new best makes the marker bigger, and passing one is felt.
  const read = useCallback((i, was) => {
    'worklet';
    const at = Math.max(0, Math.min(N - 1, i));
    if (at === was) return;
    const M = b.get().marks;
    settle();
    ring.set(false);
    cur.set(at);
    big.set(M.some((x) => x.at === at && x.rec));
    if (was < 0) return;
    const lo = Math.min(was, at);
    const hi = Math.max(was, at);
    const over = M.filter((x) => x.at >= lo && x.at <= hi && x.at !== was);
    if (over.length) scheduleOnRN(buzz, over.some((x) => x.rec) ? 26 : 10);
  }, [b, big, cur, ring, settle]);
  const release = useCallback(() => {
    'worklet';
    if (cur.get() < 0) return;
    big.set(false);
    glide(N - 1, 0);
    cur.set(-1);
  }, [big, cur, glide]);

  useImperativeHandle(ref, () => ({
    setRange(i) {
      const r = page.ranges[i];
      const t = p.get();
      const A = a.get();
      const B = b.get();
      // From what is on the glass now, also halfway through another change.
      a.set({ vals: B.vals.map((v, j) => mix(A.vals[j], v, t)), dom: [mix(A.dom[0], B.dom[0], t), mix(A.dom[1], B.dom[1], t), B.dom[2]], c: B.c, marks: [] });
      from.set(mix(from.get(), to.get(), t));
      to.set(r.delta);
      cancelAnimation(g);
      cancelAnimation(p);
      cur.set(-1);
      ring.set(false);
      big.set(false);
      m.set(END);
      g.set(1);
      b.set(show(r));
      p.set(0);
      p.set(withTiming(1, { duration: still ? 0 : 420, easing: OUT4 }));
    },
    // To a top set: its day, at what that set alone predicted.
    pin(i, est) {
      settle();
      big.set(false);
      glide(i, est - lineAt(b.get().vals, i));
      cur.set(-1);
      ring.set(true);
    },
    unpin() {
      ring.set(false);
      glide(N - 1, 0);
    },
  }), [page, a, b, p, m, g, cur, big, ring, from, to, glide, settle, still]);

  const at = useDerivedValue(() => {
    const c = cur.get();
    if (c >= 0) return { i: c, e: 0 };
    const s = m.get();
    return { i: mix(s.i0, s.i1, g.get()), e: mix(s.e0, s.e1, g.get()) };
  });
  // What the big number says. Once the range is chosen it doesn't wait for the line.
  useAnimatedReaction(() => {
    const V = b.get().vals;
    const k = intro.get();
    const v = k < 1 ? mix(V[0], V[N - 1], k) : lineAt(V, at.get().i) + at.get().e;
    return Math.round(v * 2) / 2;
  }, (v, was) => { if (v !== was) scheduleOnRN(onNumber, v); }, [onNumber]);
  useAnimatedReaction(() => Math.round(mix(from.get(), to.get(), p.get()) * 2) / 2, (v, was) => { if (v !== was) scheduleOnRN(onDelta, v); }, [onDelta]);
  useAnimatedReaction(() => cur.get(), (v, was) => { if (v !== was) scheduleOnRN(onAt, v); }, [onAt]);

  const kit = useMemo(() => ({ line: Skia.Paint(), fill: Skia.Paint(), dash: Skia.PathEffect ? Skia.PathEffect.MakeDash([3, 5], 0) : null, grid: Skia.Color('#2f2f2f'), text: Skia.Color('#969691'), cur: Skia.Color('#555555'), ink: Skia.Color('#f2f2ee') }), []);
  const picture = useDerivedValue(() => {
    const A = a.get();
    const B = b.get();
    const t = p.get();
    const k = intro.get();
    const d = [mix(A.dom[0], B.dom[0], t), mix(A.dom[1], B.dom[1], t), B.dom[2]];
    const flat = yAt(B.vals[0], B.dom);
    const Y = (j) => {
      const y = yAt(t < 1 ? mix(A.vals[j], B.vals[j], t) : B.vals[j], d);
      return k < 1 ? mix(flat, y, k) : y;
    };
    const X = (i) => 1.5 + i * step;
    const { line, fill } = kit;
    return createPicture((c) => {
      c.translate(PAD, PAD);
      line.setAntiAlias(true);
      fill.setAntiAlias(true);
      line.setStyle(1);
      line.setStrokeCap(1);
      line.setStrokeJoin(1);
      // The scale.
      line.setStrokeWidth(1);
      line.setColor(kit.grid);
      line.setPathEffect(kit.dash);
      line.setStrokeCap(0);
      line.setAlphaf(t);
      fill.setColor(kit.text);
      fill.setAlphaf(t);
      // Coming from a much wider range the new steps would lie on top of each other: wait for room.
      if ((d[1] - d[0]) / d[2] <= 7) for (let y = Math.ceil(d[0] / d[2]) * d[2]; y <= d[1] + 0.01; y += d[2]) {
        const yy = yAt(y, d);
        c.drawLine(0, yy, w - 4, yy, line);
        if (font) {
          const s = String(Math.round(y * 10) / 10);
          c.drawText(s, width - font.getTextWidth(s), yy + 4, fill, font);
        }
      }
      line.setPathEffect(null);
      line.setAlphaf(1);
      const q = cur.get();
      if (q >= 0) {
        line.setColor(kit.cur);
        c.drawLine(X(q), 0, X(q), H, line);
      }
      const rgb = [0, 1, 2].map((j) => Math.round(mix(A.c[j], B.c[j], Math.min(1, t))));
      const ink = Skia.Color(`rgb(${rgb[0]},${rgb[1]},${rgb[2]})`);
      const path = Skia.PathBuilder.Make();
      path.moveTo(X(0), Y(0));
      for (let j = 1; j < N; j++) path.lineTo(X(j), Y(j));
      line.setStrokeCap(1);
      line.setStrokeWidth(2.5);
      line.setColor(ink);
      c.drawPath(path.build(), line);
      const { i, e } = at.get();
      const lo = Math.max(0, Math.min(N - 1, Math.floor(i)));
      const hi = Math.min(N - 1, lo + 1);
      const y = e ? yAt(lineAt(B.vals, i) + e, d) : mix(Y(lo), Y(hi), i - lo);
      fill.setAlphaf(1);
      fill.setColor(ink);
      const r = big.get() ? 7 : 4.5;
      c.drawCircle(X(i), y, r, fill);
      if (ring.get()) {
        line.setColor(kit.ink);
        c.drawCircle(X(i), y, r, line);
      }
    }, { width: width + PAD * 2, height: H + PAD * 2 });
  }, [width, font, kit]);

  // A finger down reads at once; the page only scrolls when the finger goes up or down first.
  const pan = usePanGesture({
    activeOffsetX: [-6, 6],
    failOffsetY: [-10, 10],
    maxPointers: 1,
    onBegin: (e) => {
      'worklet';
      if (intro.get() < 1) return;
      read(Math.round((e.x - 1.5) / step), cur.get());
    },
    onUpdate: (e) => {
      'worklet';
      if (cur.get() >= 0) read(Math.round((e.x - 1.5) / step), cur.get());
    },
    onFinalize: () => {
      'worklet';
      release();
    },
  });
  return (
    <GestureDetector gesture={pan}>
      <View
        testID="lift-chart"
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Estimated max over time"
        accessibilityValue={{ text: label }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => read((cur.get() < 0 ? N - 1 : cur.get()) + (e.nativeEvent.actionName === 'increment' ? 1 : -1), cur.get())}
        style={{ width, height: H, marginTop: 8 }}
      >
        <Canvas pointerEvents="none" style={{ position: 'absolute', left: -PAD, top: -PAD, width: width + PAD * 2, height: H + PAD * 2 }}><Picture picture={picture} /></Canvas>
      </View>
    </GestureDetector>
  );
});
