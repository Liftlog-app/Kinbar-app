import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import { useTheme } from '../theme';
import { Text } from '../components';
import { tap } from '../device/haptics';
import { useData } from '../data';
import { createCoach } from '../coach';
import { getRestTimer } from './appRest';
import { restView, useRestState } from './rest';
import { openFocus, openWorkoutDay, useFocus } from './nav';

// One quiet line above the tab bar while a workout runs and focus mode is closed: a
// pulsing dot in the day's colour, the day name, the workout clock (or a red "Rest m:ss"
// while resting) and a hairline of sets logged. Tap it to go back into focus mode.
export function MiniBar({ onOpen, now = () => Date.now(), restTimer }) {
  const t = useTheme();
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
  useEffect(() => {
    if (!live) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [!!live]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!live || focus.open) return null;
  const id = liveEntry[0];
  const color = coach.dayColor(live.s);
  const v = restView(R, now());
  const resting = v.running || v.alarm;
  const age = Math.max(0, Math.floor((now() - live.start) / 1000));
  const h = Math.floor(age / 3600);
  const clock = h ? `${h}:${String(Math.floor((age % 3600) / 60)).padStart(2, '0')}:${String(age % 60).padStart(2, '0')}` : coach.mmss(age);
  const prog = focus.prog && focus.prog.id === id && focus.prog.total ? focus.prog.done / focus.prog.total : null;
  const right = resting ? (v.alarm ? 'Rest over' : `Rest ${coach.mmss(v.left)}`) : clock;

  return (
    <Pressable
      onPress={() => {
        tap();
        openWorkoutDay(live.s);
        openFocus();
        if (onOpen) onOpen();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${live.dn || 'Workout'} in progress, ${resting ? right : clock}. Open the workout.`}
      testID="mini-bar"
      style={({ pressed }) => ({ backgroundColor: t.colors.bg, borderTopWidth: 1, borderTopColor: t.colors.border, opacity: pressed ? 0.7 : 1 })}
    >
      <View style={{ minHeight: t.tap, flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingHorizontal: t.space.xl }}>
        <Animated.View
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: color,
            boxShadow: `0 0 8px ${color}`,
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.8] }) }],
          }}
        />
        <Text variant="eyebrow" style={{ flex: 1 }} numberOfLines={1}>{live.dn || 'Workout'}</Text>
        <Text
          variant="bodyStrong"
          testID="mini-clock"
          style={{ fontVariant: ['tabular-nums'], color: resting ? t.colors.danger : t.colors.text }}
        >
          {right}
        </Text>
      </View>
      {prog != null ? (
        <View style={{ height: 1, backgroundColor: 'transparent' }}>
          <View testID="mini-progress" style={{ height: 1, width: `${Math.round(prog * 100)}%`, backgroundColor: color }} />
        </View>
      ) : null}
    </Pressable>
  );
}
