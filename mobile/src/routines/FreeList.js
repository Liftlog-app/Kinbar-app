import React, { useMemo, useRef } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { Card, Down, Line, PRESS, Push } from '../home/parts';
import { C, T } from '../onboard/parts';
import { Fold, Page, Quiet } from '../plan/parts';
import { rowName } from '../workout/TabCards';
import { num } from '../workout/logCard';
import { routineById, routinesModel } from './logic';
import { liftWeights } from './weights';

// Free session, from the interactive design (#free): your routines, the one you haven't done longest
// first and open, an empty workout, or a new routine.
function Lifts({ r, weights, unit, tight }) {
  return r.ex.map((e, i) => {
    const w = weights[i] || { w: 0, word: '' };
    return (
      <View key={i} style={{ minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T w={600} num="proportional" numberOfLines={1} style={{ flex: 1 }}>{rowName(e.n)}</T>
        <T s={tight ? 12 : 14} c={C.soft}>{`${e.sets} × ${e.reps}`}</T>
        <T w={w.w ? 700 : 500} c={w.w ? C.ink : C.soft} num="tabular" numberOfLines={1} style={{ minWidth: tight && w.w ? 60 : 84, textAlign: 'right' }}>{w.w ? `${num(w.w)} ${unit}` : w.word}</T>
      </View>
    );
  });
}

function Row({ r, m, first, open, coach, clock, unit, tight, onPick, onEdit }) {
  const name = useRef(null);
  const { width } = useWindowDimensions();
  const weights = useMemo(() => (open ? liftWeights(coach, clock, r) : []), [open, r, coach, clock]);
  return (
    <View style={{ marginHorizontal: -16, paddingHorizontal: 16 }}>
      {first ? null : <Line />}
      <Pressable onPress={() => { if (!open) { buzz(10); onPick(); } }} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${m.name}. ${m.meta}`} testID={`wk-r-${m.id}`} style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
        <View style={{ flex: 1 }}>
          <View ref={name} collapsable={false} style={{ alignSelf: 'flex-start', maxWidth: '100%' }}><T s={16} w={600} num="proportional" numberOfLines={1}>{m.name}</T></View>
          <T c={C.soft} num="proportional">{m.meta}</T>
        </View>
        <Down open={open} />
      </Pressable>
      <Fold open={open}>
        <Lifts r={r} weights={weights} unit={unit} tight={tight} />
        <Quiet label="Edit routine" onPress={() => onEdit(boxOf(name, width))} testID={open ? 'wk-r-edit' : undefined} style={{ marginTop: 12, marginBottom: 16 }} />
      </Fold>
    </View>
  );
}

function New({ label, onPress, testID }) {
  const at = useRef(null);
  const { width } = useWindowDimensions();
  return (
    <Pressable onPress={() => { buzz(10); onPress(boxOf(at, width)); }} accessibilityRole="button" testID={testID} style={({ pressed }) => ({ flex: 1, minHeight: 56, borderRadius: 24, padding: 16, justifyContent: 'center', backgroundColor: pressed ? PRESS : C.card })}>
      <View ref={at} collapsable={false} style={{ alignSelf: 'flex-start' }}><T s={16} w={600} num="proportional">{label}</T></View>
    </Pressable>
  );
}

// sel: the open routine. live: the name of a workout under way, which comes first then.
export function FreeList({ coach, clock, data, today, sel, live, fly, onBack, onPick, onEdit, onEmpty, onNew, onStart, onLive }) {
  const { width } = useWindowDimensions();
  const rs = useMemo(() => routinesModel(data, today), [data, today]);
  const at = rs.find((r) => r.id === sel) || rs.find((r) => r.suggested) || rs[0];
  const unit = coach.unit();
  const dock = live ? <Push top={0} label={`Back to ${live}`} onPress={onLive} testID="wk-live" />
    : !at ? null
    : at.n ? <Push top={0} play label={`Start ${at.name}`} onPress={(b) => onStart(at.id, b)} testID="wk-r-start" />
    : <Push top={0} lime={false} label="Add lifts to start" onPress={() => onEdit(at.id, null, true)} testID="wk-r-start" />;
  return (
    <Page back="Workout" onBack={onBack} title="Free session" top={24} fly={fly} dock={dock} testID="free-page">
      <View style={{ gap: 12 }} testID="wk-routines">
        {rs.length ? (
          <Card style={{ paddingVertical: 0, overflow: 'hidden' }}>
            {rs.map((m, i) => <Row key={m.id} m={m} r={routineById(data, m.id)} first={!i} open={m === at} coach={coach} clock={clock} unit={unit} tight={width <= 380} onPick={() => onPick(m.id)} onEdit={(b) => onEdit(m.id, b)} />)}
          </Card>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <New label="Empty workout" onPress={onEmpty} testID="wk-r-empty" />
          <New label="New routine" onPress={onNew} testID="wk-r-new" />
        </View>
      </View>
    </Page>
  );
}
