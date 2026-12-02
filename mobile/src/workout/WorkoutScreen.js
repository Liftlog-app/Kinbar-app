import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Button, Card, Chip, Text } from '../components';
import { useData, useStore } from '../data';
import { createCoach } from '../coach';
import { cardModel, collectEx, endDoc, liveText, raceTotals, startDoc, swapPatch, weekLine } from './logic';
import { ExercisePhoto, GhostLine, SwapSheet, WarmUp } from './parts';
import { getRestTimer } from './appRest';
import { restView, useRestState } from './rest';
import { RestBar } from './RestBar';
import { useKeepAwakeWhile } from '../device/keepAwake';

const AUTOSAVE_MS = 1200; // same delay as the HTML app

// Workout tab (rebuild step S5): pick the day, start the workout, log weight × reps @ RPE,
// see the next-weight suggestion and the workout clock, end the workout. Typed sets save
// automatically, like the HTML app. S6 adds the rest timer (starts when you enter reps),
// keeps the screen on during a workout or rest, and buzzes on presses. Warm-ups, plates,
// ghost race and swaps are S7; readiness, plateau fixes and pain notes are S8.
export function WorkoutScreen({ now = () => Date.now(), restTimer }) {
  const rest = restTimer || getRestTimer();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const store = useStore();
  const { data } = useData();
  const coach = useMemo(() => createCoach({ now }), [now]);
  const todayIso = coach.iso(coach.today());

  // HTML app view state: today, and the day the lifter picked (default: the next day due).
  const [pickedK, setPickedK] = useState(null);
  coach.set({ data, view: { tab: 'today', date: todayIso, k: null, W: null } });
  const days = coach.prog().days;
  const k = pickedK && days.some((d) => d.k === pickedK) ? pickedK : coach.nextDay();
  coach.set({ view: { k } });

  const id = coach.vid();
  const saved = data.sessions[id];
  const plan = coach.curPlan();
  const day = days.find((d) => d.k === k);
  const dn = day ? day.n : (saved && saved.dn) || 'Workout';
  const color = coach.dayColor(k);
  const live = !!(saved && saved.live === true);

  // What the lifter typed, per session id and exercise (the HTML app's draft / extra).
  const [drafts, setDrafts] = useState({});
  const [extras, setExtras] = useState({});
  const [armed, setArmed] = useState(null);
  const [flash, setFlash] = useState('');
  const [savedAt, setSavedAt] = useState('');
  const [wuDone, setWuDone] = useState({}); // ticked warm-up sets (not saved, like the HTML app)
  const [swapI, setSwapI] = useState(null); // card whose swap sheet is open
  const draft = drafts[id] || {};
  const extra = extras[id] || {};

  const cards = plan.map((x, i) => (x.skip ? { i, x, skipped: true } : cardModel(coach, x, i, id, saved, draft[x.n], extra[x.n] || 0)));

  // Autosave, as in the HTML app: 1.2 s after the last keystroke, if any set has reps.
  const timer = useRef(null);
  const latest = useRef(null);
  latest.current = { coach, cards, id };
  const autosave = useCallback(() => {
    timer.current = null;
    const { coach: c, cards: cs } = latest.current;
    const ex = collectEx(c, cs);
    if (!Object.keys(ex).length) return;
    const [sid, doc] = c.sessionDoc(ex);
    const old = c.__data().sessions[sid];
    if (old && JSON.stringify(old.ex) === JSON.stringify(ex) && old.start === doc.start) return;
    store.putSession(sid, doc);
    setSavedAt(new Date(now()).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  }, [store, now]);
  const flush = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      autosave();
    }
  }, [autosave]);
  // Save pending typing when the app goes to the background or the screen closes.
  // Through a ref, so this runs once and not after every render.
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s !== 'active' && flushRef.current());
    return () => {
      sub.remove();
      flushRef.current();
    };
  }, []);

  function onType(exName, k2, field, value) {
    setDrafts((all) => {
      const d = { ...(all[id] || {}) };
      const arr = [...(d[exName] || [])];
      arr[k2] = { ...(arr[k2] || {}), [field]: value };
      d[exName] = arr;
      return { ...all, [id]: d };
    });
    setFlash('');
    clearTimeout(timer.current);
    timer.current = setTimeout(autosave, AUTOSAVE_MS);
  }

  // Swap an exercise (or back to the original) for every workout of this day, as the
  // HTML app's swapgo / swapreset: typed sets move to the new name; past logs stay.
  async function doSwap(i, name) {
    flush();
    const x = plan[i];
    setSwapI(null);
    if (!x || !name) return;
    const patch = swapPatch(coach, k, x, name);
    if (!patch) return;
    setDrafts((all) => {
      const d = all[id];
      if (!d || !d[x.n] || name === x.n) return all;
      const nd = { ...d, [name]: d[x.n] };
      delete nd[x.n];
      return { ...all, [id]: nd };
    });
    setFlash('');
    await store.putProfile(patch);
  }

  function pickDay(k2) {
    flush();
    setSwapI(null);
    setPickedK(k2);
    setArmed(null);
    setFlash('');
  }

  async function start() {
    flush();
    const other = coach.liveSess();
    if (other && other[0] !== id) {
      const ended = endDoc(other[1], now());
      if (ended) await store.putSession(other[0], ended);
      else await store.delSession(other[0]);
    }
    const [sid, doc] = startDoc(coach, now());
    setFlash('');
    await store.putSession(sid, doc);
  }

  async function end() {
    if (armed !== 'end') {
      setArmed('end');
      return;
    }
    setArmed(null);
    clearTimeout(timer.current);
    timer.current = null;
    const ex = collectEx(coach, cards);
    let d = saved;
    if (Object.keys(ex).length) d = coach.sessionDoc(ex)[1];
    clearDraft();
    if (!d) return;
    const ended = endDoc(d, now());
    if (ended) await store.putSession(id, ended);
    else await store.delSession(id);
    setFlash(ended ? `Workout saved · ${ended.dur} min` : 'Workout ended. No sets were logged, so nothing was saved.');
  }

  async function saveNow() {
    clearTimeout(timer.current);
    timer.current = null;
    const ex = collectEx(coach, cards);
    if (!Object.keys(ex).length) {
      setFlash('Enter reps for at least one set first.');
      return;
    }
    const [sid, doc] = coach.sessionDoc(ex);
    clearDraft();
    setFlash('Saved.');
    await store.putSession(sid, doc);
  }

  function clearDraft() {
    setDrafts((all) => ({ ...all, [id]: undefined }));
    setExtras((all) => ({ ...all, [id]: undefined }));
  }

  // Workout clock: tick once a second while the workout is live.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!live) return undefined;
    const h = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(h);
  }, [live]);

  // Rest timer: entering reps for a set starts it (if "auto" is on, the default), and an RPE
  // typed for that set within a minute makes it longer or shorter. As the HTML app's
  // change handler; a field "changes" when you leave it.
  const restT = useRestState(rest);
  const resting = restView(restT, now()).running || restView(restT, now()).alarm;
  function onSetDone(i, k2, field, value) {
    const card = cards[i];
    if (!card || card.skipped) return;
    if (field === 'r' && +value > 0 && coach.tm().auto) rest.afterSet(coach, i, k2, card.rows[k2] && card.rows[k2].e);
    if (field === 'e') rest.readapt(coach, i, k2, value);
  }

  // Screen stays on while a workout is live or rest is counting down.
  useKeepAwakeWhile(live || restT.end > 0);

  const canStart = !live && !(saved && saved.end) && plan.some((z) => !z.skip);
  const race = raceTotals(cards);
  const u = coach.unit();

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.bg }}>
      <ScrollView
        testID="screen-Workout"
        style={{ flex: 1, backgroundColor: t.colors.bg }}
        contentContainerStyle={{ padding: t.space.lg, paddingTop: insets.top + t.space.lg, paddingBottom: t.space.xxl + (resting ? 96 : 0), gap: t.space.lg }}
        keyboardShouldPersistTaps="handled"
      >
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: t.space.sm }} accessibilityRole="tablist">
          {days.map((d) => (
            <Chip key={d.k} label={d.n} role="radio" selected={d.k === k} onPress={() => pickDay(d.k)} testID={`day-${d.k}`} />
          ))}
        </ScrollView>

        <Card style={{ borderLeftWidth: 6, borderLeftColor: color, gap: t.space.sm }}>
          <Text variant="title">{dn}</Text>
          <Text tone="muted" testID="week-line">{weekLine(coach, saved, true)}</Text>
          {live ? (
            <View style={{ gap: t.space.sm }}>
              <Text variant="bodyStrong" testID="live-clock" accessibilityLiveRegion="polite">{liveText(coach, saved.start, now())}</Text>
              <Button label={armed === 'end' ? 'Tap again to end' : 'End workout'} variant={armed === 'end' ? 'danger' : 'secondary'} block onPress={end} testID="end-top" />
            </View>
          ) : canStart ? (
            <Button label={saved ? 'Start timing this workout' : 'Start workout'} block onPress={start} testID="start" />
          ) : null}
        </Card>

        {!plan.length ? (
          <Text tone="muted">
            {coach.prog().periodize && coach.wkOf(coach.vW()) === 15
              ? 'Test week: no lifting on this day. Do light cardio or technique work.'
              : 'No exercises on this day yet.'}
          </Text>
        ) : null}

        {cards.map((c) =>
          c.skipped ? (
            <Card key={c.i} testID={`card-${c.i}`} style={{ opacity: 0.8, gap: t.space.xs }}>
              <Text variant="heading">{c.x.n}</Text>
              <Text tone="muted">{c.x.pain}</Text>
            </Card>
          ) : (
            <ExerciseCard
              key={c.i + '|' + c.x.n}
              card={c}
              coach={coach}
              unit={u}
              wuDone={wuDone}
              onToggleWu={(key) => setWuDone((m) => ({ ...m, [key]: !m[key] }))}
              onSwap={() => {
                flush();
                setSwapI(c.i);
              }}
              onType={onType}
              onSetDone={onSetDone}
              onAddSet={() =>
                setExtras((all) => {
                  const e = { ...(all[id] || {}) };
                  e[c.x.n] = (e[c.x.n] || 0) + 1;
                  return { ...all, [id]: e };
                })
              }
            />
          ),
        )}

        {race ? (
          <Text variant="bodyStrong" testID="ghost-race">
            Ghost race: {race.win} won · {race.tie} tied · {race.lose} behind
          </Text>
        ) : null}

        {plan.length ? (
          <View style={{ gap: t.space.sm }}>
            {live ? (
              <Button label={armed === 'end' ? 'End workout: tap again to confirm' : 'End workout'} variant={armed === 'end' ? 'danger' : 'primary'} block onPress={end} testID="end-bottom" />
            ) : (
              <Button label={`Save ${dn}`} variant="secondary" block onPress={saveNow} testID="save" />
            )}
            <Text variant="caption" tone="muted" testID="save-note" accessibilityLiveRegion="polite">
              {flash || (savedAt ? `Saves automatically as you type · last saved ${savedAt}` : 'Saves automatically as you type')}
            </Text>
            <Text variant="caption" tone="muted">
              RPE is how hard a set felt: 10 = no reps left, 9 = 1 left, 8 = 2 left. Suggested weights come from your estimated max and each set's target RPE, and update as you log. Leave weight blank to use the suggestion.
            </Text>
          </View>
        ) : null}
      </ScrollView>
      <RestBar timer={rest} now={now} coach={coach} />
      <SwapSheet
        coach={coach}
        x={swapI != null ? plan[swapI] : null}
        dayName={dn}
        visible={swapI != null && !!plan[swapI]}
        onClose={() => setSwapI(null)}
        onSwap={(name) => doSwap(swapI, name)}
      />
    </View>
  );
}

