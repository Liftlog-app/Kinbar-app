import React from 'react';
import { Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../theme';
import { Button, Card, Text } from '../components';
import { READY_QS } from './logic';

// Pieces of the Workout tab added in rebuild step S8: the readiness check, the status chips,
// plateau fixes and pain notes. Same words and rules as the HTML app's renderToday.

// "How ready are you today?": sleep, soreness, energy, 1–5 each. Targets adjust once set.
export function ReadinessCard({ value = {}, color, onPick, onSave, onSkip }) {
  const t = useTheme();
  const ready = !!(value.sl && value.so && value.en);
  return (
    <Card testID="ready-card" style={{ gap: t.space.md, borderLeftWidth: 6, borderLeftColor: color }}>
      <View style={{ gap: t.space.xs }}>
        <Text variant="heading">How ready are you today?</Text>
        <Text tone="muted">Your targets and suggested weights adjust to how you feel.</Text>
      </View>
      {READY_QS.map(([k, label, lo, hi]) => (
        <View key={k} style={{ gap: t.space.xs }}>
          <Text variant="bodyStrong">{label}</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', gap: t.space.sm }}>
            {[1, 2, 3, 4, 5].map((v) => {
              const on = value[k] === v;
              return (
                <Pressable
                  key={v}
                  onPress={() => onPick(k, v)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${label} ${v}`}
                  testID={`rd-${k}-${v}`}
                  style={({ pressed }) => ({
                    flex: 1,
                    minHeight: t.tap,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: t.radius.md,
                    borderWidth: on ? 2 : 1,
                    borderColor: on ? t.colors.text : t.colors.border,
                    backgroundColor: on ? t.colors.primary : t.colors.surfaceAlt,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Text variant="bodyStrong" style={{ color: on ? t.colors.onPrimary : t.colors.text }}>{v}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text variant="caption" tone="muted">1 = {lo} · 5 = {hi}</Text>
        </View>
      ))}
      <View style={{ flexDirection: 'row', gap: t.space.sm }}>
        <View style={{ flex: 2 }}>
          <Button label="Set my targets" block disabled={!ready} onPress={onSave} testID="rd-save" />
        </View>
        <View style={{ flex: 1 }}>
          <Button label="Skip" variant="secondary" block onPress={onSkip} testID="rd-skip" />
        </View>
      </View>
    </Card>
  );
}

// A status chip under the day card: readiness ("tap to change") or the pains being worked around.
export function StatusChip({ text, tone = 'normal', icon, onPress, hint, testID }) {
  const t = useTheme();
  const color = tone === 'good' ? t.colors.ok : tone === 'warn' ? t.colors.warn : t.colors.text;
  const body = (
    <>
      {icon ? <Ionicons name={icon} size={18} color={color} /> : null}
      <Text variant="bodyStrong" style={{ color, flexShrink: 1 }}>{text}</Text>
      {onPress ? <Ionicons name="create-outline" size={18} color={t.colors.textMuted} /> : null}
    </>
  );
  const style = {
    minHeight: t.tap,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    paddingHorizontal: t.space.md,
    paddingVertical: t.space.xs,
    borderRadius: t.radius.pill || 999,
    borderWidth: 1,
    borderColor: tone === 'normal' ? t.colors.border : color,
    alignSelf: 'flex-start',
  };
  if (!onPress) {
    return (
      <View testID={testID} style={style} accessible accessibilityLabel={text}>
        {body}
      </View>
    );
  }
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={text} accessibilityHint={hint} style={({ pressed }) => [style, { opacity: pressed ? 0.7 : 1 }]}>
      {body}
    </Pressable>
  );
}

// A note inside an exercise card, with an optional small action button.
// kind: 'plat' (stalled lift), 'up' (add weight), 'pain', 'pr'.
export function CardNote({ kind, title, text, action, onAction, testID }) {
  const t = useTheme();
  const bar = kind === 'pain' ? t.colors.warn : kind === 'up' || kind === 'pr' ? t.colors.ok : t.colors.text;
  const icon = { plat: 'trending-up-outline', up: 'arrow-up-circle-outline', pain: 'bandage-outline', pr: 'trophy-outline' }[kind];
  return (
    <View
      testID={testID}
      style={{ flexDirection: 'row', gap: t.space.sm, padding: t.space.sm, borderRadius: t.radius.md, backgroundColor: t.colors.surfaceAlt, borderLeftWidth: 4, borderLeftColor: bar }}
    >
      {icon ? <Ionicons name={icon} size={20} color={bar} style={{ marginTop: 2 }} /> : null}
      <View style={{ flex: 1, gap: t.space.xs }}>
        <Text>
          {title ? <Text variant="bodyStrong">{title} </Text> : null}
          {text}
        </Text>
        {action ? (
          <View style={{ alignSelf: 'flex-start' }}>
            <Button label={action} variant="secondary" size="sm" onPress={onAction} testID={testID && `${testID}-btn`} />
          </View>
        ) : null}
      </View>
    </View>
  );
}
