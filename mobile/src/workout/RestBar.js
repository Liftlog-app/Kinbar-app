import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../theme';
import { Button, Text } from '../components';
import { restView, useRestState } from './rest';

// Rest-timer bar pinned to the bottom of the Workout tab, like the HTML app's #tbar:
// time left with a draining track, why it is longer or shorter, and −15 / +15 / Skip.
// When rest runs out it turns into "Rest over. Next set!" with OK for 4 seconds.
export function RestBar({ timer, now = () => Date.now(), coach }) {
  const t = useTheme();
  const T = useRestState(timer);
  const [, setN] = useState(0);
  const v = restView(T, now());
  const active = v.running || v.alarm;
  useEffect(() => {
    if (!active) return undefined;
    const h = setInterval(() => setN((n) => n + 1), 250);
    return () => clearInterval(h);
  }, [active]);
  if (!active) return null;
  const mmss = (s) => (coach ? coach.mmss(s) : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
  return (
    <View
      testID="rest-bar"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingHorizontal: t.space.lg,
        paddingVertical: t.space.sm,
        backgroundColor: v.alarm ? t.colors.primary : t.colors.surface,
        borderTopWidth: 1,
        borderTopColor: t.colors.border,
        gap: t.space.xs,
      }}
    >
      {v.running ? (
        <>
          <View style={{ height: 4, borderRadius: 2, backgroundColor: t.colors.surfaceAlt, overflow: 'hidden' }}>
            <View testID="rest-fill" style={{ height: 4, width: `${Math.round(v.frac * 100)}%`, backgroundColor: t.colors.primary }} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.sm }}>
            <View style={{ flex: 1 }}>
              <Text variant="title" testID="rest-left" accessibilityLiveRegion="polite" accessibilityLabel={`Rest, ${v.left} seconds left`}>
                {mmss(v.left)}
              </Text>
              {v.why ? <Text variant="caption" tone="muted" testID="rest-why">{v.why}</Text> : null}
            </View>
            <Button label="−15" variant="outline" size="sm" onPress={() => timer.adjust(-15)} accessibilityHint="15 seconds less" testID="rest-minus" />
            <Button label="+15" variant="outline" size="sm" onPress={() => timer.adjust(15)} accessibilityHint="15 seconds more" testID="rest-plus" />
            <Button label="Skip" variant="secondary" size="sm" onPress={() => timer.stop()} testID="rest-skip" />
          </View>
        </>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.sm, minHeight: t.tap }}>
          <Text variant="heading" style={{ flex: 1, color: t.colors.onPrimary }} testID="rest-over" accessibilityLiveRegion="assertive">
            Rest over. Next set!
          </Text>
          <Button label="OK" variant="secondary" size="sm" onPress={() => timer.stop()} testID="rest-ok" />
        </View>
      )}
    </View>
  );
}
