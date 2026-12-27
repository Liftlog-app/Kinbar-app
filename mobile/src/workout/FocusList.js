import React from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../theme';
import { Cap, Card, Text } from '../components';
import { tap } from '../device/haptics';
import { stepWeight } from './focusLog';
import { IntroItem, IntroNumber } from './StartFx';

// Focus mode as one list (bento, Nheil 2026-12-19: "whole workout visible like Hevy";
// renders bento-home/bento-focus-list.png + bento-focus-keypad.png). Time / volume / sets
// tiles, then one card per lift with a set table: Set, Last, weight, reps, RPE and a tick.
// The row up next is highlighted; tapping a cell opens the docked keypad below, its lime
// ✓ (or the row's tick) logs the set. Hold a logged set's number to delete it.

const FIELDS = ['w', 'r', 'e'];
const COLS = { set: 28, last: 64, tick: 40 };
// The weight gets the most room: a phone cut "102.5" down to "102.." in equal columns.
const GROW = { w: 1.6, r: 0.9, e: 0.9 };
// Under 360 wide the headings ran into each other ("REPSRPE"), so those phones get tighter ones.
const NARROW = { cols: { set: 28, last: 48, tick: 40 }, grow: { w: 1.36, r: 1, e: 1 } };

export function FocusList({ cards, selOf, valOf, unit, lastFor, edit, onEdit, onAway, onLog, onDelete, onAddSet, onSwap, onCues, summary, bottomPad, renderNotes, intro, landing, cellRef }) {
  const t = useTheme();
  const c = t.colors;
  const narrow = useWindowDimensions().width < 360;
  const cols = narrow ? NARROW.cols : COLS;
  const grow = narrow ? NARROW.grow : GROW;
  const tight = narrow ? { letterSpacing: 0 } : null;
  // The number in a box. The first weight of a new workout lands in its box from the start animation.
  const number = (val, hint, on, row, now, first) => {
    const text = <Text variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: val ? (row.done || now || on ? c.text : c.textSoft) : c.textMuted }}>{val || hint || '—'}</Text>;
    return first && intro ? <IntroNumber ref={cellRef} intro={intro} landing={landing}>{text}</IntroNumber> : text;
  };
  return (
    <ScrollView
      testID="focus-list-view"
      contentContainerStyle={{ flexGrow: 1 }}
      keyboardShouldPersistTaps="handled"
    >
      {/* A tap anywhere that isn't a button or a box closes the number pad. */}
      <Pressable accessible={false} onPress={onAway || undefined} testID="focus-away" style={{ flexGrow: 1, paddingHorizontal: t.layout.edge, paddingTop: t.space.lg, paddingBottom: bottomPad, gap: t.layout.between }}>
      <IntroItem intro={intro} i={0} style={{ flexDirection: 'row', gap: t.layout.between }}>
        {summary.map(([label, value, id]) => (
          <Card key={label} style={[{ flex: 1 }, narrow && { paddingHorizontal: 12 }]}>
            <Cap style={tight}>{label}</Cap>
            {typeof value === 'function' ? value() : <Text variant="stat" style={{ marginTop: t.space.xs }} testID={id} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>}
          </Card>
        ))}
      </IntroItem>
      {cards.map((card, at) => {
        // Only the lift being worked on gets its next row highlighted.
        const current = cards.find((x) => !x.skipped && x.rows.some((r) => !r.done));
        const slide = Math.max(0, at - cards.indexOf(current)); // the lift you start with is there from the first frame
        if (card.skipped) {
          return (
            <IntroItem key={card.i + '|' + card.x.n} intro={intro} i={slide}>
              <Card testID={`lcard-${card.i}`}>
                <Text variant="heading" tone="muted">{card.x.n}</Text>
                {renderNotes(card)}
              </Card>
            </IntroItem>
          );
        }
        const up = selOf(card);
        const last = lastFor(card.x.n);
        return (
          <IntroItem key={card.i + '|' + card.x.n} intro={intro} i={slide}>
          <Card testID={`lcard-${card.i}`} style={{ paddingBottom: t.space.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Pressable onPress={() => onCues && onCues(card)} accessibilityRole="button" accessibilityLabel={`${card.x.n}, how to`} testID={`lname-${card.i}`} style={{ flexShrink: 1, minHeight: t.tap, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>{card.x.n}</Text>
                <Ionicons name="information-circle-outline" size={16} color={c.textMuted} />
              </Pressable>
              {card.canSwap ? (
                <Pressable onPress={() => onSwap(card)} accessibilityRole="button" accessibilityLabel={`Swap ${card.x.n}`} testID={`lswap-${card.i}`} hitSlop={8} style={{ width: t.tap, height: t.tap, alignItems: 'flex-end', justifyContent: 'center' }}>
                  <Ionicons name="swap-horizontal" size={18} color={c.textMuted} />
                </Pressable>
              ) : null}
            </View>
            <Text variant="caption" tone="muted" style={{ marginBottom: t.space.sm }}>{`${card.target}${card.x.orig ? ` · swapped from ${card.x.orig}` : ''}`}</Text>
            {renderNotes(card)}
            <View style={{ flexDirection: 'row', alignItems: 'center', height: 24, marginTop: t.space.xs }}>
              <Cap style={[{ width: cols.set }, tight]}>Set</Cap>
              <Cap style={[{ width: cols.last }, tight]}>Last</Cap>
              <Cap style={[{ flex: grow.w, textAlign: 'right' }, tight]}>{unit}</Cap>
              <Cap style={[{ flex: grow.r, textAlign: 'right' }, tight]}>Reps</Cap>
              <Cap style={[{ flex: grow.e, textAlign: 'right' }, tight]}>RPE</Cap>
              <View style={{ width: cols.tick }} />
            </View>
            {card.rows.map((row) => {
              const now = current === card && row.k === up && !row.done;
              // What's shown is what's typed: a logged set being edited shows the edit until ✓.
              const v = valOf(card, row);
              const ls = last && last.sets ? last.sets[row.k] : null;
              const editing = edit && edit.i === card.i && edit.k === row.k ? edit.f : null;
              return (
                <View
                  key={row.k}
                  testID={`lrow-${card.i}-${row.k}`}
                  style={{ flexDirection: 'row', alignItems: 'center', minHeight: t.tap, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 12, backgroundColor: now || editing ? c.surfaceAlt : 'transparent' }}
                >
                  <Pressable
                    onLongPress={row.done ? () => onDelete(card, row.k) : undefined}
                    accessibilityLabel={row.done ? `Set ${row.label}, logged. Hold to delete.` : `Set ${row.label}`}
                    style={{ width: cols.set, minHeight: t.tap, justifyContent: 'center' }}
                    testID={`lset-${card.i}-${row.k}`}
                  >
                    <Text variant="caption" style={{ color: row.done ? c.text : c.textMuted }}>{row.label}</Text>
                  </Pressable>
                  <Text variant="label" tone="muted" style={{ width: cols.last, letterSpacing: 0 }} numberOfLines={1}>{ls && +ls.r > 0 ? `${ls.w}×${ls.r}` : '—'}</Text>
                  {FIELDS.map((f) => {
                    const on = editing === f;
                    const raw = v[f] !== '' && v[f] != null ? String(v[f]) : '';
                    // A lone "1" left in RPE isn't an RPE: show the recommended one again.
                    const val = f === 'e' && !on && !row.done && !rpeOk(raw) ? '' : raw;
                    const hint = f === 'w' ? row.phW : f === 'r' ? row.phR : row.done ? '' : row.phE;
                    return (
                      <Pressable
                        key={f}
                        onPress={() => {
                          tap();
                          onEdit({ i: card.i, k: row.k, f, fresh: true });
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`${card.x.n}, set ${row.label} ${f === 'w' ? 'weight' : f === 'r' ? 'reps' : 'RPE'}, ${val || hint || 'empty'}`}
                        testID={`cell-${f}-${card.i}-${row.k}`}
                        style={{ flex: grow[f], minHeight: 36, alignItems: 'flex-end', justifyContent: 'center' }}
                      >
                        <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: on ? 1.5 : 0, borderColor: c.accent, marginRight: -8 }}>
                          {number(val, hint, on, row, now, now && f === 'w')}
                        </View>
                      </Pressable>
                    );
                  })}
                  <Pressable
                    onPress={() => onLog(card, row.k)}
                    accessibilityRole="button"
                    accessibilityLabel={row.done ? `Set ${row.label} logged. Tap to unlog, or save an edit` : `Log set ${row.label}`}
                    testID={`tick-${card.i}-${row.k}`}
                    style={{ width: cols.tick, height: t.tap, alignItems: 'flex-end', justifyContent: 'center' }}
                  >
                    <View style={{ width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: row.done ? c.accent : now ? c.border : c.surfaceAlt }}>
                      <Ionicons name="checkmark" size={18} color={row.done ? c.onAccent : c.textMuted} />
                    </View>
                  </Pressable>
                </View>
              );
            })}
            <Pressable
              onPress={() => {
                tap();
                onAddSet(card);
              }}
              accessibilityRole="button"
              accessibilityLabel="+ Add set"
              testID={`ladd-${card.i}`}
              style={{ minHeight: t.tap, justifyContent: 'center', alignSelf: 'flex-start' }}
            >
              <Text variant="caption" tone="muted">+ Add set</Text>
            </Pressable>
          </Card>
          </IntroItem>
        );
      })}
      </Pressable>
    </ScrollView>
  );
}

// Typing a key into a field value. fresh: the first key replaces what was there.
export function keyInto(val, key, fresh) {
  const s = fresh ? '' : String(val || '');
  if (key === 'del') return s.slice(0, -1);
  if (key === '.') return s.includes('.') ? s : (s || '0') + '.';
  return (s === '0' ? '' : s) + key;
}

// Docked keypad (render bento-focus-keypad.png): what is being typed, 3×4 keys, and a side
// column of −/+ step, Next field and the lime ✓ that logs the set.
export function KeyPad({ label, value, plates, step, onKey, onStep, onNext, onDone, onClose, bottomInset }) {
  const t = useTheme();
  const c = t.colors;
  const key = (k, content, id) => (
    <Pressable
      key={k}
      onPress={() => {
        tap();
        onKey(k);
      }}
      accessibilityRole="button"
      accessibilityLabel={k === 'del' ? 'Delete' : k}
      testID={`key-${id || k}`}
      style={({ pressed }) => ({ flex: 1, height: 52, borderRadius: 16, backgroundColor: pressed ? c.border : c.surfaceAlt, alignItems: 'center', justifyContent: 'center' })}
    >
      {content || <Text variant="heading">{k}</Text>}
    </Pressable>
  );
  const side = (labelText, onPress, id, lime) => (
    <Pressable
      key={id}
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={labelText === '✓' ? 'Log set' : labelText}
      testID={`key-${id}`}
      style={({ pressed }) => ({ height: 52, borderRadius: 16, backgroundColor: lime ? c.accent : pressed ? c.border : c.surfaceAlt, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}
    >
      {labelText === '✓' ? <Ionicons name="checkmark" size={22} color={c.onAccent} /> : <Text variant="caption" style={{ color: c.text }}>{labelText}</Text>}
    </Pressable>
  );
  return (
    <View testID="keypad" style={{ backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 16, paddingBottom: bottomInset + 16 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <Cap testID="keypad-label">{label}</Cap>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1 }}>
          {plates ? <Text variant="label" tone="muted" style={{ letterSpacing: 0, flexShrink: 1 }} numberOfLines={1}>{plates}</Text> : null}
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close number pad" testID="key-close" hitSlop={16}>
            <Ionicons name="chevron-down" size={20} color={c.textMuted} />
          </Pressable>
        </View>
      </View>
      {/* What you're typing, big, so the keypad never hides it (Nheil 2026-12-21). */}
      <Text variant="title" testID="keypad-value" style={{ marginBottom: 12, color: value ? c.text : c.textMuted }} numberOfLines={1}>{value || '—'}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 3, gap: 8 }}>
          {[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['.', '0', 'del']].map((r) => (
            <View key={r.join()} style={{ flexDirection: 'row', gap: 8 }}>
              {r.map((k) => key(k, k === 'del' ? <Ionicons name="backspace-outline" size={20} color={c.text} /> : null, k === '.' ? 'dot' : k))}
            </View>
          ))}
        </View>
        <View style={{ flex: 1, gap: 8 }}>
          {side(`−${step}`, () => onStep(-1), 'minus')}
          {side(`+${step}`, () => onStep(1), 'plus')}
          {side('Next', onNext, 'next')}
          {side('✓', onDone, 'done', true)}
        </View>
      </View>
    </View>
  );
}

// −/+ on the field being typed: weight by the plate step, reps by 1, RPE by 0.5 (6–10).
export function stepField(f, val, step, dir) {
  if (f === 'w') return stepWeight(val, step, dir);
  if (f === 'r') return String(Math.max(0, (+val || 0) + dir));
  const e = (+val || 8) + dir * 0.5;
  return String(Math.min(10, Math.max(6, e)));
}

// An RPE that can be logged: 6 to 10 in half points, else ''.
export function rpeOk(e) {
  const n = parseFloat(e);
  return n >= 6 && n <= 10 && Number.isInteger(n * 2) ? String(n) : '';
}

// What a field can hold, so a long number never breaks the table: weight up to 4 digits and
// 2 decimals (6 characters in all), reps up to 2 digits, RPE 6-10 in half points. A key that
// doesn't fit is ignored; on RPE a new digit starts over (8 then 9 is 9). "1" is kept while
// typing because it can become 10; it is never logged on its own (rpeOk).
export function fitField(f, next, prev) {
  const s = String(next);
  if (s === '') return s;
  if (f === 'w') return s.length <= 6 && /^\d{1,4}(\.\d{0,2})?$/.test(s) ? s : prev;
  if (f === 'r') return /^\d{1,2}$/.test(s) ? String(+s) : prev;
  const fits = (x) => /^(1|10|[6-9](\.[05]?)?)$/.test(x);
  if (fits(s)) return s;
  const last = s.slice(-1);
  return s.length > 1 && fits(last) ? last : prev;
}
