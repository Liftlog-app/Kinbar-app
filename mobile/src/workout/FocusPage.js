import React, { useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Pressable, ScrollView, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Circle, Line, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../theme';
import { Text } from '../components';
import { tap } from '../device/haptics';
import { fmtNum, stepWeight } from './focusLog';

// Focus mode, one lift per page, in the launch look (Nheil, 2026-12-09): set chips, the
// pre-filled weight big in the middle with −/+ (tap the number to type), reps with −/+,
// optional RPE chips, and one lime "Log set" button in the thumb zone (drawn by the workout
// screen). After a set: a lime "logged" card that pops in, with how it compares with last
// time, or NEW BEST right away when the set beats every earlier workout. When every set is
// in: the lift's best set (NEW BEST in lime), volume.

// Set chips: ✓ Set 1 185 × 8 (lime when logged), the one being logged outlined white.
export function SetChips({ card, sel, valOf, onPick, onAdd, unit }) {
  const t = useTheme();
  const c = t.colors;
  const many = card.rows.length > 4;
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
  if (onAdd) {
    chips.push(
      <Pressable
        key="add"
        onPress={() => {
          tap();
          onAdd();
        }}
        accessibilityRole="button"
        accessibilityLabel="Add a set"
        testID={`add-set-${card.i}`}
        style={{ width: 52, height: 52, borderRadius: 16, borderWidth: 1, borderColor: c.lineSoft, alignItems: 'center', justifyContent: 'center' }}
      >
        <Ionicons name="add" size={22} color={c.textMuted} />
      </Pressable>,
    );
  }
  return many ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} nestedScrollEnabled>
      {chips}
    </ScrollView>
  ) : (
    <View style={{ flexDirection: 'row', gap: 6 }}>{chips}</View>
  );
}

// The weight dial, like a barometer (Nheil, 2026-12-09): a ring of ticks and numbers that
// turns under a fixed white needle at the top. Dragging turns it with your finger; −/+ and
// typing swing it to the new weight with a spring. The ring is drawn once around `center`
// and only rotated (native driver), so it never redraws while it moves.
const DEG_PER_STEP = 18; // one weight step = 18° of the ring (5 ticks)
const DIAL_R = 150;
const DIAL_BOX = (DIAL_R + 26) * 2;
const DialRing = React.memo(function DialRing({ center, step, last, fontsLoaded }) {
  const c = DIAL_BOX / 2;
  const R = DIAL_R;
  const els = [];
  // 20 steps around the full ring; the window shows about ±4 of them.
  for (let i = -50; i < 50; i++) {
    const a = -Math.PI / 2 + ((i / 5) * DEG_PER_STEP * Math.PI) / 180;
    const big = i % 5 === 0;
    const len = big ? 13 : 7;
    els.push(
      <Line key={i} x1={c + Math.cos(a) * R} y1={c + Math.sin(a) * R} x2={c + Math.cos(a) * (R - len)} y2={c + Math.sin(a) * (R - len)} stroke={big ? 'rgba(242,242,238,0.8)' : 'rgba(242,242,238,0.32)'} strokeWidth={big ? 1.8 : 1.2} strokeLinecap="round" />,
    );
    if (big) {
      const v = +(center + (i / 5) * step).toFixed(2);
      if (v >= 0 && Math.abs(i) <= 45) {
        els.push(
          <SvgText key={`l${i}`} x={c + Math.cos(a) * (R - 30)} y={c + Math.sin(a) * (R - 30) + 4} textAnchor="middle" fontSize="11" fontFamily={fontsLoaded ? 'Barlow_400Regular' : undefined} fill="rgba(242,242,238,0.5)" rotation={(i / 5) * DEG_PER_STEP} origin={`${c + Math.cos(a) * (R - 30)}, ${c + Math.sin(a) * (R - 30)}`}>
            {String(v)}
          </SvgText>,
        );
      }
    }
  }
  if (last != null && last > 0 && Math.abs(last - center) <= 9 * step) {
    const a = -Math.PI / 2 + (((last - center) / step) * DEG_PER_STEP * Math.PI) / 180;
    els.push(<Circle key="last" cx={c + Math.cos(a) * (R + 12)} cy={c + Math.sin(a) * (R + 12)} r={4} fill="none" stroke="rgba(242,242,238,0.65)" strokeWidth={1.5} />);
  }
  return (
    <Svg width={DIAL_BOX} height={DIAL_BOX} accessible={false}>
      {els}
    </Svg>
  );
});

