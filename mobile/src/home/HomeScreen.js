import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../theme';
import { Button, Card, Sheet, Text } from '../components';
import { useData, useStore } from '../data';
import { createCoach } from '../coach';
import { startWorkout, todayWeek } from '../workout/logic';
import { openWorkoutDay } from '../workout/nav';
import { ExercisePhoto } from '../workout/parts';
import { blockModel, endWeekModel, endWeekPatch, heroModel, recentRecords, reopenWeekPatch, reportModel, tilesModel, weekModel } from './logic';

// Text colour on a day colour: dark on the yellow Legs plate, white on the rest (HTML app's onC).
const onColor = (c) => (/e0a800|e06a1a|eab|ffd/i.test(String(c)) ? '#13161b' : '#fff');
const BLOCK_COLORS = ['#2a63d4', '#d8342c', '#e0a800', '#596170'];

// Home tab (rebuild step S9): today's workout, this week with End week / Undo, streak,
// the 15-week plan bar, recent records, and shortcuts including the weekly coach report.
export function HomeScreen({ now = () => Date.now() }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const store = useStore();
  const { data } = useData();
  const coach = useMemo(() => createCoach({ now }), [now]);
  const td = coach.iso(coach.today());
  coach.set({ data, view: { tab: 'home', date: td, k: null, W: null } });

  // Home is the first screen, so one unreadable part of the saved data (say, a program day
  // without exercises) must not take the whole app down: each part falls back on its own.
  let broken = false;
  const safe = (fn, fallback) => {
    try {
      return fn();
    } catch {
      broken = true;
      return fallback;
    }
  };
  const hero = safe(() => heroModel(coach, now()), { kind: 'empty' });
  const week = safe(() => weekModel(coach), { W: 1, label: 'This week', count: 0, planned: 0, days: [], streak: 0, vol: 0, mins: 0 });
  const live = hero.kind === 'live';
  const ew = safe(() => endWeekModel(coach, week.W), null);
  const block = safe(() => blockModel(coach), null);
  const prs = safe(() => recentRecords(coach), []);
  const tiles = safe(() => tilesModel(coach), { report: { RW: 1, label: '' }, program: '', history: '', body: '' });

  const [armed, setArmed] = useState(false);
  const [ewMsg, setEwMsg] = useState('');
  const [reportW, setReportW] = useState(null);

  // Live clock on the hero while a workout runs.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!live) return undefined;
    const h = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(h);
  }, [live]);

  function goWorkout(k) {
    openWorkoutDay(k);
    nav.navigate('Workout');
  }
  async function startNow(k) {
    coach.set({ view: { date: td, k, W: todayWeek(coach, td, k) } });
    await startWorkout(store, coach, now());
    goWorkout(k);
  }
  async function endWeek() {
    if (!armed) {
      setArmed(true);
      setEwMsg('');
      return;
    }
    setArmed(false);
    const r = endWeekPatch(coach, week.W);
    setEwMsg(r.msg);
    await store.putProfile(r.patch);
  }
  async function reopen(W) {
    setArmed(false);
    const r = reopenWeekPatch(coach, W);
    setEwMsg(r.msg);
    await store.putProfile(r.patch);
  }

  return (
    <ScrollView
      testID="screen-Home"
      style={{ flex: 1, backgroundColor: t.colors.bg }}
      contentContainerStyle={{ padding: t.space.lg, paddingTop: insets.top + t.space.lg, paddingBottom: t.space.xxl, gap: t.space.lg }}
    >
      <Text variant="title">Home</Text>
      {broken ? (
        <Card testID="home-broken">
          <Text tone="danger">Part of your saved program couldn't be read, so some of Home is hidden. Your workouts are safe. Open Program to check it.</Text>
        </Card>
      ) : null}
      <Hero coach={coach} hero={hero} onStart={startNow} onGo={goWorkout} onProgram={() => nav.navigate('Program')} />

      <Card testID="week-card" style={{ gap: t.space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Text variant="heading">This week</Text>
          <Text tone="muted" testID="week-count">
            {week.label} · {week.count}
            {week.planned ? ' of ' + week.planned : ''} workouts
          </Text>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }} accessibilityRole="summary">
          {week.days.map((d) => (
            <View
              key={d.date}
              accessible
              accessibilityLabel={`${d.date}${d.dots.length ? `, ${d.dots.length} workout${d.dots.length > 1 ? 's' : ''}` : ''}`}
              style={{
                width: 40,
                alignItems: 'center',
                paddingVertical: t.space.xs,
                borderRadius: t.radius.md,
                gap: 2,
                opacity: d.future ? 0.5 : 1,
                borderWidth: d.today ? 2 : 0,
                borderColor: t.colors.text,
              }}
            >
              <Text variant="caption" tone="muted">{d.letter}</Text>
              <Text variant="bodyStrong">{d.num}</Text>
              <View style={{ flexDirection: 'row', gap: 3, height: 8, alignItems: 'center' }}>
                {d.dots.length ? (
                  d.dots.map((c, i) => <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c }} />)
                ) : (
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: t.colors.border }} />
                )}
              </View>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: t.space.sm }}>
          <Stat value={String(week.streak)} label="week streak" testID="streak" />
          <Stat value={week.vol.toLocaleString()} label={`${coach.unit()} lifted`} testID="volume" />
          <Stat value={String(week.mins)} label="minutes" testID="minutes" />
        </View>
        <View style={{ gap: t.space.sm }}>
          {ewMsg ? <Text tone="muted" accessibilityLiveRegion="polite" testID="ew-msg">{ewMsg}</Text> : null}
          {!ew ? null : live ? (
            <Text tone="muted">Finish your workout to end the week.</Text>
          ) : (
            <Button
              label={armed ? ew.armedLabel : ew.endLabel}
              variant={armed ? 'danger' : 'outline'}
              block
              onPress={endWeek}
              testID="end-week"
            />
          )}
          {ew && ew.undo ? <Button label={ew.undo.label} variant="ghost" size="sm" onPress={() => reopen(ew.undo.W)} testID="undo-week" /> : null}
        </View>
      </Card>

      {block ? (
        <Card testID="block-card" style={{ gap: t.space.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Text variant="heading">Week {block.wk} of 15</Text>
            <Text tone="muted">{block.phase}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 3 }} accessible accessibilityLabel={`Week ${block.wk} of 15, ${block.phase}`}>
            {block.bars.map((b, i) => (
              <View
                key={i}
                style={{
                  flex: 1,
                  height: b.state === 'now' ? 14 : 10,
                  borderRadius: 3,
                  backgroundColor: BLOCK_COLORS[b.blk] || t.colors.border,
                  opacity: b.state === 'next' ? 0.3 : 1,
                  alignSelf: 'center',
                }}
              />
            ))}
          </View>
          <Text tone="muted">{block.next}</Text>
        </Card>
      ) : null}

      <Card testID="records-card" style={{ gap: t.space.sm }}>
        <Text variant="heading">Recent records</Text>
        {prs.length ? (
          prs.map((r) => (
            <View key={r.n} style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.md }} testID={`pr-${r.n}`}>
              <ExercisePhoto coach={coach} name={r.n} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{r.n}</Text>
                <Text variant="caption" tone="muted">
                  {r.when} · est. 1RM {r.est} {coach.unit()}
                </Text>
              </View>
              <Text variant="bodyStrong" style={{ color: t.colors.ok }}>+{r.pct}%</Text>
            </View>
          ))
        ) : (
          <Text tone="muted">No new records in the last 3 weeks yet. They show up here when a lift beats its best.</Text>
        )}
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm }}>
        <Tile title="Coach report" sub={tiles.report.label} onPress={() => setReportW(tiles.report.RW)} testID="tile-report" />
        <Tile title="Program" sub={tiles.program} onPress={() => nav.navigate('Program')} testID="tile-program" />
        <Tile title="History" sub={tiles.history} onPress={() => nav.navigate('History')} testID="tile-history" />
        <Tile title="Body" sub={tiles.body} onPress={() => nav.navigate('More')} testID="tile-body" />
      </View>

      <ReportSheet coach={coach} RW={reportW} onClose={() => setReportW(null)} onMove={setReportW} />
    </ScrollView>
  );
}

