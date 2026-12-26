import React, { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../theme';
import { Cap, Card, GoButton, Segmented, Text } from '../components';
import { tap } from '../device/haptics';
import { ExercisePicker } from '../program/ExercisePicker';
import { SwapSheet } from '../workout/parts';
import { MAX_SETS, MIN_SETS, NEW_ACC, secondOptions } from './edits';
import { addEdits, editsPatch } from './settings';
import { buildSpec } from './view';
import { targetText, targetsOf } from './targets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Modal } from '../components/Modal';

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dowOf = (iso) => DOW[(new Date(iso + 'T00:00:00Z').getUTCDay() + 6) % 7];
const SECTIONS = [
  ['main', 'Main · comp lift'],
  ['second', 'Second · variation'],
  ['acc', 'Accessories'],
];

// Edit a day (23) with the swap sheet (24): sets on every lift, swap the second lift or an
// accessory, add or remove accessories. The comp lift stays. "Just today" is this workout
// only; "From now on" is this day in every week left. Every tap saves; Undo steps back.
export function DayEdit({ coach, store, week, dayK, Page, onBack, onStart }) {
  const t = useTheme();
  const c = t.colors;
  const [scope, setScope] = useState('on');
  const [swap, setSwap] = useState(null);
  const [adding, setAdding] = useState(false);
  const [warn, setWarn] = useState(null); // { more, lift, was, now }
  const okd = useRef(false);
  const first = useRef(((coach.__data().profile.plan || {}).edits || []).length);
  const spec = coach.__data().profile.plan;
  const plan = buildSpec(spec);
  const w = plan.weeks[week - 1];
  const day = w && w.days.find((d) => d.k === dayK);
  if (!day) return null;
  const name = (((coach.prog() || {}).days || []).find((d) => d.k === dayK) || {}).n || dayK;
  const edits = spec.edits || [];
  const save = (more) => store.putProfile(addEdits(coach, [].concat(more).map((e) => ({ week, k: dayK, scope, ...e }))));

  // More work in taper week (wireframe 25): ask once per visit, never block.
  const taper = plan.kind === 'meet' && w.phase === 'taper';
  const put = (more, risk) => (taper && risk && !okd.current ? setWarn({ more, ...risk }) : save(more));

  const btn = (icon, label, id, onPress, off) => (
    <Pressable
      disabled={off}
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off }}
      testID={id}
      hitSlop={4}
      style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.4 : 1 }}
    >
      <Ionicons name={icon} size={18} color={c.text} />
    </Pressable>
  );

  return (
    <Page
      back={plan.kind === 'meet' ? 'Meet plan' : 'Block plan'}
      onBack={onBack}
      title={name}
      testID="day-edit"
      footer={onStart ? <GoButton label="Open this workout" icon={null} size="lg" onPress={onStart} testID="de-start" /> : null}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
        <Text variant="caption" tone="muted">{`Week ${week} · ${dowOf(day.date)} · ${w.block}`}</Text>
        {edits.length > first.current ? (
          <Pressable onPress={() => store.putProfile(editsPatch(coach, edits.slice(0, -1)))} accessibilityRole="button" testID="de-undo" hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text variant="bodyStrong">Undo</Text>
          </Pressable>
        ) : null}
      </View>
      <Segmented items={[['today', 'Just today'], ['on', 'From now on']]} value={scope} onPick={setScope} testIDPrefix="de-scope-" />
      {SECTIONS.map(([slot, title]) => {
        const lifts = day.lifts.filter((l) => l.slot === slot);
        if (!lifts.length && slot !== 'acc') return null;
        return (
          <Card key={slot}>
            <Cap>{title}</Cap>
            {lifts.map((l, i) => (
              <View key={l.n} testID={`de-${l.n}`} style={{ paddingTop: 12, paddingBottom: slot === 'acc' || i < lifts.length - 1 ? 12 : 0, borderTopWidth: i ? 1 : 0, borderColor: c.border }}>
                <Text variant="bodyStrong">{l.n}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
                  <Text variant="caption" tone="muted" style={{ flex: 1 }} testID={`de-${l.n}-line`}>{`${l.top ? `1 @ RPE ${l.top}, then ` : ''}${l.sets} × ${l.reps}${l.pct ? ` @ ${targetText(l.pct, l.reps, targetsOf(coach.__data().profile))}` : l.rpe ? ` @ RPE ${l.rpe}` : ''}`}</Text>
                  {btn('remove', `One set less, ${l.n}`, `de-${l.n}-minus`, () => put({ op: 'sets', lift: l.n, sets: l.sets - 1 }), l.sets <= MIN_SETS)}
                  {btn('add', `One set more, ${l.n}`, `de-${l.n}-plus`, () => put({ op: 'sets', lift: l.n, sets: l.sets + 1 }, { lift: l.n, was: `${l.sets}×${l.reps}`, now: `${l.sets + 1}×${l.reps}` }), l.sets >= MAX_SETS)}
                  {slot === 'main' ? null : btn('swap-horizontal', `Swap ${l.n}`, `de-${l.n}-swap`, () => setSwap(l))}
                  {slot === 'acc' ? btn('close', `Remove ${l.n}`, `de-${l.n}-remove`, () => put({ op: 'remove', lift: l.n })) : null}
                </View>
              </View>
            ))}
            {slot === 'acc' ? (
              <Pressable onPress={() => { tap(); setAdding(true); }} accessibilityRole="button" testID="de-add" style={{ minHeight: 44, justifyContent: 'center', borderTopWidth: lifts.length ? 1 : 0, borderColor: c.border }}>
                <Text variant="body" tone="muted">+ Add accessory</Text>
              </Pressable>
            ) : null}
          </Card>
        );
      })}
      <Text variant="caption" tone="muted" style={{ paddingHorizontal: 8 }}>
        {scope === 'today'
          ? 'Changes only this workout. The coach still sets the weights.'
          : 'Changes this day from this week on. Changes to your main and second lift last until the block ends.'}
      </Text>
      <SwapSheet
        coach={coach}
        x={swap}
        options={swap && swap.slot === 'second' ? secondOptions(swap) : undefined}
        dayName={name}
        visible={!!swap}
        scope={scope}
        onScope={setScope}
        onClose={() => setSwap(null)}
        onSwap={(n) => {
          put({ op: 'swap', lift: swap.n, n });
          setSwap(null);
        }}
      />
      {adding ? (
        <ExercisePicker
          coach={coach}
          visible
          title="Add accessory"
          onClose={() => setAdding(false)}
          onPick={(n) => {
            setAdding(false);
            put({ op: 'add', n }, { lift: n, was: null, now: `${NEW_ACC.sets}×${NEW_ACC.reps}` });
          }}
        />
      ) : null}
      {warn ? (
        <TaperSheet
          w={warn}
          onKeep={() => setWarn(null)}
          onAdd={() => {
            okd.current = true;
            save(warn.more);
            setWarn(null);
          }}
        />
      ) : null}
    </Page>
  );
}

