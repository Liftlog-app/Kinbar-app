import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../theme';
import { Cap, Card, GoButton, Segmented, Text } from '../components';
import { tap } from '../device/haptics';
import { jumpNow, setJump } from '../coach/maxes';
import { TARGETS, targetsOf } from './targets';
import { lengthsChange, lengthsModel } from './settings';

const JUMP_ITEMS = [['small', 'Small'], ['normal', 'Normal'], ['big', 'Big']];
const JUMP_LINE = {
  small: 'A good session raises your max by 1.25% at most.',
  normal: 'A good session raises your max by 2.5% at most.',
  big: 'A good session raises your max by 4% at most.',
};
const TARGET_LINE = {
  rpe: 'Plan sets read “4 × 5 @ RPE 7”. The weights don’t change.',
  pct: 'Plan sets read “4 × 5 @ 75% of max”. The weights don’t change.',
  both: 'Plan sets show the % and the RPE. The weights don’t change.',
};

// Advanced (wireframe 27), off Plan settings: block lengths, how targets are written, the top
// single, and how fast weights climb. Lengths save together once they fit the weeks left;
// the rest applies on tap. Weeks done stay as they are.
export function Advanced({ coach, today, Page, onBack, onChange, onProfile }) {
  const t = useTheme();
  const c = t.colors;
  const pr = coach.__data().profile || {};
  const spec = pr.plan;
  const m = lengthsModel(spec, today);
  const [draft, setDraft] = useState({});
  const n = Object.fromEntries(m.rows.map((r) => [r.k, draft[r.k] != null ? draft[r.k] : r.n]));
  const sum = Object.values(n).reduce((a, b) => a + b, 0);
  const changed = m.rows.some((r) => n[r.k] !== r.n);
  const off = m.total != null ? sum - m.total : 0;
  const mode = targetsOf(pr);
  const jump = jumpNow(pr);
  const wk = (x) => `${x} week${x === 1 ? '' : 's'}`;

  const step = (r, d) => {
    const v = n[r.k] + d;
    const no = v < r.min || v > r.max;
    return (
      <Pressable
        disabled={no}
        onPress={() => {
          tap();
          setDraft({ ...n, [r.k]: v });
        }}
        accessibilityRole="button"
        accessibilityLabel={`${r.name}, one week ${d < 0 ? 'less' : 'more'}`}
        accessibilityState={{ disabled: no }}
        testID={`adv-${r.k}-${d < 0 ? 'minus' : 'plus'}`}
        style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center', opacity: no ? 0.4 : 1 }}
      >
        <Ionicons name={d < 0 ? 'remove' : 'add'} size={18} color={c.text} />
      </Pressable>
    );
  };

  return (
    <Page back="Plan settings" onBack={onBack} title="Advanced" testID="advanced-page">
      {m.rows.length ? (
        <Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <Cap>Block lengths</Cap>
            <Text variant="caption" style={{ color: off ? c.drop : c.textSoft }} testID="adv-sum">
              {m.total != null ? `${sum} of ${wk(m.total)}${off ? '' : ' ✓'}` : `${wk(sum)}, then repeats`}
            </Text>
          </View>
          {m.rows.map((r) => (
            <View key={r.k} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12 }}>
              <Text variant="body" style={{ flex: 1 }}>{r.name}</Text>
              {step(r, -1)}
              <Text variant="bodyStrong" style={{ width: 64, textAlign: 'center' }} testID={`adv-${r.k}-n`}>{`${n[r.k]} wk`}</Text>
              {step(r, 1)}
            </View>
          ))}
          <Text variant="caption" tone="muted" style={{ marginTop: 12 }} testID="adv-hint">
            {off > 0
              ? `Take ${wk(off)} off a block to fit your meet date.`
              : off < 0
              ? `Add ${wk(-off)} to a block to reach your meet date.`
              : n.taper === 2
              ? 'With 2 taper weeks, your last heavy single is about 2 weeks before the meet.'
              : m.total != null
              ? 'Weeks left through your meet, counting this one. Moving the meet date resets them.'
              : 'Weeks you’ve done stay as they are.'}
          </Text>
          {changed ? (
            <GoButton
              label="Save block lengths"
              icon={null}
              size="lg"
              disabled={!!off}
              onPress={async () => {
                await onChange(lengthsChange(spec, n, today));
                setDraft({});
              }}
              testID="adv-save"
              style={{ marginTop: 16 }}
            />
          ) : null}
        </Card>
      ) : null}
      <Card>
        <Cap>Targets</Cap>
        <Segmented items={TARGETS} value={mode} onPick={(v) => onProfile({ targets: v })} testIDPrefix="adv-target-" style={{ marginTop: 12 }} />
        <Text variant="caption" tone="muted" style={{ marginTop: 8 }}>{TARGET_LINE[mode]}</Text>
      </Card>
      <Card>
        <Pressable
          onPress={() => {
            tap();
            onChange({ top: !spec.top });
          }}
          accessibilityRole="switch"
          accessibilityLabel="Top single at RPE 8"
          accessibilityState={{ checked: !!spec.top }}
          testID="adv-top"
          style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
        >
          <Text variant="body" style={{ flex: 1 }}>Top single @ RPE 8</Text>
          <View style={{ width: 48, height: 28, borderRadius: 14, padding: 4, backgroundColor: spec.top ? c.text : c.border, alignItems: spec.top ? 'flex-end' : 'flex-start' }}>
            <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: spec.top ? c.bg : c.textMuted }} />
          </View>
        </Pressable>
        <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>One heavy single before your main sets, in Volume and Strength weeks. Skipped in deloads and on rough days.</Text>
      </Card>
      <Card>
        <Cap>Weight jumps</Cap>
        <Segmented items={JUMP_ITEMS} value={jump} onPick={(v) => onProfile(setJump(pr, v, today))} testIDPrefix="adv-jump-" style={{ marginTop: 12 }} />
        <Text variant="caption" tone="muted" style={{ marginTop: 8 }} testID="adv-jump-line">{`${JUMP_LINE[jump]} Starts with today’s session.`}</Text>
      </Card>
    </Page>
  );
}