function Hero({ coach, hero, onStart, onGo, onProgram }) {
  const t = useTheme();
  if (hero.kind === 'empty') {
    return (
      <View testID="hero" style={{ backgroundColor: '#596170', borderRadius: t.radius.card, padding: t.space.lg, gap: t.space.sm }}>
        <Text variant="label" style={{ color: '#fff' }}>Today</Text>
        <Text variant="title" style={{ color: '#fff' }}>No days in your program yet</Text>
        <Button label="Build your program" variant="secondary" onPress={onProgram} />
      </View>
    );
  }
  const fg = onColor(hero.color);
  const btn = { backgroundColor: fg, borderColor: fg };
  const btnText = hero.color;
  return (
    <View testID="hero" style={{ backgroundColor: hero.color, borderRadius: t.radius.card, padding: t.space.lg, gap: t.space.sm }}>
      {hero.kind === 'live' ? (
        <>
          <Text variant="label" style={{ color: fg }}>● Workout in progress</Text>
          <Text variant="title" style={{ color: fg }}>{hero.name}</Text>
          <Text style={{ color: fg }} testID="hero-live">
            {coach.mmss(hero.age / 1000)} · {hero.sets} sets logged
          </Text>
          <HeroButton label="Continue workout" onPress={() => onGo(hero.k)} style={btn} color={btnText} testID="hero-continue" />
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: t.space.md }}>
            <View style={{ flex: 1, gap: t.space.xs }}>
              <Text variant="label" style={{ color: fg }} testID="hero-eyebrow">{hero.eyebrow}</Text>
              <Text variant="title" style={{ color: fg }}>{hero.name}</Text>
              <Text style={{ color: fg }} testID="hero-meta">{hero.meta}</Text>
              <Text variant="caption" style={{ color: fg, opacity: 0.85 }}>{hero.names}</Text>
            </View>
            {hero.photo ? <ExercisePhoto coach={coach} name={hero.photo} size={64} /> : null}
          </View>
          <View style={{ flexDirection: 'row', gap: t.space.sm, marginTop: t.space.xs }}>
            <HeroButton label="Start workout" onPress={() => onStart(hero.k)} style={btn} color={btnText} testID="hero-start" />
            <HeroButton label="Preview" onPress={() => onGo(hero.k)} style={{ borderColor: fg }} color={fg} testID="hero-preview" />
          </View>
          {hero.doneLine ? <Text style={{ color: fg }}>{hero.doneLine}</Text> : null}
        </>
      )}
    </View>
  );
}

