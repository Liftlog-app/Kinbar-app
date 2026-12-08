import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { useTheme } from '../theme';
import { Text, TopMist, Sheet, ToastIsland } from '../components';
import { useData, useStore } from '../data';
import { createCoach } from '../coach';
import { tap } from '../device/haptics';
import { useTabSpace } from '../navigation/GlassTabBar';
import { useToast } from '../workout/LiftOrder';
import { openWorkoutDay, openFocus } from '../workout/nav';
import { monthModel, prEvents, recordsModel, searchModel, shiftMonth, startMonth, workoutModel } from './logic';

// History (rebuild step S13), as the render Nheil OKd on 2026-12-07: chalk mist, a big
// light title, the month with its three numbers, a calendar where trained days are solid
// chalk circles (no plate colours) and today a ring, then the month's workouts as a big
// date + name + one quiet line. Tap a workout for its sets; the trophy opens Records, the
// glass opens Search. No cards and no lines. Delete has Undo instead of a confirm.

// Gains green / drops red (Nheil, 2026-12-04); darker in light mode so they stay legible.
export function upDown(t) {
  const dark = t.mode === 'dark';
  return { up: dark ? '#3ecf6e' : '#1E7D45', down: dark ? '#ff4d4d' : '#C4231C' };
}

function IconBtn({ name, label, onPress, testID }) {
  const t = useTheme();
  const dark = t.mode === 'dark';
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
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)',
        backgroundColor: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Ionicons name={name} size={19} color={t.colors.text} />
    </Pressable>
  );
}

function TopRow({ label, onBack, testID, children }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
      <Pressable
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel={`Back to ${label}`}
        testID={testID}
        hitSlop={6}
        style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 12, opacity: pressed ? 0.6 : 1 })}
      >
        <Ionicons name="chevron-back" size={20} color={t.colors.textMuted} />
        <Text variant="eyebrow" tone="muted">{label}</Text>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 10 }}>{children}</View>
    </View>
  );
}

function Stat({ v, u, k, color, testID }) {
  const t = useTheme();
  return (
    <View testID={testID}>
      <Text variant="big" style={color ? { color } : null}>
        {v}
        {u ? <Text variant="figure" tone="muted">{` ${u}`}</Text> : null}
      </Text>
      <Text variant="eyebrow" tone="muted" style={{ fontSize: 13, marginTop: 2 }}>{k}</Text>
    </View>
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
    <Text variant="figure" testID={testID} style={color ? { color } : null}>
      {w}
      <Text variant="caption" style={{ color: color || t.colors.textMuted }}>{' × '}</Text>
      {r}
    </Text>
  );
}