function ExerciseCard({ card, coach, unit, wuDone, onToggleWu, onSwap, onType, onSetDone, onAddSet }) {
  const t = useTheme();
  const { x, rows, suggestion, needsFirstSet, target, warm, ghostLabel, canSwap } = card;
  return (
    <Card testID={`card-${card.i}`} style={{ gap: t.space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.md }}>
        <ExercisePhoto coach={coach} name={x.n} testID={`photo-${card.i}`} />
        <Text variant="heading" style={{ flex: 1 }}>{x.n}</Text>
        {canSwap ? (
          <Pressable
            onPress={onSwap}
            accessibilityRole="button"
            accessibilityLabel={`Swap ${x.n}`}
            testID={`swap-${card.i}`}
            hitSlop={4}
            style={({ pressed }) => ({ width: t.tap, height: t.tap, alignItems: 'center', justifyContent: 'center', borderRadius: t.radius.md, opacity: pressed ? 0.6 : 1 })}
          >
            <Ionicons name="swap-horizontal" size={22} color={t.colors.text} />
          </Pressable>
        ) : null}
      </View>
      <Text tone="muted">
        {target}
        {x.note ? ' · ' + x.note : ''}
        {x.orig ? ' · swapped from ' + x.orig : ''}
        {ghostLabel ? ' · ghost: ' + ghostLabel : ''}
      </Text>
      {x.pain ? <Text tone="muted">{x.pain}</Text> : null}
      {suggestion ? (
        <Text testID={`suggest-${card.i}`}>
          Suggested: <Text variant="bodyStrong">{suggestion.w} {unit}</Text> × {suggestion.reps}
          {suggestion.multi ? ' (per-set targets below)' : ''}
          {suggestion.plates ? <Text tone="muted">{'\n'}Load: {suggestion.plates}</Text> : null}
        </Text>
      ) : needsFirstSet ? (
        <Text tone="muted">Log one set and the rest get weight suggestions.</Text>
      ) : null}
      {warm ? <WarmUp warm={warm} unit={unit} done={wuDone} onToggle={onToggleWu} testID={`warm-${card.i}`} /> : null}
      <View style={{ flexDirection: 'row', gap: t.space.sm, alignItems: 'center' }}>
        <View style={{ width: 28 }} />
        <Text variant="label" tone="muted" style={{ flex: 1 }}>Weight ({unit})</Text>
        <Text variant="label" tone="muted" style={{ flex: 1 }}>Reps</Text>
        <Text variant="label" tone="muted" style={{ flex: 1 }}>RPE</Text>
      </View>
      {rows.map((row) => (
        <React.Fragment key={row.k}>
        <View style={{ flexDirection: 'row', gap: t.space.sm, alignItems: 'center' }}>
          <Text variant="bodyStrong" tone={row.done ? 'default' : 'muted'} style={{ width: 28, textAlign: 'center' }}>
            {row.done ? '✓' : row.k + 1}
          </Text>
          <SetField
            label={`${x.n}, set ${row.k + 1} weight`}
            value={row.w}
            placeholder={row.phW}
            keyboardType="decimal-pad"
            onChangeText={(v) => onType(x.n, row.k, 'w', v)}
            testID={`w-${card.i}-${row.k}`}
          />
          <SetField
            label={`${x.n}, set ${row.k + 1} reps`}
            value={row.r}
            placeholder={row.phR}
            keyboardType="number-pad"
            onChangeText={(v) => onType(x.n, row.k, 'r', v)}
            onEndEditing={(v) => onSetDone(card.i, row.k, 'r', v)}
            testID={`r-${card.i}-${row.k}`}
          />
          <SetField
            label={`${x.n}, set ${row.k + 1} RPE`}
            value={row.e}
            placeholder={row.phE}
            keyboardType="decimal-pad"
            onChangeText={(v) => onType(x.n, row.k, 'e', v)}
            onEndEditing={(v) => onSetDone(card.i, row.k, 'e', v)}
            testID={`e-${card.i}-${row.k}`}
          />
        </View>
        <GhostLine ghost={row.ghost} testID={`ghost-${card.i}-${row.k}`} />
        </React.Fragment>
      ))}
      <Button label="+ Add set" variant="ghost" size="sm" onPress={onAddSet} testID={`add-${card.i}`} />
    </Card>
  );
}

// Compact number field for the set grid: 44 px tall, suggestion shown as the placeholder.
function SetField({ label, value, placeholder, keyboardType, onChangeText, onEndEditing, testID }) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      testID={testID}
      accessibilityLabel={label}
      value={value}
      placeholder={placeholder}
      placeholderTextColor={t.colors.textMuted}
      keyboardType={keyboardType}
      onChangeText={onChangeText}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onEndEditing={onEndEditing ? (e) => onEndEditing(e && e.nativeEvent ? e.nativeEvent.text : value) : undefined}
      maxFontSizeMultiplier={1.4}
      selectTextOnFocus
      style={{
        flex: 1,
        minHeight: t.tap,
        borderWidth: focused ? 2 : 1,
        borderColor: focused ? t.colors.focus : t.colors.border,
        borderRadius: t.radius.md,
        backgroundColor: t.colors.surfaceAlt,
        color: t.colors.text,
        textAlign: 'center',
        ...t.type('bodyStrong'),
      }}
    />
  );
}
