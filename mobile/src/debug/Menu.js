// The debug menu: one plain list with search, favourites and what you used last. Clear labels
// come before looks here.
import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { initialWindowMetrics } from 'react-native-safe-area-context';
import { Text } from '../components/Text';
import { GoButton, OutlinePill } from '../components/Launch';
import { useTheme } from '../theme';
import { appNow, clockState } from '../device/clock';
import { SECTIONS, find, search } from './items';
import * as A from './acts';
import * as W from './world';
import { maxes, todayPlan } from './inspect';
import { copy, report } from './report';
import { note, noteError } from './log';
import { say, ui, useUi } from './ui';

const { world } = W;
const edge = (initialWindowMetrics && initialWindowMetrics.insets) || { top: 24, bottom: 16 };
const MENU = 'menu'; // favourites and last used, kept with the test data

let marks = { fav: [], last: [] };
let read = false;
async function readMarks() {
  if (read) return;
  read = true;
  try { marks = { ...marks, ...JSON.parse((await W.readBox(MENU)) || '{}') }; } catch { /* starts empty */ }
}
const saveMarks = () => W.writeBox(MENU, JSON.stringify(marks)).catch(() => {});

// Do one thing: close the menu, show that it is busy, then one line about how it went.
let busy = false;
export async function perform(name, fn, { keep } = {}) {
  if (busy) return;
  busy = true;
  note('menu', name);
  if (!keep) ui.set({ open: false, preview: null });
  say('');
  A.onProgress((text) => ui.set({ busy: text }));
  if (!keep) ui.set({ busy: 'One moment…' });
  try {
    const text = await fn();
    ui.set({ busy: '' });
    if (typeof text === 'string') say(text);
  } catch (e) {
    ui.set({ busy: '' });
    if (!(e instanceof A.Say)) noteError(e);
    say((e && e.message) || 'That didn’t work.', true);
  } finally {
    busy = false;
  }
}

export function Menu({ onEnter }) {
  const c = useTheme().colors;
  const { open } = useUi();
  if (!open) return null;
  return (
    <Modal visible animationType="none" onRequestClose={() => ui.set({ open: false })} statusBarTranslucent navigationBarTranslucent>
      <View testID="debug-menu" style={{ flex: 1, backgroundColor: c.bg, paddingTop: edge.top }}>
        {world.isOn() ? <Inside /> : <Off onEnter={onEnter} />}
      </View>
    </Modal>
  );
}

// Outside test mode there is one thing to do.
function Off({ onEnter }) {
  const c = useTheme().colors;
  const [msg, setMsg] = useState('');
  const go = async () => {
    setMsg('Switching…');
    try {
      if (!(await onEnter())) setMsg('Test mode is on. Close Kinbar and open it again.');
    } catch (e) {
      setMsg(e.message);
    }
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 24, gap: 16 }}>
      <Head title="Debug menu" onBack={() => ui.set({ open: false })} back="Close" />
      <Text variant="body">Test mode opens a separate, made-up profile. Your real workouts are set aside untouched and come back exactly as they were when you leave it. Nothing in test mode is backed up, bought or deleted for real.</Text>
      <GoButton label="Turn on test mode" icon={null} onPress={go} testID="debug-enter" />
      <OutlinePill label="Copy bug report" onPress={() => { copy(report()); setMsg('Bug report copied.'); }} testID="debug-report-off" />
      {msg ? <Text variant="body" style={{ color: c.text }} testID="debug-off-msg">{msg}</Text> : null}
    </ScrollView>
  );
}

function Head({ title, back, onBack, children }) {
  return (
    <View>
      <Pressable onPress={onBack} accessibilityRole="button" testID="debug-back" hitSlop={8} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
        <Text variant="body" tone="muted">{`‹ ${back}`}</Text>
      </Pressable>
      <Text variant="title" accessibilityRole="header">{title}</Text>
      {children}
    </View>
  );
}

