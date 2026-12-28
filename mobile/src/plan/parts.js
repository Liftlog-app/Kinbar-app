import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { fonts, useTheme } from '../theme';
import { buzz } from '../device/haptics';
import { Down, Line, ROW_PRESS } from '../home/parts';
import { useTabSpace } from '../navigation/GlassTabBar';
import { C, Chevron, EASE, Seg, T } from '../onboard/parts';
import { useStill } from '../workout/TabCards';
import { clamp01, usePageMove } from './move';

// What the plan's pages are built from, measured from the interactive design.
export const FIELD = '#0a0a0a';
export const EDGE = '#62625e';

// How far the lime dock reaches up: the note at the bottom stands above it.
export const DockCtx = createContext(() => {});

// One page: back, title, body, and a dock over the tab bar. title may be your own head.
// fly: { x, y } where the title's words start (they were a row on the page before), 16 px tall there
// or s.
// headAt: { x, y, s } where the words stand in a head of your own, and their size: they travel too.
// solid: the dock is there from the start (the page before had one in its place). plain: the body
// takes care of its own way in.
// room: more space under the body, for a number pad. onBlank: a tap next to everything.
// under: what stands behind such a head and doesn't travel.
export function Page({ back, onBack, title, sub, head, headAt, under, children, dock, dockH = 50, testID, scroll, onScroll, fly, top = 16, solid, plain, room, onBlank }) {
  const insets = useSafeAreaInsets();
  const tabs = useTabSpace();
  const tell = useContext(DockCtx);
  const m = usePageMove({ late: !!fly });
  const on = !!dock;
  useEffect(() => {
    tell(on ? dockH : 0);
    return () => tell(0);
  }, [on, dockH, tell]);
  const at = useRef(null);
  const { x: hx, y: hy, s: hs } = headAt || { x: 0, y: 0, s: 28 };
  const home = { x: 24 + hx, y: insets.top + 44 + hy };
  const { t, out, still } = m;
  const fs = (fly && fly.s) || 16;
  const travel = useAnimatedStyle(() => {
    const p = Math.min(1, t.get() / 0.72);
    const gone = clamp01(1 - out.get() * 2.4);
    if (!fly || still || p >= 1) return { opacity: gone, zIndex: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] };
    return { opacity: 1, transform: [{ translateX: (fly.x - home.x) * (1 - p) }, { translateY: (fly.y - home.y) * (1 - p) }, { scale: fs / hs + (1 - fs / hs) * p }] };
  });
  return (
    <View style={{ flex: 1 }} testID={testID} collapsable={false}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, m.back]} />
      <ScrollView
        ref={scroll}
        onScroll={onScroll}
        scrollEventThrottle={32}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top, paddingHorizontal: 24, paddingBottom: room || tabs + 16 + (dock ? dockH : 0) }}
      >
        <Blank onPress={onBlank}>
        <Animated.View style={m.parts}><Back label={back} onPress={onBack} testID={`${testID}-back`} /></Animated.View>
        {head ? (
          <View>
            {under ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, m.parts]}>{under}</Animated.View> : null}
            <Animated.View style={[{ transformOrigin: [hx, hy, 0] }, fly && headAt ? travel : m.parts]}>{head}</Animated.View>
          </View>
        ) : (
          <Animated.View ref={at} style={[{ alignSelf: 'flex-start', maxWidth: '100%', transformOrigin: 'left top' }, fly ? travel : m.parts]}>
            <T s={28} w={800} lh={31} ls={-0.04} accessibilityRole="header" testID={`${testID}-title`}>{title}</T>
          </Animated.View>
        )}
        {sub ? <Animated.View style={m.parts}><T c={C.soft} num="proportional" style={{ marginTop: 4 }} testID={`${testID}-sub`}>{sub}</T></Animated.View> : null}
        {plain ? <View style={{ marginTop: top }}>{children}</View> : <Animated.View style={m.parts}><Animated.View style={[{ marginTop: top }, m.rise]}>{children}</Animated.View></Animated.View>}
        </Blank>
      </ScrollView>
      {dock ? (
        <Animated.View collapsable={false} style={[{ position: 'absolute', left: 0, right: 0, bottom: 0 }, solid ? m.back : m.parts]}>
          <View style={{ backgroundColor: '#000', paddingTop: 12, paddingHorizontal: 24, paddingBottom: tabs - 12 }}>{dock}</View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const Blank = ({ onPress, children }) => (onPress ? <Pressable accessible={false} onPress={onPress} style={{ flexGrow: 1 }}>{children}</Pressable> : children);

export const Back = ({ label, onPress, testID }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Back to ${label}`} testID={testID} style={{ alignSelf: 'flex-start', height: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 16 }}>
    <Chevron dir="left" color={C.soft} w={8} h={14} sw={1.7} />
    <T c={C.soft} num="proportional">{label}</T>
  </Pressable>
);

// Opens and closes by its own height. What is inside is only there while it is open or closing.
export function Fold({ open, children, testID }) {
  const still = useStill();
  const [h, setH] = useState(0);
  const [here, setHere] = useState(open);
  const first = useRef(open); // open from the start: it stands there, it doesn't unfold
  if (open && !here) setHere(true);
  useEffect(() => {
    if (open) return undefined;
    first.current = false;
    const x = setTimeout(() => setHere(false), still ? 0 : 280);
    return () => clearTimeout(x);
  }, [open, still]);
  if (!here && !open) return null;
  const ms = still || (first.current && open) ? 0 : 280;
  return (
    <Animated.View
      testID={testID}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      pointerEvents={open ? 'auto' : 'none'}
      style={{ height: open ? h : 0, opacity: open && h ? 1 : 0, overflow: 'hidden', transitionProperty: ['height', 'opacity'], transitionDuration: [ms, ms ? (open ? 240 : 200) : 0], transitionTimingFunction: EASE }}
    >
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0 }} onLayout={(e) => setH(e.nativeEvent.layout.height)}>{children}</View>
    </Animated.View>
  );
}

const SIGN = { less: 'M2 7h10', more: 'M2 7h10M7 2v10' };
export const Sign = ({ kind, size = 14 }) => <Svg width={size} height={size} viewBox="0 0 14 14"><Path d={SIGN[kind]} stroke={C.ink} strokeWidth={2} strokeLinecap="round" /></Svg>;
// A round 36 px − or + with a thumb-sized target.
export function Round({ kind, off, onPress, label, testID, tight }) {
  return (
    <Pressable
      disabled={off}
      onPressIn={() => buzz(10)}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off }}
      testID={testID}
      hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
      style={({ pressed }) => ({ width: 36, height: 36, marginVertical: 4, marginHorizontal: tight ? 2 : 4, borderRadius: 18, backgroundColor: pressed ? '#3a3a38' : C.chip, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.35 : 1 })}
    >
      <Sign kind={kind} />
    </Pressable>
  );
}
// − 3 × 8 +. The words move 6 px the way they went.
export function Steps({ text, wide = 56, less, more, onStep, name, unit, prefix, tight }) {
  const still = useStill();
  const [dir, setDir] = useState(0);
  const go = (d) => { setDir(d); onStep(d); };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: -4 }}>
      <Round kind="less" off={!less} onPress={() => go(-1)} label={`One ${unit} less, ${name}`} testID={`${prefix}-minus`} tight={tight} />
      <Animated.View key={text} style={[{ minWidth: wide, paddingHorizontal: 2 }, dir && !still ? { animationName: { from: { transform: [{ translateY: -6 * dir }] }, to: { transform: [{ translateY: 0 }] } }, animationDuration: 180, animationTimingFunction: EASE } : null]}>
        <T w={600} center num="tabular" accessibilityLiveRegion="polite" testID={`${prefix}-n`}>{text}</T>
      </Animated.View>
      <Round kind="more" off={!more} onPress={() => go(1)} label={`One ${unit} more, ${name}`} testID={`${prefix}-plus`} tight={tight} />
    </View>
  );
}

// Your own weight on an accessory: − [ 70 kg ] +, or type it. auto: what Kinbar would pick (a
// number, or words when it can't say yet); at that weight, or empty, Kinbar picks again.
export function WeightBox({ value, auto, unit, name, from, step: size = 2.5, onSet }) {
  const t = useTheme();
  const [text, setText] = useState(null); // what is being typed, or null
  const input = useRef(null);
  const known = typeof auto === 'number' && auto > 0;
  const n = (v) => String(Math.round(v * 100) / 100);
  const cur = value > 0 ? value : known ? auto : 0;
  const put = (v) => onSet(!(v > 0) || (known && v === auto) ? null : Math.min(unit === 'lb' ? 1320 : 600, Math.round(v * 4) / 4));
  const done = () => {
    if (text === null) return;
    const v = parseFloat(text.replace(',', '.'));
    setText(null);
    if (text.trim() === '' || Number.isFinite(v)) put(Number.isFinite(v) ? v : 0);
  };
  const step = (d) => {
    const typed = text === null ? cur : parseFloat(text.replace(',', '.')) || 0;
    setText(null);
    if (input.current) input.current.blur();
    if (!typed) { if (d > 0) put(from || size); return; }
    put(Math.max(0, d > 0 ? (Math.floor(typed / size + 1e-6) + 1) * size : (Math.ceil(typed / size - 1e-6) - 1) * size));
  };
  const mine = known && value > 0 && value !== auto;
  const shown = text !== null ? text : cur ? n(cur) : '';
  const word = known ? '' : auto || 'Not set';
  const side = { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' };
  return (
    <View style={{ marginTop: 4, marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 20, marginBottom: 4 }}>
        <T s={12} c={C.soft}>Weight</T>
        {mine ? <Pressable onPress={() => { buzz(10); setText(null); onSet(null); }} accessibilityRole="button" testID="kg-auto" hitSlop={{ top: 12, bottom: 12, left: 16 }}><T w={600}>{`Back to ${n(auto)} ${unit}`}</T></Pressable> : null}
      </View>
      <View style={{ height: 48, borderRadius: 16, backgroundColor: FIELD, borderWidth: text !== null ? 2 : 1, borderColor: text !== null ? C.ink : EDGE, flexDirection: 'row', alignItems: 'center' }}>
        <Pressable onPressIn={() => buzz(10)} onPress={() => step(-1)} disabled={!cur && !text} accessibilityRole="button" accessibilityLabel={`Less weight, ${name}`} testID="kg-minus" style={[side, { opacity: !cur && !text ? 0.35 : 1 }]}><Sign kind="less" size={16} /></Pressable>
        <Pressable onPress={() => input.current && input.current.focus()} accessible={false} style={{ flex: 1, height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
          <TextInput
            ref={input}
            value={shown}
            onFocus={() => setText(cur ? n(cur) : '')}
            onChangeText={(v) => setText(v.replace(/[^\d.,]/g, '').slice(0, 6))}
            onBlur={done}
            onSubmitEditing={done}
            selectTextOnFocus
            keyboardType="decimal-pad"
            returnKeyType="done"
            placeholder={text !== null ? '' : word}
            placeholderTextColor={C.soft}
            selectionColor={C.lime}
            maxFontSizeMultiplier={1.3}
            accessibilityLabel={`Weight, ${name}`}
            testID="kg-input"
            style={[{ minWidth: 28, height: 46, padding: 0, color: C.ink, fontSize: 16, textAlign: 'center' }, t.fontsLoaded ? { fontFamily: fonts.bold } : { fontWeight: '700' }]}
          />
          {shown || text !== null ? <T c={C.soft}>{unit}</T> : null}
        </Pressable>
        <Pressable onPressIn={() => buzz(10)} onPress={() => step(1)} accessibilityRole="button" accessibilityLabel={`More weight, ${name}`} testID="kg-plus" style={side}><Sign kind="more" size={16} /></Pressable>
      </View>
    </View>
  );
}

// "Days a week        Mon, Wed, Fri" over its choices.
export const Head = ({ title, right, bad, testID, style }) => (
  <View style={[{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, minHeight: 20 }, style]}>
    <T w={600}>{title}</T>
    <T c={bad ? C.drop : C.soft} num="proportional" accessibilityLiveRegion="polite" testID={testID} style={{ flexShrink: 1, textAlign: 'right' }}>{right}</T>
  </View>
);
export const Choice = ({ style, ...p }) => <Seg h={52} r={24} inner={20} bg={FIELD} ms={280} style={style} {...p} />;

// A row to the card's edges: name on the left, a word and an arrow on the right.
export function GoRow({ title, side, onPress, first, testID, h = 52, soft, label, big, children }) {
  const off = !onPress;
  return (
    <Pressable
      disabled={off}
      onPress={() => { buzz(10); onPress(); }}
      accessibilityRole={off ? undefined : 'button'}
      accessibilityLabel={label || `${title}${side ? `, ${side}` : ''}`}
      testID={testID}
      style={({ pressed }) => ({ minHeight: h, marginHorizontal: -16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, backgroundColor: pressed ? ROW_PRESS : 'transparent' })}
    >
      {first ? null : <Line />}
      <T s={big ? 16 : 14} w={600} num="proportional" c={off && soft ? C.soft : C.ink}>{title}</T>
      {children || (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
          {side ? <T c={C.soft} num="proportional" numberOfLines={1} style={{ flexShrink: 1 }} testID={testID ? `${testID}-value` : undefined}>{side}</T> : null}
          {off ? null : <Chevron />}
        </View>
      )}
    </Pressable>
  );
}
// A row that unfolds in place.
export function FoldRow({ title, side, open, onPress, first, testID, children, h = 52, big, soft, left }) {
  return (
    <View style={{ marginHorizontal: -16, paddingHorizontal: 16 }}>
      {first ? null : <Line />}
      <Pressable onPress={() => { buzz(10); onPress(); }} accessibilityRole="button" accessibilityState={{ expanded: open }} testID={testID} style={{ minHeight: h, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {left}
        <T s={big ? 16 : 14} w={soft ? 500 : 600} c={soft ? C.soft : C.ink} num="proportional" style={{ flex: 1 }}>{title}</T>
        {typeof side === 'string' ? <T c={C.soft} num="proportional">{side}</T> : side}
        <Down open={open} />
      </Pressable>
      <Fold open={open}>{children}</Fold>
    </View>
  );
}

export const Switch = ({ on }) => (
  <Animated.View style={{ width: 48, height: 28, borderRadius: 14, backgroundColor: on ? C.ink : '#3a3a38', transitionProperty: 'backgroundColor', transitionDuration: 200 }}>
    <Animated.View style={{ position: 'absolute', left: 4, top: 4, width: 20, height: 20, borderRadius: 10, backgroundColor: on ? '#000' : C.soft, transform: [{ translateX: on ? 20 : 0 }], transitionProperty: ['transform', 'backgroundColor'], transitionDuration: [280, 200], transitionTimingFunction: EASE }} />
  </Animated.View>
);

// The dock's button coming up when there is something to save.
export const Rise = ({ children }) => {
  const still = useStill();
  return <Animated.View style={still ? null : { animationName: { from: { opacity: 0, transform: [{ translateY: 24 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } }, animationDuration: 240, animationTimingFunction: EASE }}>{children}</Animated.View>;
};
// A grey button inside a card or under it, 44 px.
export const Quiet = ({ label, onPress, testID, style, off, say }) => (
  <Pressable disabled={off} onPressIn={() => buzz(10)} onPress={onPress} accessibilityRole="button" accessibilityLabel={say || label} accessibilityState={off ? { disabled: true } : undefined} testID={testID} style={({ pressed }) => [{ height: 44, borderRadius: 22, backgroundColor: pressed ? '#333' : C.key, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.35 : 1 }, style]}>
    <T w={600} num="proportional">{label}</T>
  </Pressable>
);

const IN = { from: { opacity: 0, transform: [{ translateY: -12 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } };

// A row that folds away before it is taken out.
// apart: a card of its own instead of a row in one.
export function Leaving({ gone, onGone, fresh, apart, children }) {
  const still = useStill();
  const h = useRef(0);
  const [z, setZ] = useState(null);
  useEffect(() => {
    if (!gone) return undefined;
    if (still || !h.current) {
      onGone();
      return undefined;
    }
    setZ(h.current);
    let f = requestAnimationFrame(() => { f = requestAnimationFrame(() => setZ(0)); });
    const x = setTimeout(onGone, 280);
    return () => { cancelAnimationFrame(f); clearTimeout(x); };
  }, [gone]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Animated.View
      onLayout={(e) => { if (z == null) h.current = e.nativeEvent.layout.height; }}
      style={[apart ? null : { marginHorizontal: -16, paddingHorizontal: 16 }, { overflow: 'hidden' }, z == null ? null : { height: z, opacity: z ? 1 : 0, transitionProperty: ['height', 'opacity'], transitionDuration: 240, transitionTimingFunction: EASE }, fresh && !still && !gone ? { animationName: IN, animationDuration: 320, animationTimingFunction: EASE } : null]}
    >
      {children}
    </Animated.View>
  );
}

// "+ Add lifts" at the end of a card's rows.
export const AddRow = ({ label, line = true, plus = true, onPress, testID }) => (
  <Pressable onPress={() => { buzz(10); onPress(); }} accessibilityRole="button" testID={testID} style={({ pressed }) => ({ minHeight: 52, marginHorizontal: -16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: pressed ? ROW_PRESS : 'transparent' })}>
    {line ? <Line /> : null}
    {plus ? <Svg width={16} height={16} viewBox="0 0 16 16"><Path d="M8 2v12M2 8h12" stroke={C.ink} strokeWidth={2} strokeLinecap="round" /></Svg> : null}
    <T w={600}>{label}</T>
  </Pressable>
);

// A round 44 px button on black: more, less, options.
export const Orb = ({ children, off, onPress, label, testID }) => (
  <Pressable disabled={off} onPressIn={() => buzz(10)} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off }} testID={testID} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: pressed ? '#333' : '#1f1f1f', alignItems: 'center', justifyContent: 'center', opacity: off ? 0.35 : 1, transform: [{ translateY: pressed ? 1 : 0 }, { scale: pressed ? 0.96 : 1 }] })}>
    {children}
  </Pressable>
);
export const Dots = () => <Svg width={20} height={4} viewBox="0 0 20 4">{[3, 10, 17].map((x) => <Circle key={x} cx={x} cy={2} r={2} fill={C.ink} />)}</Svg>;

// The choices on a sheet, one under the other: [label, onPress, testID, bad].
export const SheetRows = ({ rows }) => (
  <View style={{ marginTop: 8 }}>
    {rows.map(([label, onPress, testID, bad], i) => (
      <Pressable key={testID} onPress={() => { buzz(10); onPress(); }} accessibilityRole="button" testID={testID} style={({ pressed }) => ({ minHeight: 52, marginHorizontal: -24, paddingHorizontal: 24, justifyContent: 'center', backgroundColor: pressed ? ROW_PRESS : 'transparent' })}>
        {i ? <Line inset={24} /> : null}
        <T w={600} num="proportional" c={bad ? C.drop : C.ink}>{label}</T>
      </Pressable>
    ))}
  </View>
);
