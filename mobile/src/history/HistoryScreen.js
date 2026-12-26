import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { useTheme } from '../theme';
import { Cap, Card, Segmented, Sheet, Text, ToastIsland } from '../components';
import { useData, useStore } from '../data';
import { createCoach } from '../coach';
import { tap } from '../device/haptics';
import { useTabSpace } from '../navigation/GlassTabBar';
import { useToast } from '../workout/LiftOrder';
import { openWorkoutDay, openFocus } from '../workout/nav';
import { takeHistory } from './nav';
import { monthModel, prEvents, recordsModel, searchModel, shiftMonth, startMonth, workoutModel } from './logic';
import { appNow } from '../device/clock';

// History (S13) in the bento look (Nheil 2026-12-23, render bento-home/bento-history.png):
// month pill, three number cards, the calendar in a card (trained days are solid chalk
// circles, today a lime ring), then the month's workouts in one card. Records, a workout and
// Search use the same cards. Delete has Undo instead of a confirm.

// Gains green / drops red (Nheil, 2026-12-04); darker in light mode so they stay legible.
export function upDown(t) {
  const dark = t.mode === 'dark';
  return { up: dark ? '#3ecf6e' : '#1E7D45', down: dark ? '#ff4d4d' : '#C4231C' };
}

function IconBtn({ name, label, onPress, testID }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      hitSlop={4}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.surfaceAlt, opacity: pressed ? 0.6 : 1 })}
    >
      <Ionicons name={name} size={18} color={t.colors.text} />
    </Pressable>
  );
}

function LinkBtn({ label, onPress, testID }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      testID={testID}
      style={({ pressed }) => ({ minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end', opacity: pressed ? 0.6 : 1 })}
    >
      <Text variant="body">{label}</Text>
    </Pressable>
  );
}

function TopRow({ label, onBack, testID, children }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
      <Pressable
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel={`Back to ${label}`}
        testID={testID}
        hitSlop={8}
        style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', paddingRight: 12, opacity: pressed ? 0.6 : 1 })}
      >
        <Text variant="body" tone="muted">{`‹ ${label}`}</Text>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 16 }}>{children}</View>
    </View>
  );
}

// One number card: label above, number under it, small unit.
function StatCard({ v, u, k, color, testID }) {
  return (
    <Card style={{ flex: 1, padding: 12 }} testID={testID}>
      <Cap>{k}</Cap>
      <Text variant="number" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ marginTop: 4, ...(color ? { color } : null) }}>
        {v}
        {u ? <Text variant="unit" tone="muted">{` ${u}`}</Text> : null}
      </Text>
    </Card>
  );
}

function Spark({ pts, color, w = 140, h = 28 }) {
  if (!pts || pts.length < 2) return <View style={{ width: w, height: h }} />;
  const lo = Math.min(...pts);
  const hi = Math.max(...pts);
  const span = hi - lo || 1;
  const xy = pts.map((v, i) => [(i / (pts.length - 1)) * (w - 6) + 2, h - 3 - ((v - lo) / span) * (h - 6)]);
  const [lx, ly] = xy[xy.length - 1];
  return (
    <Svg width={w} height={h}>
      <Polyline points={xy.map((p) => p.join(',')).join(' ')} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
      <Circle cx={lx} cy={ly} r={2.5} fill={color} />
    </Svg>
  );
}

// "205 × 5" in light condensed figures; PR sets in gains green.
function SetText({ w, r, color, testID }) {
  const t = useTheme();
  return (
    <Text variant="bodyStrong" testID={testID} style={color ? { color } : null}>
      {w}
      <Text variant="caption" style={{ color: color || t.colors.textMuted }}>{' × '}</Text>
      {r}
    </Text>
  );
}

