import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { createCoach } from '../coach';
import { useData, useStore } from '../data';
import { appNow } from '../device/clock';
import { useStable } from '../onboard/parts';
import { Pages, usePages } from '../plan/pages';
import { useStill } from '../workout/TabCards';
import { openFocus, openWorkoutDay } from '../workout/nav';
import { Month } from './Month';
import { Past } from './Past';
import { Records } from './Records';
import { Search } from './Search';
import { docWith, dropMeet, liftsOf, meetPatch, profileBefore } from './edit';
import { historyOf, monthModel, recordsModel, rowModel, searchModel, shiftMonth, startMonth, workoutModel, ymOf } from './logic';
import { leaveNote, takeHistory } from './nav';
import { readHistSeen, saveHistSeen } from './seen';

// History, from the interactive design (#history): the month, a workout or meet, Records and Search.
// Each page opens out of what you tapped (plan/pages.js keeps the stack). It is made anew every time
// it opens, over the tab you came from.
let count = 0;
export function HistoryScreen({ tab, now = appNow }) {
  const nav = useNavigation();
  const { data } = useData();
  const store = useStore();
  const still = useStill();
  const coach = useMemo(() => createCoach({ now }), [now]);
  coach.set({ data });
  const today = coach.iso(coach.today());
  const [asked] = useState(() => takeHistory() || { on: 'More' });
  const on = asked.on || 'Home';
  const [m, setM] = useState(() => asked.month || startMonth(coach, data, today));
  const [mode, setMode] = useState('heavy');
  const [q, setQ] = useState({ text: '', pick: '', max: 30 });
  const [ghost, setGhost] = useState(null); // the row of a workout just deleted
  const [rowLand, setRowLand] = useState(null); // { id, n }: the row of one that is back
  const [landing, setLanding] = useState(null); // { id, date, knock, hide }: a day that lands
  const [lit, setLit] = useState(null); // { names, n }
  const [ready, setReady] = useState(false);
  const past = useRef(null);
  const pages = usePages({
    first: asked.id && historyOf(coach, data).by[asked.id] ? ['workout', { id: asked.id, how: 'grow', from: asked.from }] : ['month', { how: 'grow', from: asked.from }],
    front: true,
    ask: (p) => (p.page === 'workout' && past.current ? past.current.leave() : false),
    onBack: () => nav.navigate(on),
    onCover: () => setReady(true),
    onReveal: () => {},
  });
  const { push, pop, back, say, top, setPages, layers } = pages;

  // The first look after a workout: its day lands on the calendar.
  useEffect(() => {
    const x = historyOf(coach, data).list[0];
    if (!x || x.live || x.meet || x.date !== today || asked.id) return undefined;
    let off = false;
    readHistSeen().then((id) => {
      if (id === x.id) return;
      saveHistSeen(x.id);
      if (!off && !still) setLanding({ id: ++count, date: x.date, knock: 16, hide: true });
    });
    return () => { off = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const waits = ready && landing && landing.hide;
  useEffect(() => { if (waits) setLanding((l) => ({ ...l, hide: false })); }, [waits]);
  useEffect(() => {
    if (!ghost || ghost.go) return undefined;
    const h = setTimeout(() => setGhost((g) => g && { ...g, go: true }), 160);
    return () => clearTimeout(h);
  }, [ghost]);

  const open = useStable((id, from, lift) => {
    const x = historyOf(coach, data).by[id];
    if (!x) return;
    if (x.live) {
      // A workout in progress opens in the Workout tab, where it can be logged.
      openWorkoutDay(x.doc.s);
      openFocus();
      nav.navigate('Workout');
      return;
    }
    setM(ymOf(x.date));
    setLit(lift ? { names: x.lifts.filter((l) => l.k === lift).map((l) => l.n), n: ++count } : null);
    push('workout', { id, how: 'grow', from });
  });
  const month = useStable((k) => { setGhost(null); setLanding(null); setM(shiftMonth(m, k)); });
  const light = useStable((names) => setLit({ names, n: ++count }));

  // Changes a saved workout or meet, and hands back how to undo it.
  const write = (x, lifts, draft) => {
    if (x.meet) {
      const pr = store.get().profile;
      const was = profileBefore(pr);
      store.putProfile(meetPatch(pr, coach.unit(), x.date, draft));
      return () => store.putProfile(was);
    }
    const doc = store.getSession(x.id);
    store.putSession(x.id, docWith(doc, lifts, now()));
    return () => store.putSession(x.id, { ...doc, updated: Math.max(now(), store.getSession(x.id) ? store.getSession(x.id).updated + 1 : 0) });
  };
  const save = useStable((x, draft) => {
    const undo = write(x, x.meet ? null : liftsOf(draft), draft);
    say('Workout updated', undo);
  });
  const remove = useStable((x, i, k) => write(x, x.lifts.map((l, j) => ({ n: l.n, sets: j === i ? l.sets.filter((_, z) => z !== k) : l.sets })).filter((l) => l.sets.length)));
  const del = useStable((x) => {
    const row = rowModel(coach, x);
    const at = historyOf(coach, data).list.filter((y) => ymOf(y.date) === ymOf(x.date)).indexOf(x);
    const hasMonth = pages.pages.some((p) => p.page === 'month');
    let undo;
    if (x.meet) {
      const pr = store.get().profile;
      const was = profileBefore(pr);
      store.putProfile(dropMeet(pr, coach.unit(), x.date));
      undo = () => store.putProfile(was);
    } else {
      const doc = store.getSession(x.id);
      store.delSession(x.id);
      undo = () => store.restoreSession(x.id, doc);
    }
    setM(ymOf(x.date));
    setLanding(null);
    if (!still) setGhost({ row, at, go: false });
    if (hasMonth) pop('month');
    else if (asked.row) {
      // Opened from Meets: its row closes there, with Undo.
      leaveNote({ text: `${x.name} deleted`, undo, row: asked.row });
      pop();
      return;
    } else {
      // Opened straight from another tab: the calendar comes in under it, for the Undo.
      setPages([{ key: `month${++count}`, page: 'month', how: 'grow' }, { ...top, leaving: true }]);
      layers.current[top.key].leave(() => setPages((ps) => ps.filter((p) => p.key !== top.key)));
    }
    say(`${x.name} deleted`, () => {
      undo();
      setGhost(null);
      setM(ymOf(x.date));
      if (still) return;
      const n = ++count;
      setLanding({ id: n, date: x.date, knock: 0 });
      setRowLand({ id: x.id, n });
    });
  });
  const noGhost = useCallback(() => setGhost(null), []);

  const under = (i) => { const p = pages.pages[i - 1]; return !p ? asked.back || on : p.page === 'records' ? 'Records' : p.page === 'search' ? 'Search' : 'History'; };
  const draw = (p, i) => {
    if (p.page === 'workout') {
      const w = workoutModel(coach, data, p.id, today);
      if (!w) return null;
      return <Past ref={past} w={w} coach={coach} back={under(i)} onBack={back} say={say} lit={lit} setLit={light} onDelete={() => del(w.x)} onSave={(d) => save(w.x, d)} onRemove={(a, b) => remove(w.x, a, b)} />;
    }
    if (p.page === 'records') return <Records rm={recordsModel(coach, data, today, mode)} mode={mode} onMode={setMode} onBack={back} onOpen={open} />;
    if (p.page === 'search') return <Search sm={searchModel(coach, data, q.text, q.pick, today, q.max)} q={q} setQ={setQ} onBack={back} onOpen={open} opened={!!p.open} />;
    return <Month mm={monthModel(coach, data, m, today)} back={on} onBack={back} onMonth={month} onOpen={open} onRecords={(from) => { setMode('heavy'); push('records', { how: 'grow', from }); }} onSearch={(from) => { setQ({ text: '', pick: '', max: 30 }); push('search', { how: 'grow', from }); }} ghost={ghost} onGhost={noGhost} landing={landing} rowLand={rowLand} />;
  };
  return <View testID={`screen-${tab.name}`} collapsable={false} style={{ flex: 1 }}><Pages nav={pages} draw={draw} /></View>;
}
