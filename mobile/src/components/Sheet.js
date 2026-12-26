import React from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Text } from './Text';
import { Button } from './Button';
import { Modal } from './Modal';

// Bottom sheet. Closes on backdrop tap, Android back, and the Close button.
// Content scrolls if taller than ~85% of the screen.
export function Sheet({ visible, onClose, title, children, footer, testID }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      testID={testID}
    >
      <KeyboardAvoidingView
        style={{ flex: 1, justifyContent: 'flex-end' }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: t.colors.overlay }}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <View
          accessibilityViewIsModal
          style={{
            maxHeight: '85%',
            backgroundColor: t.colors.surface,
            borderTopLeftRadius: t.radius.sheet,
            borderTopRightRadius: t.radius.sheet,
            borderWidth: 1,
            borderBottomWidth: 0,
            borderColor: t.colors.border,
            paddingHorizontal: t.space.lg,
            paddingBottom: insets.bottom + t.space.lg,
          }}
        >
          <View
            style={{
              alignSelf: 'center', width: 40, height: 5, borderRadius: 3,
              backgroundColor: t.colors.border, marginTop: t.space.sm,
            }}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: t.space.sm }}>
            <Text variant="heading" style={{ flex: 1 }}>{title}</Text>
            <Button label="Close" variant="ghost" size="sm" onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: t.space.md }}>
            {children}
          </ScrollView>
          {footer ? <View style={{ marginTop: t.space.md }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
