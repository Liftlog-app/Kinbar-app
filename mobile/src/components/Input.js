import React, { useState } from 'react';
import { TextInput, View } from 'react-native';
import { useTheme } from '../theme';
import { Text } from './Text';

// Labelled text field. The label is always visible (never placeholder-only).
// error shows under the field and is announced to screen readers.
export function Input({ label, value, onChangeText, error, hint, suffix, style, testID, onFocus, onBlur, ...rest }) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? t.colors.danger : focused ? t.colors.focus : t.colors.border;
  return (
    <View style={[{ gap: t.space.xs }, style]}>
      {label ? <Text variant="label" tone="muted">{label}</Text> : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: t.tap + 4,
          borderWidth: focused || error ? 2 : 1,
          borderColor,
          borderRadius: t.radius.md,
          backgroundColor: t.colors.surfaceAlt,
          paddingHorizontal: t.space.md,
        }}
      >
        <TextInput
          testID={testID}
          value={value}
          onChangeText={onChangeText}
          accessibilityLabel={label}
          accessibilityHint={error || hint}
          placeholderTextColor={t.colors.textMuted}
          selectionColor={t.colors.focus}
          {...rest}
          onFocus={(e) => { setFocused(true); if (onFocus) onFocus(e); }}
          onBlur={(e) => { setFocused(false); if (onBlur) onBlur(e); }}
          style={[t.type('body'), { flex: 1, color: t.colors.text, paddingVertical: t.space.sm }]}
        />
        {suffix ? <Text variant="bodyStrong" tone="muted">{suffix}</Text> : null}
      </View>
      {error ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite" accessibilityRole="alert">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" tone="muted">{hint}</Text>
      ) : null}
    </View>
  );
}
