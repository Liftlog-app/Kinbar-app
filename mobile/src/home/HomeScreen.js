import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../theme';
import { Button, Glow, Sheet, Text } from '../components';
import { useData, useStore } from '../data';
import { createCoach } from '../coach';
import { readyPatch } from '../workout/logic';
import { openFocus, openWorkoutDay } from '../workout/nav';
import { endWeekModel, endWeekPatch, heroModel, recentRecords, reopenWeekPatch, reportModel, tilesModel, weekModel } from './logic';
import { liftsModel, orbAnswer, orbAsk, orbChips, orbModel, READY_STEPS, SORE_LEVELS, SORE_SPOTS, sorePatch } from './orb';
import { Orb, useBob } from './OrbView';
import { useTabSpace } from '../navigation/GlassTabBar';

// Gains green / drops red (Nheil, 2026-12-04), for numbers and sparklines in dark mode.
const UP = '#3ecf6e';
const DOWN = '#ff4d4d';

// Skipping readiness lasts for the rest of the day while the app is open.
let readySkipDay = null;
let goalLaterDay = null;
export function resetHomeAsks() {
  readySkipDay = null;
  goalLaterDay = null;
}

// Home (orb, Nheil 2026-12-07): page one is the orb with one coach line. Tap it to ask a
// question (answered on the phone from your own workouts). Before you train it asks how
// you feel, after a hard workout whether anything is sore, and once, your weekly goal.
// Scroll down: Your lifts, Latest record, Coach report, This week. Start lives in Workout.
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
  const orb = safe(() => orbModel(coach, now()), { date: '', title: 'Hello.', line: '', empty: true });
  const hero = safe(() => heroModel(coach, now()), { kind: 'empty' });
  const live = hero.kind === 'live';
  const week = safe(() => weekModel(coach), { W: 1, label: 'This week', count: 0, planned: 0, days: [], streak: 0, vol: 0, mins: 0 });
  const goal = (data.profile && data.profile.weekGoal) || week.planned;
  const ew = safe(() => endWeekModel(coach, week.W), null);
  const prs = safe(() => recentRecords(coach), []);
  const tiles = safe(() => tilesModel(coach), { report: { RW: 1, label: '' }, program: '', history: '', body: '' });
  const lifts = safe(() => liftsModel(coach), { lifts: [], month: { up: 0, of: 0 } });
  const chips = safe(() => orbChips(coach), []);
  const ask = safe(() => orbAsk(coach, { readySkipped: readySkipDay === td, goalLater: goalLaterDay === td }), null);

  const [armed, setArmed] = useState(false);
  const [ewMsg, setEwMsg] = useState('');
  const [reportW, setReportW] = useState(null);
  // mode: 'rest' (coach line or a question from the orb), 'chips', or 'answer'.
  const [mode, setMode] = useState('rest');
  const [chip, setChip] = useState(null);
  const [, bump] = useState(0);

  // Live clock while a workout runs.
  useEffect(() => {
    if (!live) return undefined;
    const h = setInterval(() => bump((n) => n + 1), 1000);
    return () => clearInterval(h);
  }, [live]);

  function openDay(k, focus) {
    openWorkoutDay(k);
    if (focus) openFocus();
    nav.navigate('Workout');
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
  const tapOrb = () => {
    setMode(mode === 'rest' ? 'chips' : 'rest');
    setChip(null);
  };
  const pick = (c) => {
    setChip(c);
    setMode('answer');
  };
  let answer = null;
  if (mode === 'answer' && chip) answer = safe(() => orbAnswer(coach, chip), { title: 'I could not work that out.', body: '' });

  // Smooth scroll: the orb page lifts, shrinks and fades as you scroll; each section below
  // fades and slides in as it comes into view. Native driver only.
  const { height: screenH } = useWindowDimensions();
  const scrollY = useRef(new Animated.Value(0)).current;
  const onScroll = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }), [scrollY]);
  const pageH = Math.max(560, screenH);
  const bob = useBob();
  const open = mode !== 'rest';
  const orbSize = 300;
  const latest = prs[0];
  const green = t.mode === 'dark' ? UP : t.colors.ok;
  const red = t.mode === 'dark' ? DOWN : t.colors.danger;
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
            top: 0,
            height: pageH,
            opacity: scrollY.interpolate({ inputRange: [0, pageH * 0.8], outputRange: [1, 0], extrapolate: 'clamp' }),
          }}
        >
          {/* White only on Home (Nheil, 2026-12-09: no red). */}
          <Glow color={t.colors.text} inner={t.mode === 'dark' ? 0.5 : 0.2} mid={t.mode === 'dark' ? 0.16 : 0.06} midAt={0.42} fade={0.7} cy={0.4} breathe />
        </Animated.View>
      ) : null}
      <Animated.ScrollView
        testID="screen-Home"
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: t.space.xxl * 2 + tabSpace }}
      >
        <Text variant="hero" accessibilityRole="header" style={{ position: 'absolute', opacity: 0, height: 1 }}>Home</Text>

        {/* Page one: the orb. */}
        <Animated.View
          testID="orb-page"
          style={{
            height: pageH,
            paddingTop: insets.top + t.space.lg,
            paddingHorizontal: t.space.xl,
            opacity: scrollY.interpolate({ inputRange: [0, pageH * 0.6], outputRange: [1, 0], extrapolate: 'clamp' }),
            transform: [
              { translateY: scrollY.interpolate({ inputRange: [0, pageH], outputRange: [0, pageH * 0.3], extrapolate: 'clamp' }) },
              { scale: scrollY.interpolate({ inputRange: [0, pageH], outputRange: [1, 0.92], extrapolate: 'clamp' }) },
            ],
          }}
        >
          <Text variant="eyebrow" tone="muted" testID="orb-date">{orb.date}</Text>
          {broken ? (
            <Text tone="danger" testID="home-broken" style={{ marginTop: t.space.md }}>
              Part of your saved program couldn't be read, so some of Home is hidden. Your workouts are safe. Open Program to check it.
            </Text>
          ) : null}
          <Pressable
            onPress={tapOrb}
            accessibilityRole="button"
            accessibilityLabel={open ? 'Close questions' : 'Ask Kinbar'}
            testID="orb"
            style={{ alignSelf: 'center', marginTop: open ? 0 : t.space.xl, height: open ? orbSize * 0.62 : orbSize, width: orbSize, alignItems: 'center', justifyContent: 'center' }}
          >
            <View style={{ transform: [{ scale: open ? 0.62 : 1 }] }}>
              <Orb size={orbSize} color={t.colors.text} tinted={false} light={t.mode !== 'dark'} halo={t.mode === 'dark' ? 1 : 0.5} />
            </View>
          </Pressable>

          <View style={{ flex: 1, justifyContent: open ? 'flex-start' : 'flex-end', paddingBottom: tabSpace + 96 }}>
            {mode === 'chips' ? (
              <ChipsPanel chips={chips} onPick={pick} onClose={tapOrb} />
            ) : mode === 'answer' && answer ? (
              <AnswerPanel
                chip={chip}
                a={answer}
                onOpen={(k) => openDay(k)}
                onHistory={() => nav.navigate('History')}
                onBack={() => setMode('chips')}
              />
            ) : ask ? (
              <AskPanel
                key={ask.kind}
                ask={ask}
                onReady={async (r) => {
                  const patch = readyPatch(td, r);
                  if (patch) await store.putProfile(patch);
                }}
                onReadySkip={() => {
                  readySkipDay = td;
                  bump((n) => n + 1);
                }}
                onSore={async (keys, lvl) => store.putProfile(sorePatch(coach, ask.id, keys, lvl))}
                onGoal={async (n) => (n ? store.putProfile({ weekGoal: n }) : store.putProfile({ goalAsked: true }))}
                onGoalLater={() => {
                  goalLaterDay = td;
                  bump((n) => n + 1);
                }}
              />
            ) : (
              <View style={{ gap: t.space.md }} testID="orb-rest">
                <Text variant="hero" style={{ fontSize: 40, lineHeight: 46 }} testID="orb-title">{orb.title}</Text>
                <Text tone="muted" style={{ fontSize: 17, lineHeight: 24 }} testID="orb-line">{orb.line}</Text>
                {live ? (
                  <>
                    <Text tone="muted" testID="hero-live">
                      {coach.mmss(hero.age / 1000)} · {hero.sets} sets logged
                    </Text>
                    <Pill label="Continue workout" solid icon="play" onPress={() => openDay(hero.k, true)} testID="hero-continue" />
                  </>
                ) : orb.empty ? (
                  <Pill label="Build your program" solid onPress={() => nav.navigate('Program')} testID="hero-build" />
                ) : null}
              </View>
            )}
          </View>

          {/* Glass ↓ arrow: bobs gently and fades once you scroll. */}
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              alignSelf: 'center',
              bottom: tabSpace + 24,
              opacity: open ? 0 : scrollY.interpolate({ inputRange: [0, 80], outputRange: [1, 0], extrapolate: 'clamp' }),
              transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, 6] }) }],
            }}
          >
            <View
              testID="orb-arrow"
              style={{
                width: 48,
                height: 48,
                borderRadius: 24,
                borderWidth: 1,
                borderColor: t.mode === 'dark' ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.14)',
                backgroundColor: t.mode === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.03)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="arrow-down" size={20} color={t.colors.text} />
            </View>
          </Animated.View>
        </Animated.View>

        <View style={{ paddingHorizontal: t.space.xl }}>
          {lifts.lifts.length ? (
            <Reveal scrollY={scrollY} screenH={screenH} testID="lifts-card" first>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <Text variant="eyebrow" tone="muted">Your lifts · 3 months</Text>
                <Text variant="caption" tone="muted">most trained</Text>
              </View>
              <View style={{ marginTop: t.space.sm }}>
                {lifts.lifts.map((l) => {
                  const c = l.dir === 'up' ? green : l.dir === 'down' ? red : t.colors.textMuted;
                  return (
                    <View
                      key={l.n}
                      testID={`lift-${l.n}`}
                      accessible
                      accessibilityLabel={`${l.n}, best estimate ${l.best} ${coach.unit()}, ${l.change > 0 ? 'up' : l.change < 0 ? 'down' : 'no change'} ${Math.abs(l.change)} in 3 months`}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingVertical: 14, borderBottomWidth: 1, borderColor: t.colors.border }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 18 }} numberOfLines={1}>{l.n}</Text>
                        <Text variant="caption" tone="muted">best est. {l.best} {coach.unit()}</Text>
                      </View>
                      <Spark pts={l.pts} color={c} />
                      <Text variant="name" style={{ width: 56, textAlign: 'right', color: c }} testID={`lift-change-${l.n}`}>
                        {l.change > 0 ? '+' + l.change : l.change < 0 ? '−' + -l.change : '0'}
                      </Text>
                    </View>
                  );
                })}
              </View>
              {lifts.month.of ? (
                <Text tone="muted" style={{ marginTop: t.space.md }} testID="lifts-month">
                  {lifts.month.up} of {lifts.month.of} lifts went up this month
                </Text>
              ) : null}
            </Reveal>
          ) : null}

          <Reveal scrollY={scrollY} screenH={screenH} testID="records-card" first={!lifts.lifts.length}>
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
                <Text variant="name" style={{ fontSize: 24, lineHeight: 30, color: green }}>+{latest.pct}%</Text>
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
              <Text variant="eyebrow" tone="muted">Coach report</Text>
              <Text numberOfLines={1} style={{ flex: 1, textAlign: 'right' }}>{tiles.report.label} →</Text>
            </Pressable>
          </Reveal>

          <Reveal scrollY={scrollY} screenH={screenH} testID="week-card">
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text variant="eyebrow" tone="muted">{week.label}</Text>
              <Text variant="caption" tone="muted" testID="week-count">
                {week.count}
                {goal ? ' of ' + goal : ''} workouts
              </Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: t.space.lg }} accessibilityRole="summary">
              {week.days.map((d) => (
                <View
                  key={d.date}
                  accessible
                  accessibilityLabel={`${d.date}${d.dots.length ? `, ${d.dots.length} workout${d.dots.length > 1 ? 's' : ''}` : ''}`}
                  style={{ width: 40, alignItems: 'center', gap: t.space.sm, opacity: d.future ? 0.6 : 1 }}
                >
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      backgroundColor: t.colors.surfaceAlt,
                      borderWidth: d.today ? 1 : 0,
                      borderColor: t.colors.text,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <View testID={`wk-dot-${d.date}`} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dayDot(d), opacity: d.today || d.dots.length ? 1 : 0 }} />
                  </View>
                  <Text variant="eyebrow" tone={d.today ? 'default' : 'muted'}>{d.letter}</Text>
                </View>
              ))}
            </View>
            {week.streak ? (
              <Text tone="muted" style={{ marginTop: t.space.lg }}>
                <Text testID="streak" tone="muted">{String(week.streak)}</Text>-week streak
              </Text>
            ) : null}
            <View style={{ marginTop: t.space.sm, gap: t.space.xs }}>
              {ewMsg ? <Text variant="caption" tone="muted" accessibilityLiveRegion="polite" testID="ew-msg">{ewMsg}</Text> : null}
              {!ew ? null : live ? (
                <Text variant="caption" tone="muted">Finish your workout to end the week.</Text>
              ) : (
                <LinkText label={armed ? ew.armedLabel : ew.endLabel} danger={armed} onPress={endWeek} testID="end-week" />
              )}
              {ew && ew.undo ? <LinkText label={ew.undo.label} onPress={() => reopen(ew.undo.W)} testID="undo-week" /> : null}
            </View>
          </Reveal>
        </View>

        <ReportSheet coach={coach} RW={reportW} onClose={() => setReportW(null)} onMove={setReportW} />
      </Animated.ScrollView>
    </View>
  );
}

