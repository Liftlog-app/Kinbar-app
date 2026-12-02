import React from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '../theme';

// Card with 14 px corners. accent: 'push' | 'pull' | 'legs' adds a plate-colour stripe.
// Pass onPress to make the whole card a button (give it an accessibilityLabel).
export function Card({ children, accent, onPress, accessibilityLabel, style, testID }) {
  const t = useTheme();
  const base = {
    backgroundColor: t.colors.surface,
    borderColor: t.colors.border,
    borderWidth: 1,
    borderRadius: t.radius.card,
    padding: t.space.lg,
    overflow: 'hidden',
    ...(accent && t.plates[accent]
      ? { borderLeftWidth: 4, borderLeftColor: t.plates[accent] }
      : null),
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
  return <View testID={testID} style={[base, style]}>{children}</View>;
}
