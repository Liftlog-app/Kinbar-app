import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Canvas, Picture, Skia, createPicture } from '@shopify/react-native-skia';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { buzz } from '../device/haptics';
import { LIFTS, dotsOf, fmtN } from './model';
import { MAIN_TOP } from './frame';
import { Rows } from './Goal';
import { Btn, C, Card, H, Quiet, T } from './parts';

// "What's ahead": one giant number. Today's total sits there small and grey, braces, rolls up
// and lands. Every time here is the design's, in ms.
const ALL = 3600;
const FLAT = 1500; // nothing to gain: it only lands
// Width of a digit in Plus Jakarta Sans ExtraBold, in em, less the design's tightening.
const WIDE = { 0: 0.7, 1: 0.413, 2: 0.596, 3: 0.612, 4: 0.662, 5: 0.614, 6: 0.604, 7: 0.564, 8: 0.633, 9: 0.604, '.': 0.408, ',': 0.386, '': 0 };
const em = (c) => (c === '' ? 0 : WIDE[c] - (/\d/.test(c) ? 0.035 : 0.12));

function seg(t, x, y) {
  'worklet';
  return Math.max(0, Math.min(1, (t - x) / (y - x)));
}
function out3(x) {
  'worklet';
  return 1 - Math.pow(1 - x, 3);
}
function mixW(a, b, t) {
  'worklet';
  return a + (b - a) * t;
}

// The columns of the counter: each goes from today's digit to the projected one, the long way.
export function columns(now, end) {
  const [ai, af = ''] = fmtN(now).split('.');
  const [bi, bf = ''] = fmtN(end).split('.');
  const n = Math.max(ai.length, bi.length);
  const pairs = Array.from({ length: n }, (_, i) => [ai[ai.length - n + i] || '', bi[bi.length - n + i] || '']);
  if (af || bf) {
    pairs.push([af ? '.' : '', bf ? '.' : '']);
    for (let i = 0; i < Math.max(af.length, bf.length); i++) pairs.push([af[i] || '', bf[i] || '']);
  }
  return pairs.map(([a, b], i) => {
    const digit = /\d/.test(a + b);
    const list = [a];
    if (digit) {
      const s = +(a || 0);
      const turns = 10 * (1 + Math.min(2, i)) + (((+(b || 0) - s) % 10) + 10) % 10;
      for (let k = 1; k <= turns; k++) list.push(String((s + k) % 10));
      if (!b) list.push('');
    } else if (b !== a) list.push(b);
    return { list, pt: !digit, a: em(a), b: em(b) };
  });
}
export const rollSize = (cols, room) => Math.min(136, room / cols.reduce((s, c) => s + c.b, 0));

const Column = React.memo(function Column({ c, i, cols, size, p }) {
  const n = cols.length;
  const widths = useMemo(() => cols.map((x) => [x.a, x.b]), [cols]);
  // Columns are placed by transform, so nothing is laid out again while they roll.
  const place = useAnimatedStyle(() => {
    let x = 0;
    let mine = 0;
    let all = 0;
    for (let k = 0; k < n; k++) {
      const q = Math.max(0, Math.min(1, p.get() / (0.72 + (0.28 * (k + 1)) / n)));
      const w = mixW(widths[k][0], widths[k][1], Math.min(1, q * 2)) * size;
      if (k < i) x += w;
      if (k === i) mine = w;
      all += w;
    }
    return { transform: [{ translateX: x + mine / 2 - all / 2 }] };
  }, [size, widths, n, i]);
  const roll = useAnimatedStyle(() => {
    const q = Math.max(0, Math.min(1, p.get() / (0.72 + (0.28 * (i + 1)) / n)));
    const e = q < 0.5 ? 4 * q * q * q : 1 - Math.pow(2 - 2 * q, 3) / 2;
    return { transform: [{ translateY: -(c.list.length - 1) * e * size }] };
  }, [size, c, n, i]);
  return (
    <Animated.View style={[{ position: 'absolute', left: '50%', marginLeft: -size / 2, top: 0, width: size, height: size * (c.pt ? 1.25 : 1.02), overflow: 'hidden' }, place]}>
      {/* The strip needs its real height: left to itself, Android measures it as one row and cuts
          every digit after the first. */}
      <Animated.View style={[{ height: size * c.list.length }, roll]}>
        {/* One text for the whole strip: forty separate ones would make the screen slow to open. */}
        <T s={size} w={800} lh={size} c={C.ink} center maxFontSizeMultiplier={1} style={{ width: size, height: size * c.list.length }}>{c.list.map((x) => x || ' ').join('\n')}</T>
      </Animated.View>
    </Animated.View>
  );
});

