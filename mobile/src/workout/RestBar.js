import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../theme';
import { Button, Text } from '../components';
import { restView, useRestState } from './rest';

// Rest-timer bar pinned to the bottom of the Workout tab, like the HTML app's #tbar:
// time left with a draining track, why it is longer or shorter, and −15 / +15 / Skip.
// When rest runs out it turns into "Rest over. Next set!" with OK for 4 seconds.
export function RestBar({ timer, now = () => Date.now(), coach, bottomInset = 0 }) {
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
  const pill = { borderRadius: t.radius.pill };
  const mmss = (s) => (coach ? coach.mmss(s) : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
  return (
    <View
      testID="rest-bar"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingHorizontal: t.space.xl,
        paddingTop: t.space.md,
        paddingBottom: t.space.md + bottomInset,
        backgroundColor: v.alarm ? t.colors.primary : t.colors.bg,
        borderTopWidth: 1,
        borderTopColor: t.colors.border,
        gap: t.space.xs,
      }}
    >
      {v.running ? (
        <>
          <View style={{ height: 2, backgroundColor: t.colors.border, overflow: 'hidden' }}>
            <View testID="rest-fill" style={{ height: 2, width: `${Math.round(v.frac * 100)}%`, backgroundColor: t.colors.text }} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.sm }}>
            <View style={{ flex: 1 }}>
              <Text variant="eyebrow" tone="muted">Rest</Text>
              <Text variant="stat" style={{ fontSize: 30, lineHeight: 34, fontVariant: ['tabular-nums'] }} testID="rest-left" accessibilityLiveRegion="polite" accessibilityLabel={`Rest, ${v.left} seconds left`}>
                {mmss(v.left)}
              </Text>
              {v.why ? <Text variant="caption" tone="muted" testID="rest-why">{v.why}</Text> : null}
            </View>
            <Button label="−15" variant="outline" size="sm" onPress={() => timer.adjust(-15)} accessibilityHint="15 seconds less" testID="rest-minus" style={pill} />
            <Button label="+15" variant="outline" size="sm" onPress={() => timer.adjust(15)} accessibilityHint="15 seconds more" testID="rest-plus" style={pill} />
            <Button label="Skip" size="sm" onPress={() => timer.stop()} testID="rest-skip" style={pill} />
          </View>
        </>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.sm, minHeight: t.tap }}>
          <Text variant="heading" style={{ flex: 1, color: t.colors.onPrimary }} testID="rest-over" accessibilityLiveRegion="assertive">
            Rest over. Next set!
          </Text>
          <Button label="OK" variant="secondary" size="sm" onPress={() => timer.stop()} testID="rest-ok" style={pill} />
        </View>
      )}
    </View>
  );
}
