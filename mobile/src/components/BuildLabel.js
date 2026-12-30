import React from 'react';
import { Pressable } from 'react-native';
import Constants from 'expo-constants';
import { held, useHold } from '../device/seams';
import { T } from '../onboard/parts';
import { Text } from './Text';

// "Kinbar V2 · build 7" on phones built by CI, so a tester can tell builds apart.
export function buildLabel() {
  const n = Constants.expoConfig && Constants.expoConfig.extra && Constants.expoConfig.extra.buildN;
  return typeof n === 'string' || typeof n === 'number' ? `Kinbar V2 · build ${n}` : 'Kinbar V2 · test build';
}

// In test builds, hold it for 2 seconds to open the debug menu. In the store app it is only text.
// login: the login shows it in test builds only. plain: as the More tab writes it.
export function BuildLabel({ testID = 'build-label', login, plain, style }) {
  const can = useHold();
  if (login && !can) return null;
  const text = plain ? <T s={12} lh={17} c="#85857f" num="proportional" testID={testID}>{buildLabel()}</T> : <Text variant="label" tone="muted" testID={testID}>{buildLabel()}</Text>;
  if (!can) return text;
  return (
    <Pressable onLongPress={held} delayLongPress={2000} accessibilityRole="button" accessibilityLabel={buildLabel()} accessibilityHint="Hold for 2 seconds to open the debug menu" testID={`${testID}-hold`} style={[{ minHeight: 44, minWidth: 160, alignItems: 'center', justifyContent: 'center' }, style]}>
      {text}
    </Pressable>
  );
}