function WeightDial({ w, center, step, last, width, rot }) {
  const t = useTheme();
  const W = Math.min(360, width);
  const H = 130;
  const cy = 196; // the ring's centre sits below the window
  return (
    <View style={{ width: W, height: H, alignSelf: 'center', overflow: 'hidden' }} pointerEvents="none">
      <Animated.View
        style={{
          position: 'absolute',
          left: W / 2 - DIAL_BOX / 2,
          top: cy - DIAL_BOX / 2,
          width: DIAL_BOX,
          height: DIAL_BOX,
          transform: [{ rotate: rot.interpolate({ inputRange: [-3600, 3600], outputRange: ['-3600deg', '3600deg'] }) }],
        }}
      >
        <DialRing center={center} step={step} last={last} fontsLoaded={t.fontsLoaded} />
      </Animated.View>
      {/* The fixed needle: a white tick and dot at the top. */}
      <View style={{ position: 'absolute', left: W / 2 - 1, top: cy - DIAL_R - 20, width: 2, height: 26, borderRadius: 1, backgroundColor: t.colors.text }} />
      <View style={{ position: 'absolute', left: W / 2 - 5, top: cy - DIAL_R - 26, width: 10, height: 10, borderRadius: 5, backgroundColor: t.colors.text }} />
    </View>
  );
}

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
export const RPES = [6, 7, 8, 9, 10];

