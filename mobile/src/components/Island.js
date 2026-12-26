import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import { useTheme } from '../theme';
import { Text } from './Text';
import { Button } from './Button';
import { Modal } from './Modal';

// Islands (Nheil picked them, 2026-12-05): one floating black pill-shaped card with a
// hairline border, a soft shadow and a small dot in the day's plate colour. White in light
// mode. No sheets, no glass. Used for the keep question, Undo and the one-time tip.

export function islandStyle(t) {
  const dark = t.mode === 'dark';
  return {
    backgroundColor: dark ? '#111214' : '#FFFFFF',
    borderWidth: 1,
    borderColor: dark ? 'rgba(255,255,255,0.13)' : 'rgba(11,12,14,0.1)',
    boxShadow: dark ? '0 24px 70px rgba(0,0,0,0.9)' : '0 18px 50px rgba(11,12,14,0.18)',
  };
}

export function Dot({ color, size = 8 }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, boxShadow: `0 0 10px ${color}` }} />;
}

// Grows in from slightly smaller, on the native driver.
function useRise(visible) {
  const v = useRef(new Animated.Value(visible ? 1 : 0)).current;
  useEffect(() => {
    if (!visible) return undefined;
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    return () => v.stopAnimation();
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  return { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] };
}

// "Keep these for next Push A?" in the middle of the screen, the screen dimmed behind.
// rows: [{ k: 'Added', text }]. Android back = Just today (nothing is lost: the plan stays).
export function KeepIsland({ visible, title, rows = [], color, onKeep, onToday }) {
  const t = useTheme();
  const rise = useRise(visible);
  if (!visible) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onToday} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: t.mode === 'dark' ? 'rgba(0,0,0,0.72)' : 'rgba(11,12,14,0.38)', justifyContent: 'center', paddingHorizontal: 18 }}>
        <Animated.View testID="keep-island" accessibilityViewIsModal style={[islandStyle(t), { borderRadius: 32, paddingHorizontal: 22, paddingTop: 22, paddingBottom: 20 }, rise]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Dot color={color} />
            <Text variant="eyebrow" tone="muted">{rows.length} change{rows.length === 1 ? '' : 's'}</Text>
          </View>
          <Text style={{ ...t.type('name'), fontSize: 28, lineHeight: 32, color: t.colors.text, marginTop: 10 }} accessibilityRole="header" testID="keep-title">
            {title}
          </Text>
          <View style={{ marginTop: 14 }}>
            {rows.map((r, i) => (
              <View key={r.k + i} testID={`keep-row-${i}`} style={{ flexDirection: 'row', gap: 14, alignItems: 'baseline', paddingVertical: 11, borderTopWidth: 1, borderTopColor: t.mode === 'dark' ? 'rgba(255,255,255,0.07)' : 'rgba(11,12,14,0.08)' }}>
                <Text variant="eyebrow" tone="muted" style={{ width: 72, fontSize: 12 }}>{r.k}</Text>
                <Text style={{ flex: 1, color: t.colors.text }}>{r.text}</Text>
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <Button label="Just today" variant="outline" onPress={onToday} testID="keep-today" style={{ flex: 1, borderRadius: t.radius.pill, borderColor: t.mode === 'dark' ? 'rgba(255,255,255,0.24)' : t.colors.border }} />
            <Button label="Keep" onPress={onKeep} testID="keep-keep" style={{ flex: 1, borderRadius: t.radius.pill }} />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

// A short one-line island near the bottom: "Saved. Lateral raise is 2nd · Undo".
// The parent hides it after a few seconds.
export function ToastIsland({ text, action, onAction, color, bottom = 40, testID = 'toast-island' }) {
  const t = useTheme();
  const rise = useRise(!!text);
  if (!text) return null;
  return (
    <Animated.View
      testID={testID}
      accessibilityLiveRegion="polite"
      style={[islandStyle(t), { position: 'absolute', left: 18, right: 18, bottom, minHeight: 52, borderRadius: 26, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 18, paddingRight: 6, paddingVertical: 6, zIndex: 20 }, rise]}
    >
      <Dot color={color} />
      <Text style={{ flex: 1, color: t.colors.text }} numberOfLines={2}>{text}</Text>
      {action ? (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={action}
          testID={`${testID}-action`}
          style={({ pressed }) => ({ minHeight: 40, minWidth: 64, paddingHorizontal: 18, borderRadius: 999, backgroundColor: t.colors.primary, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}
        >
          <Text variant="bodyStrong" style={{ color: t.colors.onPrimary, fontSize: 14 }}>{action}</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

// The one-time tip: a small island with a line of help and "Got it".
export function TipIsland({ visible, text, color, onDone, bottom = 40 }) {
  const t = useTheme();
  const rise = useRise(visible);
  if (!visible) return null;
  return (
    <Animated.View testID="tip-island" accessibilityLiveRegion="polite" style={[islandStyle(t), { position: 'absolute', left: 18, right: 18, bottom, borderRadius: 28, padding: 18, gap: 12, zIndex: 21 }, rise]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Dot color={color} />
        <Text variant="eyebrow" tone="muted">Tip</Text>
      </View>
      <Text style={{ color: t.colors.text, fontSize: 16, lineHeight: 22 }}>{text}</Text>
      <Button label="Got it" size="sm" onPress={onDone} testID="tip-done" style={{ alignSelf: 'flex-end', borderRadius: t.radius.pill, minWidth: 96 }} />
    </Animated.View>
  );
}
