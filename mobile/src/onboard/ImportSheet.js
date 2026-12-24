import React, { useLayoutEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { tap } from '../device/haptics';
import { ExercisePicker } from '../program/ExercisePicker';
import { MAX_LIFTS, maxDetails, planImport, readFile, setLine, toUnit, undelete, withImport } from '../transfer/model';
import { pickText } from '../transfer/files';
import { plural, fmtN } from './model';
import { Btn, C, Card, Chevron, H, Quiet, Seg, T } from './parts';

const Row = ({ title, sub, right, value, first, onPress, testID }) => {
  const inner = (
    <>
      <View style={{ flex: 1 }}>
        <T s={16} w={600}>{title}</T>
        <T c={C.soft}>{sub}</T>
      </View>
      {typeof right === 'string' ? <T s={value ? 16 : 14} w={value ? 600 : 500} c={value ? C.ink : C.soft}>{right}</T> : right}
    </>
  );
  const style = { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, borderTopWidth: first ? 0 : 1, borderTopColor: C.rule };
  if (!onPress) return <View style={style} testID={testID}>{inner}</View>;
  return <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" testID={testID} style={style}>{inner}</Pressable>;
};

// Import inside onboarding: pick the app and its file, see what it holds, match names Kinbar
// doesn't know, then the workouts go into History and the numbers into the empty boxes. Same
// rules as Settings > Import (src/transfer/model.js). swap(fn) slides the sheet as it resizes.
export function ImportSheet({ coach, store, guess, today, bottom, swap, onSwapped, onClose, onDone }) {
  const [file, setFile] = useState(null);
  const [unit, setUnit] = useState(guess); // only used when the file doesn't say
  const [fix, setFix] = useState({});
  const [match, setMatch] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const u = coach.unit();
  useLayoutEffect(() => onSwapped(), [file]); // eslint-disable-line react-hooks/exhaustive-deps
  const plan = file ? planImport(coach, file, { unit, fix }) : null;
  const found = plan ? maxDetails(plan.all, today) : {};
  const useOnly = !!(plan && !plan.count && Object.keys(found).length);

  const run = async (fn) => {
    if (busy) return;
    setBusy(true);
    setMsg('');
    try {
      await fn();
    } catch {
      setMsg('That didn’t work. Try again, or pick another file.');
    }
    setBusy(false);
  };
  const pick = () =>
    run(async () => {
      const f = await pickText();
      if (!f) return;
      const r = f.error ? f : readFile(f.text);
      if (r.error) setMsg(r.error);
      else
        swap(() => {
          setFix({});
          setFile(r);
        });
    });
  const add = () =>
    run(async () => {
      if (plan.count) await store.replaceAll(undelete(withImport(store.get(), plan, today), Object.keys(plan.sessions)), { quiet: false });
      onDone({ app: plan.app, u, m: found }, plan.count);
    });

  const names = plan ? [...Object.entries(fix).map(([raw, n]) => ({ raw, n })), ...plan.check] : [];
  return (
    <>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 24 + bottom }} testID="import-sheet" accessibilityViewIsModal>
        <H>{plan ? `From ${plan.app}` : 'Import workouts'}</H>
        <T s={16} c={C.soft} style={{ marginTop: 8 }} testID="import-sub">
          {plan
            ? `${plural(file.workouts.length, 'workout')}, ${plural(plan.matched, 'lift')} matched${plan.check.length ? `, ${plan.check.length} to check` : ''}.${plan.skipped ? ` ${fmtN(plan.skipped)} already in Kinbar.` : ''}`
            : 'In that app, open Settings and export your workouts. Then pick the file here.'}
        </T>
        {msg ? <T style={{ marginTop: 16 }} accessibilityLiveRegion="polite" testID="impx-msg">{msg}</T> : null}
        {plan ? (
          <>
            {!plan.unitKnown ? (
              <Card style={{ marginTop: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <T c={C.soft} style={{ flexShrink: 1 }}>Weights in this file are in</T>
                <Seg items={[['kg', 'kg'], ['lb', 'lb']]} value={unit} onPick={setUnit} label="Weights in this file are in" prefix="impx-unit-" style={{ width: 112 }} />
              </Card>
            ) : null}
            <Card style={{ marginTop: 16, paddingVertical: 0 }}>
              {MAX_LIFTS.map(([k], i) => {
                const m = found[k];
                return <Row key={k} first={!i} title={k} testID={`impx-found-${k}`} value={!!m} right={m ? `${toUnit(m.v, u, guess)} ${guess}` : 'Not found'} sub={m ? `From ${setLine(m, u, guess, today)}${m.rough ? '. Rough guess' : ''}` : `Not in this file.${plan.check.length ? ' Match it below if it has another name.' : ''}`} />;
              })}
            </Card>
            {names.length ? (
              <Card style={{ marginTop: 16, paddingVertical: 0 }}>
                {names.map((x, i) =>
                  x.n ? (
                    <Row key={x.raw} first={!i} title={x.raw} sub={`Matched to ${x.n}`} right="Undo" testID={`impx-fix-${x.raw}`} onPress={() => setFix((f) => { const q = { ...f }; delete q[x.raw]; return q; })} />
                  ) : (
                    <Row key={x.raw} first={!i} title={x.raw} sub="Kinbar doesn’t know this name" right={`${plural(x.sets, 'set')} · Match`} testID={`impx-match-${x.raw}`} onPress={() => setMatch(x.raw)} />
                  )
                )}
              </Card>
            ) : null}
            <T c={C.soft} style={{ marginTop: 8 }}>Fills only the empty boxes. Edit them after.</T>
            <Btn label={plan.count ? `Import ${plural(plan.count, 'workout')}` : useOnly ? 'Use these maxes' : 'Nothing new to import'} off={!plan.count && !useOnly} disabled={busy || (!plan.count && !useOnly)} onPress={add} testID="impx-go" style={{ marginTop: 16 }} />
            <Quiet label="Pick another file" onPress={() => swap(() => setFile(null))} testID="impx-again" />
          </>
        ) : (
          <>
            <Card style={{ marginTop: 16, paddingVertical: 0 }}>
              <Row first title="Strong" sub="CSV file" right={<Chevron />} onPress={pick} testID="impx-strong" />
              <Row title="Hevy" sub="CSV file" right={<Chevron />} onPress={pick} testID="impx-hevy" />
            </Card>
            <Quiet label="Cancel" onPress={onClose} testID="impx-cancel" />
          </>
        )}
      </ScrollView>
      {match ? (
        <ExercisePicker
          coach={coach}
          visible
          title={`Match ${match}`}
          onClose={() => setMatch(null)}
          onPick={(n) => {
            setFix((f) => ({ ...f, [match]: n }));
            setMatch(null);
          }}
        />
      ) : null}
    </>
  );
}
