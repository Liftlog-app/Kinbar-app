import React from 'react';
import { Text as RNText } from 'react-native';
import { useTheme } from '../theme';

// <Text variant="body|bodyStrong|display|title|heading|label|caption|number|hero|name|eyebrow|stat|field" tone="default|muted|danger|inverse">
export function Text({ variant = 'body', tone = 'default', style, accessibilityRole, ...rest }) {
  const t = useTheme();
  const color = {
    default: t.colors.text,
    muted: t.colors.textMuted,
    danger: t.colors.danger,
    inverse: t.colors.onPrimary,
  }[tone] || t.colors.text;
  const isHeading = ['display', 'title', 'heading', 'hero'].includes(variant);
  return (
    <RNText
      accessibilityRole={accessibilityRole || (isHeading ? 'header' : undefined)}
      maxFontSizeMultiplier={1.6}
      style={[t.type(variant), { color }, style]}
      {...rest}
    />
  );
}
