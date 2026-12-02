import React, { useState } from 'react';
import { Pressable, TextInput } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../theme';

// Shared Program editor fields (S10 editor and S11 Builder 2.0).
// Text field that saves when you leave it (the HTML app saves on "change").
export function EditField({ value, onCommit, label, keyboardType, style, testID, maxLength, placeholder }) {
  const t = useTheme();
  const [v, setV] = useState(String(value ?? ''));
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      testID={testID}
      accessibilityLabel={label}
      value={v}
      onChangeText={setV}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onEndEditing={(e) => {
        const nv = e && e.nativeEvent && typeof e.nativeEvent.text === 'string' ? e.nativeEvent.text : v;
        if (nv !== String(value ?? '')) onCommit(nv);
      }}
      keyboardType={keyboardType}
      maxLength={maxLength}
      placeholder={placeholder}
      placeholderTextColor={t.colors.textMuted}
      style={[
        {
          minHeight: t.tap,
          borderWidth: focused ? 2 : 1,
          borderColor: focused ? t.colors.focus : t.colors.border,
          borderRadius: t.radius.md,
          backgroundColor: t.colors.surfaceAlt,
          color: t.colors.text,
          paddingHorizontal: t.space.sm,
          ...t.type('body'),
        },
        style,
      ]}
    />
  );
}

export function IconBtn({ name, label, onPress, disabled, testID, color }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      testID={testID}
      style={({ pressed }) => ({ width: t.tap, height: t.tap, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.3 : pressed ? 0.6 : 1 })}
    >
      <Ionicons name={name} size={20} color={color || t.colors.text} />
    </Pressable>
  );
}

