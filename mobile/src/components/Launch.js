import React from 'react';
import { Animated, Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../theme';
import { Text } from './Text';
import { tap } from '../device/haptics';

// Launch-look building blocks (Nheil, 2026-12-09): reused by every tab as it moves to the
// black + Volt lime look. Lime is for the ONE main action on a screen and reward states.

// The main action: a lime pill, label on the left, a dark circle with a lime icon on the
// right ("Start Push A ▶", "Log set 2 · 190 × 8 ✓", "Next: Incline DB press →").
// size: md (64 tall) | lg (72, live workout thumb zone).
export function GoButton({ label, detail, icon = 'play', onPress, size = 'md', disabled = false, testID, accessibilityLabel, accessibilityHint, style, buzz = true }) {
  const t = useTheme();
  const c = t.colors;
  const h = size === 'lg' ? 72 : 64;
  const ball = size === 'lg' ? 56 : 48;
  // A springy press (Nheil, 2026-12-09: the log button should feel rewarding): it sinks
  // under the thumb and bounces back. Native driver.
  const sc = React.useRef(new Animated.Value(1)).current;
  const springTo = (v, f = 6) => Animated.spring(sc, { toValue: v, friction: f, tension: 220, useNativeDriver: true }).start();
  return (
    <Animated.View style={[{ transform: [{ scale: sc }] }, style]}>
    <Pressable
      testID={testID}
      onPressIn={disabled ? undefined : () => springTo(0.94, 8)}
      onPressOut={disabled ? undefined : () => springTo(1, 3.5)}
      onPress={disabled ? undefined : (e) => {
        if (buzz) tap();
        if (onPress) onPress(e);
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || (detail ? `${label}, ${detail}` : label)}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        {
          height: h,
          borderRadius: h / 2,
          backgroundColor: disabled ? c.fillOn : c.accent,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingLeft: 26,
          paddingRight: (h - ball) / 2,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1, fontSize: 18, lineHeight: 22, color: disabled ? c.textMuted : c.onAccent }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {detail ? <Text style={{ fontSize: 15, color: c.onAccent, opacity: 0.7 }}>{detail}</Text> : null}
        <View style={{ width: ball, height: ball, borderRadius: ball / 2, backgroundColor: '#0B0C0E', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icon} size={icon === 'play' ? 16 : 22} color={disabled ? c.textMuted : c.accent} style={icon === 'play' ? { marginLeft: 2 } : null} />
        </View>
      </View>
    </Pressable>
    </Animated.View>
  );
}

// Quiet outline pill ("+ New routine", "Resume", "Empty workout").
export function OutlinePill({ label, hint, onPress, height = 48, testID, accessibilityLabel, style, children }) {
  const t = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={(e) => {
        tap();
        if (onPress) onPress(e);
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || (hint ? `${label}. ${hint}` : label)}
      hitSlop={height < 44 ? (44 - height) / 2 : 0}
      style={({ pressed }) => [
        {
          minHeight: height,
          borderRadius: height / 2,
          borderWidth: 1,
          borderColor: t.colors.line,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: hint ? 'space-between' : 'center',
          paddingHorizontal: hint ? 20 : 16,
          opacity: pressed ? 0.6 : 1,
        },
        style,
      ]}
    >
      {children || (
        <>
          <Text style={{ fontSize: 15, color: t.colors.text }}>{label}</Text>
          {hint ? <Text style={{ fontSize: 14, color: t.colors.hint }}>{hint}</Text> : null}
        </>
      )}
    </Pressable>
  );
}

// Outline circle icon button (✕, ···, swap, play in a list row). 44 at least.
export function CircleButton({ icon, size = 44, iconSize = 18, onPress, label, testID, filled = false, style, children }) {
  const t = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={size < 44 ? (44 - size) / 2 : 4}
      style={({ pressed }) => [
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: filled ? 0 : 1,
          borderColor: t.colors.line,
          backgroundColor: filled ? t.colors.text : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.6 : 1,
        },
        style,
      ]}
    >
      {children || <Ionicons name={icon} size={iconSize} color={filled ? t.colors.bg : t.colors.text} style={icon === 'play' ? { marginLeft: 2 } : null} />}
    </Pressable>
  );
}

// Two-way (or more) segmented control: a quiet track, the picked one lighter.
export function Segmented({ items, value, onPick, testIDPrefix, style }) {
  const t = useTheme();
  return (
    <View accessibilityRole="tablist" style={[{ flexDirection: 'row', height: 48, borderRadius: 24, padding: 4, backgroundColor: t.colors.fill, borderWidth: 1, borderColor: t.colors.lineSoft }, style]}>
      {items.map(([id, label]) => {
        const on = value === id;
        return (
          <Pressable
            key={id}
            onPress={() => {
              if (on) return;
              tap();
              onPick(id);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            testID={testIDPrefix ? `${testIDPrefix}${id}` : undefined}
            style={{ flex: 1, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.colors.fillOn : 'transparent' }}
          >
            <Text style={{ fontSize: 15, color: on ? t.colors.text : t.colors.textMuted }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
