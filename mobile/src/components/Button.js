import React from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useTheme } from '../theme';
import { Text } from './Text';
import { tap } from '../device/haptics';

// variant: primary | secondary | outline | ghost | danger. size: md (52) | sm (44, the minimum).
export function Button({
  label, onPress, variant = 'primary', size = 'md', disabled = false, loading = false,
  icon = null, block = false, accessibilityHint, style, testID,
}) {
  const t = useTheme();
  const c = t.colors;
  const fill = {
    primary: { bg: c.primary, fg: c.onPrimary, border: c.primary },
    secondary: { bg: c.secondary, fg: c.onSecondary, border: c.secondary },
    outline: { bg: 'transparent', fg: c.text, border: c.border },
    ghost: { bg: 'transparent', fg: c.text, border: 'transparent' },
    danger: { bg: c.danger, fg: c.onDanger, border: c.danger },
  }[variant] || {};
  const inactive = disabled || loading;
  const height = size === 'sm' ? t.tap : 52;
  return (
    <Pressable
      testID={testID}
      onPress={inactive ? undefined : (e) => {
        tap();
        if (onPress) onPress(e);
      }}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      hitSlop={size === 'sm' ? 4 : 0}
      style={({ pressed }) => [
        {
          minHeight: height,
          minWidth: t.tap,
          paddingHorizontal: size === 'sm' ? t.space.md : t.space.lg,
          borderRadius: t.radius.md,
          borderWidth: 1,
          borderColor: fill.border,
          backgroundColor: fill.bg,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: t.space.sm,
          alignSelf: block ? 'stretch' : 'flex-start',
          opacity: inactive ? 0.45 : pressed ? 0.8 : 1,
          transform: [{ scale: pressed && !inactive ? 0.98 : 1 }],
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fill.fg} /> : icon ? <View>{icon}</View> : null}
      <Text variant="bodyStrong" style={{ color: fill.fg }}>{label}</Text>
    </Pressable>
  );
}
