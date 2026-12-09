import React, { useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Circle, Line, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../theme';
import { Text } from '../components';
import { tap } from '../device/haptics';
import { fmtNum, stepWeight } from './focusLog';

// Focus mode, one lift per page, in the launch look (Nheil, 2026-12-09): set chips, the
// pre-filled weight big in the middle with −/+ (tap the number to type), reps with −/+,
// and one lime "Log set" button in the thumb zone (drawn by the workout screen). After a
// set: a lime "logged" card with how it compares with last time and an optional
// "How hard?". When every set is in: the lift's best set (NEW BEST in lime), volume.

// Set chips: ✓ Set 1 185 × 8 (lime when logged), the one being logged outlined white.
export function SetChips({ card, sel, valOf, onPick, unit }) {
  const t = useTheme();
  const c = t.colors;
  const many = card.rows.length > 5;
  const chips = card.rows.map((row) => {
    const on = row.k === sel;
    const v = valOf(row);
    const txt = v.w !== '' || v.r !== '' ? `${v.w || '–'} × ${v.r || '–'}` : '–';
    return (
      <Pressable
        key={row.k}
        onPress={() => {
          tap();
          onPick(row.k);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Set ${row.label}${row.done ? ', logged' : ''}, ${txt.replace('×', 'by')} ${unit}`}
        accessibilityState={{ selected: on }}
        testID={`chip-${card.i}-${row.k}`}
        style={{
          ...(many ? { width: 72 } : { flex: 1 }),
          height: 52,
          borderRadius: 16,
          paddingHorizontal: 10,
          justifyContent: 'center',
          gap: 1,
          backgroundColor: row.done ? c.accentSoft : 'transparent',
          borderWidth: on ? 1.5 : 1,
          borderColor: on ? 'rgba(255,255,255,0.7)' : row.done ? c.accentLine : c.lineSoft,
        }}
      >
        <Text style={{ fontSize: 12, lineHeight: 15, color: row.done ? c.accentText : on ? c.text : c.textMuted }} numberOfLines={1}>
          {`${row.done ? '✓ ' : ''}Set ${row.label}`}
        </Text>
        <Text variant="figure" style={{ fontSize: 19, lineHeight: 22, color: row.done || on ? c.text : c.hint }} numberOfLines={1}>{txt}</Text>
      </Pressable>
    );
  });
  return many ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} nestedScrollEnabled>
      {chips}
    </ScrollView>
  ) : (
    <View style={{ flexDirection: 'row', gap: 6 }}>{chips}</View>
  );
}

// A thin tick arc around the weight: ±4 steps, the current weight at the top, a small
// ring where last time's weight was. Display only (−/+ and typing change the weight).
const WeightArc = React.memo(function WeightArc({ w, step, last, width }) {
  const t = useTheme();
  const W = Math.min(360, width);
  const cx = W / 2;
  const cy = 196;
  const R = 150;
  const a0 = Math.PI * 1.1;
  const a1 = Math.PI * 1.9;
  const lo = w - 4 * step;
  const span = 8 * step;
  const pos = (val) => a0 + (a1 - a0) * Math.max(0, Math.min(1, (val - lo) / span));
  const ticks = [];
  for (let i = 0; i <= 40; i++) {
    const a = a0 + ((a1 - a0) * i) / 40;
    const big = i % 5 === 0;
    const len = big ? 13 : 7;
    ticks.push(
      <Line key={i} x1={cx + Math.cos(a) * R} y1={cy + Math.sin(a) * R} x2={cx + Math.cos(a) * (R - len)} y2={cy + Math.sin(a) * (R - len)} stroke={i <= 20 ? 'rgba(242,242,238,0.85)' : 'rgba(255,255,255,0.14)'} strokeWidth={big ? 1.8 : 1.2} strokeLinecap="round" />,
    );
    if (big) {
      const v = +(lo + (i / 40) * span).toFixed(2);
      ticks.push(
        <SvgText key={`l${i}`} x={cx + Math.cos(a) * (R - 30)} y={cy + Math.sin(a) * (R - 30) + 4} textAnchor="middle" fontSize="11" fontFamily={t.fontsLoaded ? 'Barlow_400Regular' : undefined} fill="rgba(242,242,238,0.45)">
          {String(v)}
        </SvgText>,
      );
    }
  }
  const ta = pos(w);
  const showLast = last != null && last > 0 && Math.abs(last - w) <= 4 * step;
  const la = showLast ? pos(last) : 0;
  return (
    <Svg width={W} height={130} viewBox={`0 0 ${W} 130`} style={{ alignSelf: 'center' }} accessible={false}>
      {ticks}
      <Circle cx={cx + Math.cos(ta) * (R + 13)} cy={cy + Math.sin(ta) * (R + 13)} r={7} fill={t.colors.text} />
      {showLast ? (
        <>
          <Circle cx={cx + Math.cos(la) * (R + 13)} cy={cy + Math.sin(la) * (R + 13)} r={4} fill="none" stroke="rgba(242,242,238,0.65)" strokeWidth={1.5} />
          <SvgText x={cx + Math.cos(la) * (R + 13) - 10} y={cy + Math.sin(la) * (R + 13) + 4} textAnchor="end" fontSize="11" fontFamily={t.fontsLoaded ? 'Barlow_400Regular' : undefined} fill="rgba(242,242,238,0.65)">last</SvgText>
        </>
      ) : null}
    </Svg>
  );
});

function Round({ label, onPress, testID, icon }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => ({ width: 56, height: 56, borderRadius: 28, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
    >
      <Ionicons name={icon} size={24} color={t.colors.text} />
    </Pressable>
  );
}

const PX_PER_STEP = 22; // finger travel for one weight step on the dial

// The weight and reps for the set being logged.
export function SetLogger({ card, k, val, step, unit, lastW, width, readyText, onVal }) {
  const t = useTheme();
  const c = t.colors;
  const [typing, setTyping] = useState(false);
  const [txt, setTxt] = useState('');
  const row = card.rows[k];
  const i = card.i;
  const commit = () => {
    setTyping(false);
    const v = txt.replace(',', '.').trim();
    if (v !== '' && !Number.isNaN(+v) && +v >= 0) onVal({ ...val, w: String(+v) });
  };
  // Slide the dial (Nheil, 2026-12-09): drag sideways on the arc to change the weight one
  // step per tick spacing, with a light buzz per step. The arc keeps the touch, so the
  // page doesn't flip to the next lift while you drag; swipe below it to change lifts.
  const [dragW, setDragW] = useState(null);
  const live = useRef({});
  Object.assign(live.current, { val, step, onVal });
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => live.current.val.w !== '',
      onMoveShouldSetPanResponder: () => live.current.val.w !== '',
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        live.current.base = +live.current.val.w || 0;
        live.current.n = 0;
      },
      onPanResponderMove: (_, g) => {
        if (live.current.base == null) {
          live.current.base = +live.current.val.w || 0;
          live.current.n = 0;
        }
        const n = Math.round(g.dx / PX_PER_STEP);
        if (n === live.current.n) return;
        live.current.n = n;
        const w = stepWeight(String(live.current.base), live.current.step, n);
        tap();
        setDragW(w);
      },
      onPanResponderRelease: () => {
        const { n, base, step: st, val: v, onVal: set } = live.current;
        live.current.base = null;
        setDragW(null);
        if (n) set({ ...v, w: stepWeight(String(base), st, n) });
      },
      onPanResponderTerminate: () => {
        live.current.base = null;
        setDragW(null);
      },
    }),
  ).current;
  const shownW = dragW != null ? dragW : val.w;
  const wNum = +shownW || 0;
  const repsTarget = card.x.reps ? String(card.x.reps) : '';
  return (
    <View>
      <View style={{ marginTop: 8 }}>
        {val.w !== '' ? (
          <View
            {...pan.panHandlers}
            testID={`dial-${i}`}
            style={{ userSelect: 'none' }}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={`Weight, ${shownW} ${unit}. Slide to change`}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) => onVal({ ...val, w: stepWeight(val.w, step, e.nativeEvent.actionName === 'increment' ? 1 : -1) })}
          >
            <WeightArc w={wNum} step={step} last={lastW} width={width} />
          </View>
        ) : (
          <View style={{ height: 40 }} />
        )}
        <View style={{ alignItems: 'center', marginTop: val.w !== '' ? -36 : 0 }}>
          {typing ? (
            <TextInput
              autoFocus
              value={txt}
              onChangeText={setTxt}
              onEndEditing={commit}
              onBlur={commit}
              onSubmitEditing={commit}
              keyboardType="decimal-pad"
              selectTextOnFocus
              accessibilityLabel={`${card.x.n}, set ${row.label} weight in ${unit}`}
              testID={`big-w-in-${i}`}
              style={{ ...t.type('big'), fontSize: 96, lineHeight: 104, color: c.text, textAlign: 'center', minWidth: 160, padding: 0, borderBottomWidth: 2, borderBottomColor: c.accent }}
            />
          ) : (
            <Pressable
              onPress={() => {
                tap();
                setTxt(val.w);
                setTyping(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={val.w !== '' ? `${val.w} ${unit}. Tap to type a weight` : 'Tap to enter a weight'}
              testID={`big-w-${i}`}
            >
              <Text variant="big" style={{ fontSize: val.w !== '' ? 108 : 40, lineHeight: val.w !== '' ? 112 : 48, textAlign: 'center', fontVariant: ['tabular-nums'] }}>
                {val.w !== '' ? shownW : 'Enter weight'}
              </Text>
            </Pressable>
          )}
          <Text tone="muted" style={{ fontSize: 13, marginTop: 2 }}>{readyText || (val.w !== '' ? `${unit} · tap to type` : 'First time · tap to enter weight')}</Text>
        </View>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 4, flexDirection: 'row', justifyContent: 'space-between' }} pointerEvents="box-none">
          <Round icon="remove" label={`${step} ${unit} less`} testID={`w-down-${i}`} onPress={() => onVal({ ...val, w: stepWeight(val.w, step, -1) })} />
          <Round icon="add" label={`${step} ${unit} more`} testID={`w-up-${i}`} onPress={() => onVal({ ...val, w: stepWeight(val.w, step, 1) })} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24 }}>
        <View>
          <Text variant="eyebrow" tone="muted">Reps</Text>
          {repsTarget ? <Text tone="muted" style={{ fontSize: 13, marginTop: 2 }}>{`Target ${repsTarget}`}</Text> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Round icon="remove" label="One rep less" testID={`r-down-${i}`} onPress={() => onVal({ ...val, r: String(Math.max(0, (+val.r || 0) - 1)) })} />
          <Text variant="big" style={{ fontSize: 52, lineHeight: 58, minWidth: 44, textAlign: 'center', fontVariant: ['tabular-nums'] }} testID={`big-r-${i}`} accessibilityLabel={`${val.r || 0} reps`}>
            {val.r !== '' ? val.r : '0'}
          </Text>
          <Round icon="add" label="One rep more" testID={`r-up-${i}`} onPress={() => onVal({ ...val, r: String((+val.r || 0) + 1) })} />
        </View>
      </View>
    </View>
  );
}

// Right after Log set: "Set 2 logged · 190 × 8", vs last time, and "How hard?" 7–10.
export function LoggedCard({ card, k, w, r, vs, unit, rpe, onHow }) {
  const t = useTheme();
  const c = t.colors;
  const row = card.rows[k];
  const tone = vs.tone === 'gain' ? c.gain : vs.tone === 'drop' ? c.drop : c.textMuted;
  return (
    <View testID={`logged-${card.i}`} style={{ borderRadius: 24, backgroundColor: c.accentSoft, borderWidth: 1, borderColor: c.accentLine, paddingVertical: 14, paddingHorizontal: 16, marginTop: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="checkmark" size={22} color={c.onAccent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong" accessibilityLiveRegion="polite">{`Set ${row ? row.label : k + 1} logged · ${w} × ${r}`}</Text>
          <Text style={{ fontSize: 13, marginTop: 2, color: tone }} testID={`vs-last-${card.i}`}>{vs.text}</Text>
        </View>
      </View>
      <Text tone="muted" style={{ fontSize: 13, marginTop: 12 }}>How hard was it? Optional</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }} accessibilityRole="radiogroup" accessibilityLabel="How hard was it? Optional">
        {[7, 8, 9, 10].map((v) => {
          const on = +rpe === v;
          return (
            <Pressable
              key={v}
              onPress={() => {
                tap();
                onHow(on ? '' : String(v));
              }}
              accessibilityRole="radio"
              accessibilityLabel={`RPE ${v}`}
              accessibilityState={{ selected: on }}
              testID={`how-${card.i}-${v}`}
              style={{ flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.text : 'transparent', borderWidth: 1, borderColor: on ? c.text : 'rgba(255,255,255,0.18)' }}
            >
              <Text style={{ fontSize: 15, color: on ? c.bg : c.text }}>{String(v)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// Every set in: the best set (NEW BEST in lime when it beats every earlier workout), then
// volume and the est. 1RM.
export function LiftDone({ card, sum, unit }) {
  const t = useTheme();
  const c = t.colors;
  if (!sum.best) return null;
  return (
    <View testID={`lift-done-${card.i}`} style={{ marginTop: 20 }}>
      <View style={{ borderRadius: 32, borderWidth: 1, borderColor: sum.isBest ? c.accentLine : c.line, backgroundColor: sum.isBest ? c.accentSoft : 'transparent', paddingVertical: 26, alignItems: 'center' }}>
        {sum.isBest ? (
          <View testID={`new-best-${card.i}`} style={{ height: 30, paddingHorizontal: 14, borderRadius: 15, backgroundColor: c.accent, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="star" size={12} color={c.onAccent} />
            <Text variant="eyebrow" style={{ color: c.onAccent, fontSize: 13 }}>New best</Text>
          </View>
        ) : (
          <Text variant="eyebrow" tone="muted">Best set today</Text>
        )}
        <Text variant="big" style={{ fontSize: 72, lineHeight: 80, marginTop: 10 }}>{`${sum.best.w} × ${sum.best.r}`}</Text>
        <Text style={{ fontSize: 14, marginTop: 4, color: sum.isBest ? c.gain : c.textMuted }}>
          {sum.isBest ? `▲ est. 1RM ${sum.est} ${unit} · old best ${sum.prev}` : `Est. 1RM ${sum.est} ${unit}`}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', marginTop: 24 }}>
        <View style={{ flex: 1 }}>
          <Text tone="muted" style={{ fontSize: 13 }}>Volume</Text>
          <Text variant="big" style={{ fontSize: 28, lineHeight: 32, marginTop: 4 }}>{`${fmtNum(sum.vol)} ${unit}`}</Text>
        </View>
        <View style={{ flex: 1, borderLeftWidth: 1, borderLeftColor: c.lineSoft, paddingLeft: 16 }}>
          <Text tone="muted" style={{ fontSize: 13 }}>Sets</Text>
          <Text variant="big" style={{ fontSize: 28, lineHeight: 32, marginTop: 4 }}>{String(sum.n)}</Text>
        </View>
      </View>
    </View>
  );
}
