import React from 'react';
import { Modal as RNModal } from 'react-native';
import { useOverlay } from '../device/seams';

// React Native's Modal, plus whatever must sit on top of every page: the debug menu's TEST tag
// (test builds only). A Modal is its own window, so nothing outside it can be drawn over it.
export function Modal({ children, ...p }) {
  const Overlay = useOverlay();
  return (
    <RNModal {...p}>
      {children}
      {Overlay && p.visible !== false ? <Overlay /> : null}
    </RNModal>
  );
}
