import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';
import { fonts, useTheme } from '../theme';
import { tap } from '../device/haptics';
import { compLine } from '../setup/model';
import { BNAME, WHAT, loads, longD, planBlocks, plural, shortD, weekRows } from './model';
import { Dock } from './Goal';
import { N, ease } from './geo';
import { Btn, C, Card, H, Steps, T } from './parts';

// How heavy each week is, as steps with small rounded corners. Each block's piece runs up to the
// middle of its last corner. pts: the whole line as N even points, for the line that flows in.
export function steps(M, w, h) {
  const L = loads(M);
  const hi = Math.max(...L);
  const lo = Math.min(hi - 10, ...L);
  const X = (i) => (i / M.W) * w;
  const Y = (v) => h - 8 - ((v - lo) / Math.max(1, hi - lo)) * (h - 20);
  const corner = (y, j) => Math.min(5, w / M.W / 2, Math.abs(Y(L[j]) - y) / 2);
  const piece = (a, b) => {
    let d = '';
    for (let i = a; i < b; i++) {
      const y = Y(L[i]);
      if (i > 0) {
        const p = Y(L[i - 1]);
        const c = corner(y, i - 1);
        if (i === a) d += `M${X(i)} ${(p + y) / 2}`;
        d += `V${y - Math.sign(y - p) * c}Q${X(i)} ${y} ${X(i) + c} ${y}`;
      } else d += `M0 ${y}`;
      if (i < M.W - 1) {
        const c = corner(y, i + 1);
        const q = Y(L[i + 1]);
        d += `H${X(i + 1) - c}Q${X(i + 1)} ${y} ${X(i + 1)} ${y + Math.sign(q - y) * c}`;
        if (i === b - 1) d += `V${(y + q) / 2}`;
      } else d += `H${w}`;
    }
    return d;
  };
  // The same line with square corners, walked at an even pace.
  const V = [];
  for (let i = 0; i < M.W; i++) V.push([X(i), Y(L[i])], [X(i + 1), Y(L[i])]);
  const D = [0];
  for (let i = 1; i < V.length; i++) D.push(D[i - 1] + Math.abs(V[i][0] - V[i - 1][0]) + Math.abs(V[i][1] - V[i - 1][1]));
  const pts = [];
  let j = 1;
  for (let i = 0; i < N; i++) {
    const at = (D[D.length - 1] * i) / (N - 1);
    while (j < D.length - 1 && D[j] < at) j++;
    const t = D[j] === D[j - 1] ? 1 : (at - D[j - 1]) / (D[j] - D[j - 1]);
    pts.push(V[j - 1][0] + (V[j][0] - V[j - 1][0]) * t, V[j - 1][1] + (V[j][1] - V[j - 1][1]) * t);
  }
  const rest = M.prep ? -1 : M.ks.findIndex((q) => q.rest);
  return { piece, pts, X, end: [w, Y(L[M.W - 1])], easy: rest < 0 ? null : X(rest + 1) + 8 };
}
export const stepsH = (M) => (M.W === 1 ? 32 : 88);

// A block's row lands a little after the one above it. rows: 0 → 1 over 760 ms.
function Landing({ i, rows, children }) {
  const s = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, (ease(rows.get()) - 0.3 - i * 0.13) * 4)) }));
  return <Animated.View style={s}>{children}</Animated.View>;
}

