import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Cap, Card, GoButton, Num, Segmented, Text } from '../components';
import { tap } from '../device/haptics';
import { ExercisePicker } from '../program/ExercisePicker';
import { imported, MAX_LIFTS, maxDetails, meetsCsv, planImport, readFile, setLine, toUnit, undelete, withImport, withoutImport, workoutsCsv } from './model';
import { pickText, shareText } from './files';
import { appNow } from '../device/clock';
import { Modal } from '../components/Modal';
import { keepMaxes } from '../program/builder';

const n1 = (n) => n.toLocaleString('en-US');

// Import · export (wireframe 38, render import-and-resume.png), from Settings, and from setup
// step 2 (onMaxes: hand the imported maxes to the setup form). Pick a file, see what it will
// add and match any names Kinbar doesn't know, then import. Nothing saves before that.
export function ImportExport({ coach, store, data, back = 'Settings', guess, onClose, onMaxes }) {
  const t = useTheme();
  const c = t.colors;
  const insets = useSafeAreaInsets();
  const [file, setFile] = useState(null);
  const [unit, setUnit] = useState(guess || coach.unit()); // only used when the file doesn't say
  const [fix, setFix] = useState({});
  const [match, setMatch] = useState(null); // file name being matched
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [undo, setUndo] = useState(false);
  const pr = data.profile || {};
  const last = pr.lastImport;
  const today = coach.iso(coach.today());
  const u = coach.unit();
  const plan = file ? planImport(coach, file, { unit, fix }) : null;
  const best = imported(data).length ? maxDetails(data.sessions, today) : {};
  const inFile = plan ? maxDetails(plan.all, today) : {};
  const show = guess || u; // setup may be in the other unit
  const useOnly = !!(plan && !plan.count && onMaxes && Object.keys(inFile).length);
  const labels = Object.keys(best);
  const better = pr.maxes && !onMaxes && labels.some((k) => Math.abs(best[k].v - (+pr.maxes[k] || 0)) >= 1);
  const count = Object.values(data.sessions || {}).filter((d) => d && d.ex && !d.live).length;

  const run = async (fn) => {
    if (busy) return;
    tap();
    setBusy(true);
    setMsg('');
    try {
      await fn();
    } catch (e) {
      setMsg('That didn’t work. Try again, or pick another file.');
    }
    setBusy(false);
  };
  const pick = () => run(async () => {
    const f = await pickText();
    if (!f) return;
    const r = f.error ? f : readFile(f.text);
    if (r.error) setMsg(r.error);
    else {
      setFix({});
      setFile(r);
    }
  });
  const add = () => run(async () => {
    // Setup, and every workout is already here: just hand the maxes over.
    if (!plan.count) return onMaxes(inFile, u, plan.app);
    const next = withImport(store.get(), plan, today);
    await store.replaceAll(undelete(next, Object.keys(plan.sessions)), { quiet: false });
    setFile(null);
    setMsg(`${n1(plan.count)} ${plan.count === 1 ? 'workout' : 'workouts'} added to History.`);
    if (onMaxes) onMaxes(inFile, u, plan.app);
    return undefined;
  });
  const share = (name, text) => run(async () => {
    const r = await shareText(name, text);
    if (r.error) setMsg(r.error);
  });

  const row = (label, right, onPress, id, off) => (
    <Pressable key={id} onPress={onPress} disabled={off || busy} accessibilityRole="button" accessibilityLabel={`${label}, ${right}`} testID={id} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, opacity: off ? 0.4 : 1 }}>
      <Text variant="body" style={{ flexShrink: 1 }}>{label}</Text>
      <Text variant="caption" tone="muted">{`${right} ›`}</Text>
    </Pressable>
  );
  const tile = (label, v, id) => (
    <View style={{ flex: 1, backgroundColor: c.surfaceAlt, borderRadius: 16, padding: 12 }}>
      <Text variant="caption" tone="muted">{label}</Text>
      <Num size="stat" value={n1(v)} testID={id} style={{ marginTop: 4 }} />
    </View>
  );

  return (
    <Modal visible animationType="slide" onRequestClose={file ? () => setFile(null) : onClose}>
      <View style={{ flex: 1, backgroundColor: c.bg }} testID="import-export">
        <ScrollView contentContainerStyle={{ paddingHorizontal: t.layout.edge, paddingTop: insets.top + 8, paddingBottom: 32, gap: t.layout.between }}>
          <Pressable onPress={file ? () => setFile(null) : onClose} accessibilityRole="button" testID="impx-back" hitSlop={8} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
            <Text variant="body" tone="muted">{`‹ ${file ? 'Import · export' : back}`}</Text>
          </Pressable>
          <Text variant="title" accessibilityRole="header">{file ? `From ${file.app}` : 'Import · export'}</Text>
          {msg ? <Text variant="body" testID="impx-msg" accessibilityLiveRegion="polite">{msg}</Text> : null}

          {plan ? (
            <>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {tile('New workouts', plan.count, 'impx-count')}
                {tile('Lifts matched', plan.matched, 'impx-matched')}
                {tile('To check', plan.check.length, 'impx-check')}
              </View>
              {plan.skipped ? <Text variant="caption" tone="muted" testID="impx-skipped">{`${n1(plan.skipped)} already in Kinbar, left out.`}</Text> : null}
              {!plan.unitKnown ? (
                <Card>
                  <Text variant="body">Weights in this file are in</Text>
                  <Segmented items={[['kg', 'kg'], ['lb', 'lb']]} value={unit} onPick={setUnit} testIDPrefix="impx-unit-" style={{ marginTop: 12 }} />
                </Card>
              ) : null}
              <Card testID="impx-found">
                <Cap>Estimated maxes</Cap>
                {MAX_LIFTS.map(([k]) => {
                  const m = inFile[k];
                  return (
                    <View key={k} testID={`impx-found-${k}`} style={{ marginTop: 12 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text variant="body">{k}</Text>
                        <Text variant="bodyStrong" tone={m ? undefined : 'muted'}>{m ? `${toUnit(m.v, u, show)} ${show}` : 'Not found'}</Text>
                      </View>
                      <Text variant="caption" tone="muted">
                        {m ? `From ${setLine(m, u, show, today)}${m.rough ? '. Rough guess' : ''}` : plan.check.length ? `No ${k.toLowerCase()} sets in this file. If yours has another name, match it below.` : `No ${k.toLowerCase()} sets in this file.`}
                      </Text>
                    </View>
                  );
                })}
                <Text variant="caption" tone="muted" style={{ marginTop: 12 }}>{onMaxes ? 'These fill the empty boxes in setup. You can change them there.' : 'Your plan keeps its own maxes unless you choose these after importing.'}</Text>
              </Card>
              {plan.check.length || Object.keys(fix).length ? (
                <Card>
                  <Cap>To check</Cap>
                  <Text variant="caption" tone="muted" style={{ marginTop: 8 }}>Kinbar doesn't know these names. Match one, or leave it and it keeps its own name.</Text>
                  {Object.entries(fix).map(([raw, n]) => row(raw, n, () => setMatch(raw), `impx-fix-${raw}`))}
                  {plan.check.map((x) => row(x.raw, `${x.sets} sets · match`, () => setMatch(x.raw), `impx-match-${x.raw}`))}
                </Card>
              ) : null}
            </>
          ) : (
            <>
              <Card>
                <Cap>Import</Cap>
                {row('Strong', 'CSV file', pick, 'impx-strong')}
                {row('Hevy', 'CSV file', pick, 'impx-hevy')}
                <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>In that app, open Settings and export your workouts, then pick the file here. Only new workouts are added.</Text>
              </Card>
              {last ? (
                <Card testID="impx-last">
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text variant="bodyStrong">{`Last import · ${last.app}`}</Text>
                    <Text variant="caption" tone="muted">{last.date}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                    {tile('Workouts', last.sessions)}
                    {tile('Lifts matched', last.matched)}
                  </View>
                  <Pressable
                    onPress={() => {
                      if (!undo) return setUndo(true);
                      setUndo(false);
                      return run(async () => {
                        await store.replaceAll(withoutImport(store.get(), appNow()), { quiet: false });
                        setMsg('Imported workouts removed.');
                      });
                    }}
                    accessibilityRole="button"
                    testID="impx-undo"
                    style={{ minHeight: 44, justifyContent: 'center', marginTop: 4 }}
                  >
                    <Text variant="caption" style={{ color: undo ? c.drop : c.textMuted }}>{undo ? 'Tap again to remove every imported workout' : 'Remove imported workouts'}</Text>
                  </Pressable>
                </Card>
              ) : null}
              {better ? (
                <Card testID="impx-maxes">
                  <Text variant="bodyStrong">Maxes from your workouts</Text>
                  {labels.map((k) => (
                    <Text key={k} variant="caption" style={{ marginTop: 8, color: c.textSoft }}>{`${k} ${best[k].v} ${u} (plan uses ${pr.maxes[k] || '—'}), from ${setLine(best[k], u, u, today)}`}</Text>
                  ))}
                  <Pressable onPress={() => run(async () => { await store.putProfile({ maxes: { ...pr.maxes, ...Object.fromEntries(labels.map((k) => [k, best[k].v])) }, maxSrc: 'est', maxAt: today, ...keepMaxes(pr, today) }); setMsg('Your plan now uses these maxes.'); })} accessibilityRole="button" testID="impx-use" style={{ minHeight: 44, marginTop: 12, borderRadius: 999, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
                    <Text variant="bodyStrong">Use these maxes</Text>
                  </Pressable>
                </Card>
              ) : null}
              {onMaxes ? null : (
                <Card>
                  <Cap>Export</Cap>
                  {row('All workouts', count ? 'CSV' : 'None yet', () => share(`kinbar-workouts-${today}.csv`, workoutsCsv(data, u)), 'impx-out-workouts', !count)}
                  {row('Meets and attempts', (pr.meets || []).length ? 'CSV' : 'None yet', () => share(`kinbar-meets-${today}.csv`, meetsCsv(pr)), 'impx-out-meets', !(pr.meets || []).length)}
                </Card>
              )}
            </>
          )}
        </ScrollView>
        {plan ? (
          <View style={{ paddingHorizontal: t.layout.edge, paddingTop: 12, paddingBottom: insets.bottom + 16 }}>
            <GoButton label={plan.count ? `Import ${n1(plan.count)} ${plan.count === 1 ? 'workout' : 'workouts'}` : useOnly ? 'Use these maxes' : 'Nothing new to import'} icon={null} size="lg" disabled={(!plan.count && !useOnly) || busy} onPress={add} testID="impx-go" />
          </View>
        ) : null}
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
      </View>
    </Modal>
  );
}