function HeroButton({ label, onPress, style, color, testID }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => [
        { minHeight: t.tap + 4, paddingHorizontal: t.space.lg, borderRadius: t.radius.md, borderWidth: 2, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 },
        style,
      ]}
    >
      <Text variant="bodyStrong" style={{ color }}>{label}</Text>
    </Pressable>
  );
}

function Stat({ value, label, testID }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: t.colors.surfaceAlt, borderRadius: t.radius.md, padding: t.space.sm, alignItems: 'center' }}>
      <Text variant="title" testID={testID}>{value}</Text>
      <Text variant="caption" tone="muted">{label}</Text>
    </View>
  );
}

function Tile({ title, sub, onPress, testID }) {
  const t = useTheme();
  return (
    <Card onPress={onPress} accessibilityLabel={`${title}, ${sub}`} testID={testID} style={{ width: '48.5%', flexGrow: 1, padding: t.space.md, gap: 2 }}>
      <Text variant="bodyStrong">{title}</Text>
      <Text variant="caption" tone="muted" numberOfLines={2}>{sub}</Text>
    </Card>
  );
}

// Weekly coach report with ‹ › to move between weeks.
function ReportSheet({ coach, RW, onClose, onMove }) {
  const t = useTheme();
  let r = null;
  try {
    r = RW ? reportModel(coach, RW) : null;
  } catch {
    r = null;
  }
  return (
    <Sheet visible={!!r} onClose={onClose} title={r ? r.title : ''} testID="report-sheet">
      {r ? (
        <View style={{ gap: t.space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.sm }}>
            <Button label="‹" variant="outline" size="sm" disabled={!r.canPrev} onPress={() => onMove(RW - 1)} accessibilityHint="Previous week" testID="report-prev" />
            <Text tone="muted" style={{ flex: 1, textAlign: 'center' }} testID="report-range">{r.range}</Text>
            <Button label="›" variant="outline" size="sm" disabled={!r.canNext} onPress={() => onMove(RW + 1)} accessibilityHint="Next week" testID="report-next" />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm }}>
            {r.stats.map((s) => (
              <View key={s.k} style={{ width: '48%', flexGrow: 1, backgroundColor: t.colors.surfaceAlt, borderRadius: t.radius.md, padding: t.space.sm }}>
                <Text variant="caption" tone="muted">{s.k}</Text>
                <Text variant="title" testID={`report-${s.k}`}>{s.v}</Text>
                <Text variant="caption" tone="muted">{s.s}</Text>
              </View>
            ))}
          </View>
          <Text variant="heading">Focus for next week</Text>
          {r.focus.map((f, i) => (
            <Text key={i} testID={`focus-${i}`}>• {f}</Text>
          ))}
          {r.lifts.length ? (
            <View style={{ gap: t.space.xs }}>
              {r.lifts.map((l) => (
                <View key={l.n} style={{ flexDirection: 'row', gap: t.space.sm }}>
                  <Text style={{ flex: 1 }}>{l.n}</Text>
                  <Text variant="bodyStrong">{l.best}</Text>
                  <Text style={{ width: 80, textAlign: 'right', color: l.dir === 'up' ? t.colors.ok : l.dir === 'down' ? t.colors.danger : t.colors.textMuted }}>{l.vs}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </Sheet>
  );
}
