import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { tap } from '../device/haptics';
import { BNAME, LIFTS, dotsOf, fmtN, longD, plural, totalAt } from './model';
import { Dock } from './Goal';
import { N, mix, toPath } from './geo';
import { Btn, C, Card, H, Names, Steps, T } from './parts';

// Where the projection sits in its box: 24 px in from both screen edges.
export function chartOf(M, w, h) {
  const rise = Math.max(M.hi - M.now, M.now * 0.012);
  const y0 = M.now - rise * 0.08;
  const y1 = M.now + rise;
  const spot = (x, v) => [24 + (x / M.W) * (w - 48), h - 14 - ((v - y0) / (y1 - y0)) * (h - 38)];
  const curve = (end = M.end) => {
    const P = [];
    for (let i = 0; i < N; i++) {
      const x = (i / (N - 1)) * M.W;
      P.push(...spot(x, totalAt(M, x, end)));
    }
    return P;
  };
  return { spot, curve };
}
export const chartH = (M, small) => (M.end === M.now && M.hi === M.now ? 72 : small ? 120 : 168);

const phases = (M) => {
  const out = [];
  M.ks.forEach((w, i) => {
    const n = w.off ? 'Off-season' : M.prep ? 'Meet prep' : BNAME[w.k];
    const l = out[out.length - 1];
    if (l && l.n === n) l.k++;
    else out.push({ n, a: i, k: 1 });
  });
  return out;
};

const Graph = React.memo(function Graph({ M, w, h, hideLine }) {
  const { spot, curve } = useMemo(() => chartOf(M, w, h), [M, w, h]);
  const back = curve(M.lo);
  const rev = [];
  for (let i = N - 1; i >= 0; i--) rev.push(back[i * 2], back[i * 2 + 1]);
  return (
    <>
      <Path d={`${toPath(curve(M.hi))}${toPath(rev).replace('M', 'L')}Z`} fill="#1c1c1c" />
      {phases(M).slice(1).map((p) => <Path key={p.a} d={`M${spot(p.a, M.now)[0]} 0V${h}`} stroke={C.chip} strokeWidth={1} />)}
      {hideLine ? null : <Path d={toPath(curve())} fill="none" stroke={C.ink} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />}
    </>
  );
});

