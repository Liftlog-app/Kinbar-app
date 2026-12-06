import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../theme';
import { Button, Text } from '../components';
import { islandStyle } from '../components/Island';
import { tap } from '../device/haptics';
import { pad2 } from './day';

// Pieces of the one day screen (Nheil, 2026-12-06). No plate-colour dots here: white and
// grey only, as Nheil asked for Program.

// Page dots: the day shown is a short white bar, the others small grey dots.
export function PageDots({ n, at, testID = 'day-dots' }) {
  const t = useTheme();
  if (n < 2) return null;
  return (
    <View testID={testID} accessible accessibilityLabel={`Day ${at + 1} of ${n}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={{ width: i === at ? 18 : 5, height: 5, borderRadius: 3, backgroundColor: i === at ? t.colors.text : t.colors.hint, opacity: i === at ? 1 : 0.6 }} />
      ))}
    </View>
  );
}

// Option C day picker: cards that scroll sideways under the title. Each card: number, name,
// status ("Mon ✓", "Up next", "–"). The day shown is the white card.
export function DayCards({ days, selected, onPick }) {
  const t = useTheme();
  const sc = useRef(null);
  const rise = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    rise.setValue(0);
    Animated.timing(rise, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    const i = days.findIndex((d) => d.k === selected);
    const h = setTimeout(() => sc.current && i > 1 && sc.current.scrollTo({ x: (i - 1) * 112, animated: false }), 0);
    return () => clearTimeout(h);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Animated.View style={{ opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) }], marginHorizontal: -t.space.xl }}>
      <ScrollView ref={sc} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: t.space.xl, gap: 10 }} accessibilityRole="radiogroup" testID="day-cards">
        {days.map((d) => {
          const on = d.k === selected;
          return (
            <Pressable
              key={d.k}
              onPress={() => {
                tap();
                onPick(d.k);
              }}
              accessibilityRole="radio"
              accessibilityLabel={d.status ? `${d.n}, ${d.status}` : d.n}
              accessibilityState={{ checked: on }}
              testID={`day-${d.k}`}
              style={({ pressed }) => ({
                width: 102, minHeight: 100, borderRadius: 18, padding: 12, justifyContent: 'space-between',
                borderWidth: 1, borderColor: on ? t.colors.text : t.colors.border,
                backgroundColor: on ? t.colors.text : 'transparent', opacity: pressed ? 0.7 : 1,
              })}
            >
              <Text style={{ fontSize: 15, color: on ? t.colors.bg : t.colors.textMuted, fontVariant: ['tabular-nums'] }}>{pad2(d.i + 1)}</Text>
              <Text numberOfLines={1} style={{ fontSize: 17, color: on ? t.colors.bg : t.colors.text }}>{d.n}</Text>
              <Text variant="eyebrow" numberOfLines={1} style={{ fontSize: 13, color: on ? t.colors.bg : t.colors.textMuted }}>{d.status || '–'}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </Animated.View>
  );
}

// Look ahead: weeks grouped by block. Deloads and the test week are marked; now is outlined.
export function WeekGrid({ groups, selectedW, onPick }) {
  const t = useTheme();
  return (
    <View testID="week-grid" style={{ gap: 14 }}>
      {groups.map((g) => (
        <View key={g.name} style={{ gap: 8 }}>
          <Text variant="eyebrow" tone="muted">{g.name}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {g.weeks.map((w) => {
              const on = w.W === selectedW;
              return (
                <Pressable
                  key={w.wk}
                  onPress={() => {
                    tap();
                    onPick(w.W);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Week ${w.wk}${w.tag ? `, ${w.tag}` : ''}`}
                  accessibilityState={{ selected: on }}
                  testID={`week-${w.wk}`}
                  style={({ pressed }) => ({
                    width: 58, height: 54, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
                    borderWidth: 1, borderColor: on || w.now ? t.colors.text : t.colors.border,
                    backgroundColor: on ? t.colors.text : 'transparent', opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Text style={{ fontSize: 20, lineHeight: 24, color: on ? t.colors.bg : t.colors.text, fontVariant: ['tabular-nums'] }}>{String(w.wk)}</Text>
                  {w.tag ? <Text style={{ fontSize: 10, lineHeight: 12, letterSpacing: 1, color: on ? t.colors.bg : t.colors.textMuted }}>{w.tag.toUpperCase()}</Text> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

function useRise(visible) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!visible) return undefined;
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    return () => v.stopAnimation();
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  return { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] };
}

function Stepper({ label, value, onDown, onUp, testID }) {
  const t = useTheme();
  const btn = { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: t.colors.border, alignItems: 'center', justifyContent: 'center' };
  return (
    <View style={{ gap: 6 }}>
      <Text variant="eyebrow" tone="muted">{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Pressable onPress={onDown} accessibilityRole="button" accessibilityLabel={`Fewer ${label.toLowerCase()}`} testID={`${testID}-dn`} style={({ pressed }) => ({ ...btn, opacity: pressed ? 0.6 : 1 })}>
          <Ionicons name="remove" size={20} color={t.colors.textMuted} />
        </Pressable>
        <Text style={{ ...t.type('hero'), fontSize: 36, lineHeight: 42, minWidth: 30, textAlign: 'center', color: t.colors.text }} testID={testID}>{String(value)}</Text>
        <Pressable onPress={onUp} accessibilityRole="button" accessibilityLabel={`More ${label.toLowerCase()}`} testID={`${testID}-up`} style={({ pressed }) => ({ ...btn, opacity: pressed ? 0.6 : 1 })}>
          <Ionicons name="add" size={20} color={t.colors.textMuted} />
        </Pressable>
      </View>
    </View>
  );
}

// Tap a lift: an island with sets and reps steppers, Swap, Remove and Done. Outside a
// workout it changes the plan for good; in a workout it's for today (End asks to keep it).
export function LiftIsland({ lift, eyebrow, note, onSets, onReps, onSwap, onRemove, onOpen, openLabel, onClose, bottom = 24 }) {
  const t = useTheme();
  const rise = useRise(!!lift);
  if (!lift) return null;
  const dark = t.mode === 'dark';
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable onPress={onClose} accessibilityLabel="Close" style={{ flex: 1, backgroundColor: dark ? 'rgba(0,0,0,0.6)' : 'rgba(11,12,14,0.3)', justifyContent: 'flex-end', paddingHorizontal: 14, paddingBottom: bottom }}>
        <Animated.View style={rise}>
          <Pressable testID="lift-island" accessibilityViewIsModal onPress={() => {}} style={[islandStyle(t), { borderRadius: 30, paddingHorizontal: 22, paddingTop: 20, paddingBottom: 18, gap: 16 }]}>
            <View style={{ gap: 6 }}>
              <Text variant="eyebrow" tone="muted" testID="lift-eyebrow">{eyebrow}</Text>
              <Text style={{ ...t.type('name'), fontSize: 26, lineHeight: 30, color: t.colors.text }} accessibilityRole="header" numberOfLines={2} testID="lift-name">{lift.n}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 22, flexWrap: 'wrap' }}>
              <Stepper label="Sets" value={lift.sets} testID="lift-sets" onDown={() => onSets(-1)} onUp={() => onSets(1)} />
              {lift.reps ? <Stepper label="Reps" value={lift.reps} testID="lift-reps" onDown={() => onReps(-1)} onUp={() => onReps(1)} /> : null}
            </View>
            {note ? <Text variant="caption" tone="muted" testID="lift-note">{note}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {onSwap ? (
                <Button label="Swap" variant="outline" icon={<Ionicons name="swap-horizontal" size={16} color={t.colors.text} />} onPress={onSwap} testID="lift-swap" style={{ flex: 1, borderRadius: t.radius.pill }} />
              ) : null}
              <Pressable
                onPress={onRemove}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${lift.n}`}
                testID="lift-remove"
                style={({ pressed }) => ({ flex: 1, minHeight: 52, borderRadius: 999, borderWidth: 1, borderColor: t.colors.border, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
              >
                <Text variant="bodyStrong" style={{ color: t.colors.danger }}>Remove</Text>
              </Pressable>
            </View>
            <Button label="Done" block onPress={onClose} testID="lift-done" style={{ borderRadius: t.radius.pill }} />
            {onOpen ? (
              <Pressable onPress={onOpen} accessibilityRole="button" testID="lift-open" style={{ minHeight: 40, alignItems: 'center', justifyContent: 'center' }}>
                <Text variant="eyebrow" tone="muted">{openLabel || 'Log sets ›'}</Text>
              </Pressable>
            ) : null}
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

// "Pick up where you left off?" after a break: the middle of the screen, dimmed behind.
export function BackIsland({ visible, title, text, onEase, onFull }) {
  const t = useTheme();
  const rise = useRise(visible);
  if (!visible) return null;
  const dark = t.mode === 'dark';
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onFull} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: dark ? 'rgba(0,0,0,0.72)' : 'rgba(11,12,14,0.38)', justifyContent: 'center', paddingHorizontal: 18 }}>
        <Animated.View testID="back-island" accessibilityViewIsModal style={[islandStyle(t), { borderRadius: 32, paddingHorizontal: 22, paddingTop: 22, paddingBottom: 20, gap: 12 }, rise]}>
          <Text variant="eyebrow" tone="muted">Welcome back</Text>
          <Text style={{ ...t.type('name'), fontSize: 26, lineHeight: 30, color: t.colors.text }} accessibilityRole="header" testID="back-title">{title}</Text>
          <Text tone="muted" testID="back-text">{text}</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
            <Button label="Full weights" variant="outline" onPress={onFull} testID="back-full" style={{ flex: 1, borderRadius: t.radius.pill, borderColor: dark ? 'rgba(255,255,255,0.24)' : t.colors.border }} />
            <Button label="Ease back in" onPress={onEase} testID="back-ease" style={{ flex: 1, borderRadius: t.radius.pill }} />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}