function Inside() {
  const c = useTheme().colors;
  const [, draw] = useState(0);
  const again = () => draw((n) => n + 1);
  const [page, setPage] = useState(null); // a section id, 'date' | 'plan' | 'maxes' | 'snaps', or null
  const [from, setFrom] = useState(null); // the section a page was opened from
  const [q, setQ] = useState('');
  const [ask, setAsk] = useState(null); // { title, text, options: [[label, fn, name]] }
  useEffect(() => { readMarks().then(again); return world.subscribe(again); }, []);

  const start = (x, fn) => {
    marks = { ...marks, last: [x.id, ...marks.last.filter((i) => i !== x.id)].slice(0, 6) };
    saveMarks();
    return perform(x.title, fn, x).then(again);
  };
  const travel = (x, target) => {
    const go = (o) => start(x, () => A.jump(target, o));
    if (!A.goesBack(target)) return go();
    const s = A.snapBefore(target == null ? Date.now() : target);
    return setAsk({
      title: 'This goes back in time',
      text: s ? `Workouts you did after that moment would lie in the future. You can bring back the snapshot from ${A.when(s.at)} (${s.name}) instead.` : 'Workouts you did after that moment will lie in the future. There is no snapshot from before it.',
      options: [...(s ? [['Bring back the snapshot', () => go({ from: s.id }), 'snap']] : []), ['Only move the clock', () => go(), 'clock']],
    });
  };
  const pick = (x) => {
    if (x.soon) return undefined;
    if (x.page) {
      marks = { ...marks, last: [x.id, ...marks.last.filter((i) => i !== x.id)].slice(0, 6) };
      saveMarks();
      setFrom(page);
      return setPage(x.page);
    }
    if (x.ask) return setAsk({ ...x.ask, options: [[x.ask.yes, () => start(x, x.run), 'yes']] });
    if (x.time) {
      let target;
      try { target = x.time(); } catch (e) { return setAsk({ title: x.title, text: e.message, options: [] }); }
      return travel(x, target);
    }
    return start(x, x.run);
  };
  const star = (x) => {
    marks = { ...marks, fav: marks.fav.includes(x.id) ? marks.fav.filter((i) => i !== x.id) : [...marks.fav, x.id] };
    saveMarks();
    again();
  };
  const row = (x, where) => <Row key={x.id} x={x} where={where} fav={marks.fav.includes(x.id)} onPress={() => pick(x)} onStar={() => star(x)} />;

  const section = SECTIONS.find((s) => s.id === page);
  const list = { paddingHorizontal: 24, paddingBottom: 32 + edge.bottom };
  let body;
  if (ask) {
    body = (
      <ScrollView contentContainerStyle={{ ...list, gap: 16 }} testID="debug-ask">
        <Head title={ask.title} back="Back" onBack={() => setAsk(null)} />
        <Text variant="body">{ask.text}</Text>
        {ask.options.map(([label, fn, id], i) => (i === 0 ? <GoButton key={id} label={label} icon={null} onPress={() => { setAsk(null); fn(); }} testID={`debug-ask-${id}`} /> : <OutlinePill key={id} label={label} onPress={() => { setAsk(null); fn(); }} testID={`debug-ask-${id}`} />))}
        <OutlinePill label={ask.options.length ? 'Cancel' : 'Back'} onPress={() => setAsk(null)} testID="debug-ask-no" />
      </ScrollView>
    );
  } else if (section) {
    body = (
      <ScrollView key={section.id} contentContainerStyle={list} testID={`debug-page-${section.id}`} keyboardShouldPersistTaps="handled">
        <Head title={section.title} back="Debug menu" onBack={() => setPage(null)} />
        <View style={{ height: section.items[0].group ? 0 : 16 }} />
        {section.items.map((x) => (x.group ? <Group key={`g-${x.group}`} text={x.group} /> : row(x)))}
      </ScrollView>
    );
  } else if (page) {
    const P = { date: PickDate, plan: PlanPage, maxes: MaxPage, snaps: Snaps }[page];
    body = <ScrollView contentContainerStyle={{ ...list, gap: 12 }} keyboardShouldPersistTaps="handled"><P back={(SECTIONS.find((s) => s.id === from) || { title: 'Debug menu' }).title} onBack={() => setPage(from)} onTravel={(at) => travel(find('t-pick'), at)} onAsk={setAsk} /></ScrollView>;
  } else {
    const hits = q.trim() ? search(q) : null;
    body = (
      <ScrollView contentContainerStyle={list} testID="debug-home" keyboardShouldPersistTaps="handled">
        <Head title="Debug menu" back="Close" onBack={() => ui.set({ open: false })}>
          <Text variant="body" style={{ marginTop: 4 }} testID="debug-when">{`${A.when(appNow())}${clockState() ? ', pretend' : ''}`}</Text>
          <Text variant="caption" tone="muted" testID="debug-who">{world.state().who}</Text>
        </Head>
        <OutlinePill label="Exit test mode" onPress={() => perform('Exit test mode', async () => ((await W.exit()) ? null : 'Test mode is off. Close Kinbar and open it again to see your real data.'))} testID="debug-exit" style={{ marginTop: 16 }} />
        <TextInput value={q} onChangeText={setQ} placeholder="Search" placeholderTextColor={c.hint} autoCorrect={false} autoCapitalize="none" accessibilityLabel="Search the debug menu" testID="debug-search" style={{ marginTop: 16, minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: c.line, paddingHorizontal: 16, color: c.text, fontSize: 16 }} />
        {hits ? (
          <>
            <Group text={`${hits.length} found`} />
            {hits.map((x) => row(x, true))}
          </>
        ) : (
          <>
            {[['Favourites', marks.fav], ['Used last', marks.last]].map(([t, ids]) => {
              const xs = ids.map(find).filter(Boolean);
              return xs.length ? <View key={t}><Group text={t} />{xs.map((x) => row(x, true))}</View> : null;
            })}
            <Group text="Everything" />
            {SECTIONS.map((s) => (
              <Pressable key={s.id} onPress={() => setPage(s.id)} accessibilityRole="button" testID={`debug-s-${s.id}`} style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderColor: c.border }}>
                <Text variant="bodyStrong">{s.title}</Text>
                <Ionicons name="chevron-forward" size={20} color={c.textMuted} />
              </Pressable>
            ))}
          </>
        )}
      </ScrollView>
    );
  }
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>{body}</KeyboardAvoidingView>;
}