// The weight, reps and RPE for the set being logged.
// onHold(true|false): a finger is on the dial, so the screen stops paging sideways
// (Nheil, 2026-12-09: the slide fought the swipe between lifts and the scroll down).
export function SetLogger({ card, k, val, step, unit, lastW, width, readyText, rpeTarget, onVal, onHold }) {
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
  // The ring is drawn around `center` and turned by `rot` (degrees). When the weight drifts
  // far from the centre the ring is redrawn around it (off-screen labels would be wrong).
  const [center, setCenter] = useState(() => +val.w || 0);
  const rot = useRef(new Animated.Value(0)).current;
  const rotFor = (w, cen = center) => (-(w - cen) / step) * DEG_PER_STEP;
  const [dragW, setDragW] = useState(null);
  const live = useRef({});
  Object.assign(live.current, { val, step, onVal, onHold, center });
  // −/+ and typing: swing the ring to the new weight.
  const wNow = +val.w || 0;
  React.useEffect(() => {
    if (live.current.dragging) return;
    if (Math.abs(wNow - center) > 6 * step) {
      setCenter(wNow);
      rot.setValue(0);
      return;
    }
    Animated.spring(rot, { toValue: rotFor(wNow), useNativeDriver: true, friction: 7, tension: 70 }).start();
  }, [wNow, step]); // eslint-disable-line react-hooks/exhaustive-deps
  const pan = useRef(
    PanResponder.create({
      // The dial takes the touch as soon as a finger lands on it (on Android a native
      // scroll view otherwise wins the drag first, so the slide never started; Nheil,
      // 2026-12-09). The page can't page sideways while the finger is down (onHold).
      onStartShouldSetPanResponder: () => live.current.val.w !== '',
      onStartShouldSetPanResponderCapture: () => live.current.val.w !== '',
      onMoveShouldSetPanResponder: () => live.current.val.w !== '',
      onMoveShouldSetPanResponderCapture: () => live.current.val.w !== '',
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        const L = live.current;
        if (L.onHold) L.onHold(true);
        L.dragging = true;
        L.base = +L.val.w || 0;
        L.n = 0;
        rot.stopAnimation();
      },
      onPanResponderMove: (_, g) => {
        const L = live.current;
        if (L.base == null) return;
        // The ring follows the finger smoothly; the number moves one step at a time.
        const steps = g.dx / PX_PER_STEP;
        const minSteps = -L.base / L.step; // never below 0
        const s2 = Math.max(minSteps, steps);
        rot.setValue((-(L.base - L.center) / L.step - s2) * DEG_PER_STEP);
        const n = Math.max(Math.ceil(minSteps), Math.round(s2));
        if (n === L.n) return;
        L.n = n;
        tap();
        setDragW(stepWeight(String(L.base), L.step, n));
      },
      onPanResponderRelease: () => end(true),
      onPanResponderTerminate: () => end(false),
    }),
  ).current;
  function end(save) {
    const L = live.current;
    const { n, base, step: st, val: v, onVal: set } = L;
    L.dragging = false;
    L.base = null;
    if (L.onHold) L.onHold(false);
    setDragW(null);
    const w = save && n ? +stepWeight(String(base), st, n) : +v.w || 0;
    // Settle on the step with a little spring, like a needle coming to rest.
    Animated.spring(rot, { toValue: (-(w - L.center) / st) * DEG_PER_STEP, useNativeDriver: true, friction: 6, tension: 80 }).start();
    if (save && n) set({ ...v, w: String(w) });
  }
  const shownW = dragW != null ? dragW : val.w;
  const repsTarget = card.x.reps ? String(card.x.reps) : '';
  const rpe = val.e != null ? String(val.e) : '';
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
            <WeightDial w={+shownW || 0} center={center} step={step} last={lastW} width={width} rot={rot} />
          </View>
        ) : (
          <View style={{ height: 40 }} />
        )}
        <View style={{ alignItems: 'center', marginTop: val.w !== '' ? -36 : 0 }} pointerEvents="box-none">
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
          <Text tone="muted" style={{ fontSize: 13, marginTop: 2 }}>{readyText || (val.w !== '' ? `${unit} · slide the dial or tap to type` : 'First time · tap to enter weight')}</Text>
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
      {/* RPE back on the logging screen (Nheil, 2026-12-09), optional: tap again to clear. */}
      <View style={{ marginTop: 22 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Text variant="eyebrow" tone="muted">RPE</Text>
          <Text tone="muted" style={{ fontSize: 13 }}>{rpeTarget ? `Target ${rpeTarget} · optional` : 'Optional'}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }} accessibilityRole="radiogroup" accessibilityLabel="RPE, how hard the set was. Optional">
          {RPES.map((v) => {
            const on = +rpe === v;
            return (
              <Pressable
                key={v}
                onPress={() => {
                  tap();
                  onVal({ ...val, e: on ? '' : String(v) });
                }}
                accessibilityRole="radio"
                accessibilityLabel={`RPE ${v}${v === 10 ? ', no reps left' : `, ${10 - v} reps left`}`}
                accessibilityState={{ selected: on }}
                testID={`rpe-${i}-${v}`}
                style={{ flex: 1, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.text : 'transparent', borderWidth: 1, borderColor: on ? c.text : +rpeTarget === v ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.16)' }}
              >
                <Text style={{ fontSize: 16, color: on ? c.bg : c.text }}>{String(v)}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

export function LoggedCard({ card, k, w, r, vs, unit, rpe, best, style }) {
  const t = useTheme();
  const c = t.colors;
  const row = card.rows[k];
  const tone = vs.tone === 'gain' ? c.gain : vs.tone === 'drop' ? c.drop : c.textMuted;
  // The reward (Nheil, 2026-12-09: "more rewarding"): the card pops in, the check
  // circle bounces, and a lime ring pulses out once. Native driver only.
  const pop = useRef(new Animated.Value(0)).current;
  const ring = useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    pop.setValue(0);
    ring.setValue(0);
    Animated.parallel([
      Animated.spring(pop, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }),
      Animated.timing(ring, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [k, w, r]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Animated.View
      testID={`logged-${card.i}`}
      style={{
        borderRadius: 24,
        backgroundColor: '#141A05', // lime-tinted, opaque so it floats over the page
        borderWidth: 1,
        borderColor: c.accentLine,
        paddingVertical: 14,
        paddingHorizontal: 16,
        marginTop: 20,
        opacity: pop.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
        transform: [{ translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }, { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }],
        ...style,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute', width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: c.accent,
              opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
              transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 2.1] }) }],
            }}
          />
          <Animated.View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
            <Ionicons name={best ? 'star' : 'checkmark'} size={22} color={c.onAccent} />
          </Animated.View>
        </View>
        <View style={{ flex: 1 }}>
          {best ? (
            <View testID={`set-best-${card.i}`} style={{ alignSelf: 'flex-start', height: 24, paddingHorizontal: 10, borderRadius: 12, backgroundColor: c.accent, justifyContent: 'center', marginBottom: 4 }}>
              <Text variant="eyebrow" style={{ color: c.onAccent, fontSize: 11 }}>New best</Text>
            </View>
          ) : null}
          <Text variant="bodyStrong" accessibilityLiveRegion="polite">{`${best ? 'New best! ' : ''}Set ${row ? row.label : k + 1} logged · ${w} × ${r}${rpe ? ` @ ${rpe}` : ''}`}</Text>
          <Text style={{ fontSize: 13, marginTop: 2, color: best ? c.gain : tone }} testID={`vs-last-${card.i}`}>{best ? `▲ est. 1RM ${best.est} ${unit} · old best ${best.prev}` : vs.text}</Text>
        </View>
      </View>
    </Animated.View>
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
