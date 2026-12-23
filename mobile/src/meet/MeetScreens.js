import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '../theme';
import { Cap, Card, GoButton, Segmented, Text } from '../components';
import { tap } from '../device/haptics';
import { Pick } from '../setup/PlanSetup';
import { fmtDay, weightClass } from '../setup/model';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LIFTS, MODE_NAMES, attemptsModel, blankResult, bump, other, resultModel, resultPatch, stepOf, useWeight } from './model';

const ORD = ['Opener', '2nd', '3rd'];
const fmtW = (v) => (Number.isInteger(v) ? String(v) : String(+v.toFixed(1)));

// Attempts (13): Safe / Normal / Bold from your recent top sets; tap an attempt to change it
// by a plate step. Changes save as you go (profile.attempts, for this meet date).
export function AttemptsScreen({ coach, store, today, meet, Page, back = 'Meet plan', onBack }) {
  const t = useTheme();
  const c = t.colors;
  const pr = coach.__data().profile || {};
  const saved = pr.attempts && pr.attempts.meet === meet ? pr.attempts : { meet, mode: 'normal' };
  const m = attemptsModel(coach, today, saved);
  const [sel, setSel] = useState(null); // [label, i]
  const s = stepOf(m.unit);
  const save = (patch) => store.putProfile({ attempts: { ...saved, ...patch, meet } });
  const setMode = (mode) => {
    setSel(null);
    save({ mode, edits: {}, kept: {} });
  };
  const use = (l, x) => {
    setSel(null);
    save({ edits: { ...(saved.edits || {}), [l.label]: useWeight(l.att, x.i, x.use) } });
  };
  const keep = (l, x) => {
    setSel(null);
    save({ kept: { ...(saved.kept || {}), [l.label]: { ...((saved.kept || {})[l.label] || {}), [x.i]: x.w } } });
  };
  const change = (l, i, dir) => save({ edits: { ...(saved.edits || {}), [l.label]: bump(l.att, i, dir, m.unit) } });

  return (
    <Page back={back} onBack={onBack} title="Attempts" testID="attempts-page">
      <Text variant="caption" tone="muted" style={{ marginTop: -4 }}>From your recent top sets and their RPE</Text>
      <Segmented items={MODE_NAMES} value={m.mode} onPick={setMode} testIDPrefix="att-mode-" />
      {m.lifts.map((l) => (
        <Card key={l.label} testID={`att-${l.label}`}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
            <Text variant="heading">{l.label}</Text>
            <Text variant="caption" tone="muted" numberOfLines={1} style={{ flexShrink: 1 }} testID={`att-${l.label}-from`}>
              {l.max ? [`best ${l.rough ? '~' : ''}${fmtW(l.best)}`, l.top ? `${fmtW(l.top.w)}×${l.top.r} @ ${fmtW(l.top.rpe)}` : null].filter(Boolean).join(' · ') : 'Log a heavy set first'}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            {l.att.map((w, i) => {
              const on = sel && sel[0] === l.label && sel[1] === i;
              return (
                <Pressable
                  key={i}
                  onPress={() => {
                    tap();
                    setSel(on ? null : [l.label, i]);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${l.label} ${ORD[i]} ${w} ${m.unit}, change`}
                  testID={`att-${l.label}-${i}`}
                  style={{ flex: 1, borderRadius: 16, padding: 12, backgroundColor: c.surfaceAlt, borderWidth: 2, borderColor: on ? c.text : 'transparent' }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Cap>{ORD[i]}</Cap>
                    {l.flags.some((x) => x.i === i) ? <Ionicons name="warning" size={14} color={c.drop} testID={`att-${l.label}-${i}-warn`} /> : i === 0 && l.locked ? <Ionicons name="lock-closed" size={12} color={c.textMuted} testID={`att-${l.label}-lock`} /> : null}
                  </View>
                  <Text variant="heading" style={{ marginTop: 4 }} testID={`att-${l.label}-${i}-w`}>{fmtW(w)}</Text>
                  <Text variant="caption" tone="muted">{other(w, m.unit)}</Text>
                </Pressable>
              );
            })}
          </View>
          {sel && sel[0] === l.label ? (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <Pick label={`− ${s}`} on={false} onPress={() => change(l, sel[1], -1)} testID={`att-${l.label}-minus`} flex />
              <Pick label={`+ ${s}`} on={false} onPress={() => change(l, sel[1], 1)} testID={`att-${l.label}-plus`} flex />
            </View>
          ) : null}
          {l.flags.filter((x) => !x.kept).map((x) => (
            <View key={x.i} style={{ marginTop: 8, borderRadius: 16, padding: 12, backgroundColor: c.bg }} testID={`att-${l.label}-flag-${x.i}`}>
              <Text variant="caption">
                <Text variant="caption" style={{ color: c.text }}>{x.text}</Text>
                <Text variant="caption" tone="muted">{` Kinbar suggests ${fmtW(x.use)} at most.`}</Text>
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <Pick label={`Use ${fmtW(x.use)}`} on onPress={() => use(l, x)} testID={`att-${l.label}-use-${x.i}`} flex />
                <Pick label={`Keep ${fmtW(x.w)}`} on={false} onPress={() => keep(l, x)} testID={`att-${l.label}-keep-${x.i}`} flex />
              </View>
            </View>
          ))}
          {l.locked && l.heavy ? (
            <Text variant="caption" tone="muted" style={{ marginTop: 8 }} testID={`att-${l.label}-locked`}>{`Opener stays at or under a weight you’ve done in the last 3 weeks (${fmtW(l.heavy.w)}×${l.heavy.r}${l.heavy.rpe ? ` @ ${fmtW(l.heavy.rpe)}` : ''}).`}</Text>
          ) : l.rough && !l.edited ? (
            <Text variant="caption" tone="muted" style={{ marginTop: 8 }} testID={`att-${l.label}-rough`}>Your max is a guess, so the 3rd stops at it until 2 heavy sets confirm it.</Text>
          ) : null}
        </Card>
      ))}
      <Card testID="att-total">
        <Cap>Total if 3rds go</Cap>
        <Text variant="number" style={{ marginTop: 4 }} testID="att-total-n">{`${fmtW(m.total)} ${m.unit}`}</Text>
        {m.dots ? <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>{`DOTS ${m.dots} · IPF GL ${m.gl}`}</Text> : <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>Add your bodyweight in setup for DOTS and IPF GL.</Text>}
      </Card>
    </Page>
  );
}

// Meet results (15): each attempt from your attempts sheet, tap to mark it good or no lift and
// fix the weight; total, PR and scores; Save result, then pick a block or set the next meet.
export function ResultsScreen({ coach, store, today, meet, Page, back = 'Meet plan', onBack, onSaved }) {
  const t = useTheme();
  const c = t.colors;
  const pr = coach.__data().profile || {};
  const unit = coach.unit();
  const [lifts, setLifts] = useState(() => {
    const old = (pr.meets || []).find((x) => x.date === meet);
    if (old) return old.lifts;
    const saved = pr.attempts && pr.attempts.meet === meet ? pr.attempts : { meet, mode: 'normal' };
    const a = attemptsModel(coach, today, saved);
    return blankResult(Object.fromEntries(a.lifts.map((l) => [l.label, l.att])));
  });
  const [sel, setSel] = useState(null);
  const r = resultModel(pr, unit, lifts);
  const set = (label, i, patch) => setLifts((x) => ({ ...x, [label]: x[label].map((a, j) => (j === i ? { ...a, ...patch } : a)) }));
  const s = stepOf(unit);
  const wc = weightClass(pr.bw, unit, pr.sex);
  const cur = sel ? lifts[sel[0]][sel[1]] : null;

  return (
    <Page
      back={back}
      onBack={onBack}
      title="Meet result"
      testID="results-page"
      footer={
        <GoButton
          label="Save result"
          icon={null}
          size="lg"
          onPress={async () => {
            await store.putProfile(resultPatch(pr, unit, { date: meet }, lifts));
            onSaved();
          }}
          testID="res-save"
        />
      }
    >
      <Text variant="caption" tone="muted" style={{ marginTop: -4 }}>{[fmtDay(meet), pr.bw ? `${fmtW(+pr.bw)} ${unit}` : null, wc].filter(Boolean).join(' · ')}</Text>
      <Card testID="res-table">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ width: 72 }} />
          {['1st', '2nd', '3rd'].map((x) => (
            <Cap key={x} style={{ flex: 1 }}>{x}</Cap>
          ))}
        </View>
        {LIFTS.map(([label]) => (
          <View key={label} style={{ flexDirection: 'row', gap: 8, marginTop: 12, alignItems: 'center' }}>
            <Text variant="bodyStrong" style={{ width: 72 }}>{label}</Text>
            {lifts[label].map((a, i) => {
              const on = sel && sel[0] === label && sel[1] === i;
              return (
                <Pressable
                  key={i}
                  onPress={() => {
                    tap();
                    setSel(on ? null : [label, i]);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${label} attempt ${i + 1}, ${a.w} ${unit}, ${a.good ? 'good' : 'no lift'}`}
                  testID={`res-${label}-${i}`}
                  style={{ flex: 1, minHeight: 56, borderRadius: 16, paddingHorizontal: 8, justifyContent: 'center', backgroundColor: c.surfaceAlt, borderWidth: 2, borderColor: on ? c.text : 'transparent' }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                  <Text variant="bodyStrong">{fmtW(a.w)}</Text>
                  <Text variant="bodyStrong" style={{ color: a.good ? c.gain : c.drop }} testID={`res-${label}-${i}-mark`}>{a.good ? '✓' : '✕'}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
        {cur ? (
          <View style={{ marginTop: 12, gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pick label="✓ Good" on={cur.good} onPress={() => set(sel[0], sel[1], { good: true })} testID="res-good" flex />
              <Pick label="✕ No lift" on={!cur.good} onPress={() => set(sel[0], sel[1], { good: false })} testID="res-nolift" flex />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pick label={`− ${s}`} on={false} onPress={() => set(sel[0], sel[1], { w: Math.max(s, cur.w - s) })} testID="res-minus" flex />
              <Pick label={`+ ${s}`} on={false} onPress={() => set(sel[0], sel[1], { w: cur.w + s })} testID="res-plus" flex />
            </View>
          </View>
        ) : null}
      </Card>
      <Card testID="res-total">
        <Cap>Total</Cap>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, marginTop: 4 }}>
          <Text variant="number" testID="res-total-n">{r.bombed ? 'No total' : `${fmtW(r.total)} ${unit}`}</Text>
          {r.pr ? <Text variant="bodyStrong" style={{ color: c.gain }} testID="res-pr">{`+${fmtW(r.pr)} ${unit} meet PR`}</Text> : null}
        </View>
        <Text variant="caption" tone="muted" style={{ marginTop: 4 }} testID="res-meta">
          {[r.dots ? `DOTS ${r.dots} · IPF GL ${r.gl}` : null, `${r.good} of 9 good`].filter(Boolean).join(' · ')}
        </Text>
      </Card>
      <Text variant="caption" tone="muted" style={{ paddingHorizontal: 8 }}>After saving: an easy recovery week, then you pick your next block. Lifts heavier than your maxes become your new maxes.</Text>
    </Page>
  );
}
