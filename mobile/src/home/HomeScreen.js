import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../theme';
import { Button, Cap, Card, GoButton, Num, Sheet, Text, Track, deltaColor, fmtDelta } from '../components';
import { useData, useStore } from '../data';
import { createCoach } from '../coach';
import { readyPatch } from '../workout/logic';
import { openFocus, openWorkoutDay } from '../workout/nav';
import { endWeekModel, endWeekPatch, heroModel, recentRecords, reopenWeekPatch, reportModel, tilesModel, weekModel } from './logic';
import { orbAsk, READY_STEPS, SORE_LEVELS, SORE_SPOTS, sorePatch } from './orb';
import { bentoModel } from './bento';
import { useTabSpace } from '../navigation/GlassTabBar';

// Skipping readiness lasts for the rest of the day while the app is open.
let readySkipDay = null;
let goalLaterDay = null;
export function resetHomeAsks() {
  readySkipDay = null;
  goalLaterDay = null;
}

// Home, bento look (Nheil, 2026-12-18/19; no orb, decided 2026-12-13). Top to bottom:
// today's session card with the one lime Start, the question Kinbar needs first
// (readiness before you train, sore after a hard day, weekly goal once), Est. total with
// DOTS / IPF GL, the last 30 days, est. maxes + readiness, the pain check row, then the
// latest record, coach report and This week (End week). Gains green, drops red.
export function HomeScreen({ now = () => Date.now() }) {
  const t = useTheme();
  const c = t.colors;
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
  const live = hero.kind === 'live';
  const week = safe(() => weekModel(coach), { W: 1, label: 'This week', count: 0, planned: 0, days: [], streak: 0, vol: 0, mins: 0 });
  const goal = (data.profile && data.profile.weekGoal) || week.planned;
  const ew = safe(() => endWeekModel(coach, week.W), null);
  const prs = safe(() => recentRecords(coach), []);
  const tiles = safe(() => tilesModel(coach), { report: { RW: 1, label: '' }, program: '', history: '', body: '' });
  const b = safe(() => bentoModel(coach), null);
  const [soreOpen, setSoreOpen] = useState(false);
  const autoAsk = safe(() => orbAsk(coach, { readySkipped: readySkipDay === td, goalLater: goalLaterDay === td }), null);
  const ask = soreOpen ? { kind: 'sore', id: `pain-${td}`, dn: 'today', manual: true } : autoAsk;

  const [armed, setArmed] = useState(false);
  const [ewMsg, setEwMsg] = useState('');
  const [reportW, setReportW] = useState(null);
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
  const latest = prs[0];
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
            Part of your saved program couldn't be read, so some of Home is hidden. Your workouts are safe. Open Program to check it.
          </Text>
        ) : null}

        {/* Today: the one lime button on Home. */}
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
              <Cap testID="hero-eyebrow">{hero.eyebrow}</Cap>
              <Text variant="title" style={{ marginTop: t.space.sm }} testID="orb-title">{hero.name}</Text>
              <Text variant="caption" tone="muted" style={{ marginTop: t.space.xs }} testID="hero-meta">{hero.meta}</Text>
              {hero.doneLine ? <Text variant="caption" tone="muted" style={{ marginTop: t.space.xs }}>{hero.doneLine}</Text> : null}
              <GoButton label="Start session" onPress={() => openDay(hero.k)} testID="hero-start" accessibilityHint="Opens today's workout" style={{ marginTop: t.space.lg }} />
            </>
          ) : (
            <>
              <Cap>Get started</Cap>
              <Text variant="title" style={{ marginTop: t.space.sm }} testID="orb-title">Set up your plan</Text>
              <Text variant="caption" tone="muted" style={{ marginTop: t.space.xs }}>Pick a program and Kinbar plans every session.</Text>
              <GoButton label="Build your program" icon={null} onPress={() => nav.navigate('Program')} testID="hero-build" style={{ marginTop: t.space.lg }} />
            </>
          )}
        </Card>

        {ask ? (
          <Card testID="ask-card">
            <AskPanel
              key={ask.kind + (ask.manual ? '-m' : '')}
              ask={ask}
              onReady={async (r) => {
                const patch = readyPatch(td, r);
                if (patch) await store.putProfile(patch);
              }}
              onReadySkip={() => {
                readySkipDay = td;
                bump((n) => n + 1);
              }}
              onSore={async (keys, lvl) => {
                setSoreOpen(false);
                const patch = sorePatch(coach, ask.id, keys, lvl);
                if (ask.manual) delete patch.soreAsk;
                await store.putProfile(patch);
              }}
              onGoal={async (n) => (n ? store.putProfile({ weekGoal: n }) : store.putProfile({ goalAsked: true }))}
              onGoalLater={() => {
                goalLaterDay = td;
                bump((n) => n + 1);
              }}
            />
          </Card>
        ) : null}

        {b ? (
          <>
            {/* One big card, then a stacked half card (alignment rules, 2026-12-19). */}
            <View style={{ flexDirection: 'row', gap: t.layout.between }}>
              <Card style={{ flex: 1.6, justifyContent: 'space-between' }} testID="total-card">
                <Cap>Est. total</Cap>
                <View style={{ marginTop: t.space.md }}>
                  <Num value={b.total != null ? String(b.total) : '—'} unit={b.total != null ? u : null} testID="total" />
                  <Text variant="label" style={{ marginTop: t.space.sm, textTransform: 'none', letterSpacing: 0, color: b.total != null ? deltaColor(t, b.totalDelta) : c.textMuted }} testID="total-delta">
                    {b.total != null ? `${fmtDelta(b.totalDelta, u)} in 30 days` : 'Log squat, bench and deadlift'}
                  </Text>
                </View>
              </Card>
              <Card style={{ flex: 1, gap: t.space.md }} testID="scores-card">
                <View>
                  <Cap>DOTS</Cap>
                  <Num size="stat" value={b.scores ? String(b.scores.dots) : '—'} delta={b.scores ? b.scores.dotsDelta : null} style={{ marginTop: t.space.xs }} testID="dots" />
                </View>
                <View style={{ borderTopWidth: 1, borderColor: c.border, paddingTop: t.space.md }}>
                  <Cap>IPF GL</Cap>
                  <Num size="stat" value={b.scores ? String(b.scores.gl) : '—'} delta={b.scores ? b.scores.glDelta : null} style={{ marginTop: t.space.xs }} testID="gl" />
                </View>
                {!b.scores ? <Text variant="label" tone="muted" style={{ textTransform: 'none', letterSpacing: 0 }}>Needs your bodyweight</Text> : null}
              </Card>
            </View>

            {/* Last 30 days + This week (End week lives here). */}
            <Card testID="week-card">
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Cap>Last 30 days</Cap>
                <Text variant="caption" style={{ color: c.textSoft }} testID="week-count">
                  {b.sessions30} sessions · {week.count}{goal ? ' of ' + goal : ''} this week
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
              {week.streak ? (
                <Text variant="caption" tone="muted" style={{ marginTop: t.space.md }}>
                  <Text variant="caption" testID="streak" tone="muted">{String(week.streak)}</Text>-week streak
                </Text>
              ) : null}
              <View style={{ marginTop: t.space.xs }}>
                {ewMsg ? <Text variant="caption" tone="muted" accessibilityLiveRegion="polite" testID="ew-msg">{ewMsg}</Text> : null}
                {!ew ? null : live ? (
                  <Text variant="caption" tone="muted">Finish your workout to end the week.</Text>
                ) : (
                  <LinkText label={armed ? ew.armedLabel : ew.endLabel} danger={armed} onPress={endWeek} testID="end-week" />
                )}
                {ew && ew.undo ? <LinkText label={ew.undo.label} onPress={() => reopen(ew.undo.W)} testID="undo-week" /> : null}
              </View>
            </Card>

            <View style={{ flexDirection: 'row', gap: t.layout.between }}>
              <Card style={{ flex: 1 }} testID="lifts-card">
                <Cap>Est. maxes · {u}</Cap>
                <View style={{ marginTop: t.space.xs }}>
                  {b.maxes.map((m) => (
                    <View
                      key={m.label}
                      testID={`max-${m.label}`}
                      accessible
                      accessibilityLabel={m.max ? `${m.label}, ${m.max} ${u}, ${m.delta > 0 ? 'up' : m.delta < 0 ? 'down' : 'no change'} ${Math.abs(m.delta || 0)} in 30 days` : `${m.label}, not logged yet`}
                      style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: t.space.sm }}
                    >
                      <Text variant="caption">{m.label}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                        <Text variant="stat">{m.max ? String(m.max) : '—'}</Text>
                        {m.max ? <Text variant="unit" style={{ color: deltaColor(t, m.delta), marginLeft: 4 }}>{fmtDelta(m.delta)}</Text> : null}
                      </View>
                    </View>
                  ))}
                </View>
              </Card>
              <Card style={{ flex: 1 }} testID="ready-card">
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
                  <Pressable
                    onPress={() => {
                      readySkipDay = null;
                      bump((n) => n + 1);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Check in before you train"
                    testID="ready-checkin"
                    style={{ minHeight: t.tap, justifyContent: 'center', marginTop: t.space.sm }}
                  >
                    <Text variant="caption" tone="muted">Not checked in today</Text>
                  </Pressable>
                )}
              </Card>
            </View>

            <Card onPress={() => setSoreOpen(!soreOpen)} accessibilityLabel={`Body, pain check. ${b.pain ? b.pain + ' spots logged' : 'Nothing logged'}`} testID="pain-row" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text variant="body">Body · pain check</Text>
              <Text variant="caption" tone="muted">{b.pain ? `${b.pain} spot${b.pain > 1 ? 's' : ''} logged` : 'Nothing logged'} ›</Text>
            </Card>
          </>
        ) : null}

        <Card testID="records-card">
          <Cap>Latest record</Cap>
          {latest ? (
            <Pressable
              onPress={() => nav.navigate('History')}
              accessibilityRole="button"
              accessibilityLabel={`${latest.n}, up ${latest.pct} percent. See all records in History`}
              testID={`pr-${latest.n}`}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'flex-end', gap: t.space.md, marginTop: t.space.sm, minHeight: t.tap, opacity: pressed ? 0.6 : 1 })}
            >
              <View style={{ flex: 1, gap: t.space.xs }}>
                <Text variant="heading">{latest.n}</Text>
                <Text variant="caption" tone="muted">{latest.when} · est. 1RM {latest.est} {u}</Text>
              </View>
              <Text variant="heading" style={{ color: c.gain }}>+{latest.pct}%</Text>
              <Ionicons name="chevron-forward" size={16} color={c.textMuted} style={{ marginBottom: 4 }} />
            </Pressable>
          ) : (
            <Text variant="caption" tone="muted" style={{ marginTop: t.space.sm }}>No new records in the last 3 weeks yet. They show up here when a lift beats its best.</Text>
          )}
        </Card>

        <Card onPress={() => setReportW(tiles.report.RW)} accessibilityLabel={`Coach report, ${tiles.report.label}`} testID="tile-report" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text variant="body">Coach report</Text>
          <Text variant="caption" tone="muted" numberOfLines={1} style={{ flexShrink: 1, marginLeft: t.space.md }}>{tiles.report.label} ›</Text>
        </Card>

        <ReportSheet coach={coach} RW={reportW} onClose={() => setReportW(null)} onMove={setReportW} />
      </ScrollView>
    </View>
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
        <Text variant="heading" style={{ marginTop: t.space.sm }} testID="ask-q">{s.q}</Text>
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
        <Text variant="heading" style={{ marginTop: t.space.sm }}>How many days a week do you want to train?</Text>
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
          <Text variant="heading" style={{ marginTop: t.space.sm }}>Anything sore?</Text>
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
          <Text variant="heading" style={{ marginTop: t.space.sm }}>Which {area[1].toLowerCase()}?</Text>
          <View style={row}>
            <Pill label="Left" style={{ flex: 1 }} testID="sore-L" onPress={() => setKeys([spot + '-L'])} />
            <Pill label="Right" style={{ flex: 1 }} testID="sore-R" onPress={() => setKeys([spot + '-R'])} />
            <Pill label="Both" style={{ flex: 1 }} testID="sore-B" onPress={() => setKeys([spot + '-L', spot + '-R'])} />
          </View>
        </>
      ) : (
        <>
          <Text variant="heading" style={{ marginTop: t.space.sm }}>How bad?</Text>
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
