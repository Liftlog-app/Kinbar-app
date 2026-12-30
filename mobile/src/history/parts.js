import React, { useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { Line, PRESS } from '../home/parts';
import { C, Chevron, T } from '../onboard/parts';

// History's own pieces, measured from the interactive design (#history).
export const INK = { up: C.gain, down: C.drop };

// Round and pill buttons on black. They give a little under the thumb and hand on their place.
export function Pill({ label, onPress, testID, children, say, off, quiet }) {
  const [down, setDown] = useState(false);
  const at = useRef(null);
  const { width } = useWindowDimensions();
  return (
    <Animated.View ref={at} collapsable={false} style={{ height: 44, minWidth: 44, borderRadius: 22, backgroundColor: down ? C.chip : '#1a1a1a', opacity: off ? 0.35 : 1, transform: [{ translateY: down ? 1 : 0 }, { scale: down ? 0.96 : 1 }], transitionProperty: ['transform', 'backgroundColor', 'opacity'], transitionDuration: [90, 150, 150], transitionTimingFunction: 'ease-out' }}>
      <Pressable disabled={off} onPressIn={() => { if (!quiet) buzz(10); setDown(true); }} onPressOut={() => setDown(false)} onPress={() => onPress(boxOf(at, width))} accessibilityRole="button" accessibilityLabel={say || label} accessibilityState={{ disabled: !!off }} testID={testID} style={{ flex: 1, minWidth: 44, paddingHorizontal: label ? 16 : 0, alignItems: 'center', justifyContent: 'center' }}>
        {label ? <T w={600}>{label}</T> : children}
      </Pressable>
    </Animated.View>
  );
}
export const Glass = ({ color = C.ink }) => <Svg width={18} height={18} viewBox="0 0 18 18"><Circle cx={8} cy={8} r={6} fill="none" stroke={color} strokeWidth={2} /><Path d="M12.5 12.5L16 16" stroke={color} strokeWidth={2} strokeLinecap="round" /></Svg>;
export const Arrow = ({ dir }) => <Chevron dir={dir} color={C.ink} w={8} h={14} sw={1.7} />;

// A row to the card's edges that hands on its place, for the page that opens out of it. A card with
// rows has no padding of its own.
export function Item({ onPress, h, first, children, style, testID, say, pad = 8 }) {
  const at = useRef(null);
  const { width } = useWindowDimensions();
  return (
    <View ref={at} collapsable={false}>
      <Pressable onPress={() => { buzz(10); onPress(boxOf(at, width)); }} accessibilityRole="button" accessibilityLabel={say} testID={testID} style={({ pressed }) => [{ minHeight: h, paddingVertical: pad, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, backgroundColor: pressed ? PRESS : 'transparent' }, style]}>
        {first ? null : <Line />}
        {children}
      </Pressable>
    </View>
  );
}
export const Rows = ({ children, style, testID }) => <View testID={testID} style={[{ marginTop: 12, borderRadius: 24, backgroundColor: C.card, overflow: 'hidden' }, style]}>{children}</View>;
export const Chip = ({ children, testID }) => <View style={{ height: 18, borderRadius: 9, paddingHorizontal: 8, justifyContent: 'center', backgroundColor: C.ink }}><T s={12} w={600} lh={18} c="#000" num="proportional" maxFontSizeMultiplier={1.2} testID={testID}>{children}</T></View>;
export const Nothing = ({ children, testID }) => <T s={16} c={C.soft} num="proportional" testID={testID} style={{ textAlign: 'center', paddingVertical: 40, paddingHorizontal: 16 }}>{children}</T>;

// One set in words: green for the one that made the record, struck through for a missed attempt.
export const SetWords = ({ s, size = 16, testID }) => <T s={size} w={s.best ? 700 : 500} lh={Math.round(size * 1.4)} num="proportional" c={s.best ? C.gain : s.out ? '#7d7d78' : C.soft} accessibilityLabel={s.say} testID={testID} style={s.out ? { textDecorationLine: 'line-through' } : null}>{s.text}</T>;

// The choice that takes something away, in a sheet.
export const Remove = ({ label, onPress, testID }) => (
  <Pressable onPress={onPress} accessibilityRole="button" testID={testID} style={({ pressed }) => ({ height: 50, marginTop: 12, borderRadius: 25, backgroundColor: C.key, alignItems: 'center', justifyContent: 'center', transform: [{ translateY: pressed ? 1 : 0 }, { scale: pressed ? 0.97 : 1 }] })}>
    <T s={16} w={600} lh={22} c={C.drop} num="proportional">{label}</T>
  </Pressable>
);