// Chalk: a slap of dust that bursts from the number when it lands. Each speck's path is worked
// out from its start, so a slow frame can't change where it goes.
const rnd = () => Math.random();
function makeDust(cx, cy, hw) {
  const puffs = Array.from({ length: 64 }, (_, i) => {
    const s = i % 2 ? 1 : -1;
    return { x: cx + (rnd() * 2 - 1) * hw, y: cy + 20 + rnd() * 24, vx: s * (40 + rnd() * 420), vy: -20 - rnd() * 90, r: 18 + rnd() * 30, gr: 60 + rnd() * 70, life: 1.1 + rnd() * 0.9, o: 0.03 + rnd() * 0.05 };
  });
  const specks = Array.from({ length: 420 }, () => {
    const a = rnd() * Math.PI * 2;
    const v = 120 + rnd() ** 2 * 760;
    return { x: cx + Math.cos(a) * hw * rnd(), y: cy + Math.sin(a) * 30, vx: Math.cos(a) * v * 1.1, vy: Math.sin(a) * v * 0.8 - 130, r: 0.4 + Math.round(rnd() ** 3 * 5) * 0.3, life: 0.9 + rnd() * 1.7, o: 0.5 + rnd() * 0.5 };
  }).sort((a, b) => a.r - b.r); // by width, so the pen changes six times a frame and not 420
  return { puffs, specks };
}
const DUST_MS = 2600;
const Chalk = React.memo(function Chalk({ dust, t, w, h }) {
  const kit = useMemo(() => {
    const line = Skia.Paint();
    line.setAntiAlias(true);
    line.setStyle(1);
    line.setStrokeCap(1);
    line.setColor(Skia.Color(C.ink));
    const soft = Skia.Paint();
    soft.setAntiAlias(true);
    soft.setShader(Skia.Shader.MakeRadialGradient({ x: 0, y: 0 }, 1, [Skia.Color('rgba(242,242,238,1)'), Skia.Color('rgba(242,242,238,0)')], null, 0));
    return { line, soft };
  }, []);
  const picture = useDerivedValue(() => {
    const s = (t.get() * DUST_MS) / 1000;
    return createPicture((c) => {
      if (s <= 0 || t.get() >= 1) return;
      const f = Math.exp(-2.2 * s);
      for (const d of dust.puffs) {
        if (s >= d.life) continue;
        const z = 1 - s / d.life;
        const r = d.r + d.gr * (s - (s * s) / (2 * d.life));
        c.save();
        c.translate(d.x + (d.vx * (1 - f)) / 2.2, d.y + ((d.vy + 6 / 2.2) * (1 - f)) / 2.2 - (6 / 2.2) * s);
        c.scale(r, r);
        kit.soft.setAlphaf(d.o * z);
        c.drawCircle(0, 0, 1, kit.soft);
        c.restore();
      }
      const e = Math.exp(-3 * s);
      let pen = 0;
      for (const d of dust.specks) {
        if (s >= d.life) continue;
        const z = 1 - s / d.life;
        const vx = d.vx * e;
        const vy = (d.vy - 70) * e + 70;
        const x = d.x + (d.vx * (1 - e)) / 3;
        const y = d.y + ((d.vy - 70) * (1 - e)) / 3 + 70 * s;
        kit.line.setAlphaf(d.o * Math.min(1, z * 2));
        if (d.r !== pen) {
          pen = d.r;
          kit.line.setStrokeWidth(pen * 2);
        }
        c.drawLine(x, y, x - vx * 0.022 - 0.01, y - vy * 0.022, kit.line);
      }
    }, { width: w, height: h });
  }, [dust, w, h]);
  return <Canvas style={StyleSheet.absoluteFill} pointerEvents="none"><Picture picture={picture} /></Canvas>;
});

export const story = (M) => (M.end > M.now ? ['Today you total', M.g === 'off' ? 'In 12 weeks, you could total' : 'On meet day, you could total'] : ['', 'You’re going in with']);