// Tiny line chart of a lift's best estimated 1RM, the last point marked.
function Spark({ pts, color, w = 84, h = 28 }) {
  if (!pts || pts.length < 2) return <View style={{ width: w, height: h }} />;
  const lo = Math.min(...pts);
  const hi = Math.max(...pts);
  const span = hi - lo || 1;
  const xy = pts.map((v, i) => [(i / (pts.length - 1)) * (w - 6) + 2, h - 3 - ((v - lo) / span) * (h - 6)]);
  const [lx, ly] = xy[xy.length - 1];
  return (
    <Svg width={w} height={h}>
      <Polyline points={xy.map((p) => p.join(',')).join(' ')} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <Circle cx={lx} cy={ly} r={3} fill={color} />
    </Svg>
  );
}

// Pill button: solid white (the main choice) or a hairline outline.
function Pill({ label, onPress, solid, icon, testID, style, small }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => [
        {
          minHeight: small ? t.tap : 52,
          borderRadius: 999,
          paddingHorizontal: t.space.lg,
          flexDirection: 'row',
          gap: t.space.sm,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: solid ? t.colors.primary : 'transparent',
          borderWidth: solid ? 0 : 1,
          borderColor: t.mode === 'dark' ? 'rgba(255,255,255,0.24)' : 'rgba(0,0,0,0.18)',
          opacity: pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      {icon ? <Ionicons name={icon} size={16} color={solid ? t.colors.onPrimary : t.colors.text} /> : null}
      <Text variant="bodyStrong" style={{ color: solid ? t.colors.onPrimary : t.colors.text }}>{label}</Text>
    </Pressable>
  );
}

function ChipsPanel({ chips, onPick, onClose }) {
  const t = useTheme();
  return (
    <View style={{ gap: t.space.sm }} testID="orb-chips">
      <Text variant="eyebrow" tone="muted" style={{ marginBottom: t.space.xs }}>Ask Kinbar</Text>
      {chips.length ? (
        chips.map((c) => (
          <Pressable
            key={c.id}
            onPress={() => onPick(c)}
            accessibilityRole="button"
            accessibilityLabel={c.label}
            testID={`chip-${c.id}`}
            style={({ pressed }) => ({
              minHeight: 52,
              borderRadius: 26,
              borderWidth: 1,
              borderColor: t.mode === 'dark' ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.14)',
              paddingHorizontal: 20,
              flexDirection: 'row',
              alignItems: 'center',
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Text style={{ fontSize: 17, flex: 1 }} numberOfLines={1}>{c.label}</Text>
          </Pressable>
        ))
      ) : (
        <Text tone="muted">Log a workout and I will have answers for you.</Text>
      )}
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" testID="orb-close" style={{ minHeight: t.tap, justifyContent: 'center', alignSelf: 'center' }}>
        <Text tone="muted">Close ✕</Text>
      </Pressable>
    </View>
  );
}

function AnswerPanel({ chip, a, onOpen, onHistory, onBack }) {
  const t = useTheme();
  return (
    <View style={{ gap: t.space.md }} testID="orb-answer">
      <Text tone="muted" style={{ textAlign: 'right' }} testID="orb-q">{chip.label}</Text>
      <Text variant="hero" style={{ fontSize: 28, lineHeight: 33 }} testID="orb-a">{a.title}</Text>
      {a.body ? <Text tone="muted" testID="orb-a-body">{a.body}</Text> : null}
      {a.rows && a.rows.length ? (
        <View>
          {a.rows.map((r) => (
            <View key={r.k} style={{ flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderColor: t.colors.border }} testID={`orb-row-${r.k}`}>
              <Text style={{ flex: 1 }}>{r.k}</Text>
              <Text tone={r.low ? 'muted' : 'default'}>{r.v}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {a.action ? <Pill label={a.action.label} solid icon="play" onPress={() => onOpen(a.action.k)} testID="orb-open" style={{ marginTop: t.space.md }} /> : null}
      {a.history ? <Pill label="Open History" onPress={onHistory} testID="orb-history" style={{ marginTop: t.space.sm }} /> : null}
      <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Ask something else" testID="orb-back" style={{ minHeight: t.tap, justifyContent: 'center', alignSelf: 'center' }}>
        <Text tone="muted">Ask something else</Text>
      </Pressable>
    </View>
  );
}

// What the orb asks: readiness (3 steps), anything sore (spot → side → how bad), weekly goal.
function AskPanel({ ask, onReady, onReadySkip, onSore, onGoal, onGoalLater }) {
  const t = useTheme();
  const [step, setStep] = useState(0);
  const [vals, setVals] = useState({});
  const [spot, setSpot] = useState(null);
  const [keys, setKeys] = useState(null);
  const row = { flexDirection: 'row', gap: t.space.sm, marginTop: t.space.lg };
  if (ask.kind === 'ready') {
    const s = READY_STEPS[step];
    return (
      <View testID="ask-ready">
        <Text variant="eyebrow" tone="muted" testID="ask-step">Before you train · {step + 1} of 3</Text>
        <Text variant="hero" style={{ fontSize: 36, lineHeight: 42, marginTop: t.space.sm }} testID="ask-q">{s.q}</Text>
        <View style={row}>
          {s.a.map(([label, v], i) => (
            <Pill
              key={label}
              label={label}
              solid={i === 1}
              style={{ flex: 1, paddingHorizontal: t.space.sm }}
              testID={`ready-${s.f}-${v}`}
              onPress={() => {
                const next = { ...vals, [s.f]: v };
                setVals(next);
                if (step < READY_STEPS.length - 1) setStep(step + 1);
                else onReady(next);
              }}
            />
          ))}
        </View>
        <Pressable onPress={onReadySkip} accessibilityRole="button" accessibilityLabel="Skip" testID="ready-skip" style={{ minHeight: t.tap, justifyContent: 'center', marginTop: t.space.sm }}>
          <Text tone="muted">Kinbar sets today's targets from this. <Text style={{ textDecorationLine: 'underline' }} tone="muted">Skip</Text></Text>
        </Pressable>
      </View>
    );
  }
  if (ask.kind === 'goal') {
    return (
      <View testID="ask-goal">
        <Text variant="eyebrow" tone="muted">Your goal</Text>
        <Text variant="hero" style={{ fontSize: 32, lineHeight: 38, marginTop: t.space.sm }}>How many days a week do you want to train?</Text>
        <View style={row}>
          {[2, 3, 4, 5, 6].map((n) => (
            <Pill key={n} label={String(n)} solid={n === ask.dflt} small style={{ flex: 1, paddingHorizontal: 0 }} testID={`goal-${n}`} onPress={() => onGoal(n)} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: t.space.xl, marginTop: t.space.sm }}>
          <LinkText label="Later" onPress={onGoalLater} testID="goal-later" />
          <LinkText label="Don't ask" onPress={() => onGoal(0)} testID="goal-skip" />
        </View>
      </View>
    );
  }
  // sore
  const area = spot && SORE_SPOTS.find((x) => x[0] === spot);
  return (
    <View testID="ask-sore">
      <Text variant="eyebrow" tone="muted">After {ask.dn}</Text>
      {!spot ? (
        <>
          <Text variant="hero" style={{ fontSize: 36, lineHeight: 42, marginTop: t.space.sm }}>Anything sore?</Text>
          {step === 0 ? (
            <View style={row}>
              <Pill label="All good" solid style={{ flex: 1 }} testID="sore-no" onPress={() => onSore([], 0)} />
              <Pill label="Yes" style={{ flex: 1 }} testID="sore-yes" onPress={() => setStep(1)} />
            </View>
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm, marginTop: t.space.lg }}>
              {SORE_SPOTS.map(([k, label]) => (
                <Pill key={k} label={label} small testID={`sore-${k}`} onPress={() => setSpot(k)} />
              ))}
            </View>
          )}
        </>
      ) : area[2] && !keys ? (
        <>
          <Text variant="hero" style={{ fontSize: 36, lineHeight: 42, marginTop: t.space.sm }}>Which {area[1].toLowerCase()}?</Text>
          <View style={row}>
            <Pill label="Left" style={{ flex: 1 }} testID="sore-L" onPress={() => setKeys([spot + '-L'])} />
            <Pill label="Right" style={{ flex: 1 }} testID="sore-R" onPress={() => setKeys([spot + '-R'])} />
            <Pill label="Both" style={{ flex: 1 }} testID="sore-B" onPress={() => setKeys([spot + '-L', spot + '-R'])} />
          </View>
        </>
      ) : (
        <>
          <Text variant="hero" style={{ fontSize: 36, lineHeight: 42, marginTop: t.space.sm }}>How bad?</Text>
          <View style={row}>
            {SORE_LEVELS.map(([label, lvl]) => (
              <Pill key={lvl} label={label} style={{ flex: 1, paddingHorizontal: t.space.sm }} testID={`sore-lvl-${lvl}`} onPress={() => onSore(keys || [spot], lvl)} />
            ))}
          </View>
          <Text variant="caption" tone="muted" style={{ marginTop: t.space.md }}>
            Kinbar swaps lifts that load it. This is a training aid, not medical advice. Sharp pain, swelling, numbness, or pain that lasts more than about 2 weeks: see a doctor or physical therapist.
          </Text>
        </>
      )}
    </View>
  );
}

// A section below the hero: a wide gap above, and it fades and slides up as it scrolls in.
// Sections already on screen at the start show fully.
function Reveal({ scrollY, screenH, children, testID, first }) {
  const t = useTheme();
  const [y, setY] = useState(0);
  const start = y - screenH; // scroll offset where the section's top reaches the bottom edge
  return (
    <Animated.View
      testID={testID}
      onLayout={(e) => setY(e.nativeEvent.layout.y)}
      style={{
        marginTop: first ? t.space.xl : t.space.xxl * 2,
        opacity: scrollY.interpolate({ inputRange: [start, start + 140], outputRange: [0, 1], extrapolate: 'clamp' }),
        transform: [{ translateY: scrollY.interpolate({ inputRange: [start, start + 140], outputRange: [28, 0], extrapolate: 'clamp' }) }],
      }}
    >
      {children}
    </Animated.View>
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