function Calendar({ mm, onDay }) {
  const t = useTheme();
  return (
    <View style={{ marginTop: 24 }} accessibilityLabel={`${mm.name} ${mm.year} calendar`}>
      <View style={{ flexDirection: 'row' }}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => (
          <Text key={i} variant="eyebrow" tone="muted" style={{ width: `${100 / 7}%`, textAlign: 'center', opacity: 0.6, fontSize: 13 }} accessible={false}>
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
                  borderWidth: c.today && !has ? 1.3 : 0,
                  borderColor: t.colors.text,
                  opacity: has && c.live ? 0.55 : 1,
                }}
              >
                <Text
                  variant={has ? 'bodyStrong' : 'body'}
                  style={{ fontSize: 15, color: has ? t.colors.bg : c.today ? t.colors.text : t.colors.textMuted, opacity: c.future ? 0.45 : 1 }}
                >
                  {c.day}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function MonthView({ mm, unit, onMonth, onOpen }) {
  const t = useTheme();
  const c = upDown(t);
  return (
    <>
      <Text variant="hero" style={{ fontSize: 48, lineHeight: 54, marginTop: 14 }}>History</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24 }}>
        <Text variant="name" testID="hist-month">
          {mm.name} <Text variant="name" tone="muted" style={{ opacity: 0.6 }}>{mm.year}</Text>
        </Text>
        <View style={{ flexDirection: 'row' }}>
          {[
            [-1, 'chevron-back', 'Previous month', mm.canPrev],
            [1, 'chevron-forward', 'Next month', mm.canNext],
          ].map(([k, icon, label, on]) => (
            <Pressable
              key={k}
              disabled={!on}
              onPress={() => {
                tap();
                onMonth(k);
              }}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ disabled: !on }}
              testID={k < 0 ? 'hist-prev' : 'hist-next'}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: on ? 1 : 0.25 }}
            >
              <Ionicons name={icon} size={18} color={t.colors.textMuted} />
            </Pressable>
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 32, marginTop: 14 }}>
        <Stat v={String(mm.count)} k={mm.count === 1 ? 'Workout' : 'Workouts'} testID="hist-count" />
        <Stat v={mm.volShort} u={unit} k="Lifted" testID="hist-vol" />
        {mm.change != null ? (
          <Stat v={`${mm.change > 0 ? '+' : mm.change < 0 ? '−' : ''}${Math.abs(mm.change)}%`} k={mm.changeLabel} color={mm.change > 0 ? c.up : mm.change < 0 ? c.down : null} testID="hist-change" />
        ) : null}
      </View>
      <Calendar mm={mm} onDay={(cell) => onOpen(cell.ids[0])} />
      <View style={{ marginTop: 30, gap: 26 }}>
        {mm.rows.length ? (
          mm.rows.map((r) => (
            <Pressable
              key={r.id}
              onPress={() => {
                tap();
                onOpen(r.id);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${r.name}, ${r.wd} ${Number(r.day)}, ${r.meta}${r.prs ? ', ' + r.prs : ''}`}
              testID={`hw-${r.id}`}
              style={({ pressed }) => ({ flexDirection: 'row', gap: 20, minHeight: 44, opacity: pressed ? 0.6 : 1 })}
            >
              <View style={{ width: 42 }}>
                <Text variant="big" style={{ lineHeight: 34 }}>{r.day}</Text>
                <Text variant="eyebrow" tone="muted" style={{ fontSize: 13 }}>{r.wd}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
                  <Text variant="name" style={{ fontSize: 23, lineHeight: 28 }}>{r.name}</Text>
                  {r.prs ? <Text variant="eyebrow" style={{ color: c.up, fontSize: 13 }}>{r.prs}</Text> : null}
                </View>
                <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>{r.meta}</Text>
              </View>
            </Pressable>
          ))
        ) : (
          <Text tone="muted" testID="hist-empty">{mm.canPrev || mm.canNext ? 'No workouts this month.' : 'No workouts yet. Finish one and it lands here.'}</Text>
        )}
      </View>
    </>
  );
}

function WorkoutView({ w }) {
  const t = useTheme();
  const c = upDown(t);
  return (
    <>
      <Text variant="eyebrow" tone="muted" style={{ marginTop: 22 }}>{w.eyebrow}</Text>
      <Text variant="hero" style={{ fontSize: 48, lineHeight: 54, marginTop: 8 }}>{w.name}</Text>
      <View style={{ flexDirection: 'row', gap: 32, marginTop: 20 }}>
        {w.stats.map((s) => (
          <Stat key={s.k} v={s.v} u={s.u} k={s.k} testID={`hwd-${s.k}`} />
        ))}
      </View>
      <View style={{ marginTop: 26, gap: 26 }}>
        {w.lifts.map((l, i) => (
          <View key={l.n} testID={`hwl-${l.n}`}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
              <Text variant="eyebrow" tone="muted" style={{ fontSize: 13, opacity: 0.6, width: 22 }}>{String(i + 1).padStart(2, '0')}</Text>
              <Text variant="name" style={{ flex: 1, fontSize: 20 }}>{l.n}</Text>
              {l.change.text ? (
                <Text variant="caption" testID={`hwc-${l.n}`} style={{ color: l.change.dir === 'up' ? c.up : l.change.dir === 'down' ? c.down : t.colors.textMuted }}>
                  {l.change.text}
                </Text>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 4, marginTop: 6, paddingLeft: 32 }}>
              {l.sets.map((s, j) => (
                <SetText key={j} w={s.w} r={s.r} color={s.pr ? c.up : null} testID={s.pr ? `hws-pr-${l.n}-${j}` : undefined} />
              ))}
            </View>
          </View>
        ))}
        {!w.lifts.length ? <Text tone="muted">No sets logged yet.</Text> : null}
      </View>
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
  const dark = t.mode === 'dark';
  return (
    <>
      <Text variant="hero" style={{ fontSize: 48, lineHeight: 54, marginTop: 14 }}>Records</Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', alignSelf: 'flex-start', marginTop: 20, padding: 3, borderRadius: 999, backgroundColor: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)' }}>
        {MODES.map(([k, label]) => {
          const on = k === mode;
          return (
            <Pressable
              key={k}
              onPress={() => {
                if (on) return;
                tap();
                onMode(k);
              }}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked: on }}
              testID={`rec-mode-${k}`}
              style={{ minHeight: 38, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: on ? (dark ? 'rgba(255,255,255,0.14)' : '#ffffff') : 'transparent' }}
            >
              <Text variant="caption" style={{ color: on ? t.colors.text : t.colors.textMuted }}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      {rm.hero ? (
        <View style={{ marginTop: 28 }} testID="rec-hero">
          <Text variant="eyebrow" style={{ color: rm.hero.fresh ? c.up : t.colors.textMuted }}>{rm.hero.when}</Text>
          <Text variant="name" style={{ marginTop: 8 }}>{rm.hero.n}</Text>
          <Text variant="big" style={{ fontSize: 72, lineHeight: 80, marginTop: 2 }}>
            {rm.hero.w}
            {rm.hero.unit ? <Text variant="big" tone="muted">{` ${rm.hero.unit}`}</Text> : null}
            <Text variant="big" tone="muted" style={{ opacity: 0.5 }}>{'  ×  '}</Text>
            {rm.hero.r}
          </Text>
        </View>
      ) : (
        <Text tone="muted" style={{ marginTop: 28 }} testID="rec-empty">Your best lifts show up here once you log a workout.</Text>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 24, rowGap: 30, marginTop: 34 }}>
        {rm.lifts.map((l) => {
          const col = l.change.dir === 'up' ? c.up : l.change.dir === 'down' ? c.down : t.colors.textMuted;
          return (
            <View key={l.n} style={{ width: '46%' }} testID={`rec-${l.n}`}>
              <Text variant="caption" tone="muted" numberOfLines={1}>{l.n}</Text>
              <Text variant="big" style={{ fontSize: 30, lineHeight: 34, marginTop: 4 }} testID={`rec-v-${l.n}`}>
                {l.value}
                {l.unit ? <Text variant="figure" tone="muted" style={{ fontSize: 16 }}>{` ${l.unit}`}</Text> : null}
                {l.sub ? <Text variant="figure" tone="muted" style={{ fontSize: 16 }}>{` ${l.sub}`}</Text> : null}
              </Text>
              <View style={{ marginTop: 8 }}>
                <Spark pts={l.pts} color={col} />
              </View>
              {l.change.text ? (
                <Text variant="caption" style={{ color: col, fontSize: 13, marginTop: 4 }}>{l.change.text}</Text>
              ) : null}
            </View>
          );
        })}
      </View>
    </>
  );
}

function SearchView({ q, setQ, sm, onOpen, onCancel }) {
  const t = useTheme();
  const dark = t.mode === 'dark';
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            minHeight: 48,
            borderRadius: 24,
            paddingHorizontal: 16,
            borderWidth: 1,
            borderColor: dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)',
            backgroundColor: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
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
            style={[t.type('body'), { flex: 1, color: t.colors.text, fontSize: 17, paddingVertical: 10 }, Platform.OS === 'web' ? { outlineStyle: 'none' } : null]}
          />
        </View>
        <Pressable onPress={onCancel} accessibilityRole="button" accessibilityLabel="Cancel search" testID="hist-cancel" style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text tone="muted">Cancel</Text>
        </Pressable>
      </View>
      <View style={{ marginTop: 26 }}>
        {sm.q && !sm.lifts.length ? <Text tone="muted" testID="hist-noresults">No lifts match “{q.trim()}”.</Text> : null}
        {sm.lifts.map((l) => (
          <Pressable
            key={l.n}
            onPress={() => {
              tap();
              setQ(l.n);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${l.n}, ${l.meta}`}
            testID={`hq-lift-${l.n}`}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', minHeight: 56, marginBottom: 10, opacity: pressed ? 0.6 : 1 })}
          >
            <View style={{ flex: 1 }}>
              <Text variant="name" style={{ fontSize: 20 }}>{l.n}</Text>
              <Text variant="caption" tone="muted" style={{ marginTop: 2 }}>{l.meta}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={t.colors.textMuted} />
          </Pressable>
        ))}
        {sm.hits.length ? (
          <Text variant="eyebrow" tone="muted" style={{ marginTop: 14, marginBottom: 16, opacity: 0.6 }}>In your workouts</Text>
        ) : null}
        {sm.hits.map((h) => (
          <Pressable
            key={h.key}
            onPress={() => {
              tap();
              onOpen(h.id);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${h.n}, ${h.eyebrow}: ${h.sets.join(', ')}`}
            testID={`hq-hit-${h.id}`}
            style={({ pressed }) => ({ marginBottom: 22, opacity: pressed ? 0.6 : 1 })}
          >
            <Text variant="eyebrow" tone="muted" style={{ fontSize: 13 }}>{h.eyebrow}</Text>
            <Text variant="name" style={{ fontSize: 19, marginTop: 4 }}>{h.n}</Text>
            <Text variant="figure" style={{ marginTop: 4 }}>{h.sets.join('    ')}</Text>
          </Pressable>
        ))}
        {sm.more ? <Text tone="muted" testID="hist-more">+{sm.more} more. Type more of the name to narrow it down.</Text> : null}
      </View>
    </>
  );
}

export function HistoryScreen({ tab, now = () => Date.now() }) {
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
  const [view, setView] = useState({ v: 'month' });
  const [m, setM] = useState(() => startMonth(data, todayISO));
  const [mode, setMode] = useState('best');
  const [q, setQ] = useState('');
  const [menu, setMenu] = useState(false);
  const toast = useToast(5000);
  const dark = t.mode === 'dark';

  const prs = useMemo(() => prEvents(coach, data), [coach, data]);
  const mm = useMemo(() => monthModel(coach, data, m, todayISO, prs), [coach, data, m, todayISO, prs]);
  const w = view.v === 'workout' ? workoutModel(coach, data, view.id, prs) : null;
  const rm = useMemo(() => (view.v === 'records' ? recordsModel(coach, data, todayISO, mode, prs) : null), [view.v, coach, data, todayISO, mode, prs]);
  const sm = useMemo(() => (view.v === 'search' ? searchModel(coach, data, q) : null), [view.v, coach, data, q]);

  const back = useCallback(() => {
    if (view.v === 'workout' && view.from) setView({ v: view.from });
    else setView({ v: 'month' });
  }, [view]);
  const leave = () => {
    setView({ v: 'month' });
    setQ('');
    nav.navigate('More');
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
      <TopRow label="History" onBack={back} testID="back-History">
        <IconBtn name="ellipsis-horizontal" label="Workout options" onPress={() => setMenu(true)} testID="hist-menu" />
      </TopRow>
    );
    body = <WorkoutView w={w} />;
  } else if (view.v === 'records' && rm) {
    top = (
      <TopRow label="History" onBack={back} testID="back-History">
        <IconBtn name="search-outline" label="Search" onPress={() => setView({ v: 'search' })} testID="hist-search" />
      </TopRow>
    );
    body = <RecordsView rm={rm} mode={mode} onMode={setMode} />;
  } else if (view.v === 'search' && sm) {
    body = <SearchView q={q} setQ={setQ} sm={sm} onOpen={(id) => open(id, 'search')} onCancel={() => { setQ(''); setView({ v: 'month' }); }} />;
  } else {
    top = (
      <TopRow label="More" onBack={leave} testID="back-More">
        <IconBtn name="trophy-outline" label="Records" onPress={() => setView({ v: 'records' })} testID="hist-records" />
        <IconBtn name="search-outline" label="Search" onPress={() => setView({ v: 'search' })} testID="hist-search" />
      </TopRow>
    );
    body = <MonthView mm={mm} unit={coach.unit()} onMonth={(k) => setM(shiftMonth(m, k))} onOpen={(id) => open(id)} />;
  }

  return (
    <View testID={`screen-${tab.name}`} style={{ flex: 1, backgroundColor: t.colors.bg }}>
      <TopMist testID="history-mist" color={dark ? '#ffffff' : '#000000'} inner={dark ? 0.2 : 0.07} mid={dark ? 0.05 : 0.02} />
      <ScrollView
        key={view.v + (view.id || '')}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: t.space.xl, paddingTop: insets.top + 12, paddingBottom: t.space.xxl + tabSpace }}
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
          <Text variant="eyebrow" tone="danger">Delete workout</Text>
          <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>You can undo it for a few seconds.</Text>
        </Pressable>
      </Sheet>
      {toast.toast ? (
        <ToastIsland text={toast.toast.text} action={toast.toast.action} onAction={toast.toast.onAction} bottom={tabSpace + 8} testID="hist-toast" />
      ) : null}
    </View>
  );
}
