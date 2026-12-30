import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { buzz } from '../device/haptics';
import { Label, Line, ROW_PRESS, Go, Card, Push } from '../home/parts';
import { num } from '../home/today';
import { C, T, useTween } from '../onboard/parts';
import { Choice, Fold, FoldRow, GoRow, Page, Quiet } from '../plan/parts';
import { keepMaxes } from '../program/builder';
import { LiftPop } from '../program/LiftPop';
import { guesses, showName } from '../program/liftLibrary';
import { pickText, shareText } from '../transfer/files';
import { MAX_LIFTS, imported, maxDetails, meetsCsv, newMaxes, planImport, putImportBack, readFile, withoutImport, workoutsCsv } from '../transfer/model';
import { appNow } from '../device/clock';
import { useStill } from '../workout/TabCards';
import { Ask, Group, Lands, Tick, line, useShow } from './parts';
import { dayText, workouts } from './logic';

// Import and export, from the interactive design (#transfer, #import). Nothing is saved before the
// lime Import, and it can be undone.
const HOW = {
  Strong: 'In Strong, open Settings and export your data. Then choose that file here.',
  Hevy: 'In Hevy, open Settings, then Export & Import Data, and export your workouts. Then choose that file here.',
};

// fresh: { n } an import just made: its card opens up. onFile(file): one was chosen and read.
export function Transfer({ coach, store, data, today, say, fresh, onBack, onFile, onSee }) {
  const pr = data.profile || {};
  const unit = coach.unit();
  const still = useStill();
  const ids = imported(data);
  const last = ids.length ? pr.lastImport : null;
  const kept = useRef(last);
  if (last) kept.current = last; // its words stay while the card closes
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(null); // the app whose file is asked for
  const [err, setErr] = useState('');
  const [ask, setAsk] = useState(false);
  const busy = useRef(false);
  const maxes = newMaxes(data, today);
  const count = Object.values(data.sessions || {}).filter((d) => d && d.ex && !d.live).length;
  const meets = (pr.meets || []).length;

  const run = async (fn, bad) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await fn();
    } catch {
      bad('That didn’t work. Try again.');
    }
    busy.current = false;
  };
  const choose = (close) => run(async () => {
    const f = await pickText();
    if (!f) return;
    const r = f.error ? f : readFile(f.text);
    if (r.error) setErr(r.kind === 'other' ? `This isn’t a workout export from ${from}.` : r.error);
    else close(() => onFile(r));
  }, setErr);
  const share = (name, text) => run(async () => {
    const r = await shareText(name, text);
    if (r.error) say(r.error);
  }, say);
  const remove = () => {
    const was = store.get();
    const gone = Object.fromEntries(imported(was).map((id) => [id, was.sessions[id]]));
    const n = Object.keys(gone).length;
    const note = (was.profile || {}).lastImport;
    store.replaceAll(withoutImport(was, appNow()), { quiet: false });
    setOpen(false);
    say(`${workouts(n)} removed`, () => store.replaceAll(putImportBack(store.get(), gone, note), { quiet: false }));
  };
  const useMaxes = () => {
    const was = { maxes: pr.maxes, maxSrc: pr.maxSrc, maxAt: pr.maxAt, maxLog: pr.maxLog };
    store.putProfile({ maxes: { ...pr.maxes, ...Object.fromEntries(maxes.map((m) => [m.k, m.v])) }, maxSrc: 'est', maxAt: today, ...keepMaxes(pr, today) });
    say('Your plan uses these maxes', () => store.putProfile(was));
  };
  const row = (id, title, side, onPress, first) => <GoRow first={first} soft title={title} side={side} onPress={onPress} testID={id} />;
  // Just imported: the card makes room for itself once the page is in sight.
  const [ready, setReady] = useState(!fresh || still);
  useEffect(() => {
    if (!fresh || still) return undefined;
    setReady(false);
    const h = setTimeout(() => setReady(true), 200);
    return () => clearTimeout(h);
  }, [fresh, still]);
  const L = kept.current;
  return (
    <Page back="Settings" onBack={onBack} title="Import and export" testID="import-export" backID="impx-back" top={8}>
      {maxes.length ? (
        <Card testID="impx-maxes" style={{ marginBottom: 12 }}>
          <Label style={{ marginBottom: 16 }}>Maxes from your workouts</Label>
          {maxes.map((m) => (
            <View key={m.k} style={[line, { alignItems: 'baseline', paddingBottom: 16 }]}>
              <T w={600}>{m.k}</T>
              <T w={600} num="tabular" testID={`impx-max-${m.k}`}>{m.was ? <T c={C.mute}>{`${num(m.was)}  `}</T> : null}{`${num(m.v)} ${unit}`}</T>
            </View>
          ))}
          <Quiet label="Use these maxes" s={16} style={{ height: 50, borderRadius: 25 }} onPress={useMaxes} testID="impx-use" />
        </Card>
      ) : null}
      <Group title="Import from">
        {row('impx-strong', 'Strong', '', () => { setErr(''); setFrom('Strong'); }, true)}
        {row('impx-hevy', 'Hevy', '', () => { setErr(''); setFrom('Hevy'); })}
      </Group>
      <Fold open={!!last && ready}>
        {L ? (
          <View style={{ paddingTop: 12 }}>
            <Card testID="impx-last" style={{ paddingVertical: 0, overflow: 'hidden' }}>
              <FoldRow first title={<Lands at={ready ? (fresh || 0) : null} knock={16}><T w={600} num="proportional" testID="impx-last-n">{`${workouts(L.sessions)} from ${L.app}`}</T></Lands>} side={L.date === today ? 'Today' : dayText(L.date, today)} open={open} onPress={() => setOpen(!open)} testID="impx-last-row">
                <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 16 }}>
                  <Quiet label="See them" s={16} style={{ flex: 1, height: 50, borderRadius: 25 }} onPress={onSee} testID="impx-see" />
                  <Quiet label="Remove" s={16} style={{ flex: 1, height: 50, borderRadius: 25 }} onPress={() => setAsk(true)} testID="impx-undo" />
                </View>
              </FoldRow>
            </Card>
          </View>
        ) : null}
      </Fold>
      <Group title="Export" style={{ marginTop: 12 }}>
        {row('impx-out-workouts', 'All workouts', count ? 'CSV' : 'None yet', count ? () => share(`kinbar-workouts-${today}.csv`, workoutsCsv(data, unit)) : null, true)}
        {row('impx-out-meets', 'Meets and attempts', meets ? 'CSV' : 'None yet', meets ? () => share(`kinbar-meets-${today}.csv`, meetsCsv(pr)) : null)}
      </Group>
      {from ? <Ask title={`Import from ${from}`} text={HOW[from]} err={err} kind="lime" label={err ? 'Choose another file' : 'Choose file'} onYes={choose} onClosed={() => setFrom(null)} testID="impx-file" yesID="impx-choose" /> : null}
      {ask ? <Ask title="Remove imported workouts?" text={`${workouts(ids.length)} ${ids.length === 1 ? 'leaves' : 'leave'} History. What you logged in Kinbar stays.`} label="Remove" onYes={(close) => close(remove)} onClosed={() => setAsk(false)} testID="impx-remove-ask" yesID="impx-remove" /> : null}
    </Page>
  );
}

