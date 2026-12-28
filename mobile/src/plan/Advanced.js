import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { buzz } from '../device/haptics';
import { JUMPS, jumpNow, setJump } from '../coach/maxes';
import { Card, Push } from '../home/parts';
import { T } from '../onboard/parts';
import { Choice, Head, Page, Rise, Round, Switch } from './parts';
import { TARGETS, rpeText, targetsOf } from './targets';
import { lengthsChange, lengthsModel } from './settings';

// Advanced, off Plan settings, from the interactive design: block lengths, how targets are written,
// how fast weights climb and the top single. Lengths save together once they fit the weeks left; the
// rest applies on tap. Weeks behind you stay as they are.
const wk = (n) => `${n} week${n === 1 ? '' : 's'}`;
const EXAMPLE = { rpe: `3 × 3 at ${rpeText(82.5, 3)}`, pct: '3 × 3 at 82.5%', both: `3 × 3 at 82.5%, ${rpeText(82.5, 3)}` };

export function Advanced({ coach, today, onBack, onLengths, onChange, onProfile }) {
  const pr = coach.__data().profile;
  const spec = pr.plan;
  const m = lengthsModel(spec, today);
  const [draft, setDraft] = useState({});
  const n = Object.fromEntries(m.rows.map((r) => [r.k, draft[r.k] != null ? draft[r.k] : r.n]));
  const sum = Object.values(n).reduce((a, b) => a + b, 0);
  const changed = m.rows.some((r) => n[r.k] !== r.n);
  const off = m.total != null ? sum - m.total : 0;
  const mode = targetsOf(pr);
  const jump = jumpNow(pr);
  const save = () => {
    if (off) return;
    onLengths(lengthsChange(spec, n, today));
    setDraft({});
  };
  return (
    <Page back="Plan settings" onBack={onBack} title="Advanced" testID="advanced-page" dock={changed ? <Rise><Push top={0} label="Save block lengths" off={!!off} onPress={save} testID="adv-save" /></Rise> : null}>
      <View style={{ gap: 12 }}>
        {m.rows.length ? (
          <Card style={{ paddingBottom: 8 }}>
            <Head title="Block lengths" right={off ? `${wk(Math.abs(off))} ${off > 0 ? 'over' : 'short'}` : m.total != null ? `${wk(sum)} left` : wk(sum)} bad={!!off} testID="adv-sum" />
            {m.rows.map((r) => (
              <View key={r.k} style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <T w={600} style={{ flex: 1 }}>{r.name}</T>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: -4 }}>
                  <Round kind="less" off={n[r.k] <= r.min} onPress={() => setDraft({ ...n, [r.k]: n[r.k] - 1 })} label={`${r.name}, one week less`} testID={`adv-${r.k}-minus`} />
                  <T w={600} center num="tabular" accessibilityLiveRegion="polite" style={{ minWidth: 72 }} testID={`adv-${r.k}-n`}>{wk(n[r.k])}</T>
                  <Round kind="more" off={n[r.k] >= r.max} onPress={() => setDraft({ ...n, [r.k]: n[r.k] + 1 })} label={`${r.name}, one week more`} testID={`adv-${r.k}-plus`} />
                </View>
              </View>
            ))}
          </Card>
        ) : null}
        <Card>
          <Head title="Targets" right={EXAMPLE[mode]} testID="adv-target-line" />
          <Choice items={TARGETS} value={mode} onPick={(v) => onProfile({ targets: v })} label="Targets" prefix="adv-target-" style={{ marginTop: 8 }} />
        </Card>
        <Card>
          <Head title="Weight jumps" right={`Up to ${JUMPS[jump] * 100}% a session`} testID="adv-jump-line" />
          <Choice items={[['small', 'Small'], ['normal', 'Normal'], ['big', 'Big']]} value={jump} onPick={(v) => onProfile(setJump(pr, v, today))} label="Weight jumps" prefix="adv-jump-" style={{ marginTop: 8 }} />
        </Card>
        <Card style={{ paddingVertical: 0 }}>
          <Pressable onPress={() => { buzz(10); onChange({ top: !spec.top }); }} accessibilityRole="switch" accessibilityLabel="Top single at RPE 8" accessibilityState={{ checked: !!spec.top }} testID="adv-top" style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <T w={600} num="proportional">Top single at RPE 8</T>
            <Switch on={!!spec.top} />
          </Pressable>
        </Card>
      </View>
    </Page>
  );
}
