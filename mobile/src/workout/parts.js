import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../theme';
import { Button, Input, Segmented, Sheet, Text } from '../components';
import { PHOTO_FILES } from './photoFiles';
import { swapOptions } from './logic';

// Pieces of the exercise card added in rebuild step S7.

// Exercise photo (Free Exercise DB, public domain). animate flips between the start and
// end position like the HTML app's swap preview. No photo (a custom exercise): a plain
// barbell tile instead of the HTML app's drawn figure.
export function ExercisePhoto({ coach, name, size = 44, radius, animate = false, testID }) {
  const t = useTheme();
  const id = coach.PHOTOS[name];
  const files = id && PHOTO_FILES[id];
  const [f, setF] = useState(0);
  useEffect(() => {
    if (!animate || !files) return undefined;
    const h = setInterval(() => setF((n) => 1 - n), 1200);
    return () => clearInterval(h);
  }, [animate, files]);
  const box = { width: size, height: size, borderRadius: radius != null ? radius : t.radius.md, overflow: 'hidden', backgroundColor: t.colors.surfaceAlt };
  if (!files) {
    return (
      <View testID={testID} style={[box, { alignItems: 'center', justifyContent: 'center' }]} accessible={false}>
        <Ionicons name="barbell-outline" size={size * 0.55} color={t.colors.textMuted} />
      </View>
    );
  }
  return (
    <View testID={testID} style={box}>
      <Image
        source={files[f]}
        style={{ width: size, height: size, backgroundColor: '#fff' }}
        resizeMode="cover"
        accessibilityLabel={animate ? `${name}, ${f ? 'end' : 'start'} position` : undefined}
        accessible={!!animate}
      />
    </View>
  );
}

// Warm-up sets with what to load, ticked off as you go (not saved, like the HTML app).
export function WarmUp({ warm, unit, done, onToggle, testID }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View testID={testID} style={{ borderWidth: 1, borderColor: t.colors.border, borderRadius: t.radius.md }}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        testID={testID && `${testID}-toggle`}
        style={{ minHeight: t.tap, paddingHorizontal: t.space.md, flexDirection: 'row', alignItems: 'center', gap: t.space.sm }}
      >
        <Text variant="bodyStrong" style={{ flex: 1 }}>
          Warm-up: {warm.sets.length} sets up to {warm.work} {unit}
        </Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={t.colors.textMuted} />
      </Pressable>
      {open
        ? warm.sets.map((s, j) => {
            const on = !!done[s.key];
            return (
              <Pressable
                key={s.key}
                onPress={() => onToggle(s.key)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                testID={testID && `${testID}-${j}`}
                style={{ minHeight: t.tap, paddingHorizontal: t.space.md, flexDirection: 'row', alignItems: 'center', gap: t.space.sm, borderTopWidth: 1, borderTopColor: t.colors.border }}
              >
                <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? t.colors.text : t.colors.textMuted} />
                <Text style={{ flex: 1, opacity: on ? 0.6 : 1 }}>
                  <Text variant="bodyStrong">{s.bar ? 'Bar' : `${s.w} ${unit}`} × {s.r}</Text>
                  <Text tone="muted"> · {s.plates}</Text>
                </Text>
              </Pressable>
            );
          })
        : null}
    </View>
  );
}

// "▲ Beat 185 × 8" under a set, once it is logged.
export function GhostLine({ ghost, testID }) {
  const t = useTheme();
  if (!ghost || !ghost.cls) return null;
  const color = ghost.cls === 'win' ? t.colors.ok : ghost.cls === 'lose' ? '#d8342c' : t.colors.textMuted;
  return (
    <Text variant="caption" testID={testID} style={{ color, marginLeft: 36, fontWeight: ghost.cls === 'win' ? '700' : undefined }}>
      {ghost.txt}
    </Text>
  );
}

// Swap sheet: now vs new photo, the alternatives with their equipment, or your own name.
// "Use it" swaps it in every workout of this day; past logs stay as they are.
export function SwapSheet({ coach, x, dayName, visible, onClose, onSwap, today = false, options, scope, onScope }) {
  const t = useTheme();
  const opts = options || (x ? swapOptions(coach, x) : []);
  const [pick, setPick] = useState(null);
  const [custom, setCustom] = useState('');
  useEffect(() => {
    if (visible) {
      setPick(null);
      setCustom('');
    }
  }, [visible, x && x.n]);
  if (!x) return null;
  const chosen = pick && opts.some((o) => o.n === pick) ? pick : opts[0] && opts[0].n;
  const name = custom.trim().slice(0, 60) || chosen;
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={`Swap ${x.n}`}
      testID="swap-sheet"
      footer={
        <View style={{ gap: t.space.sm }}>
          {onScope ? <Segmented items={[['today', 'Just today'], ['on', 'From now on']]} value={scope} onPick={onScope} testIDPrefix="swap-scope-" /> : null}
          <Button label={onScope ? 'Swap' : 'Use it'} block disabled={!name} onPress={() => onSwap(name)} testID="swap-go" />
          {x.orig ? <Button label={`Back to ${x.orig}`} variant="secondary" block onPress={() => onSwap(x.orig)} testID="swap-reset" /> : null}
          <Text variant="caption" tone="muted" testID="swap-note">
            {onScope ? (scope === 'today' ? 'Changes this one workout.' : `Changes ${dayName} from this week on. Past logs stay as they are.`) : today ? `Just for today. When you end the workout you can keep it for every ${dayName} workout.` : `Changes this exercise in every ${dayName} workout. Past logs stay as they are.`}
          </Text>
        </View>
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.sm, marginBottom: t.space.md }}>
        <View style={{ flex: 1, alignItems: 'center', gap: t.space.xs }}>
          <ExercisePhoto coach={coach} name={x.n} size={120} animate />
          <Text variant="caption" tone="muted" style={{ textAlign: 'center' }}>Now: {x.n}</Text>
        </View>
        <Ionicons name="arrow-forward" size={22} color={t.colors.textMuted} />
        <View style={{ flex: 1, alignItems: 'center', gap: t.space.xs }}>
          <ExercisePhoto coach={coach} name={name} size={120} animate />
          <Text variant="caption" tone="muted" style={{ textAlign: 'center' }} testID="swap-new">New: {name}</Text>
        </View>
      </View>
      <View accessibilityRole="radiogroup" style={{ gap: t.space.xs }}>
        {opts.map((o) => {
          const on = !custom.trim() && o.n === chosen;
          return (
            <Pressable
              key={o.n}
              onPress={() => {
                setPick(o.n);
                setCustom('');
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${o.n}, ${o.equip}`}
              testID={`swap-opt-${o.n}`}
              style={{
                minHeight: 56,
                flexDirection: 'row',
                alignItems: 'center',
                gap: t.space.md,
                padding: t.space.xs,
                borderRadius: t.radius.md,
                borderWidth: on ? 2 : 1,
                borderColor: on ? t.colors.text : t.colors.border,
              }}
            >
              <ExercisePhoto coach={coach} name={o.n} size={44} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{o.n}</Text>
                <Text variant="caption" tone="muted">{o.equip}</Text>
              </View>
              {on ? <Ionicons name="checkmark" size={22} color={t.colors.text} /> : null}
            </Pressable>
          );
        })}
      </View>
      {options ? null : <Input label="Or type your own exercise" value={custom} onChangeText={setCustom} maxLength={60} testID="swap-custom" style={{ marginTop: t.space.md }} />}
    </Sheet>
  );
}