function Group({ text }) {
  return <Text variant="label" tone="muted" accessibilityRole="header" style={{ marginTop: 24, marginBottom: 8 }}>{text}</Text>;
}
function Row({ x, where, fav, onPress, onStar }) {
  const c = useTheme().colors;
  const on = x.on ? x.on() : false;
  const sub = x.soon || x.sub;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderColor: c.border }}>
      <Pressable onPress={onPress} disabled={!!x.soon} accessibilityRole="button" accessibilityState={{ disabled: !!x.soon, selected: on }} testID={`debug-i-${x.id}`} style={({ pressed }) => ({ flex: 1, minHeight: 52, paddingVertical: 8, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
        {where ? <Text variant="unit" tone="muted">{x.at}</Text> : null}
        <Text variant="body" style={{ color: x.soon ? c.textMuted : c.text }}>{x.title}</Text>
        {sub ? <Text variant="caption" tone="muted">{sub}</Text> : null}
      </Pressable>
      {on ? <Ionicons name="checkmark" size={20} color={c.text} accessibilityLabel="On now" /> : null}
      {x.soon ? null : (
        <Pressable onPress={onStar} accessibilityRole="button" accessibilityLabel={fav ? `Remove ${x.title} from favourites` : `Add ${x.title} to favourites`} testID={`debug-star-${x.id}`} style={{ width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' }}>
          <Ionicons name={fav ? 'star' : 'star-outline'} size={20} color={fav ? c.text : c.textMuted} />
        </Pressable>
      )}
    </View>
  );
}

const two = (n) => String(n).padStart(2, '0');
function Field(p) {
  const c = useTheme().colors;
  return <TextInput autoCorrect={false} selectTextOnFocus placeholderTextColor={c.hint} {...p} style={{ minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: c.line, paddingHorizontal: 16, color: c.text, fontSize: 16 }} />;
}
export function readMoment(date, time) {
  const a = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(date.trim());
  const b = /^(\d{1,2})[:.](\d{2})$/.exec(time.trim());
  if (!a || !b || +b[1] > 23 || +b[2] > 59) return null;
  const d = new Date(+a[1], +a[2] - 1, +a[3], +b[1], +b[2]);
  return d.getMonth() === +a[2] - 1 && d.getDate() === +a[3] && +a[1] >= 2020 && +a[1] < 2100 ? d.getTime() : null;
}
function PickDate({ back, onBack, onTravel }) {
  const c = useTheme().colors;
  const d0 = new Date(appNow());
  const iso = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  const [date, setDate] = useState(iso(d0));
  const [time, setTime] = useState(`${two(d0.getHours())}:${two(d0.getMinutes())}`);
  const at = readMoment(date, time);
  const shift = (days, months = 0) => {
    const d = new Date(at || appNow());
    d.setMonth(d.getMonth() + months);
    d.setDate(d.getDate() + days);
    setDate(iso(d));
  };
  return (
    <>
      <Head title="Pick a date and time" back={back} onBack={onBack} />
      <Text variant="caption" tone="muted">Date, as year-month-day</Text>
      <Field value={date} onChangeText={setDate} accessibilityLabel="Date" testID="debug-date-in" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[['−1 month', 0, -1], ['−1 day', -1], ['+1 day', 1], ['+1 month', 0, 1]].map(([t, d, m]) => <OutlinePill key={t} label={t} onPress={() => shift(d, m)} testID={`debug-date-${t}`} />)}
      </View>
      <Text variant="caption" tone="muted">Time, 24 hours</Text>
      <Field value={time} onChangeText={setTime} accessibilityLabel="Time" testID="debug-time-in" />
      <Text variant="body" style={{ color: at ? c.text : c.drop }} testID="debug-date-say">{at ? A.when(at) : 'That isn’t a date and time.'}</Text>
      <GoButton label="Go there" icon={null} disabled={!at} onPress={() => onTravel(at)} testID="debug-date-go" />
    </>
  );
}

function PlanPage({ back, onBack }) {
  const m = useMemo(() => { try { return todayPlan(); } catch (e) { noteError(e); return { title: `Couldn’t read the plan: ${e.message}`, rows: [] }; } }, []);
  return (
    <>
      <Head title="Today’s plan" back={back} onBack={onBack}><Text variant="body" style={{ marginTop: 4 }} testID="debug-plan-title">{m.title}</Text></Head>
      {m.rows.map((r, i) => (
        <Box key={i}>
          <Text variant="bodyStrong">{r.name}</Text>
          <Text variant="body">{`${r.weight} · ${r.target}`}</Text>
          <Text variant="caption" tone="muted">{`Why: ${r.why}`}</Text>
        </Box>
      ))}
    </>
  );
}
function MaxPage({ back, onBack }) {
  const m = useMemo(() => { try { return maxes(); } catch (e) { noteError(e); return []; } }, []);
  return (
    <>
      <Head title="Current maxes" back={back} onBack={onBack} />
      {m.map((r) => (
        <Box key={r.name}>
          <Text variant="bodyStrong">{`${r.name}: ${r.now}`}</Text>
          <Text variant="caption" tone="muted">{r.from}</Text>
          {r.check ? <Text variant="caption">{r.check}</Text> : null}
          {r.steps.map((s) => <Text key={s} variant="caption">{s}</Text>)}
          {r.n > r.steps.length ? <Text variant="caption" tone="muted">{`and ${r.n - r.steps.length} earlier workouts`}</Text> : null}
        </Box>
      ))}
    </>
  );
}
function Box({ children }) {
  const c = useTheme().colors;
  return <View style={{ backgroundColor: c.surface, borderRadius: 24, padding: 16, gap: 4 }}>{children}</View>;
}
function Snaps({ back, onBack, onAsk }) {
  const [name, setName] = useState('');
  const mine = world.snaps().filter((s) => !s.auto);
  const auto = world.snaps().filter((s) => s.auto);
  const load = (s) => perform(`Load snapshot`, async () => { await A.undoPoint('Load a snapshot'); await W.loadSnap(s.id); return `${s.name} is loaded. It is ${A.when(appNow())}.`; });
  const line = (s) => (
    <Box key={s.id}>
      <Text variant="bodyStrong">{s.auto ? `Before: ${s.name}` : s.name}</Text>
      <Text variant="caption" tone="muted">{`${A.when(s.at)} · ${s.who}`}</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
        <OutlinePill label="Load" onPress={() => load(s)} testID={`debug-snap-load-${s.id}`} />
        {s.auto ? null : <OutlinePill label="Delete" onPress={() => onAsk({ title: `Delete “${s.name}”?`, text: 'Only this snapshot is deleted.', options: [['Delete it', () => W.dropSnap(s.id), 'yes']] })} testID={`debug-snap-del-${s.id}`} />}
      </View>
    </Box>
  );
  return (
    <>
      <Head title="Snapshots" back={back} onBack={onBack} />
      <Text variant="caption" tone="muted">Everything in the test profile and its pretend date.</Text>
      <Field value={name} onChangeText={setName} placeholder="Name" maxLength={40} accessibilityLabel="Snapshot name" testID="debug-snap-name" />
      <GoButton label="Save snapshot" icon={null} disabled={!name.trim()} onPress={() => perform('Save snapshot', async () => { await W.saveSnap(name.trim()); setName(''); }, { keep: true })} testID="debug-snap-save" />
      {mine.map(line)}
      {auto.length ? <Group text="Saved by itself before each action" /> : null}
      {auto.map(line)}
    </>
  );
}
