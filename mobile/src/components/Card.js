import React from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '../theme';

// Bento card (Nheil, 2026-12-18): a rounded dark grey block on pure black, no border,
// 24 px corners, 16 px inside. Pass onPress to make the whole card a button (give it an
// accessibilityLabel). accent is ignored now (no plate colours in the launch look).
export function Card({ children, onPress, accessibilityLabel, style, testID, accent, ...rest }) {
  const t = useTheme();
  const base = {
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.card,
    padding: t.layout.inCard,
    overflow: 'hidden',
  };
  if (onPress) {
    return (
      <Pressable
        testID={testID}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [base, { minHeight: t.tap, opacity: pressed ? 0.85 : 1 }, style]}
      >
        {children}
      </Pressable>
    );
  }
  return <View testID={testID} accessibilityLabel={accessibilityLabel} style={[base, style]} {...rest}>{children}</View>;
}