// ref.reveal() plays it once the screen is on the glass.
export const Made = React.forwardRef(function Made({ M, still, onNext, onMore }, ref) {
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const up = M.end > M.now;
  const [before, after] = story(M);
  const cols = useMemo(() => columns(M.now, M.end), [M.now, M.end]);
  const size = rollSize(cols, win.width - 40);
  const T0 = up ? ALL : FLAT;
  const hit = up ? 2350 : 350;
  const t = useSharedValue(still ? T0 : 0); // ms into the show; it opens on today's number
  const dustT = useSharedValue(0);
  const [dust, setDust] = useState(null);
  const [ready, setReady] = useState(!!still); // the buttons work
  const spot = useRef({ y: win.height * 0.42 });
  const root = useRef(null);
  const num = useRef(null);

  const landed = useCallback(() => { buzz([12, 30, 45]); }, []);
  const done = useCallback(() => setReady(true), []);
  useAnimatedReaction(() => t.get() >= hit, (now, was) => {
    if (!now || was !== false) return;
    dustT.set(0);
    dustT.set(withTiming(1, { duration: DUST_MS, easing: Easing.linear }));
    scheduleOnRN(landed);
  }, [hit]);
  useAnimatedReaction(() => t.get() >= hit + 700, (now, was) => { if (now && was === false) scheduleOnRN(done); }, [hit]);

  const play = useCallback((wait = 260) => {
    if (still) return;
    try {
      const a = num.current.getBoundingClientRect();
      const b = root.current.getBoundingClientRect();
      spot.current = { y: a.top - b.top + a.height * 0.55 };
    } catch { /* tests have no layout */ }
    setDust(makeDust(win.width / 2, spot.current.y, win.width * 0.42 * Math.min(1, (size * cols.reduce((s, c) => s + c.b, 0)) / win.width)));
    setReady(false);
    cancelAnimation(t);
    cancelAnimation(dustT);
    dustT.set(0);
    t.set(0);
    // The dust is ready before anything moves, so landing doesn't have to make it.
    requestAnimationFrame(() => t.set(withDelay(wait, withTiming(T0, { duration: T0, easing: Easing.linear }))));
  }, [T0, cols, dustT, size, still, t, win.width]);
  useImperativeHandle(ref, () => ({ reveal: play }), [play]);
  const auto = useRef(false);
  useEffect(() => {
    if (auto.current) return;
    auto.current = true;
    play();
  }, [play]);

  const p = useDerivedValue(() => (up ? seg(t.get(), 1150, hit) : 1), [up, hit]);
  const number = useAnimatedStyle(() => {
    const x = t.get();
    const z = seg(x, hit, hit + 520);
    const brace = up ? seg(x, 750, 1150) : 0;
    const go = up ? seg(x, 1150, hit) : 1;
    const grow = go * go * go;
    const base = up ? mixW(0.5 - 0.06 * out3(brace), 1.16, grow) : 1.5 - 0.5 * seg(x, 0, hit);
    const s = x < hit ? base : mixW(1.16, 1, out3(Math.min(1, z * 2.4))) * (1 - 0.03 * Math.sin(z * Math.PI * 3) * (1 - z));
    const j = x < hit && brace > 0 ? (brace * 2 + go * 3) * Math.sin(x * 0.09) : 0;
    return { opacity: (up ? out3(seg(x, 0, 350)) : seg(x, 0, hit)) * (up ? mixW(0.55, 1, grow) : 1), transform: [{ translateX: j }, { scale: s }] };
  }, [up, hit]);
  const first = useAnimatedStyle(() => ({ opacity: up && t.get() < 1150 ? out3(seg(t.get(), 100, 500)) * (1 - seg(t.get(), 950, 1150)) : 0 }), [up]);
  const second = useAnimatedStyle(() => ({ opacity: up ? (t.get() < 1150 ? 0 : out3(seg(t.get(), hit + 60, hit + 420))) : out3(seg(t.get(), hit, hit + 400)) }), [up, hit]);
  const unit = useAnimatedStyle(() => ({ opacity: t.get() < hit ? 0 : out3(seg(t.get(), hit, hit + 520)) }), [hit]);
  const gain = useAnimatedStyle(() => {
    const g = seg(t.get(), hit + 380, hit + 760);
    return { opacity: g, transform: [{ scale: g < 1 ? mixW(0.6, 1, 1 + 2.2 * Math.pow(g - 1, 3) + 1.2 * Math.pow(g - 1, 2)) : 1 }] };
  }, [hit]);
  const dock = useAnimatedStyle(() => ({ opacity: out3(seg(t.get(), hit + 700, hit + 1100)) }), [hit]);
  // The whole screen takes the hit.
  const shake = useAnimatedStyle(() => {
    const x = t.get();
    const z = seg(x, hit, hit + 520);
    const s = z > 0 && z < 1 ? Math.pow(1 - z, 2) * 9 : 0;
    return { transform: [{ translateX: s * 0.5 * Math.sin(x * 0.11) }, { translateY: s * Math.cos(x * 0.085) }] };
  }, [hit]);

  return (
    <Animated.View ref={root} collapsable={false} testID="step-made" style={[{ flex: 1 }, shake]}>
      {dust ? <Chalk dust={dust} t={dustT} w={win.width} h={win.height} /> : null}
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: insets.top + MAIN_TOP, paddingHorizontal: 24, paddingBottom: 16 }}>
        <View style={{ minHeight: 72, alignSelf: 'stretch', justifyContent: 'flex-end' }}>
          <Animated.View style={second}><H lh={36} center testID="setup-question">{after}</H></Animated.View>
          <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[{ position: 'absolute', left: 0, right: 0, bottom: 0 }, first]}><H lh={36} center>{before}</H></Animated.View>
        </View>
        <Pressable ref={num} onPress={() => play()} accessibilityRole="button" accessibilityLabel={`${after} ${fmtN(M.end)} ${M.unit}. Play again`} testID="made-number" style={{ width: win.width, height: size, marginTop: 12 }}>
          <Animated.View style={[{ flex: 1 }, number]} importantForAccessibility="no-hide-descendants">
            {cols.map((c, i) => <Column key={i} c={c} i={i} cols={cols} size={size} p={p} />)}
          </Animated.View>
        </Pressable>
        <Animated.View style={unit}><T s={20} w={700} lh={28} c={C.soft} center>{M.unit}</T></Animated.View>
        <Animated.View style={[{ minHeight: 40, borderRadius: 20, paddingHorizontal: 20, justifyContent: 'center', marginTop: 20, backgroundColor: up ? '#123420' : 'transparent' }, gain]}>
          {up ? <T s={16} w={700} c={C.gain} testID="made-gain">{`+${fmtN(M.end - M.now)} ${M.unit} in ${M.W} weeks`}</T> : null}
        </Animated.View>
      </View>
      <Animated.View pointerEvents={ready ? 'auto' : 'none'} style={[{ paddingTop: 16, paddingHorizontal: 24, paddingBottom: 24 + insets.bottom }, dock]}>
        <Btn label="See your plan" onPress={onNext} testID="setup-next" />
        <Quiet label="Lift by lift" onPress={onMore} testID="made-more" />
      </Animated.View>
    </Animated.View>
  );
});

