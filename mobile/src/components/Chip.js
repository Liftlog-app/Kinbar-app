import React from 'react';
import { Pressable } from 'react-native';
import { useTheme } from '../theme';
import { Text } from './Text';
import { tap } from '../device/haptics';

// Selectable chip (filters, RPE picks, options). selected shows the inverted fill.
// Inside a radio group pass role="radio"; default is a toggle-style button.
export function Chip({ label, selected = false, onPress, role = 'button', disabled = false, style, testID }) {
  const t = useTheme();
  const c = t.colors;
  return (
    <Pressable
      testID={testID}
      onPress={disabled ? undefined : (e) => {
        tap();
        if (onPress) onPress(e);
      }}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={role === 'radio' ? { checked: selected, disabled } : { selected, disabled }}
      style={({ pressed }) => [
        {
          minHeight: t.tap,
          minWidth: t.tap,
          paddingHorizontal: t.space.md,
          borderRadius: t.radius.pill,
          borderWidth: 1,
          borderColor: selected ? c.primary : c.border,
          backgroundColor: selected ? c.primary : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      <Text variant="bodyStrong" style={{ color: selected ? c.onPrimary : c.text }}>{label}</Text>
    </Pressable>
  );
}
