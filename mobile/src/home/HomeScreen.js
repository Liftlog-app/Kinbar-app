import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../theme';
import { Cap, Card, GoButton, Num, Text, Track, deltaColor, fmtDelta } from '../components';
import { useData, useStore } from '../data';
import { createCoach } from '../coach';
import { useNewDay } from '../device/newDay';
import { openFocus, openPlanPage, openWorkoutDay } from '../workout/nav';
import { lifeModel, whereLine } from '../plan/life';
import { LifeCard, MeetAskSheet } from '../plan/LifeCards';
import { heroModel, weekModel } from './logic';
import { PainCheck } from '../body/PainCheck';
import { bentoModel } from './bento';
import { fmtDay } from '../setup/model';
import { recentMeet } from '../meet/model';
import { MeetCard } from '../meet/MeetCards';
import { useTabSpace } from '../navigation/GlassTabBar';
import { PlanSetup } from '../setup/PlanSetup';
import { needsSetup, setupPatch } from '../setup/model';

// Home, bento look matching wireframe 5 (Nheil, 2026-12-20: strip what the wireframe
// doesn't have). Today's session card with the one lime Start, Est. total with DOTS /
// IPF GL, the last 30 days, est. maxes + today's readiness, and the Body · pain check row.
// Gains green, drops red, no change grey.
const dayMonth = (iso) => fmtDay(iso).split(' ').slice(1).join(' '); // "22 Dec"

