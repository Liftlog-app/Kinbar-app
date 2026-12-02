import React from 'react';
import { View } from 'react-native';
import { useTheme, useAppearance } from '../theme';
import { Chip, Text } from '../components';
import { PlaceholderScreen } from './PlaceholderScreen';

const SCHEMES = [
  ['system', 'System'],
  ['dark', 'Dark'],
  ['light', 'Light'],
];

// More tab. Until Settings (S17) exists it keeps the appearance switch from S1,
// so dark and light can still be checked on a phone. Not saved yet (storage is S3).
export function MoreScreen({ tab }) {
  const t = useTheme();
  const { scheme, setScheme } = useAppearance();
  return (
    <PlaceholderScreen tab={tab}>
      <View style={{ gap: t.space.sm }}>
        <Text variant="label" tone="muted">Appearance</Text>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: t.space.sm }}>
          {SCHEMES.map(([k, label]) => (
            <Chip key={k} label={label} role="radio" selected={scheme === k} onPress={() => setScheme(k)} style={{ flex: 1 }} />
          ))}
        </View>
      </View>
      <Text variant="caption" tone="muted">Kinbar dev build</Text>
    </PlaceholderScreen>
  );
}
