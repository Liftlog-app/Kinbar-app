import React, { useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { tap } from '../device/haptics';
import { LiftSheet } from '../program/LiftSheet';
import { labelOf, likeOf, search, showName } from '../program/liftLibrary';
import { MAX_LIFTS, maxDetails, planImport, readFile, setLine, toUnit, undelete, withImport } from '../transfer/model';
import { pickText } from '../transfer/files';
import { plural, fmtN } from './model';
import { Sheet } from './frame';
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
// rules as Settings > Import (src/transfer/model.js). onDone(what it found, workouts added)
// comes after the sheet has slid away.
export const ImportSheet = React.forwardRef(function ImportSheet({ coach, store, guess, today, onClosed, onDone }, ref) {
  const [file, setFile] = useState(null);
  const [unit, setUnit] = useState(guess); // only used when the file doesn't say
  const [fix, setFix] = useState({});
  const [match, setMatch] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const u = coach.unit();
  const sheet = useRef(null);
  const lib = useRef(null);
  const own = useMemo(() => Object.values(fix), [fix]);
  useImperativeHandle(ref, () => ({ back: () => (match ? lib.current.close() : sheet.current.close()) }));
  useLayoutEffect(() => sheet.current.slide(), [file]);
  const swap = (f) => { sheet.current.hold(); f(); };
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
      const got = { app: plan.app, u, m: found };
      sheet.current.close(() => onDone(got, plan.count));
    });

  const names = plan ? [...Object.entries(fix).map(([raw, n]) => ({ raw, n })), ...plan.check] : [];
  return (
    <>
      <Sheet ref={sheet} onClosed={onClosed} label="Import workouts" testID="import-sheet">
      <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 1 }}>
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
                    <Row key={x.raw} first={!i} title={x.raw} sub={`Matched to ${showName(x.n)}`} right="Undo" testID={`impx-fix-${x.raw}`} onPress={() => setFix((f) => { const q = { ...f }; delete q[x.raw]; return q; })} />
                  ) : (
                    <Row key={x.raw} first={!i} title={x.raw} sub="Kinbar doesn’t know this name" right={`${plural(x.sets, 'set')} · Match`} testID={`impx-match-${x.raw}`} onPress={() => setMatch(x.raw)} />
                  )
                )}
              </Card>
            ) : null}
            <T c={C.soft} style={{ marginTop: 8 }}>Fills only the lifts you haven’t set. Change them after.</T>
            <Btn label={plan.count ? `Import ${plural(plan.count, 'workout')}` : useOnly ? 'Use these maxes' : 'Nothing new to import'} off={!plan.count && !useOnly} disabled={busy || (!plan.count && !useOnly)} onPress={add} testID="impx-go" style={{ marginTop: 16 }} />
            <Quiet label="Pick another file" onPress={() => swap(() => setFile(null))} testID="impx-again" />
          </>
        ) : (
          <>
            <Card style={{ marginTop: 16, paddingVertical: 0 }}>
              <Row first title="Strong" sub="CSV file" right={<Chevron />} onPress={pick} testID="impx-strong" />
              <Row title="Hevy" sub="CSV file" right={<Chevron />} onPress={pick} testID="impx-hevy" />
            </Card>
            <Quiet label="Cancel" onPress={() => sheet.current.close()} testID="impx-cancel" />
          </>
        )}
      </ScrollView>
      </Sheet>
      {match ? (
        <Sheet ref={lib} outMs={260} bg={C.card} height={0.88} padTop={16} onClosed={() => setMatch(null)} label={`Match ${match}`} testID="lib-sheet">
          <LiftSheet
            coach={coach}
            title={`Match ${match}`}
            one
            sug={guesses(match)}
            own={own}
            onClose={() => lib.current.close()}
            onPick={(n) => {
              setFix((f) => ({ ...f, [match]: n }));
              lib.current.close();
            }}
          />
        </Sheet>
      ) : null}
    </>
  );
});
// The lifts a strange name most likely means, then ones like the first of them.
function guesses(raw) {
  const hits = search(raw).slice(0, 5).map(labelOf);
  return hits.length ? [...new Set([...hits, ...likeOf(hits[0])])].slice(0, 6) : null;
}