// "This is taper week" (25, render bento-home/bento-warn.png).
function TaperSheet({ w, onKeep, onAdd }) {
  const t = useTheme();
  const c = t.colors;
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onKeep} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' }} onPress={onKeep} accessibilityLabel="Close" testID="taper-dim" />
      <View testID="taper-sheet" style={{ backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: t.layout.edge, paddingTop: 12, paddingBottom: insets.bottom + 24 }}>
        <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.border, alignSelf: 'center' }} />
        <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center', marginTop: 24 }}>
          <Ionicons name="alert" size={24} color={c.text} />
        </View>
        <Text variant="title" accessibilityRole="header" style={{ marginTop: 16 }}>This is taper week</Text>
        <Text variant="body" style={{ color: c.textSoft, marginTop: 8 }}>Adding sets now can leave you tired on meet day. Taper is light on purpose so you show up fresh.</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, borderRadius: 16, padding: 16, backgroundColor: c.surfaceAlt, marginTop: 16 }}>
          <Cap style={{ flex: 1 }}>{`Your change · ${w.lift}`}</Cap>
          <Text variant="bodyStrong" testID="taper-change">
            {w.was ? `${w.was} → ` : 'Adds '}
            <Text variant="bodyStrong" style={{ color: c.drop }}>{w.now}</Text>
          </Text>
        </View>
        <GoButton label="Keep it light" icon={null} size="lg" onPress={onKeep} testID="taper-keep" style={{ marginTop: 24 }} />
        <Pressable onPress={onAdd} accessibilityRole="button" testID="taper-add" style={{ minHeight: 56, marginTop: 8, borderRadius: 999, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
          <Text variant="bodyStrong">Add anyway</Text>
        </Pressable>
      </View>
    </Modal>
  );
}