function Calendar({ mm, onDay }) {
  const t = useTheme();
  return (
    <Card accessibilityLabel={`${mm.name} ${mm.year} calendar`}>
      <View style={{ flexDirection: 'row' }}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => (
          <Text key={i} variant="eyebrow" tone="muted" style={{ width: `${100 / 7}%`, textAlign: 'center', opacity: 0.6, fontSize: 12 }} accessible={false}>
            {x}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
        {mm.cells.map((c, i) => {
          if (!c) return <View key={`b${i}`} style={{ width: `${100 / 7}%`, height: 44 }} />;
          const has = c.ids.length > 0;
          return (
            <Pressable
              key={c.date}
              disabled={!has}
              onPress={() => {
                tap();
                onDay(c);
              }}
              accessibilityRole={has ? 'button' : undefined}
              accessibilityLabel={`${c.day} ${mm.name}${c.today ? ', today' : ''}${has ? (c.live ? ', in progress' : ', trained') : ''}`}
              testID={`hd-${c.date}`}
              style={{ width: `${100 / 7}%`, height: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: has ? t.colors.text : 'transparent',
                  borderWidth: c.today ? 2 : 0,
                  borderColor: t.colors.accent,
                  opacity: has && c.live ? 0.55 : 1,
                }}
              >
                <Text
                  variant={has ? 'bodyStrong' : 'body'}
                  style={{ fontSize: 14, color: has ? t.colors.bg : c.today ? t.colors.text : t.colors.textMuted, opacity: c.future ? 0.45 : 1 }}
                >
                  {c.day}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

// Rows in a card with a hairline between them.
const rowLine = (t, i) => ({ borderTopWidth: i ? 1 : 0, borderColor: t.colors.border });

function MonthView({ mm, unit, onMonth, onOpen }) {
  const t = useTheme();
  const c = upDown(t);
  const arrow = (k, icon, label, on) => (
    <Pressable
      disabled={!on}
      onPress={() => {
        tap();
        onMonth(k);
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !on }}
      testID={k < 0 ? 'hist-prev' : 'hist-next'}
      style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center', opacity: on ? 1 : 0.3 }}
    >
      <Ionicons name={icon} size={16} color={t.colors.textSoft} />
    </Pressable>
  );
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="title" accessibilityRole="header">History</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 999, backgroundColor: t.colors.surfaceAlt }}>
          {arrow(-1, 'chevron-back', 'Previous month', mm.canPrev)}
          <Text variant="caption" testID="hist-month" accessibilityLabel={`${mm.name} ${mm.year}`}>{`${mm.name.slice(0, 3)} ${mm.year}`}</Text>
          {arrow(1, 'chevron-forward', 'Next month', mm.canNext)}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: t.layout.between }}>
        <StatCard v={String(mm.count)} k="Sessions" testID="hist-count" />
        <StatCard v={mm.volShort} k={`Vol · ${unit}`} testID="hist-vol" />
        <StatCard
          v={mm.change != null ? `${mm.change > 0 ? '+' : mm.change < 0 ? '−' : ''}${Math.abs(mm.change)}%` : '—'}
          k={mm.changeLabel.slice(0, 6)}
          color={mm.change > 0 ? c.up : mm.change < 0 ? c.down : t.colors.textMuted}
          testID="hist-change"
        />
      </View>
      <Calendar mm={mm} onDay={(cell) => onOpen(cell.ids[0])} />
      <Card style={{ paddingVertical: 4 }}>
        {mm.rows.length ? (
          mm.rows.map((r, i) => (
            <Pressable
              key={r.id}
              onPress={() => {
                tap();
                onOpen(r.id);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${r.name}, ${r.wd} ${Number(r.day)}, ${r.meta}${r.pr ? ', ' + r.pr : ''}`}
              testID={`hw-${r.id}`}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 12, opacity: pressed ? 0.6 : 1, ...rowLine(t, i) })}
            >
              <View style={{ width: 40 }}>
                <Text variant="number">{String(Number(r.day))}</Text>
                <Cap>{r.wd}</Cap>
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{r.name}</Text>
                <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>{r.meta}</Text>
                {r.pr ? <Text variant="unit" style={{ color: c.up, marginTop: 4 }} testID={`hw-pr-${r.id}`}>{`▲ ${r.pr}`}</Text> : null}
              </View>
              <Ionicons name="chevron-forward" size={16} color={t.colors.textMuted} />
            </Pressable>
          ))
        ) : (
          <Text tone="muted" style={{ paddingVertical: 12 }} testID="hist-empty">{mm.canPrev || mm.canNext ? 'No workouts this month.' : 'No workouts yet. Finish one and it lands here.'}</Text>
        )}
      </Card>
    </>
  );
}

function WorkoutView({ w }) {
  const t = useTheme();
  const c = upDown(t);
  return (
    <>
      <View style={{ gap: 4 }}>
        <Cap>{w.eyebrow}</Cap>
        <Text variant="title" accessibilityRole="header">{w.name}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: t.layout.between }}>
        {w.stats.map((s) => (
          <StatCard key={s.k} v={s.v} u={s.u} k={s.label || s.k} testID={`hwd-${s.k}`} />
        ))}
      </View>
      {w.lifts.length ? (
        <Card style={{ paddingVertical: 4 }}>
          {w.lifts.map((l, i) => (
            <View key={l.n} testID={`hwl-${l.n}`} style={{ paddingVertical: 12, ...rowLine(t, i) }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
                <Text variant="bodyStrong" style={{ flex: 1 }}>{l.n}</Text>
                {l.change.text ? (
                  <Text variant="caption" testID={`hwc-${l.n}`} style={{ color: l.change.dir === 'up' ? c.up : l.change.dir === 'down' ? c.down : t.colors.textMuted }}>
                    {l.change.text}
                  </Text>
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4, marginTop: 8 }}>
                {l.sets.map((s, j) => (
                  <SetText key={j} w={s.w} r={s.r} color={s.pr ? c.up : null} testID={s.pr ? `hws-pr-${l.n}-${j}` : undefined} />
                ))}
              </View>
            </View>
          ))}
        </Card>
      ) : (
        <Text tone="muted">No sets logged yet.</Text>
      )}
    </>
  );
}

const MODES = [
  ['best', 'Best set'],
  ['e1rm', 'Est. 1RM'],
  ['reps', 'Most reps'],
];

function RecordsView({ rm, mode, onMode }) {
  const t = useTheme();
  const c = upDown(t);
  return (
    <>
      <Text variant="title" accessibilityRole="header">Records</Text>
      <Segmented items={MODES} value={mode} onPick={onMode} testIDPrefix="rec-mode-" />
      {rm.hero ? (
        <Card testID="rec-hero">
          <Cap tone={rm.hero.fresh ? c.up : null}>{rm.hero.when}</Cap>
          <Text variant="heading" style={{ marginTop: 12 }}>{rm.hero.n}</Text>
          <Text variant="big" style={{ marginTop: 4 }}>
            {rm.hero.w}
            {rm.hero.unit ? <Text variant="unit" tone="muted">{` ${rm.hero.unit}`}</Text> : null}
            <Text variant="heading" tone="muted">{'  ×  '}</Text>
            {rm.hero.r}
          </Text>
        </Card>
      ) : (
        <Text tone="muted" testID="rec-empty">Your best lifts show up here once you log a workout.</Text>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: t.layout.between }}>
        {rm.lifts.map((l) => {
          const col = l.change.dir === 'up' ? c.up : l.change.dir === 'down' ? c.down : t.colors.textMuted;
          return (
            <Card key={l.n} style={{ width: '48.2%' }} testID={`rec-${l.n}`}>
              <Text variant="caption" tone="muted" numberOfLines={1}>{l.n}</Text>
              <Text variant="stat" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 4 }} testID={`rec-v-${l.n}`}>
                {l.value}
                {l.unit ? <Text variant="unit" tone="muted">{` ${l.unit}`}</Text> : null}
                {l.sub ? <Text variant="unit" tone="muted">{` ${l.sub}`}</Text> : null}
              </Text>
              <View style={{ marginTop: 8 }}>
                <Spark pts={l.pts} color={col} w={120} />
              </View>
              {l.change.text ? <Text variant="unit" style={{ color: col, marginTop: 4 }}>{l.change.text}</Text> : null}
            </Card>
          );
        })}
      </View>
    </>
  );
}

function SearchView({ q, setQ, sm, onOpen, onCancel }) {
  const t = useTheme();
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            minHeight: 48,
            borderRadius: 24,
            paddingHorizontal: 16,
            backgroundColor: t.colors.surfaceAlt,
          }}
        >
          <Ionicons name="search-outline" size={18} color={t.colors.textMuted} />
          <TextInput
            value={q}
            onChangeText={(v) => setQ(v.slice(0, 60))}
            placeholder="Search a lift"
            placeholderTextColor={t.colors.hint}
            autoFocus
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Search a lift"
            testID="hist-q"
            style={[t.type('body'), { flex: 1, color: t.colors.text, fontSize: 16, paddingVertical: 10 }, Platform.OS === 'web' ? { outlineStyle: 'none' } : null]}
          />
        </View>
        <Pressable onPress={onCancel} accessibilityRole="button" accessibilityLabel="Cancel search" testID="hist-cancel" style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text tone="muted">Cancel</Text>
        </Pressable>
      </View>
      {sm.q && !sm.lifts.length ? <Text tone="muted" testID="hist-noresults">No lifts match “{q.trim()}”.</Text> : null}
      {sm.lifts.length ? (
        <Card style={{ paddingVertical: 4 }}>
          {sm.lifts.map((l, i) => (
            <Pressable
              key={l.n}
              onPress={() => {
                tap();
                setQ(l.n);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${l.n}, ${l.meta}`}
              testID={`hq-lift-${l.n}`}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, opacity: pressed ? 0.6 : 1, ...rowLine(t, i) })}
            >
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{l.n}</Text>
                <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>{l.meta}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={t.colors.textMuted} />
            </Pressable>
          ))}
        </Card>
      ) : null}
      {sm.hits.length ? (
        <Card style={{ paddingBottom: 4 }}>
          <Cap>In your workouts</Cap>
          {sm.hits.map((h, i) => (
            <Pressable
              key={h.key}
              onPress={() => {
                tap();
                onOpen(h.id);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${h.n}, ${h.eyebrow}: ${h.sets.join(', ')}`}
              testID={`hq-hit-${h.id}`}
              style={({ pressed }) => ({ paddingVertical: 12, opacity: pressed ? 0.6 : 1, ...rowLine(t, i) })}
            >
              <Cap>{h.eyebrow}</Cap>
              <Text variant="bodyStrong" style={{ marginTop: 4 }}>{h.n}</Text>
              <Text variant="caption" style={{ color: t.colors.textSoft, marginTop: 4 }}>{h.sets.join('   ')}</Text>
            </Pressable>
          ))}
        </Card>
      ) : null}
      {sm.more ? <Text tone="muted" testID="hist-more">+{sm.more} more. Type more of the name to narrow it down.</Text> : null}
    </>
  );
}

export function HistoryScreen({ tab, now = () => appNow() }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  const nav = useNavigation();
  const { data } = useData();
  const store = useStore();
  const coach = useMemo(() => createCoach({ now }), [now]);
  coach.set({ data });
  const todayISO = coach.iso(coach.today());
  // view: { v: 'month' } | { v: 'workout', id, from } | { v: 'records' } | { v: 'search' }
  // Home opens a workout or the calendar straight away; Back then goes to Home again.
  const [asked] = useState(takeHistory);
  const home = !!asked;
  const [view, setView] = useState(() => (asked && asked.id && data.sessions[asked.id] ? { v: 'workout', id: asked.id, from: 'home' } : { v: 'month' }));
  const [m, setM] = useState(() => startMonth(data, todayISO));
  const [mode, setMode] = useState('best');
  const [q, setQ] = useState('');
  const [menu, setMenu] = useState(false);
  const toast = useToast(5000);

  const prs = useMemo(() => prEvents(coach, data), [coach, data]);
  const mm = useMemo(() => monthModel(coach, data, m, todayISO, prs), [coach, data, m, todayISO, prs]);
  const w = view.v === 'workout' ? workoutModel(coach, data, view.id, prs) : null;
  const rm = useMemo(() => (view.v === 'records' ? recordsModel(coach, data, todayISO, mode, prs) : null), [view.v, coach, data, todayISO, mode, prs]);
  const sm = useMemo(() => (view.v === 'search' ? searchModel(coach, data, q) : null), [view.v, coach, data, q]);

  const back = useCallback(() => {
    if (view.v === 'workout' && view.from === 'home') nav.navigate('Home');
    else if (view.v === 'workout' && view.from) setView({ v: view.from });
    else setView({ v: 'month' });
  }, [view, nav]);
  const leave = () => {
    setView({ v: 'month' });
    setQ('');
    nav.navigate(home ? 'Home' : 'More');
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (view.v === 'month') return false;
      back();
      return true;
    });
    return () => sub.remove();
  }, [view, back]);

  const open = (id, from) => {
    const d = data.sessions[id];
    if (!d) return;
    if (d.live) {
      // A workout in progress opens in the Workout tab, where it can be logged.
      openWorkoutDay(d.s);
      openFocus();
      nav.navigate('Workout');
      return;
    }
    setView({ v: 'workout', id, from });
  };

  const del = () => {
    const id = view.id;
    const doc = data.sessions[id];
    setMenu(false);
    if (!doc) return;
    store.delSession(id);
    setM(doc.date.slice(0, 7));
    setView({ v: 'month' });
    toast.show(`${w ? w.name : 'Workout'} deleted`, 'Undo', () => {
      store.restoreSession(id, doc);
      toast.hide();
    });
  };

  let body = null;
  let top = null;
  if (view.v === 'workout' && w) {
    top = (
      <TopRow label={view.from === 'home' ? 'Home' : 'History'} onBack={back} testID="back-History">
        <IconBtn name="ellipsis-horizontal" label="Workout options" onPress={() => setMenu(true)} testID="hist-menu" />
      </TopRow>
    );
    body = <WorkoutView w={w} />;
  } else if (view.v === 'records' && rm) {
    top = (
      <TopRow label="History" onBack={back} testID="back-History">
        <LinkBtn label="Search" onPress={() => setView({ v: 'search' })} testID="hist-search" />
      </TopRow>
    );
    body = <RecordsView rm={rm} mode={mode} onMode={setMode} />;
  } else if (view.v === 'search' && sm) {
    body = <SearchView q={q} setQ={setQ} sm={sm} onOpen={(id) => open(id, 'search')} onCancel={() => { setQ(''); setView({ v: 'month' }); }} />;
  } else {
    top = (
      <TopRow label={home ? 'Home' : 'More'} onBack={leave} testID="back-More">
        <LinkBtn label="Records" onPress={() => setView({ v: 'records' })} testID="hist-records" />
        <LinkBtn label="Search" onPress={() => setView({ v: 'search' })} testID="hist-search" />
      </TopRow>
    );
    body = <MonthView mm={mm} unit={coach.unit()} onMonth={(k) => setM(shiftMonth(m, k))} onOpen={(id) => open(id)} />;
  }

  return (
    <View testID={`screen-${tab.name}`} style={{ flex: 1, backgroundColor: t.colors.bg }}>
      <ScrollView
        key={view.v + (view.id || '')}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: t.layout.edge, paddingTop: insets.top + 8, paddingBottom: 32 + tabSpace, gap: t.layout.between }}
      >
        {top}
        {body}
      </ScrollView>
      <Sheet visible={menu} onClose={() => setMenu(false)} title="This workout" testID="hist-menu-sheet">
        <Pressable
          onPress={del}
          accessibilityRole="button"
          accessibilityLabel="Delete workout"
          testID="hist-delete"
          style={({ pressed }) => ({ minHeight: 52, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
        >
          <Text variant="bodyStrong" tone="danger">Delete workout</Text>
          <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>You can undo it for a few seconds.</Text>
        </Pressable>
      </Sheet>
      {toast.toast ? (
        <ToastIsland text={toast.toast.text} action={toast.toast.action} onAction={toast.toast.onAction} bottom={tabSpace + 8} testID="hist-toast" />
      ) : null}
    </View>
  );
}
