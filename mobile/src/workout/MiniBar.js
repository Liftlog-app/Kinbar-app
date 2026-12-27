import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, View, useWindowDimensions } from 'react-native';
import { useTheme } from '../theme';
import { Text } from '../components';
import { tap } from '../device/haptics';
import { useData } from '../data';
import { createCoach } from '../coach';
import { getRestTimer } from './appRest';
import { restView, useRestState } from './rest';
import { openFocus, openWorkoutDay, useFocus } from './nav';
import { appNow } from '../device/clock';
import { isReduceMotionEnabled } from '../device/motion';

// The running workout, inside the floating tab bar (Nheil, 2026-12-03, option B): a
// pulsing lime dot, the workout clock (or "Rest m:ss" and the day while
// resting) and a hairline of sets logged, then a thin divider before the tab icons.
// Tap it to go back into focus mode. Nothing shows when no workout is running.
export function MiniBar({ onOpen, now = () => appNow(), restTimer }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const { data } = useData();
  const focus = useFocus();
  const rest = restTimer || getRestTimer();
  const R = useRestState(rest);
  const coach = useMemo(() => createCoach({ now }), [now]);
  coach.set({ data });
  const liveEntry = coach.liveSess();
  const live = liveEntry ? liveEntry[1] : null;

  const [, setTick] = useState(0);
  useEffect(() => {
    if (!live) return undefined;
    const h = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(h);
  }, [!!live]); // eslint-disable-line react-hooks/exhaustive-deps

  // Slow breathing dot (native driver, so it never touches the JS thread).
  const pulse = useRef(new Animated.Value(0)).current;
  // Stays still when the phone asks for reduced motion.
  useEffect(() => {
    if (!live) return undefined;
    let loop = null;
    let on = true;
    const go = (reduce) => {
      if (!on || reduce) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ]),
      );
      loop.start();
    };
    let p = null;
    try {
      p = isReduceMotionEnabled();
    } catch (e) {
      p = null;
    }
    if (p && typeof p.then === 'function') p.then(go, () => go(false));
    else go(false);
    return () => {
      on = false;
      if (loop) loop.stop();
    };
  }, [!!live]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!live || focus.open) return null;
  const id = liveEntry[0];
  const color = t.colors.accent; // launch look: lime, never the day's colour
  const v = restView(R, now());
  const resting = v.running || v.alarm;
  const age = Math.max(0, Math.floor((now() - live.start) / 1000));
  const h = Math.floor(age / 3600);
  const clock = h ? `${h}:${String(Math.floor((age % 3600) / 60)).padStart(2, '0')}:${String(age % 60).padStart(2, '0')}` : coach.mmss(age);
  const prog = focus.prog && focus.prog.id === id && focus.prog.total ? focus.prog.done / focus.prog.total : null;
  const right = resting ? (v.alarm ? 'Rest over' : `Rest ${coach.mmss(v.left)}`) : clock;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Pressable
        onPress={() => {
          tap();
          openWorkoutDay(live.s);
          openFocus();
          if (onOpen) onOpen();
        }}
        accessibilityRole="button"
        accessibilityLabel={`${live.dn || 'Workout'} in progress, ${right}. Open the workout.`}
        testID="mini-bar"
        hitSlop={4}
        style={({ pressed }) => ({ height: 44, justifyContent: 'center', paddingLeft: 12, paddingRight: 14, opacity: pressed ? 0.6 : 1 })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Animated.View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: color,
              boxShadow: '0 0 0 4px rgba(198,244,50,0.16)',
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }),
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.8] }) }],
            }}
          />
          <Text
            variant="bodyStrong"
            testID="mini-clock"
            numberOfLines={1}
            style={{ fontVariant: ['tabular-nums'], color: t.colors.text }}
          >
            {right}
          </Text>
          {resting && width >= 390 ? (
            <Text variant="caption" numberOfLines={1} style={{ color: t.colors.hint, fontSize: 12, maxWidth: 80 }}>{live.dn || ''}</Text>
          ) : null}
        </View>
        {prog != null ? (
          <View style={{ position: 'absolute', left: 12, right: 14, bottom: 6, height: 2, borderRadius: 1, backgroundColor: t.mode === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)' }}>
            <View testID="mini-progress" style={{ height: 2, borderRadius: 1, width: `${Math.round(prog * 100)}%`, backgroundColor: color }} />
          </View>
        ) : null}
      </Pressable>
      <View style={{ width: 1, height: 28, marginRight: 4, backgroundColor: t.mode === 'dark' ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.12)' }} />
    </View>
  );
}
