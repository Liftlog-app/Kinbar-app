import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../theme';
import { Button, Glow, Sheet, Text } from '../components';
import { useData, useStore } from '../data';
import { createCoach } from '../coach';
import { startWorkout, todayWeek } from '../workout/logic';
import { openFocus, openWorkoutDay } from '../workout/nav';
import { blockModel, endWeekModel, endWeekPatch, heroModel, recentRecords, reopenWeekPatch, reportModel, tilesModel, weekModel } from './logic';
import { useTabSpace } from '../navigation/GlassTabBar';

const BLOCK_COLORS = ['#2a63d4', '#d8342c', '#e0a800', '#596170'];

// Home tab (rebuild step S9, Open style 2026-12-02): today's workout as a tall hero with
// the day's glow, the week as dots, workouts and streak with End week / Undo, the 15-week
// plan bar, the latest record (opens History, where all records live) and the coach report.
export function HomeScreen({ now = () => Date.now() }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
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

  // focus: open the workout in focus mode (Continue), not the overview (Preview).
  function goWorkout(k, focus) {
    openWorkoutDay(k);
    if (focus) openFocus();
    nav.navigate('Workout');
  }
  async function startNow(k) {
    coach.set({ view: { date: td, k, W: todayWeek(coach, td, k) } });
    openFocus({ countdown: true, page: 0 });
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

  // Smooth scroll (Nheil, 2026-12-02): the hero lifts a little faster than the page, shrinks and fades,
  // and each section below fades and slides in as it comes into view. Native driver only.
  const { height: screenH } = useWindowDimensions();
  const scrollY = useRef(new Animated.Value(0)).current;
  const onScroll = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }), [scrollY]);
  const heroH = Math.max(480, Math.round(screenH * 0.72));
  const latest = prs[0];
  // Today's dot is always the text colour (white in dark, black in light), never a plate colour.
  const dayDot = (d) => (d.today ? t.colors.text : d.dots.length ? d.dots[0] : t.colors.border);

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.bg }}>
      {/* The plate-colour glow only shows while a workout is live (Nheil, 2026-12-06). */}
      {live ? (
        <Animated.View
          pointerEvents="none"
          testID="hero-glow"
          style={{
            position: 'absolute',
            left: -120,
            right: -120,
            top: heroH * 0.15,
            height: heroH,
            opacity: scrollY.interpolate({ inputRange: [0, heroH * 0.8], outputRange: [1, 0], extrapolate: 'clamp' }),
            transform: [{ translateY: scrollY.interpolate({ inputRange: [0, heroH], outputRange: [0, -heroH * 0.35], extrapolate: 'clamp' }) }],
          }}
        >
          <Glow color={hero.color} inner={t.mode === 'dark' ? 0.6 : 0.25} mid={t.mode === 'dark' ? 0.2 : 0.08} midAt={0.42} fade={0.7} cy={0.55} breathe />
        </Animated.View>
      ) : null}
      <Animated.ScrollView
        testID="screen-Home"
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: t.space.xl, paddingTop: insets.top + t.space.lg, paddingBottom: t.space.xxl * 2 + tabSpace }}
      >
        <Text variant="hero" accessibilityRole="header" style={{ position: 'absolute', opacity: 0, height: 1 }}>Home</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }} accessibilityRole="summary">
          {week.days.map((d) => (
            <View
              key={d.date}
              accessible
              accessibilityLabel={`${d.date}${d.dots.length ? `, ${d.dots.length} workout${d.dots.length > 1 ? 's' : ''}` : ''}`}
              style={{ width: 40, alignItems: 'center', gap: t.space.sm, opacity: d.future ? 0.6 : 1 }}
            >
              <Text variant="eyebrow" tone={d.today ? 'default' : 'muted'}>{d.letter}</Text>
              <View testID={`wk-dot-${d.date}`} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dayDot(d) }} />
            </View>
          ))}
        </View>

        {broken ? (
          <Text tone="danger" testID="home-broken" style={{ marginTop: t.space.xl }}>
            Part of your saved program couldn't be read, so some of Home is hidden. Your workouts are safe. Open Program to check it.
          </Text>
        ) : null}

        <Animated.View
          style={{
            minHeight: heroH - insets.top - 40,
            justifyContent: 'flex-end',
            paddingBottom: t.space.xxl,
            opacity: scrollY.interpolate({ inputRange: [0, heroH * 0.55], outputRange: [1, 0], extrapolate: 'clamp' }),
            transform: [
              { translateY: scrollY.interpolate({ inputRange: [0, heroH], outputRange: [0, -40], extrapolate: 'clamp' }) },
              { scale: scrollY.interpolate({ inputRange: [0, heroH], outputRange: [1, 0.94], extrapolate: 'clamp' }) },
            ],
          }}
        >
          <Hero coach={coach} hero={hero} onStart={startNow} onGo={goWorkout} onProgram={() => nav.navigate('Program')} />
        </Animated.View>

        <Reveal scrollY={scrollY} screenH={screenH} testID="week-card">
          <Text variant="eyebrow" tone="muted" testID="week-count">
            {week.label} · {week.count}
            {week.planned ? ' of ' + week.planned : ''} workouts
          </Text>
          <View style={{ flexDirection: 'row', marginTop: t.space.lg }}>
            <BigStat value={String(week.count)} of={week.planned ? '/' + week.planned : ''} label="Workouts" />
            <BigStat value={String(week.streak)} label="Week streak" testID="streak" />
          </View>
          <View style={{ marginTop: t.space.md, gap: t.space.xs }}>
            {ewMsg ? <Text variant="caption" tone="muted" accessibilityLiveRegion="polite" testID="ew-msg">{ewMsg}</Text> : null}
            {!ew ? null : live ? (
              <Text variant="caption" tone="muted">Finish your workout to end the week.</Text>
            ) : (
              <LinkText label={armed ? ew.armedLabel : ew.endLabel} danger={armed} onPress={endWeek} testID="end-week" />
            )}
            {ew && ew.undo ? <LinkText label={ew.undo.label} onPress={() => reopen(ew.undo.W)} testID="undo-week" /> : null}
          </View>
        </Reveal>

        {block ? (
          <Reveal scrollY={scrollY} screenH={screenH} testID="block-card">
            <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center', height: 16 }} accessible accessibilityLabel={`Week ${block.wk} of 15, ${block.phase}`}>
              {block.bars.map((b, i) => (
                <View
                  key={i}
                  style={{
                    flex: 1,
                    height: b.state === 'now' ? 14 : 8,
                    borderRadius: 2,
                    backgroundColor: BLOCK_COLORS[b.blk] || t.colors.border,
                    opacity: b.state === 'next' ? 0.3 : 1,
                  }}
                />
              ))}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: t.space.md }}>
              <Text variant="eyebrow" tone="muted">Block · Week {block.wk} of 15</Text>
              <Text variant="eyebrow" tone="muted">{block.phase}</Text>
            </View>
          </Reveal>
        ) : null}

        <Reveal scrollY={scrollY} screenH={screenH} testID="records-card">
          <Text variant="eyebrow" tone="muted">Latest record</Text>
          {latest ? (
            <Pressable
              onPress={() => nav.navigate('History')}
              accessibilityRole="button"
              accessibilityLabel={`${latest.n}, up ${latest.pct} percent. See all records in History`}
              testID={`pr-${latest.n}`}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'flex-end', gap: t.space.md, marginTop: t.space.md, minHeight: t.tap, opacity: pressed ? 0.6 : 1 })}
            >
              <View style={{ flex: 1, gap: t.space.xs }}>
                <Text variant="name" style={{ fontSize: 24, lineHeight: 30 }}>{latest.n}</Text>
                <Text variant="eyebrow" tone="muted">{latest.when} · est. 1RM {latest.est} {coach.unit()}</Text>
              </View>
              <Text variant="name" style={{ fontSize: 24, lineHeight: 30, color: t.colors.ok }}>+{latest.pct}%</Text>
              <Ionicons name="chevron-forward" size={18} color={t.colors.hint} style={{ marginBottom: 6 }} />
            </Pressable>
          ) : (
            <Text tone="muted" style={{ marginTop: t.space.md }}>No new records in the last 3 weeks yet. They show up here when a lift beats its best.</Text>
          )}
        </Reveal>

        <Reveal scrollY={scrollY} screenH={screenH}>
          <Pressable
            onPress={() => setReportW(tiles.report.RW)}
            accessibilityRole="button"
            accessibilityLabel={`Coach report, ${tiles.report.label}`}
            testID="tile-report"
            style={({ pressed }) => ({ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: t.space.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: t.colors.border, opacity: pressed ? 0.6 : 1 })}
          >
            <Text variant="name" numberOfLines={1}>Coach report</Text>
            <Text variant="eyebrow" tone="muted" numberOfLines={1} style={{ flex: 1, textAlign: 'right' }}>{tiles.report.label} →</Text>
          </Pressable>
        </Reveal>

        <ReportSheet coach={coach} RW={reportW} onClose={() => setReportW(null)} onMove={setReportW} />
      </Animated.ScrollView>
    </View>
  );
}