// Screen 6.
export function Program({ M, a, today, W, graphRef, hideLine, rows, onScroll, onBack, onStart, busy }) {
  const t = useTheme();
  const w = W - 32;
  const h = stepsH(M);
  const S = useMemo(() => steps(M, w, h), [M, w, h]);
  const B = useMemo(() => planBlocks(M), [M]);
  const [on, setOn] = useState(-1);
  const far = !!M.prep;
  const { fontScale } = useWindowDimensions();
  const first = (far ? 64 : M.g === 'off' ? 112 : 88) * Math.max(1, Math.min(1.6, fontScale));
  const row = (l, m, r, i, last) => (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, minHeight: 48, paddingTop: 12, paddingBottom: 12, marginBottom: last ? -12 : 0, borderTopWidth: 1, borderTopColor: C.rule }}>
      <T s={16} w={600} style={{ width: first }}>{l}</T>
      <T c={C.soft} style={{ flex: 1 }}>{m}</T>
      {r ? <T c={C.soft}>{r}</T> : null}
    </View>
  );
  const week = weekRows(M, a.days, today);
  return (
    <View style={{ flex: 1 }}>
      <Steps at={5} onBack={onBack} />
      <ScrollView style={{ marginHorizontal: -24, marginTop: 6 }} contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16 }} showsVerticalScrollIndicator={false} onScrollBeginDrag={onScroll}>
        <H style={{ marginVertical: 6 }} testID="setup-plan-name">{M.g === 'off' ? 'Your off-season plan' : 'Your meet plan'}</H>
        <T c={C.soft} testID="setup-plan-meta">{`${M.g === 'off' ? '12-week cycle' : `${plural(M.W, 'week')} to ${longD(M.D)}`} · ${a.days} days · ~${a.len} min`}</T>
        <Card style={{ marginTop: 24 }} testID="setup-blocks">
          <T c={C.soft}>{far ? 'How it works' : 'How heavy each week is'}</T>
          <View ref={graphRef} collapsable={false} accessible accessibilityRole="image" accessibilityLabel={`How heavy the main lifts are each week, from week 1 to ${M.g === 'off' ? 'test week' : 'meet week'}`} style={{ height: h, marginTop: 8, marginBottom: 4 }}>
            <Svg width={w} height={h} style={{ overflow: 'visible' }}>
              {hideLine ? null : (
                <>
                  {B.slice(1).map((q) => <Path key={q.a} d={`M${S.X(q.a)} 0V${h}`} stroke={C.chip} strokeWidth={1} />)}
                  {B.map((q, i) => <Path key={i} d={S.piece(q.a, q.b)} fill="none" stroke={on < 0 || on === i ? C.ink : '#4a4a47'} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />)}
                  <Circle cx={S.end[0]} cy={S.end[1]} r={6} fill={C.lime} />
                  {S.easy != null ? <SvgText x={S.easy} y={h - 4} fontSize={12} fontFamily={t.fontsLoaded ? fonts.medium : undefined} fill={C.mute}>Easy week</SvgText> : null}
                </>
              )}
            </Svg>
          </View>
          {B.map((q, i) => {
            const wk = plural(q.b - q.a, 'week');
            return (
              <Landing key={q.id + q.a} i={i} rows={rows}>
                <Animated.View style={{ opacity: on < 0 || on === i ? 1 : 0.5, transitionProperty: 'opacity', transitionDuration: 200 }}>
                  <Pressable onPress={() => { tap(); setOn(on === i ? -1 : i); }} accessibilityRole="button" accessibilityState={{ selected: on === i }} testID={`plan-block-${i}`}>
                    {far ? row(i ? shortD(M.wk(q.a)) : 'Now', i ? 'Meet prep starts' : 'Off-season blocks', wk, i) : row(BNAME[q.id], WHAT[q.id], wk, i, i === B.length - 1)}
                  </Pressable>
                </Animated.View>
              </Landing>
            );
          })}
          {far ? (
            <Landing i={2} rows={rows}>
              <View testID="setup-far">
                {row(shortD(M.D), 'Meet day', null, 2, true)}
                <T c={C.mute} style={{ marginTop: 16 }}>Your meet is over 16 weeks out, so you build first. Kinbar switches to meet prep by itself and tells you.</T>
              </View>
            </Landing>
          ) : null}
        </Card>
        {week.length ? (
          <Card style={{ marginTop: 12 }} testID="setup-week">
            <T c={C.soft} style={{ marginBottom: 4 }}>A week looks like</T>
            {week.map(([d, n], i) => (
              <View key={d} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingTop: 12, paddingBottom: i === week.length - 1 ? 0 : 12, borderTopWidth: i ? 1 : 0, borderTopColor: C.rule }}>
                <T s={16} w={600} style={{ minWidth: 40 }}>{d}</T>
                <T c={C.soft} style={{ flex: 1 }}>{n}</T>
              </View>
            ))}
          </Card>
        ) : null}
        <T c={C.mute} style={{ marginTop: 16 }}>{compLine(a.comp)}</T>
      </ScrollView>
      <Dock><Btn label="Start week 1" onPress={onStart} disabled={busy} testID="setup-start" /></Dock>
    </View>
  );
}
