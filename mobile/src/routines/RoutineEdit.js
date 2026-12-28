import React, { useMemo, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { LiftEditor } from '../edit/LiftEditor';
import { shift } from '../edit/numbers';
import { buzz } from '../device/haptics';
import { Card, Label } from '../home/parts';
import { C, T } from '../onboard/parts';
import { EDGE, FIELD } from '../plan/parts';
import { setsOf, withSets } from '../program/each';
import { swapAsk } from '../program/LiftPop';
import { fonts, useTheme } from '../theme';
import { rowName } from '../workout/TabCards';
import { factLine, withLifts, withSwap, without } from './logic';
import { autoSets } from './weights';

// A routine's lifts, and an empty workout's, in the one lift editor. What changes is a copy until
// Update puts it back in the list, or Start begins it.
const BIG = [['Squat', 'Squat'], ['Bench press', 'Bench'], ['Deadlift', 'Deadlift']];
const COLS = (unit) => [{ f: 'w', head: unit, edit: true }, { f: 'r', head: 'Reps', edit: true }];

// r: the copy; put(fn) changes it. temp: an empty workout. isNew: made just now.
export function RoutineEdit({ coach, clock, data, store, r, put, dirty, temp, isNew, start, fly, guard, say, hush, onDrop, onSave, onDelete }) {
  const t = useTheme();
  const [typing, setTyping] = useState(false);
  const unit = coach.unit();
  const auto = useMemo(() => autoSets(coach, clock, r), [coach, clock, r.ex]); // eslint-disable-line react-hooks/exhaustive-deps
  const cols = useMemo(() => COLS(unit), [unit]);
  const lifts = r.ex.map((e, i) => ({ n: e.n, cols, swap: true, del: true, sets: setsOf(e).map((s, k) => ({ ...s, auto: (auto[i] || [])[k] || 'Not set' })) }));
  const some = r.ex.length > 0;
  const left = BIG.filter(([n]) => !r.ex.some((e) => e.n === n));
  const latest = useRef(r);
  latest.current = r;
  const quick = left.length > 0 && (temp || !some);
  const add = (n) => {
    const was = r.ex;
    buzz(10);
    put((x) => withLifts(x, [n]));
    say(`${rowName(n)} added`, () => put((x) => ({ ...x, ex: was })));
  };
  const keys = (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {left.map(([n, short]) => (
        <Pressable key={n} onPress={() => add(n)} accessibilityRole="button" accessibilityLabel={`Add ${short}`} testID={`wk-r-big-${short}`} style={({ pressed }) => ({ flex: 1, height: 48, borderRadius: 16, backgroundColor: pressed ? '#333' : C.seg, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.97 : 1 }] })}>
          <T w={600} num="proportional" numberOfLines={1} maxFontSizeMultiplier={1.3}>{`${some ? '+ ' : ''}${short}`}</T>
        </Pressable>
      ))}
    </View>
  );
  return (
    <LiftEditor
      coach={coach}
      data={data}
      store={store}
      lifts={lifts}
      word={temp ? 'Start' : isNew ? 'Save' : 'Update'}
      dirty={dirty}
      ready={some && (temp || dirty)}
      guard={guard}
      say={say}
      hush={hush}
      onDrop={onDrop}
      onSave={onSave}
      undoTo={() => { const was = latest.current.ex; return () => put((x) => ({ ...x, ex: was })); }}
      on={{
        sets: (i, sets) => put((x) => ({ ...x, ex: x.ex.map((e, j) => (j === i ? withSets(e, sets) : e)) })),
        move: (a, b) => put((x) => ({ ...x, ex: shift(x.ex, a, b) })),
        remove: (i) => put((x) => without(x, i)),
        swap: (i, n) => put((x) => withSwap(x, i, n)),
        add: (names) => put((x) => withLifts(x, names)),
      }}
      ask={{ add: () => ({ title: 'Add lifts', has: r.ex.map((e) => e.n) }), swap: (i) => swapAsk(coach, r.ex[i].n, { has: r.ex.map((e) => e.n) }) }}
      adding={start === 'add'}
      addLabel={some ? 'Add lifts' : 'Pick other lifts'}
      before={quick ? (some ? keys : <Card><Label style={{ marginBottom: 12 }}>Start with</Label>{keys}</Card>) : null}
      after={temp || isNew ? null : <Pressable onPress={onDelete} accessibilityRole="button" testID="wk-r-delete" style={{ alignSelf: 'center', minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' }}><T w={600} c={C.drop}>Delete routine</T></Pressable>}
      page={{
        title: temp ? 'Empty workout' : null,
        sub: factLine(r) || 'Pick your lifts',
        top: 12,
        fly,
        testID: 'wk-routine',
        headAt: temp ? null : { x: 16, y: 16, s: 20 },
        under: temp ? null : <View style={{ height: 52, marginTop: 4, borderRadius: 16, backgroundColor: FIELD, borderWidth: typing ? 2 : 1, borderColor: typing ? C.ink : EDGE }} />,
        head: temp ? null : (
          <TextInput
            value={r.name}
            onChangeText={(name) => put((x) => ({ ...x, name }))}
            onFocus={() => setTyping(true)}
            onBlur={() => setTyping(false)}
            maxLength={40}
            returnKeyType="done"
            selectionColor={C.lime}
            maxFontSizeMultiplier={1.3}
            accessibilityLabel="Routine name"
            testID="wk-r-name"
            style={[{ height: 52, marginTop: 4, marginBottom: 4, paddingHorizontal: 16, paddingVertical: 0, color: C.ink, fontSize: 20, letterSpacing: -0.4 }, t.fontsLoaded ? { fontFamily: fonts.bold } : { fontWeight: '700' }]}
          />
        ),
      }}
    />
  );
}
