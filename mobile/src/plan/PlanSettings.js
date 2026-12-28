import React, { useState } from 'react';
import { View } from 'react-native';
import { Card } from '../home/parts';
import { COMP_CHOICES } from '../setup/model';
import { shortD } from '../onboard/model';
import { DEFAULT_COMP, accCount, dayTemplates } from './meet';
import { Choice, FoldRow, GoRow, Head, Page } from './parts';
import { blockNow } from './settings';

// Plan settings, from the interactive design: days, session length, how you do the three lifts, and
// the ways to the meet date, the next block and Advanced. A tap applies at once; weeks behind you
// stay as they are.
const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// "Mon, Wed, Thu, Sat"; three or more in a row are said as "Mon to Thu".
export function daysText(n) {
  const at = dayTemplates(n).map((t) => t[2]).sort((a, b) => a - b);
  const runs = [];
  for (const d of at) {
    const r = runs[runs.length - 1];
    if (r && d === r[r.length - 1] + 1) r.push(d);
    else runs.push([d]);
  }
  return runs.flatMap((r) => (r.length > 2 ? [`${DAY[r[0]]} to ${DAY[r[r.length - 1]]}`] : r.map((d) => DAY[d]))).join(', ');
}
const LIFTS = [['Squat', 'squat'], ['Bench', 'bench'], ['Deadlift', 'dl']];
const words = { 'Medium grip': 'Medium' };
const styles = (k) => COMP_CHOICES[k].map(([v, l]) => [v, words[l] || l]);
const accs = (len) => `${accCount(len)} ${accCount(len) === 1 ? 'accessory' : 'accessories'}`;

export function PlanSettings({ coach, today, onBack, onMove, onEnd, onAdvanced, onChange }) {
  const [open, setOpen] = useState(null);
  const s = coach.__data().profile.plan;
  const comp = { ...DEFAULT_COMP, ...(s.comp || {}) };
  const meet = s.kind === 'meet';
  const len = s.len || 75;
  const block = meet ? null : blockNow(s, today);
  return (
    <Page back="Plan" onBack={onBack} title="Plan settings" testID="plan-settings-page">
      <View style={{ gap: 12 }}>
        <Card>
          <Head title="Days a week" right={daysText(s.daysPerWeek)} testID="ps-days" />
          <Choice items={[3, 4, 5, 6].map((d) => [d, String(d)])} value={s.daysPerWeek} onPick={(d) => onChange({ daysPerWeek: d })} label="Days a week" prefix="ps-days-" style={{ marginTop: 8 }} />
          <Head title="Session length" right={accs(len)} testID="ps-len" style={{ marginTop: 24 }} />
          <Choice items={[[60, '60 min'], [75, '75 min'], [90, '90+ min']]} value={len} onPick={(v) => onChange({ len: v })} label="Session length" prefix="ps-len-" style={{ marginTop: 8 }} />
        </Card>
        <Card style={{ paddingVertical: 0, overflow: 'hidden' }}>
          {LIFTS.map(([name, k], i) => (
            <FoldRow key={k} first={!i} title={name} side={(styles(k).find((x) => x[0] === comp[k]) || styles(k)[0])[1]} open={open === k} onPress={() => setOpen(open === k ? null : k)} testID={`ps-comp-${k}`}>
              <View style={{ paddingBottom: 16 }}>
                <Choice items={styles(k)} value={comp[k]} onPick={(v) => onChange({ comp: { ...comp, [k]: v } })} label={`${name} style`} prefix={`ps-comp-${k}-`} />
              </View>
            </FoldRow>
          ))}
        </Card>
        <Card style={{ paddingVertical: 0, overflow: 'hidden' }}>
          <GoRow first title={meet ? 'Meet date' : 'Set a meet date'} side={meet ? shortD(s.meet) : ''} onPress={onMove} testID="ps-meet" />
          {block && block.k ? <GoRow title="End block early" side={block.name} onPress={onEnd} testID="ps-end" /> : null}
          <GoRow title="Advanced" onPress={onAdvanced} testID="ps-advanced" />
        </Card>
      </View>
    </Page>
  );
}

