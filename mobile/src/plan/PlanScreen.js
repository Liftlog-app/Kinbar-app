import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Cap, Card, Segmented, Text } from '../components';
import { tap } from '../device/haptics';
import { useTabSpace } from '../navigation/GlassTabBar';
import { fmtDay } from '../setup/model';
import { planView } from './view';

// Meet plan (wireframe 08) / Block plan (32) in bento (render bento-home/bento-meetplan.png):
// bar chart of each week's top set % for squat, bench or deadlift (done = white, this week =
// lime, ahead = dark; 60-100 % axis), the block strip above it, and the picked week's days.
// Tap a bar to pick a week; tap a day of this week to open it.
const LO = 60;
const HI = 100;
const H = 160;

export function PlanScreen({ coach, today, onBack, onDay, onSettings, onSwitch, onAttempts, onResults }) {
  const t = useTheme();
  const c = t.colors;
  const L = t.layout;
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  const v = planView(coach, today);
  const [lift, setLift] = useState('Squat');
  const [sel, setSel] = useState(v ? v.cur : 0);
  if (!v) return null;
  const N = v.bars.length;
  const many = N > 12;
  const wk = v.weekDays(sel);
  const y = (p) => Math.max(6, ((Math.min(HI, p) - LO) / (HI - LO)) * H);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} testID="plan-screen">
      <ScrollView contentContainerStyle={{ paddingHorizontal: L.edge, paddingTop: insets.top + 8, paddingBottom: tabSpace + 32, gap: L.between }}>
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Back to Workout" testID="plan-back" hitSlop={8} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <Text variant="body" tone="muted">‹ Workout</Text>
        </Pressable>
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <Pressable onPress={onSwitch} disabled={!onSwitch} accessibilityRole="button" accessibilityLabel="Switch program" testID="plan-switch" hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
              <Text variant="title" accessibilityRole="header" testID="plan-title">{v.kind === 'meet' ? 'Meet plan' : 'Block plan'}</Text>
              {onSwitch ? <Ionicons name="chevron-down" size={20} color={c.textMuted} /> : null}
            </Pressable>
            {onSettings ? (
              <Pressable onPress={onSettings} accessibilityRole="button" accessibilityLabel="Plan settings" testID="plan-settings" hitSlop={8} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="settings-outline" size={20} color={c.text} />
              </Pressable>
            ) : null}
          </View>
          <Text variant="caption" tone="muted" style={{ marginTop: 4 }} testID="plan-sub">
            {v.kind === 'meet' ? `${fmtDay(v.meet)} · ${v.weeksLeft} wk` : `Week ${v.cur + 1} of ${N} · ${v.bars[v.cur].block}`}
          </Text>
        </View>

        <Card testID="plan-chart">
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <Segmented items={[['Squat', 'Squat'], ['Bench', 'Bench'], ['Deadlift', 'Deadlift']]} value={lift} onPick={setLift} testIDPrefix="plan-lift-" style={{ flex: 1 }} />
          </View>
          <Text variant="label" tone="muted" style={{ marginTop: 12, textTransform: 'none', letterSpacing: 0 }}>Top set, % of your max</Text>
          {/* block strip */}
          <View style={{ flexDirection: 'row', gap: 4, marginTop: 12, marginLeft: 36 }}>
            {v.runs.map((r, i) => {
              const on = v.bars[v.cur].block === r.name && v.runs.findIndex((x) => x.name === r.name) === i;
              return (
                <View key={i} style={{ flex: r.weeks, height: 24, borderRadius: 8, backgroundColor: on ? c.text : c.surfaceAlt, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 }}>
                  <Text variant="label" numberOfLines={1} style={{ fontSize: 12, letterSpacing: 0, textTransform: 'none', color: on ? c.bg : c.textMuted }}>{r.weeks / N > 0.1 ? r.name : ''}</Text>
                </View>
              );
            })}
          </View>
          {/* chart */}
          <View style={{ flexDirection: 'row', marginTop: 24 }}>
            <View style={{ width: 36, height: H }}>
              {[100, 90, 80, 70, 60].map((p) => (
                <Text key={p} variant="label" tone="muted" style={{ position: 'absolute', top: H - y(p) - 8, fontSize: 12, letterSpacing: 0 }}>{`${p}%`}</Text>
              ))}
            </View>
            <View style={{ flex: 1, height: H }}>
              {[100, 90, 80, 70].map((p) => (
                <View key={p} style={{ position: 'absolute', left: 0, right: 0, top: H - y(p), borderTopWidth: 1, borderStyle: 'dashed', borderColor: c.border }} />
              ))}
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: many ? 2 : 4 }}>
                {v.bars.map((b, i) => {
                  const p = b.top[lift];
                  const color = i === v.cur ? c.accent : i < v.cur ? c.text : '#3A3A38';
                  const picked = i === sel;
                  return (
                    <Pressable
                      key={b.n}
                      onPress={() => {
                        tap();
                        setSel(i);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Week ${b.n}, ${b.block}${p ? `, top set ${p}%` : ''}`}
                      accessibilityState={{ selected: picked }}
                      testID={`plan-bar-${b.n}`}
                      style={{ flex: 1, height: H, justifyContent: 'flex-end', alignItems: 'center' }}
                    >
                      {p && (!many || picked) ? (
                        <Text variant="label" style={{ fontSize: 12, letterSpacing: 0, color: picked ? c.text : c.textMuted, marginBottom: 4 }}>{Math.round(p)}</Text>
                      ) : null}
                      <View style={{ width: '100%', height: p ? y(p) : 4, borderRadius: many ? 4 : 8, backgroundColor: p ? color : c.surfaceAlt, borderWidth: picked && i !== v.cur ? 2 : 0, borderColor: c.textSoft }} />
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
          <View style={{ flexDirection: 'row', marginLeft: 36, marginTop: 8, gap: many ? 2 : 4 }}>
            {v.bars.map((b, i) => (
              <Text key={b.n} variant="label" style={{ flex: 1, textAlign: 'center', fontSize: 12, letterSpacing: 0, color: i === sel ? c.text : c.textMuted }}>{!many || i % 2 === 0 || i === sel ? b.n : ''}</Text>
            ))}
          </View>
          <Cap style={{ textAlign: 'center', marginTop: 4, marginLeft: 36 }}>Week</Cap>
        </Card>

        {v.kind === 'meet' && onAttempts ? (
          <Card style={{ paddingVertical: 0 }} testID="plan-meet-rows">
            <Row label="Attempts" sub="Opener, 2nd and 3rd from your top sets" onPress={onAttempts} testID="plan-attempts" />
            {v.cur >= N - 2 && onResults ? <Row label="Meet day · results" sub="Log how each attempt went" onPress={onResults} testID="plan-results" border /> : null}
          </Card>
        ) : null}

        <Card testID="plan-week">
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
            <Text variant="heading" style={{ flex: 1 }} testID="plan-week-title">{`Week ${wk.n} · ${wk.block}${wk.deload ? ' · deload' : ''}`}</Text>
            <Text variant="caption" tone="muted" testID="plan-week-done">{`${wk.done} of ${wk.total} done`}</Text>
          </View>
          {wk.days.length ? null : <Text variant="caption" tone="muted" style={{ marginTop: 8 }}>Meet week: no training days before the meet.</Text>}
          {wk.days.map((d, i) => {
            const canOpen = sel >= v.cur && d.status !== 'done' && onDay;
            return (
              <Pressable
                key={d.k}
                disabled={!canOpen}
                onPress={() => {
                  tap();
                  onDay({ week: wk.n, k: d.k, now: sel === v.cur });
                }}
                accessibilityRole={canOpen ? 'button' : undefined}
                testID={`plan-day-${d.k}`}
                style={({ pressed }) => ({ paddingVertical: 12, borderTopWidth: 1, borderTopColor: c.border, marginTop: i ? 0 : 12, opacity: pressed ? 0.6 : 1 })}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>{`${d.dow} · ${d.name}`}</Text>
                  {d.status === 'today' ? (
                    <View style={{ backgroundColor: c.accent, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 }}>
                      <Text variant="label" style={{ color: c.onAccent || '#000' }} testID={`plan-day-${d.k}-status`}>Today</Text>
                    </View>
                  ) : d.status ? (
                    <Text variant="label" tone="muted" testID={`plan-day-${d.k}-status`}>{d.status === 'done' ? 'Done ✓' : 'Next'}</Text>
                  ) : null}
                </View>
                <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>{d.line}</Text>
              </Pressable>
            );
          })}
        </Card>
      </ScrollView>
    </View>
  );
}

function Row({ label, sub, onPress, testID, border }) {
  const t = useTheme();
  const c = t.colors;
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => ({ minHeight: 64, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: border ? 1 : 0, borderTopColor: c.border, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{label}</Text>
        <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>{sub}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={c.textMuted} />
    </Pressable>
  );
}