export function HomeScreen({ now = () => Date.now() }) {
  const t = useTheme();
  const c = t.colors;
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  const nav = useNavigation();
  const store = useStore();
  const { data } = useData();
  useNewDay(now);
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
  const live = hero.kind === 'live';
  // The plan needs something first, or this week is different (wireframes 14, 19, 20, 29).
  const life = live ? null : safe(() => lifeModel(coach, td), null);
  const where = safe(() => whereLine(coach, td), '');
  const [askOff, setAskOff] = useState(false); // the meet question was closed for now
  const week = safe(() => weekModel(coach), { W: 1, label: 'This week', count: 0, planned: 0, days: [], streak: 0, vol: 0, mins: 0 });
  const goal = (data.profile && data.profile.weekGoal) || week.planned;
  const b = safe(() => bentoModel(coach), null);
  const [painOpen, setPainOpen] = useState(false);
  // Setup 1-4 (wireframes 01-04): on its own until a plan is made; again from Build your plan.
  const [setupOpen, setSetupOpen] = useState(false);
  const firstRun = needsSetup(data);
  // Home after a meet (wireframe 30): the meet's result on top for 4 weeks.
  const meetDone = safe(() => recentMeet(data.profile || {}, coach.iso(coach.today())), null);
  // Wireframe 5: Home asks nothing. Readiness is asked at Start (10a); the pain check (10e)
  // opens from the Body row.

  const [, bump] = useState(0);

  // Live clock while a workout runs.
  useEffect(() => {
    if (!live) return undefined;
    const h = setInterval(() => bump((n) => n + 1), 1000);
    return () => clearInterval(h);
  }, [live]);

  function openDay(k, focus, start = false) {
    openWorkoutDay(k, start);
    if (focus) openFocus();
    nav.navigate('Workout');
  }
  const openPage = (page) => {
    openPlanPage(page);
    nav.navigate('Workout');
  };
  const u = b ? b.unit : coach.unit();

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        testID="screen-Home"
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: insets.top + t.space.lg, paddingHorizontal: t.layout.edge, paddingBottom: t.space.xxl + tabSpace, gap: t.layout.between }}
      >
        <Text variant="hero" accessibilityRole="header" style={{ position: 'absolute', opacity: 0, height: 1 }}>Home</Text>
        {broken ? (
          <Text tone="danger" testID="home-broken">
            Part of your saved program couldn't be read, so some of Home is hidden. Your workouts are safe.
          </Text>
        ) : null}

        {/* Today: the one lime button on Home. */}
        {life ? (
          <LifeCard life={life} coach={coach} store={store} today={td} hero={hero} onStart={() => openDay(hero.k, false, true)} onPage={openPage} onAsk={() => setAskOff(false)} testID="hero-card" />
        ) : (
          <Card testID="hero-card">
            {live ? (
              <>
                <Cap>In progress</Cap>
                <Text variant="title" style={{ marginTop: t.space.sm }} testID="orb-title">{hero.name}</Text>
                <Text variant="caption" tone="muted" style={{ marginTop: t.space.xs }} testID="hero-live">
                  {coach.mmss(hero.age / 1000)} · {hero.sets} sets logged
                </Text>
                <GoButton label="Continue workout" onPress={() => openDay(hero.k, true)} testID="hero-continue" style={{ marginTop: t.space.lg }} />
              </>
            ) : hero.kind === 'today' ? (
              <>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <Cap testID="hero-eyebrow">{hero.eyebrow}</Cap>
                  {where ? <Text variant="caption" style={{ color: c.textSoft }} testID="hero-where">{where}</Text> : null}
                </View>
                <Text variant="title" style={{ marginTop: t.space.sm }} testID="orb-title">{hero.name}</Text>
                <Text variant="caption" tone="muted" style={{ marginTop: t.space.xs }} testID="hero-meta">{hero.meta}</Text>
                {hero.doneLine ? <Text variant="caption" tone="muted" style={{ marginTop: t.space.xs }}>{hero.doneLine}</Text> : null}
                <GoButton label="Start session" onPress={() => openDay(hero.k, false, true)} testID="hero-start" accessibilityHint="Starts today's workout" style={{ marginTop: t.space.lg }} />
              </>
            ) : (
              <>
                <Cap>Get started</Cap>
                <Text variant="title" style={{ marginTop: t.space.sm }} testID="orb-title">Set up your plan</Text>
                <Text variant="caption" tone="muted" style={{ marginTop: t.space.xs }}>Pick a program and Kinbar plans every session.</Text>
                <GoButton label="Build your plan" icon={null} onPress={() => setSetupOpen(true)} testID="hero-build" style={{ marginTop: t.space.lg }} />
              </>
            )}
          </Card>
        )}

        {meetDone ? <MeetCard m={meetDone} home testID="home-meet" /> : null}
        {b ? (
          <>
            {/* One big card, then a stacked half card (alignment rules, 2026-12-19). */}
            <View style={{ flexDirection: 'row', gap: t.layout.between }}>
              <Card style={{ flex: 1.6, justifyContent: 'space-between' }} testID="total-card">
                <Cap testID="total-cap">{b.rough ? 'Est. total · rough' : 'Est. total'}</Cap>
                <View style={{ marginTop: t.space.md }}>
                  <Num value={b.total != null ? `${b.rough ? '~' : ''}${b.total}` : '—'} tone={b.rough ? c.textMuted : null} unit={b.total != null ? u : null} testID="total" />
                  <Text variant="label" style={{ marginTop: t.space.sm, textTransform: 'none', letterSpacing: 0, color: b.total != null ? deltaColor(t, b.totalDelta) : c.textMuted }} testID="total-delta">
                    {b.total != null ? b.rough && !b.totalDelta ? 'From your gym guesses. Firms up as you log heavy sets.' : b.since && !b.totalDelta ? 'From your setup maxes' : `${fmtDelta(b.totalDelta, u)} ${b.since ? `since ${dayMonth(b.since)}` : 'in 30 days'}` : 'Log squat, bench and deadlift'}
                  </Text>
                </View>
              </Card>
              <Card style={{ flex: 1, gap: t.space.md }} testID="scores-card">
                <View>
                  <Cap>DOTS</Cap>
                  <Num size="stat" value={b.scores ? `${b.rough ? '~' : ''}${b.scores.dots}` : '—'} tone={b.rough ? c.textMuted : null} delta={b.scores && b.scores.dotsDelta ? b.scores.dotsDelta : null} style={{ marginTop: t.space.xs }} testID="dots" />
                </View>
                <View style={{ borderTopWidth: 1, borderColor: c.border, paddingTop: t.space.md }}>
                  <Cap>IPF GL</Cap>
                  <Num size="stat" value={b.scores ? `${b.rough ? '~' : ''}${b.scores.gl}` : '—'} tone={b.rough ? c.textMuted : null} delta={b.scores && b.scores.glDelta ? b.scores.glDelta : null} style={{ marginTop: t.space.xs }} testID="gl" />
                </View>
                {!b.scores ? <Text variant="label" tone="muted" style={{ textTransform: 'none', letterSpacing: 0 }}>Needs your bodyweight</Text> : null}
              </Card>
            </View>

            {/* Last 30 days + This week (End week lives here). */}
            <Card testID="week-card">
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Cap>Last 30 days</Cap>
                <Text variant="caption" style={{ color: c.textSoft }} testID="week-count">
                  {b.sessions30} session{b.sessions30 === 1 ? '' : 's'} · {week.count}{goal ? ' of ' + goal : ''} this week
                </Text>
              </View>
              <View style={{ gap: t.space.sm, marginTop: t.space.md }} accessibilityRole="summary" accessibilityLabel={`${b.sessions30} sessions in the last 30 days`}>
                {[0, 1, 2].map((row) => (
                  <View key={row} style={{ flexDirection: 'row', gap: t.space.sm }}>
                    {b.days.slice(row * 10, row * 10 + 10).map((d) => (
                      <View
                        key={d.date}
                        testID={`day30-${d.date}`}
                        style={{
                          flex: 1,
                          height: 16,
                          borderRadius: 8,
                          backgroundColor: d.done ? c.text : d.today ? c.bg : c.border,
                          borderWidth: d.today ? 2 : 0,
                          borderColor: c.accent,
                        }}
                      />
                    ))}
                  </View>
                ))}
              </View>
            </Card>

            {/* Rough maxes need the full width: "~152.5 · 1 of 2 sets" (wireframe 21). */}
            <View style={{ flexDirection: b.rough ? 'column' : 'row', gap: t.layout.between }}>
              <Card style={b.rough ? null : { flex: 1 }} testID="lifts-card">
                <Cap>Est. maxes · {u}</Cap>
                <View style={{ marginTop: t.space.xs }}>
                  {b.maxes.map((m) => (
                    <View
                      key={m.label}
                      testID={`max-${m.label}`}
                      accessible
                      accessibilityLabel={m.max ? `${m.label}, ${m.check && !m.check.ok ? 'about ' : ''}${m.max} ${u}${b.rough && m.check ? (m.check.ok ? ', confirmed' : `, ${m.check.n} of ${m.check.of} heavy sets`) : ''}, ${m.delta > 0 ? 'up' : m.delta < 0 ? 'down' : 'no change'} ${Math.abs(m.delta || 0)} in 30 days` : `${m.label}, not logged yet`}
                      style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: t.space.sm }}
                    >
                      <Text variant="caption">{m.label}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                        <Text variant="stat" style={b.rough && m.check && !m.check.ok ? { color: c.textMuted } : null} testID={`max-${m.label}-v`}>{m.max ? `${b.rough && m.check && !m.check.ok ? '~' : ''}${m.max}` : '—'}</Text>
                        {m.max && m.delta ? <Text variant="unit" style={{ color: deltaColor(t, m.delta), marginLeft: 4 }}>{fmtDelta(m.delta)}</Text> : null}
                        {b.rough && m.check ? <Text variant="caption" tone="muted" style={{ marginLeft: 8, ...(m.check.ok ? { color: c.text } : null) }} testID={`max-${m.label}-check`}>{m.check.ok ? 'Confirmed ✓' : `${m.check.n} of ${m.check.of} sets`}</Text> : null}
                      </View>
                    </View>
                  ))}
                </View>
                {b.rough ? <Text variant="caption" tone="muted" style={{ marginTop: t.space.md }} testID="rough-note">A lift is confirmed after 2 heavy sets (RPE 7+, 5 reps or fewer). Until then its max won’t go up and attempts stay cautious.</Text> : null}
              </Card>
              {/* Readiness never changes a program you built, so it isn't asked or shown (PRD). */}
              {(coach.prog() || {}).own ? null : <Card style={b.rough ? null : { flex: 1 }} testID="ready-card">
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Cap>Readiness</Cap>
                  {b.ready ? <Text variant="caption" style={{ color: b.ready.word === 'Low' ? c.drop : c.text }}>{b.ready.word}</Text> : null}
                </View>
                {b.ready ? (
                  [['Sleep', b.ready.sl], ['Soreness', b.ready.so], ['Energy', b.ready.en]].map(([label, v]) => (
                    <View key={label} style={{ marginTop: t.space.sm }}>
                      <Text variant="label" style={{ color: c.textSoft, textTransform: 'none', letterSpacing: 0 }}>{label}</Text>
                      <Track value={v} style={{ marginTop: t.space.xs }} />
                    </View>
                  ))
                ) : (
                  <Text variant="caption" tone="muted" style={{ marginTop: t.space.sm }} testID="ready-none">Checked when you start a session</Text>
                )}
              </Card>}
            </View>

            <Card onPress={() => setPainOpen(true)} accessibilityLabel={`Body, pain check. ${b.painLine}`} testID="pain-row" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <Text variant="body">Body · pain check</Text>
              <Text variant="caption" tone="muted" numberOfLines={1} style={{ flexShrink: 1 }} testID="pain-row-text">{b.painLine} ›</Text>
            </Card>
          </>
        ) : null}

      </ScrollView>
      {painOpen ? <PainCheck coach={coach} store={store} onClose={() => setPainOpen(false)} /> : null}
      {life && life.kind === 'ask' && !askOff && !firstRun ? <MeetAskSheet coach={coach} store={store} today={td} meet={life.meet} own={!!life.own} onPage={openPage} onClose={() => setAskOff(true)} /> : null}
      {firstRun || setupOpen ? (
        <PlanSetup
          coach={coach}
          store={store}
          visible
          today={td}
          onClose={firstRun ? null : () => setSetupOpen(false)}
          onDone={async (a) => {
            // Workouts saved in the other unit (earlier ones, or an import in setup) convert first.
            if (a.unit !== coach.unit()) await store.setUnit(a.unit);
            await store.putProfile(setupPatch(coach, a, td));
            setSetupOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}
