import React from 'react';
import { View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../theme';
import { Button, Text } from '../components';

// Pieces of the Workout tab added in rebuild step S8: the notes for
// plateau fixes, readiness and pain. Same words and rules as the HTML app's renderToday.

// A note inside an exercise card, with an optional small action button.
// kind: 'plat' (stalled lift), 'up' (add weight), 'pain', 'pr'.
export function CardNote({ kind, title, text, action, onAction, testID }) {
  const t = useTheme();
  const bar = kind === 'pain' ? t.colors.danger : kind === 'up' || kind === 'pr' ? t.colors.ok : t.colors.text;
  const icon = { plat: 'trending-up-outline', up: 'arrow-up-circle-outline', pain: 'bandage-outline', pr: 'trophy-outline' }[kind];
  return (
    <View
      testID={testID}
      style={{ flexDirection: 'row', gap: t.space.sm, paddingVertical: t.space.xs, paddingLeft: t.space.md, borderLeftWidth: 2, borderLeftColor: bar }}
    >
      {icon ? <Ionicons name={icon} size={20} color={bar} style={{ marginTop: 2 }} /> : null}
      <View style={{ flex: 1, gap: t.space.xs }}>
        <Text>
          {title ? <Text variant="bodyStrong">{title} </Text> : null}
          {text}
        </Text>
        {action ? (
          <View style={{ alignSelf: 'flex-start' }}>
            <Button label={action} variant="outline" size="sm" onPress={onAction} testID={testID && `${testID}-btn`} style={{ borderRadius: t.radius.pill }} />
          </View>
        ) : null}
      </View>
    </View>
  );
}