// The number of workouts counts up as the page opens, then lands.
function Rolls({ n }) {
  const still = useStill();
  const tween = useTween(still);
  const [v, setV] = useState(still || n < 2 ? n : 0);
  const [on, setOn] = useState(0);
  const first = useRef(true);
  useEffect(() => {
    if (!first.current || still || n < 2) { first.current = false; setV(n); return; }
    first.current = false;
    tween('n', 620, (t) => setV(Math.round(n * t)), () => { setV(n); setOn(1); }, 160);
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Lands at={on} knock={10} style={{ alignSelf: 'flex-start' }}><T s={40} w={700} lh={44} ls={-0.02} num="tabular" accessibilityLabel={`${n}`} testID="impx-count">{v.toLocaleString('en-US')}</T></Lands>;
}

// What a file holds, before anything is saved. onAdd(plan) imports it. onAgain(file): another one.
export function Import({ coach, data, file, today, say, onBack, onAdd, onAgain }) {
  const u = coach.unit();
  const [unit, setUnit] = useState(u); // only used when the file doesn't say
  const [fix, setFix] = useState({});
  const [open, setOpen] = useState(!file.unit);
  const [match, setMatch] = useState(null); // the name being matched
  const [lands, setLands] = useState({});
  const [picks, setPicks] = useState(0);
  const { scroll, onScroll, show, stop } = useShow(290);
  const card = useRef(null);
  const busy = useRef(false);
  const { sessions, profile } = data;
  const [sent, setSent] = useState(null); // imported: the page stays as it was while it leaves
  const strangeNow = useMemo(() => planImport(coach, file, {}).check, [coach, file, sessions, profile]); // eslint-disable-line react-hooks/exhaustive-deps
  const planNow = useMemo(() => planImport(coach, file, { unit, fix }), [coach, file, unit, fix, sessions, profile]); // eslint-disable-line react-hooks/exhaustive-deps
  const { plan, strange } = sent || { plan: planNow, strange: strangeNow };
  const best = useMemo(() => maxDetails(plan.all, today), [plan, today]);
  const found = MAX_LIFTS.filter(([k]) => best[k]);
  const days = Object.values(plan.sessions).map((d) => d.date).sort();
  const total = file.workouts.length;
  const go = async () => {
    if (busy.current) return;
    busy.current = true;
    setSent({ plan, strange });
    try { await onAdd(plan); } catch { busy.current = false; setSent(null); say('That didn’t work. Try again.'); }
  };
  const pick = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const f = await pickText();
      const r = !f || f.error ? f : readFile(f.text);
      if (r && r.error) say(r.kind === 'other' ? `This isn’t a workout export from ${plan.app}.` : r.error);
      else if (r) onAgain(r);
    } catch { say('That didn’t work. Try again.'); }
    busy.current = false;
  };
  const matched = (raw, n) => {
    const was = fix[raw];
    setMatch(null);
    if (n === was) return;
    setFix((f) => ({ ...f, [raw]: n }));
    setLands((l) => ({ ...l, [raw]: (l[raw] || 0) + 1 }));
    say(`Matched to ${showName(n)}`, () => setFix((f) => { const q = { ...f }; if (was) q[raw] = was; else delete q[raw]; return q; }));
  };
  const names = strange.length ? (
    <Group key="names" title="Lifts to match" style={{ marginTop: 12 }}>
      {strange.map((x, i) => (
        <Pressable key={x.raw} onPress={() => { buzz(10); setMatch(x.raw); }} accessibilityRole="button" accessibilityLabel={`${x.raw}, ${fix[x.raw] ? `matched to ${showName(fix[x.raw])}` : `${x.sets} sets, match`}`} testID={`impx-match-${x.raw}`} style={({ pressed }) => [line, { marginHorizontal: -16, paddingHorizontal: 16, paddingVertical: 8, minHeight: 52, backgroundColor: pressed ? ROW_PRESS : 'transparent' }]}>
          {i ? <Line /> : null}
          <View style={{ flex: 1 }}>
            <T w={600} num="proportional">{x.raw}</T>
            {fix[x.raw]
              ? <Lands at={lands[x.raw]} knock={10} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Tick color={C.ink} /><T num="proportional" style={{ flexShrink: 1 }} testID={`impx-fix-${x.raw}`}>{showName(fix[x.raw])}</T></Lands>
              : <T c={C.soft} num="proportional">{`${x.sets.toLocaleString('en-US')} ${x.sets === 1 ? 'set' : 'sets'}`}</T>}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{fix[x.raw] ? null : <T c={C.soft}>Match</T>}<Go /></View>
        </Pressable>
      ))}
    </Group>
  ) : null;
  const maxes = found.length ? (
    <View key="maxes" ref={card} collapsable={false} style={{ marginTop: 12 }}>
      <Card testID="impx-found" style={{ paddingVertical: 0, overflow: 'hidden' }}>
        <FoldRow first title="Estimated maxes" open={open} onPress={() => { setOpen(!open); if (open) stop(); else show(card); }} testID="impx-maxes-row">
          {found.map(([k]) => {
            const m = best[k];
            return (
              <View key={k} testID={`impx-found-${k}`} style={{ paddingBottom: 16 }}>
                <View style={[line, { alignItems: 'baseline' }]}>
                  <T w={600} style={{ flex: 1 }}>{k}</T>
                  <Lands at={picks} knock={k === found[0][0] ? 10 : 0}><T w={600} testID={`impx-found-${k}-v`}>{`${num(m.v)} ${u}`}</T></Lands>
                </View>
                <T c={C.soft} num="proportional">{`${num(Math.round(m.w * 2) / 2)} ${u} × ${m.r}, ${dayText(m.date, today)}${m.rough ? '. Rough guess' : ''}`}</T>
              </View>
            );
          })}
        </FoldRow>
      </Card>
    </View>
  ) : null;
  const n = plan.count;
  return (
    <>
      <Page back="Import and export" onBack={onBack} title={`From ${plan.app}`} testID="import-page" backID="impx-page-back" top={20} scroll={scroll} onScroll={onScroll} dock={n ? <Push top={0} label={`Import ${workouts(n)}`} onPress={go} testID="impx-go" /> : null}>
        {n ? (
          <>
            <Rolls n={n} />
            <T s={16} w={600} style={{ marginTop: 4 }}>{n === 1 ? 'new workout' : 'new workouts'}</T>
            <T c={C.soft} num="proportional" testID="impx-span" style={{ marginTop: 4, marginBottom: 4 }}>{`${dayText(days[0], today)}${days[days.length - 1] !== days[0] ? ` to ${dayText(days[days.length - 1], today)}` : ''}${plan.skipped ? `. ${plan.skipped.toLocaleString('en-US')} already in Kinbar` : ''}`}</T>
            {file.unit ? null : (
              <Card style={[line, { marginTop: 12, paddingVertical: 0, minHeight: 60 }]}>
                <T w={600} style={{ flexShrink: 1 }}>Weights are in</T>
                <Choice items={[['kg', 'kg'], ['lb', 'lb']]} value={unit} onPick={(v) => { setUnit(v); setPicks((x) => x + 1); }} label="Weights are in" prefix="impx-unit-" style={{ width: 156 }} />
              </Card>
            )}
            {file.unit ? [names, maxes] : [maxes, names]}
          </>
        ) : (
          <>
            <T s={16} w={600} testID="impx-all-here">Already in Kinbar</T>
            <T c={C.soft} num="proportional" style={{ marginTop: 4 }}>{total === 1 ? 'The workout in this file is here.' : `All ${total.toLocaleString('en-US')} workouts in this file are here.`}</T>
            <Quiet label="Choose another file" s={16} style={{ height: 50, borderRadius: 25, marginTop: 24 }} onPress={pick} testID="impx-again" />
          </>
        )}
      </Page>
      <LiftPop ask={match ? { title: `Match ${match}`, one: true, cur: fix[match] || '', has: fix[match] ? [fix[match]] : [], sug: guesses(match) } : null} coach={coach} data={data} onPick={(v) => matched(match, v)} onClose={() => setMatch(null)} />
    </>
  );
}
