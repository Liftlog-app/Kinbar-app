import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../theme';
import { Button, Sheet, Text } from '../components';
import { ExercisePhoto } from '../workout/parts';
import { catalog } from './exercises';
import { DEFAULT_REPS, DEFAULT_SETS } from '../routines/logic';

// Exercise picker for the Program tab: Upper body / Lower body / Core first, then the
// exercises in that category grouped (Chest, Back, ...). Search across all, or type a name
// that isn't listed. Tapping an exercise picks it straight away.
// multi (routines, 2026-12-04): taps tick exercises, then "Add N lifts" hands them all to onPick
// as an array, so a routine fills up in one go.
export function ExercisePicker({ coach, visible, current, title, onClose, onPick, extra, multi = false, addHint = ` · ${DEFAULT_SETS} × ${DEFAULT_REPS} each` }) {
  const t = useTheme();
  const [cat, setCat] = useState(null);
  const [q, setQ] = useState('');
  const [custom, setCustom] = useState('');
  const [sel, setSel] = useState([]);
  const cg = useMemo(() => catalog(coach, extra || []), [coach, extra]);
  useEffect(() => {
    if (visible) {
      setCat(null);
      setQ('');
      setCustom('');
      setSel([]);
    }
  }, [visible]);

  const hits = q.trim() ? cg.search(q) : null;
  const groups = !hits && cat ? cg.groups(cat) : null;
  const catLabel = cat ? cg.cats.find((c) => c.id === cat).label : '';
  const pick = (n) => {
    const v = String(n).trim().slice(0, 60);
    if (!v) return;
    if (!multi) return onPick(v);
    setSel((a) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]));
    setCustom('');
  };

  const row = (x) => {
    const on = multi ? sel.includes(x.n) : x.n === current;
    return (
      <Pressable
        key={x.n}
        onPress={() => pick(x.n)}
        accessibilityRole="button"
        accessibilityLabel={`${x.n}, ${x.equip}${on ? (multi ? ', picked' : ', current') : ''}`}
        accessibilityState={multi ? { checked: on } : undefined}
        testID={`pick-ex-${x.n}`}
        style={({ pressed }) => ({
          minHeight: 56,
          flexDirection: 'row',
          alignItems: 'center',
          gap: t.space.md,
          padding: t.space.xs,
          borderRadius: t.radius.md,
          borderWidth: on ? 2 : 1,
          borderColor: on ? t.colors.primary : t.colors.border,
          backgroundColor: pressed ? t.colors.surfaceAlt : 'transparent',
        })}
      >
        <ExercisePhoto coach={coach} name={x.n} />
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong">{x.n}</Text>
          <Text variant="caption" tone="muted">{x.equip}</Text>
        </View>
        {on ? <Ionicons name="checkmark" size={20} color={t.colors.text} /> : null}
      </Pressable>
    );
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title || 'Pick an exercise'}
      testID="ex-picker"
      footer={
        <View style={{ gap: t.space.sm }}>
          {multi ? (
            <Button label={sel.length ? `Add ${sel.length} lift${sel.length === 1 ? '' : 's'}${addHint}` : 'Tap lifts to pick them'} disabled={!sel.length} onPress={() => onPick(sel)} block testID="pick-add" style={{ borderRadius: t.radius.pill }} />
          ) : null}
          <Text variant="caption" tone="muted">Not listed? Type its name.</Text>
          <View style={{ flexDirection: 'row', gap: t.space.sm }}>
            <TextInput
              value={custom}
              onChangeText={setCustom}
              placeholder="Exercise name"
              placeholderTextColor={t.colors.textMuted}
              accessibilityLabel="Your own exercise name"
              maxLength={60}
              testID="pick-custom"
              style={{ flex: 1, minHeight: t.tap, borderWidth: 1, borderColor: t.colors.border, borderRadius: t.radius.md, backgroundColor: t.colors.surfaceAlt, color: t.colors.text, paddingHorizontal: t.space.sm, ...t.type('body') }}
            />
            <Button label="Use" disabled={!custom.trim()} onPress={() => pick(custom)} testID="pick-custom-go" />
          </View>
        </View>
      }
    >
      <View style={{ gap: t.space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.sm, minHeight: t.tap, borderWidth: 1, borderColor: t.colors.border, borderRadius: t.radius.md, paddingHorizontal: t.space.sm, backgroundColor: t.colors.surfaceAlt }}>
          <Ionicons name="search" size={18} color={t.colors.textMuted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search all exercises"
            placeholderTextColor={t.colors.textMuted}
            accessibilityLabel="Search all exercises"
            testID="pick-search"
            style={{ flex: 1, minHeight: t.tap, color: t.colors.text, ...t.type('body') }}
          />
        </View>

        {hits ? (
          <View style={{ gap: t.space.xs }} testID="pick-results">
            {hits.length ? hits.map(row) : <Text tone="muted">No match. Type the name below to use your own.</Text>}
          </View>
        ) : groups ? (
          <View style={{ gap: t.space.sm }}>
            <Pressable
              onPress={() => setCat(null)}
              accessibilityRole="button"
              accessibilityLabel="Back to categories"
              testID="pick-back"
              style={({ pressed }) => ({ minHeight: t.tap, flexDirection: 'row', alignItems: 'center', gap: t.space.xs, opacity: pressed ? 0.6 : 1 })}
            >
              <Ionicons name="chevron-back" size={20} color={t.colors.text} />
              <Text variant="heading">{catLabel}</Text>
            </Pressable>
            {groups.map((g) => (
              <View key={g.name} style={{ gap: t.space.xs }} testID={`pick-group-${g.name}`}>
                {groups.length > 1 ? <Text variant="label" tone="muted">{g.name}</Text> : null}
                {g.items.map(row)}
              </View>
            ))}
          </View>
        ) : (
          <View style={{ gap: t.space.sm }} accessibilityRole="menu">
            {cg.cats.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => setCat(c.id)}
                accessibilityRole="menuitem"
                accessibilityLabel={`${c.label}, ${c.count} exercises`}
                testID={`pick-cat-${c.id}`}
                style={({ pressed }) => ({
                  minHeight: 64,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: t.space.md,
                  paddingHorizontal: t.space.md,
                  borderRadius: t.radius.card,
                  borderWidth: 1,
                  borderColor: t.colors.border,
                  backgroundColor: pressed ? t.colors.surfaceAlt : t.colors.surface,
                })}
              >
                <View style={{ flex: 1 }}>
                  <Text variant="heading">{c.label}</Text>
                  <Text variant="caption" tone="muted">{c.groups.length > 1 ? c.groups.join(', ') + ' · ' : ''}{c.count} exercises</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={t.colors.textMuted} />
              </Pressable>
            ))}
          </View>
        )}
      </View>
    </Sheet>
  );
}

// The exercise name in an editor: a button that opens the picker (replaces a text field).
export function ExerciseButton({ name, onPress, testID }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}. Change exercise`}
      testID={testID}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: t.tap,
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.space.xs,
        paddingHorizontal: t.space.sm,
        borderWidth: 1,
        borderColor: t.colors.border,
        borderRadius: t.radius.md,
        backgroundColor: pressed ? t.colors.surface : t.colors.surfaceAlt,
      })}
    >
      <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={2}>{name}</Text>
      <Ionicons name="chevron-down" size={18} color={t.colors.textMuted} />
    </Pressable>
  );
}
