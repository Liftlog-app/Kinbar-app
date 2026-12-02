import React from 'react';
import { View } from 'react-native';
import { useTheme, useAppearance } from '../theme';
import { Chip, Text } from '../components';
import { PlaceholderScreen } from './PlaceholderScreen';
import { useData } from '../data';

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
  const { data, error } = useData();
  const count = Object.keys(data.sessions).length;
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
      <View style={{ gap: t.space.xs }}>
        <Text variant="label" tone="muted">Your data</Text>
        <Text testID="data-status" tone={error ? 'danger' : 'default'}>
          {error ? 'Could not save on this device.' : `Saved on this device · ${count} ${count === 1 ? 'workout' : 'workouts'}`}
        </Text>
      </View>
      <Text variant="caption" tone="muted">Kinbar dev build</Text>
    </PlaceholderScreen>
  );
}