// What the number is made of.
export function LiftSheet({ M, a, onClose }) {
  const up = M.end > M.now;
  const d0 = dotsOf(a, M.now);
  const d1 = dotsOf(a, M.end);
  const val = (from, to) => <T c={C.soft} style={{ textAlign: 'right' }}>{from}<T s={16} w={600}>{to}</T></T>;
  const rows = LIFTS.map((k, i) => {
    const more = M.to[i] > M.cur[i];
    return [k, val(more ? `${fmtN(M.cur[i])} to ` : '', `${fmtN(M.to[i])} ${M.unit}`), more ? `+${fmtN(M.to[i] - M.cur[i])}` : null];
  });
  if (M.hi > M.lo) rows.push(['Likely total', val('', `${fmtN(M.lo)} to ${fmtN(M.hi)} ${M.unit}`)]);
  if (d0) rows.push(['DOTS', val(up ? `${d0.toFixed(0)} to ` : '', d1.toFixed(0))]);
  return (
    <View testID="lift-sheet">
      <H>Lift by lift</H>
      <Card style={{ marginTop: 16 }}><Rows items={rows} /></Card>
      <T c={C.soft} style={{ marginVertical: 16 }}>An estimate, based on how powerlifters usually progress. Your own sets decide the rest.</T>
      <Btn kind="quiet" label="Done" onPress={onClose} testID="lift-sheet-ok" />
    </View>
  );
}
