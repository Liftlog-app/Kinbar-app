import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../theme';
import { Text } from '../components';
import { tap } from '../device/haptics';
import { restView, useRestState } from './rest';
import { appNow } from '../device/clock';

// Rest timer (launch look, Nheil 2026-12-09): after Log set, a pill takes the button's
// place in the thumb zone: "Rest 2:26 of 2:30", −15 / +15, and a white skip circle. It shows
// only inside focus mode; outside it the tab pill carries the rest time (Nheil, 2026-12-09). A quiet
// fill drains behind it. Why it is longer or shorter sits just above. When rest runs out it
// turns lime: "Rest over. Next set!" with OK for 4 seconds.
export function RestBar({ timer, now = () => appNow(), coach, bottomInset = 0 }) {
  const t = useTheme();
  const c = t.colors;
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
    <View testID="rest-bar" pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, bottom: bottomInset + 16, gap: 6 }}>
      {v.running ? (
        <>
          {v.why ? <Text variant="caption" tone="muted" testID="rest-why" style={{ textAlign: 'center' }}>{v.why}</Text> : null}
          <View style={{ height: 72, borderRadius: 36, borderWidth: 1, borderColor: c.line, backgroundColor: c.bg, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 8 }}>
            <View testID="rest-fill" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.round((1 - v.frac) * 100)}%`, backgroundColor: c.fill }} />
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Text tone="muted" style={{ fontSize: 12 }}>Rest</Text>
              <Text variant="big" style={{ fontSize: 40, lineHeight: 44, fontVariant: ['tabular-nums'] }} testID="rest-left" accessibilityLiveRegion="polite" accessibilityLabel={`Rest, ${v.left} seconds left`}>
                {mmss(v.left)}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                tap();
                timer.adjust(-15);
              }}
              accessibilityRole="button"
              accessibilityLabel="15 seconds less"
              testID="rest-minus"
              style={({ pressed }) => ({ height: 56, minWidth: 56, paddingHorizontal: 10, borderRadius: 28, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center', marginRight: 6, opacity: pressed ? 0.6 : 1 })}
            >
              <Text style={{ fontSize: 14 }}>{'−15'}</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                tap();
                timer.adjust(15);
              }}
              accessibilityRole="button"
              accessibilityLabel="15 seconds more"
              testID="rest-plus"
              style={({ pressed }) => ({ height: 56, minWidth: 56, paddingHorizontal: 10, borderRadius: 28, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center', marginRight: 6, opacity: pressed ? 0.6 : 1 })}
            >
              <Text style={{ fontSize: 14 }}>{'+15'}</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                tap();
                timer.stop();
              }}
              accessibilityRole="button"
              accessibilityLabel="Skip rest"
              testID="rest-skip"
              style={({ pressed }) => ({ width: 56, height: 56, borderRadius: 28, backgroundColor: c.text, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
            >
              <Ionicons name="play-skip-forward" size={20} color={c.bg} />
            </Pressable>
          </View>
        </>
      ) : (
        <View style={{ height: 72, borderRadius: 36, backgroundColor: c.accent, flexDirection: 'row', alignItems: 'center', paddingLeft: 26, paddingRight: 8 }}>
          <Text variant="bodyStrong" style={{ flex: 1, fontSize: 16, color: c.onAccent }} testID="rest-over" accessibilityLiveRegion="assertive">
            Rest over. Next set!
          </Text>
          <Pressable
            onPress={() => {
              tap();
              timer.stop();
            }}
            accessibilityRole="button"
            accessibilityLabel="OK"
            testID="rest-ok"
            style={({ pressed }) => ({ width: 56, height: 56, borderRadius: 28, backgroundColor: '#0B0C0E', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
          >
            <Text variant="bodyStrong" style={{ color: c.accent }}>OK</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
