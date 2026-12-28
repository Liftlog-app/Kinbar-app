import React, { useImperativeHandle, useRef } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Sheet } from '../onboard/frame';
import { C } from '../onboard/parts';
import { Modal } from './Modal';

// The redesign's sheet over a whole tab, the tab bar included. ref.close(then) slides it away.
export const LOOK = { inMs: 280, outMs: 240, bg: C.card, padTop: 16, dim: 0.7, exit: 'heavy' };
export const Pop = React.forwardRef(function Pop({ children, onClosed, testID, label, ...rest }, ref) {
  const sheet = useRef(null);
  const close = (then) => sheet.current && sheet.current.close(then);
  useImperativeHandle(ref, () => ({ close }));
  return (
    <Modal visible transparent animationType="none" onRequestClose={() => close()} statusBarTranslucent navigationBarTranslucent>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Sheet ref={sheet} {...LOOK} label={label} onClosed={onClosed} testID={testID} {...rest}>{children}</Sheet>
      </GestureHandlerRootView>
    </Modal>
  );
});
