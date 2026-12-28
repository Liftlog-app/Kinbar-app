import React, { useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { C, Chevron, EASE, T } from '../onboard/parts';

// Home's and the lift page's own pieces, measured from the interactive Home design.
export const PRESS = '#1e1e1e';
export const ROW_PRESS = '#222222';
export const Label = ({ style, ...p }) => <T s={12} w={600} lh={17} c={C.mute} num="proportional" style={[{ letterSpacing: 1, textTransform: 'uppercase' }, style]} {...p} />;
export const Go = () => <Chevron />;
export const Down = ({ open }) => (
  <Animated.View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }], transitionProperty: 'transform', transitionDuration: 280, transitionTimingFunction: EASE }}>
    <Svg width={12} height={8} viewBox="0 0 12 8"><Path d="M1 1.5l5 5 5-5" fill="none" stroke={C.mute} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" /></Svg>
  </Animated.View>
);
export const Row = ({ style, ...p }) => <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, style]} {...p} />;
export const Line = ({ inset = 0 }) => <View pointerEvents="none" style={{ position: 'absolute', left: inset, right: inset, top: 0, height: 1, backgroundColor: C.rule }} />;
export const deltaInk = (d) => (d > 0 ? C.gain : d < 0 ? C.drop : C.mute);

// A dark block, and one you can tap.
export const Card = React.forwardRef(function Card({ style, ...p }, ref) {
  return <View ref={ref} style={[{ backgroundColor: C.card, borderRadius: 24, padding: 16 }, style]} {...p} />;
});
export function TapCard({ onPress, style, children, ...p }) {
  return (
    <Pressable onPress={() => { buzz(10); onPress(); }} accessibilityRole="button" style={({ pressed }) => [{ backgroundColor: pressed ? PRESS : C.card, borderRadius: 24, padding: 16 }, style]} {...p}>
      {children}
    </Pressable>
  );
}
// A row to the card's edges, with a hairline over it.
export function TapRow({ onPress, h = 52, line = true, style, children, ...p }) {
  return (
    <Pressable onPress={() => { buzz(10); onPress(); }} accessibilityRole="button" style={({ pressed }) => [{ minHeight: h, marginHorizontal: -16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, backgroundColor: pressed ? ROW_PRESS : 'transparent' }, style]} {...p}>
      {line ? <Line /> : null}
      {children}
    </Pressable>
  );
}

// The 50 px button. Heavy: it goes down under the thumb. onPress gets the button's place on the
// screen, for what opens out of it.
// off: grey, because something is missing first; tapping it still tells you what (onPress).
// It buzzes as it goes down, with the dip. quiet: what it does has a buzz of its own.
export function Push({ label, onPress, lime = true, play, icon, testID, hint, top = 16, quiet, off, h = 50, s = 16 }) {
  const [down, setDown] = useState(false);
  const box = useRef(null);
  const { width } = useWindowDimensions();
  return (
    <Animated.View ref={box} collapsable={false} style={{ height: h, marginTop: top, borderRadius: h / 2, backgroundColor: lime && !off ? C.lime : C.key, transform: [{ translateY: down ? 2 : 0 }, { scale: down ? 0.965 : 1 }], transitionProperty: 'transform', transitionDuration: 90, transitionTimingFunction: 'ease-out' }}>
      <Pressable
        onPressIn={() => { if (!quiet) buzz(lime && !off ? 30 : 10); setDown(true); }}
        onPressOut={() => setDown(false)}
        onPress={() => onPress(boxOf(box, width))}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={off ? { disabled: true } : undefined}
        testID={testID}
        style={{ flex: 1, borderRadius: h / 2, backgroundColor: lime && !off ? C.lime : C.key, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 }}
      >
        {play ? <Svg width={14} height={16} viewBox="0 0 14 16"><Path d="M1 1.5v13l12-6.5z" fill={C.onLime} /></Svg> : icon || null}
        <T s={s} w={600} lh={22} c={off ? '#a5a5a0' : lime ? C.onLime : C.ink} numberOfLines={1} style={{ flexShrink: 1 }}>{label}</T>
      </Pressable>
    </Animated.View>
  );
}

// The grey pill with a lime dot: where you are in the plan.
export const Where = ({ children }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1, backgroundColor: '#212121', borderRadius: 20, paddingVertical: 4, paddingHorizontal: 12 }}>
    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.lime }} />
    <T s={12} w={600} lh={15} num="proportional" numberOfLines={1} style={{ flexShrink: 1 }} testID="hero-where">{children}</T>
  </View>
);

export const Disc = () => <Svg width={24} height={24} viewBox="0 0 24 24"><Circle cx={12} cy={12} r={12} fill={C.ink} /></Svg>;
export const TickMark = () => <Svg width={24} height={24} viewBox="0 0 24 24"><Path d="M7 12.4l3.4 3.4L17 9" fill="none" stroke="#000" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" /></Svg>;

export const Unit = ({ children, c = C.mute, s = 12 }) => <T s={s} w={600} lh={Math.round(s * 1.4)} c={c} num="proportional" style={{ marginLeft: 4 }}>{children}</T>;
