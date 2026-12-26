import React, { useRef } from 'react';
import { Pressable } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Text } from '../components';
import { tap } from '../device/haptics';
import { Onboarding } from '../onboard/Onboarding';
import { Modal } from '../components/Modal';
import { fakeOf } from '../device/seams';

// Making a plan from inside the app (or on a phone that has a login but no plan yet): the same
// screens as onboarding (src/onboard), from the goal on. After a login they follow it directly,
// without this modal (App.js).
export function PlanSetup({ coach, store, visible, today, onDone, onClose }) {
  const flow = useRef(null);
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={() => flow.current && flow.current.back()} statusBarTranslucent navigationBarTranslucent testID="plan-setup">
      {/* Android draws a modal in a window of its own, which needs its own gesture root. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <Onboarding ref={flow} coach={coach} store={store} today={today} onDone={onDone} onClose={onClose} onBuy={fakeOf('buy')} />
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </Modal>
  );
}

// A choice: white when picked, grey otherwise.
export function Pick({ on, label, onPress, testID, flex, big }) {
  const t = useTheme();
  const c = t.colors;
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      testID={testID}
      style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: big ? 16 : 999, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.text : c.surfaceAlt, ...(flex ? { flex: 1 } : null) }}
    >
      <Text variant={big ? 'heading' : 'caption'} style={{ color: on ? c.bg : c.textSoft }}>{label}</Text>
    </Pressable>
  );
}