// Screen 5. ref.reveal() plays the climb: the number rises with the line and each highlight lands
// as the line reaches it.
export const Ahead = React.forwardRef(function Ahead({ M, a, W, small, chartRef, hideLine, onScroll, onBack, onNext, tween, still }, ref) {
  const w = W + 48;
  const h = chartH(M, small);
  const { spot } = useMemo(() => chartOf(M, w, h), [M, w, h]);
  const [on, setOn] = useState(0); // the highlight that's lit
  const [play, setPlay] = useState(null); // reveal progress, 0-1
  const [read, setRead] = useState(null); // week under the finger
  const rail = useRef(null);
  const cards = useRef({});
  const quiet = useRef(0);
  const railW = useRef([0, 0]);
  const lit = useRef(false);
  useImperativeHandle(ref, () => ({
    reveal() {
      lit.current = false;
      setOn(-1);
      tween('made', 1100, (t) => setPlay(t < 1 ? t : null), () => {
        if (!lit.current) setOn(0);
      });
    },
  }));
  useEffect(() => () => tween.stop('made'), [tween]);

  const capEnd = M.g === 'off' ? 'Projected total after 12 weeks' : M.end > M.now ? 'Projected total on meet day' : 'Your total going in';
  const up = M.end > M.now;
  let value = M.end;
  let cap = capEnd;
  let gain = up ? `+${fmtN(M.end - M.now)}` : '';
  let fade = 1;
  if (play != null) {
    value = Math.round(totalAt(M, play * M.W));
    fade = Math.max(0, play * 2 - 1);
  } else if (read != null) {
    const i = Math.min(M.W - 1, Math.floor(read));
    const last = read >= M.W - 0.02;
    const v = totalAt(M, read);
    cap = `Week ${i + 1} · ${BNAME[M.ks[i].k]}${M.ks[i].rest ? ', easy week' : ''}`;
    if (!last) {
      value = Math.round(v);
      gain = v - M.now >= 1 ? `+${Math.round(v) - M.now > 0 ? fmtN(Math.round(v) - M.now) : 1}` : '';
    }
  }
  const range = M.hi > M.lo ? `Likely ${fmtN(M.lo)} to ${fmtN(M.hi)} ${M.unit}. Today: ${fmtN(M.now)} ${M.unit}.` : M.W < 6 ? 'Too close to build more. Kinbar keeps you fresh.' : '';

  const light = (i) => {
    lit.current = true;
    setOn(i);
  };
  const see = (i) => {
    const b = cards.current[i];
    quiet.current = Date.now() + 600;
    if (b != null && rail.current) rail.current.scrollTo({ x: Math.max(0, b - 24), animated: !still });
  };
  const touch = (e) => {
    tween.stop('made');
    setPlay(null);
    lit.current = true;
    if (on < 0) setOn(0);
    setRead(Math.max(0, Math.min(M.W, ((e.nativeEvent.pageX - 24 - pageX.current) / (w - 48)) * M.W)));
  };
  const pageX = useRef(0);
  const q = M.H[on];
  let mark = null;
  if (read != null) {
    const p = spot(read, totalAt(M, read));
    mark = `M${p[0]} 0V${h}`;
  } else if (q && !q.end) {
    const p = spot(q.x, totalAt(M, q.x));
    mark = `M${p[0]} ${p[1] + 8}V${h}`;
  }
  const dots0 = dotsOf(a, M.now);
  const dots1 = dotsOf(a, M.end);
  const names = phases(M).map((p) => [p.n, p.a / M.W, p.a + p.k === M.W && p.a > 0 && p.k < 3]);
  const row = (k, was, is, unit, plus) => (
    <View key={k} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingTop: 12, paddingBottom: k === 'DOTS' || (k === 'Deadlift' && !dots0) ? 0 : 12, borderTopWidth: k === 'Squat' ? 0 : 1, borderTopColor: C.rule }}>
      <T s={16} w={600}>{k}</T>
      <T c={C.soft} style={{ marginLeft: 'auto' }}>{up ? `${was} to ` : ''}<T s={16} w={600}>{`${is}${unit}`}</T></T>
      {up ? <T w={700} c={plus === '+0' ? C.mute : C.gain} style={{ width: 52, textAlign: 'right' }}>{plus}</T> : null}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <Steps at={4} onBack={onBack} />
      <ScrollView style={{ marginHorizontal: -24, marginTop: 6 }} contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16 }} showsVerticalScrollIndicator={false} onScrollBeginDrag={onScroll}>
        <H style={{ marginVertical: 6 }} testID="setup-question">What’s ahead</H>
        <T c={C.soft} testID="ahead-meta">{M.g === 'off' ? 'Your 12-week cycle' : `${plural(M.W, 'week')} to ${longD(M.D)}`}</T>
        <T c={C.soft} style={{ marginTop: 24 }} testID="ahead-cap">{cap}</T>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <T s={40} w={800} lh={48} ls={-0.04} testID="ahead-total">{fmtN(value)}</T>
          <T s={16} w={600} c={C.soft}>{M.unit}</T>
          <T s={16} w={700} c={C.gain} style={{ opacity: fade }} testID="ahead-gain">{gain}</T>
        </View>
        <T c={C.soft} style={{ minHeight: 20, opacity: fade }} testID="ahead-range">{range}</T>
        <View
          ref={chartRef}
          collapsable={false}
          testID="ahead-chart"
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Total from ${fmtN(M.now)} ${M.unit} today to about ${fmtN(M.end)} ${M.unit}`}
          onLayout={() => { if (chartRef.current && chartRef.current.measureInWindow) chartRef.current.measureInWindow((x) => { pageX.current = x || 0; }); }}
          onStartShouldSetResponder={() => true}
          onResponderGrant={touch}
          onResponderMove={touch}
          onResponderRelease={() => setRead(null)}
          onResponderTerminate={() => setRead(null)}
          style={{ height: h, marginTop: 12, marginHorizontal: -24 }}
        >
          <Svg width={w} height={h} pointerEvents="none">
            <G opacity={play == null ? 1 : play}><Graph M={M} w={w} h={h} hideLine={hideLine} /></G>
            {mark ? <Path d={mark} stroke="#6f6f6b" strokeWidth={1} /> : null}
            {M.H.map((x, i) => {
              if (play != null && x.x > play * M.W + 0.01) return null;
              const p = spot(x.x, totalAt(M, x.x));
              if (x.end) return <Circle key={i} cx={p[0]} cy={p[1]} r={i === on ? 8 : 6} fill={C.lime} />;
              return <Circle key={i} cx={p[0]} cy={p[1]} r={i === on ? 7 : 5} fill={i === on ? C.ink : '#000'} stroke={C.ink} strokeWidth={2} />;
            })}
          </Svg>
        </View>
        <Names items={names} width={W} style={{ height: 16, marginTop: 4 }} />
        <ScrollView
          ref={rail}
          horizontal
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          snapToOffsets={M.H.map((_, i) => i * 280)}
          scrollEventThrottle={32}
          onLayout={(e) => { railW.current[0] = e.nativeEvent.layout.width; }}
          onContentSizeChange={(x) => { railW.current[1] = x; }}
          onScroll={(e) => {
            if (Date.now() < quiet.current) return;
            const x = e.nativeEvent.contentOffset.x;
            const [view, full] = railW.current;
            const i = full > view + 4 && x >= full - view - 4 ? M.H.length - 1 : M.H.findIndex((_, j) => cards.current[j] - 24 >= x - 60);
            if (i >= 0 && i !== on) light(i);
          }}
          style={{ marginTop: 12, marginHorizontal: -24, flexGrow: 0 }}
          contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}
        >
          {M.H.map((x, i) => (
            <Pressable key={i} onLayout={(e) => { cards.current[i] = e.nativeEvent.layout.x; }} onPress={() => { tap(); light(i); see(i); }} accessibilityRole="button" accessibilityState={{ selected: i === on }} testID={`ahead-card-${i}`}>
              <Animated.View style={{ width: 272, minHeight: 112, flexGrow: 1, borderRadius: 24, backgroundColor: C.card, padding: 14, borderWidth: 2, borderColor: i === on ? C.ink : C.card, transitionProperty: 'borderColor', transitionDuration: 200 }}>
                <T c={C.soft}>{x.when}</T>
                <T s={20} w={800} lh={24} ls={-0.03} style={{ marginVertical: 4 }}>{x.t}</T>
                <T c={C.soft}>{x.s}</T>
              </Animated.View>
            </Pressable>
          ))}
        </ScrollView>
        <Card style={{ marginTop: 12 }}>
          <T c={C.soft} style={{ marginBottom: 4 }}>{up ? 'Lift by lift, today and projected' : 'Your maxes'}</T>
          {LIFTS.map((k, i) => row(k, fmtN(M.cur[i]), fmtN(M.to[i]), ` ${M.unit}`, `+${fmtN(M.to[i] - M.cur[i])}`))}
          {dots0 ? row('DOTS', dots0.toFixed(0), dots1.toFixed(0), '', `+${dots1.toFixed(0) - dots0.toFixed(0)}`) : null}
        </Card>
        <T c={C.mute} style={{ marginTop: 16 }}>The projection is an estimate, based on how powerlifters usually progress. Your own sets decide the rest.</T>
      </ScrollView>
      <Dock><Btn label="See your plan" onPress={onNext} testID="setup-next" /></Dock>
    </View>
  );
});