// "#d8342c" + alpha → "#d8342cRR". Other colour formats pass through.
function alpha(c, a) {
  if (!/^#[0-9a-f]{6}$/i.test(c || '')) return c;
  return c + Math.round(a * 255).toString(16).padStart(2, '0');
}

// A section below the hero: a wide gap above, and it fades and slides up as it scrolls in.
// Sections already on screen at the start show fully.
function Reveal({ scrollY, screenH, children, testID }) {
  const t = useTheme();
  const [y, setY] = useState(0);
  const start = y - screenH; // scroll offset where the section's top reaches the bottom edge
  return (
    <Animated.View
      testID={testID}
      onLayout={(e) => setY(e.nativeEvent.layout.y)}
      style={{
        marginTop: t.space.xxl * 2,
        opacity: scrollY.interpolate({ inputRange: [start, start + 140], outputRange: [0, 1], extrapolate: 'clamp' }),
        transform: [{ translateY: scrollY.interpolate({ inputRange: [start, start + 140], outputRange: [28, 0], extrapolate: 'clamp' }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

function BigStat({ value, of = '', label, testID }) {
  return (
    <View style={{ flex: 1 }}>
      <Text>
        <Text variant="hero" style={{ fontSize: 40, lineHeight: 46 }} testID={testID}>{value}</Text>
        {of ? <Text variant="name" tone="muted">{of}</Text> : null}
      </Text>
      <Text variant="eyebrow" tone="muted">{label}</Text>
    </View>
  );
}

function LinkText({ label, onPress, danger, testID }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      hitSlop={4}
      style={({ pressed }) => ({ minHeight: t.tap, justifyContent: 'center', alignSelf: 'flex-start', opacity: pressed ? 0.6 : 1 })}
    >
      <Text variant="eyebrow" style={{ color: danger ? t.colors.danger : t.colors.text }}>{label}</Text>
    </Pressable>
  );
}

// Today's workout, Open style: no box, the day's colour glows behind it (see HomeScreen),
// a small capital eyebrow, a very big name and a round white play button.
function Hero({ coach, hero, onStart, onGo, onProgram }) {
  const t = useTheme();
  if (hero.kind === 'empty') {
    return (
      <View testID="hero" style={{ gap: t.space.md }}>
        <Text variant="eyebrow" tone="muted">Today</Text>
        <Text variant="hero">No days in your program yet</Text>
        <Button label="Build your program" onPress={onProgram} style={{ borderRadius: t.radius.pill }} />
      </View>
    );
  }
  const big = { fontSize: 72, lineHeight: 74, letterSpacing: -1.5, textTransform: 'uppercase' };
  const eyebrow = (text, testID) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.sm }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: hero.color, boxShadow: `0 0 10px ${alpha(hero.color, 0.9)}` }} />
      <Text variant="eyebrow" tone="muted" testID={testID} style={{ flex: 1 }}>{text}</Text>
    </View>
  );
  if (hero.kind === 'live') {
    return (
      <View testID="hero" style={{ gap: t.space.md }}>
        {eyebrow('Workout in progress')}
        <Text variant="hero" style={big} adjustsFontSizeToFit numberOfLines={2}>{hero.name}</Text>
        <Text tone="muted" testID="hero-live">
          {coach.mmss(hero.age / 1000)} · {hero.sets} sets logged
        </Text>
        <PlayRow label="Continue workout" onPress={() => onGo(hero.k, true)} color={hero.color} testID="hero-continue" />
      </View>
    );
  }
  return (
    <View testID="hero" style={{ gap: t.space.md }}>
      {eyebrow(hero.eyebrow, 'hero-eyebrow')}
      <Text variant="hero" style={big} adjustsFontSizeToFit numberOfLines={2}>{hero.name}</Text>
      <Text tone="muted" testID="hero-meta">{hero.meta}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: t.space.xl }}>
        <PlayRow label="Start workout" onPress={() => onStart(hero.k)} color={hero.color} testID="hero-start" />
        <LinkText label="Preview" onPress={() => onGo(hero.k)} testID="hero-preview" />
      </View>
      {hero.doneLine ? <Text tone="muted">{hero.doneLine}</Text> : null}
    </View>
  );
}

// Round white play button with its label beside it (Open's player button).
function PlayRow({ label, onPress, color, testID }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: t.space.md, opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}
    >
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: t.colors.primary, alignItems: 'center', justifyContent: 'center', boxShadow: `0 0 28px ${alpha(color, 0.6)}` }}>
        <Ionicons name="play" size={26} color={t.colors.onPrimary} style={{ marginLeft: 3 }} />
      </View>
      <Text variant="name" style={{ fontSize: 18 }}>{label}</Text>
    </Pressable>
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
