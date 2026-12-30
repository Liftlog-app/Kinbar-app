import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { buzz } from '../device/haptics';
import { Down, Line, ROW_PRESS } from '../home/parts';
import { useTabSpace } from '../navigation/GlassTabBar';
import { C, Chevron, EASE, Seg, T } from '../onboard/parts';
import { useStill } from '../workout/TabCards';
import { clamp01, usePageMove } from './move';

// What the plan's pages are built from, measured from the interactive design.
export const FIELD = '#0a0a0a';
export const EDGE = '#62625e';

export const BAR_H = 56;

// How far the lime dock reaches up: the note at the bottom stands above it.
export const DockCtx = createContext(() => {});

// One page: back, title, body, and a dock over the tab bar. title may be your own head.
// fly: { x, y } where the title's words start (they were a row on the page before), 16 px tall there
// or s.
// headAt: { x, y, s } where the words stand in a head of your own, and their size: they travel too.
// solid: the dock is there from the start (the page before had one in its place). plain: the body
// takes care of its own way in.
// room: more space under the body, for a number pad. onBlank: a tap next to everything.
// under: what stands behind such a head and doesn't travel. bar: Cancel and Update (edit/Bar.js), in
// place of Back; it stays at the top while the page scrolls (barH: how tall it is).
// fill: the body is at least as tall as the page, so it can put something at the bottom.
// lead: in place of Back. aside: buttons on the right of it. backID: Back's own testID.
export function Page({ back, onBack, title, sub, head, headAt, under, children, dock, dockH = 50, testID, scroll, onScroll, fly, top = 16, solid, plain, room, onBlank, bar, barH = BAR_H, lead, aside, backID, fill }) {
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
  const home = { x: 24 + hx, y: insets.top + (bar ? barH + 4 : 44) + hy };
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
        {bar ? <View style={{ height: barH + 4 }} /> : (
          <Animated.View style={[aside ? { flexDirection: 'row', justifyContent: 'space-between', gap: 8 } : null, m.parts]}>
            {lead || <Back label={back} onPress={onBack} testID={backID || `${testID}-back`} />}
            {aside ? <View style={{ flexDirection: 'row', gap: 8 }}>{aside}</View> : null}
          </Animated.View>
        )}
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
        {plain ? <View style={{ marginTop: top }}>{children}</View> : <Animated.View style={[fill ? GROWS : null, m.parts]}><Animated.View style={[{ marginTop: top }, fill ? GROWS : null, m.rise]}>{children}</Animated.View></Animated.View>}
        </Blank>
      </ScrollView>
      {bar ? <Animated.View collapsable={false} style={[{ position: 'absolute', left: 0, right: 0, top: 0, paddingTop: insets.top, backgroundColor: '#000' }, m.light]}>{bar}</Animated.View> : null}
      {dock ? (
        <Animated.View collapsable={false} style={[{ position: 'absolute', left: 0, right: 0, bottom: 0 }, solid ? m.back : m.parts]}>
          <View style={{ backgroundColor: '#000', paddingTop: 12, paddingHorizontal: 24, paddingBottom: tabs - 12 }}>{dock}</View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const GROWS = { flexGrow: 1 };
const Blank = ({ onPress, children }) => (onPress ? <Pressable accessible={false} onPress={onPress} style={{ flexGrow: 1 }}>{children}</Pressable> : children);

export const Back = ({ label, onPress, testID }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Back to ${label}`} testID={testID} style={{ alignSelf: 'flex-start', height: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 16 }}>
    <Chevron dir="left" color={C.soft} w={8} h={14} sw={1.7} />
    <T c={C.soft} num="proportional">{label}</T>
  </Pressable>
);

// Opens and closes by its own height. What is inside is only there while it is open or closing.
// bleed: how far what is inside may stick out at the sides without being cut off.
// grows: something inside can unfold too, so once open the box follows its content on its own.
export function Fold({ open, children, testID, bleed = 0, grows }) {
  const still = useStill();
  const [h, setH] = useState(0);
  const [here, setHere] = useState(open);
  const first = useRef(open); // open from the start: it stands there, it doesn't unfold
  const [free, setFree] = useState(false);
  const tall = useRef(0);
  useEffect(() => {
    if (!grows || !open === !free) return undefined;
    if (open) {
      const x = setTimeout(() => setFree(true), still ? 0 : 300);
      return () => clearTimeout(x);
    }
    // Closing: first the height it has now, then down from there.
    const f = requestAnimationFrame(() => setFree(false));
    return () => cancelAnimationFrame(f);
  }, [grows, open, free, still]);
  if (open && !here) setHere(true);
  useEffect(() => {
    if (open) return undefined;
    first.current = false;
    const x = setTimeout(() => setHere(false), still ? 0 : 280);
    return () => clearTimeout(x);
  }, [open, still]);
  if (!here && !open) return null;
  const held = free && !open; // the one frame before it closes
  const ms = still || free || (first.current && open) ? 0 : 280;
  return (
    <Animated.View
      testID={testID}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      pointerEvents={open ? 'auto' : 'none'}
      style={{ marginHorizontal: -bleed, height: free && open ? undefined : held ? tall.current : open ? h : 0, opacity: (open && h) || held ? 1 : 0, overflow: 'hidden', transitionProperty: ['height', 'opacity'], transitionDuration: [ms, ms ? (open ? 240 : 200) : 0], transitionTimingFunction: EASE }}
    >
      <View style={free && open ? null : { position: 'absolute', left: 0, right: 0, top: 0 }} onLayout={(e) => { tall.current = e.nativeEvent.layout.height; if (!free) setH(tall.current); }}>{children}</View>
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
// "Days a week        Mon, Wed, Fri" over its choices.
export const Head = ({ title, right, bad, testID, style }) => (
  <View style={[{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, minHeight: 20 }, style]}>
    <T w={600}>{title}</T>
    <T c={bad ? C.drop : C.soft} num="proportional" accessibilityLiveRegion="polite" testID={testID} style={{ flexShrink: 1, textAlign: 'right' }}>{right}</T>
  </View>
);
export const Choice = ({ style, ...p }) => <Seg h={52} r={24} inner={20} bg={FIELD} ms={280} style={style} {...p} />;

// A row to the card's edges: name on the left, a word and an arrow on the right.
// ink: another colour for the name (red for what deletes).
export function GoRow({ title, side, onPress, first, testID, h = 52, soft, label, big, ink, children }) {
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
      <T s={big ? 16 : 14} w={600} num="proportional" c={ink || (off && soft ? C.soft : C.ink)}>{title}</T>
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
        {typeof title === 'string' ? <T s={big ? 16 : 14} w={soft ? 500 : 600} c={soft ? C.soft : C.ink} num="proportional" style={{ flex: 1 }}>{title}</T> : <View style={{ flex: 1 }}>{title}</View>}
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
export const Quiet = ({ label, onPress, testID, style, off, say, s }) => (
  <Pressable disabled={off} onPressIn={() => buzz(10)} onPress={onPress} accessibilityRole="button" accessibilityLabel={say || label} accessibilityState={off ? { disabled: true } : undefined} testID={testID} style={({ pressed }) => [{ height: 44, borderRadius: 22, backgroundColor: pressed ? '#333' : C.key, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.35 : 1 }, style]}>
    <T s={s} w={600} num="proportional">{label}</T>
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
    if (!gone) {
      setZ(null); // back before it was away: it stands there again
      return undefined;
    }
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
