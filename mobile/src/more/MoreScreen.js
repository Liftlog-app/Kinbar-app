import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useAccountState } from '../account';
import { createCoach } from '../coach';
import { useData, useStore } from '../data';
import { appNow } from '../device/clock';
import { ymOf } from '../history/logic';
import { askHistory, takeNote } from '../history/nav';
import { onTabAgain } from '../navigation/again';
import { coverMore } from '../navigation/barCover';
import { T, useStable } from '../onboard/parts';
import { FlyOver, Held } from '../plan/move';
import { Pages, usePages } from '../plan/pages';
import { PlanFlow } from '../plan/PlanFlow';
import { imported, undelete, withImport, withoutImport } from '../transfer/model';
import { openFocus, openWorkoutDay } from '../workout/nav';
import { useStill } from '../workout/TabCards';
import { Account } from './Account';
import { Meets, More } from './Front';
import { Settings } from './Settings';
import { Import, Transfer } from './Transfer';
import { meetsModel, moreModel, nextMeet, workouts } from './logic';

// The More tab, from the interactive design (#more):
//   More -> History (its own screen) | Meets -> the plan's meet pages | Settings -> Account
//   Settings -> Import and export -> what a file holds
// Pages open out of what you tapped (plan/pages.js keeps the stack). While another tab shows, nothing
// here is worked out again.
export function MoreScreen({ tab, now = appNow }) {
  const nav = useNavigation();
  const store = useStore();
  const { data, error } = useData();
  const { user } = useAccountState();
  const onScreen = useIsFocused();
  const still = useStill();
  const coach = useMemo(() => createCoach({ now }), [now]);
  coach.set({ data });
  const today = coach.iso(coach.today());
  const scroll = useRef(null);
  const n = useRef(0);
  const [flow, setFlow] = useState(null); // a page of the plan over Meets: { page, from, n }
  const [under, setUnder] = useState(''); // 'gone': it hides Meets. 'back': on its way out
  const [fresh, setFresh] = useState(0); // an import just made
  const [ghost, setGhost] = useState(null); // the row of a meet just deleted
  const [landAt, setLandAt] = useState(null); // { id, n }: one that is back
  const pages = usePages({
    first: ['more', { ready: true }],
    front: onScreen && !flow,
    ask: (p) => { if (p.page !== 'more') return false; if (nav.canGoBack()) nav.goBack(); return true; },
    onBack: () => {},
    onCover: () => {},
    onReveal: () => {},
  });
  const { push, pop, back, say, top, setPages } = pages;

  // More in the tab bar: back to the tab itself, or to its top when you are there.
  useEffect(() => onTabAgain('More', (here) => {
    if (flow) return;
    if (!here) setPages((ps) => ps.slice(0, 1));
    else if (top && top.page !== 'more') pop('more');
    else if (scroll.current) scroll.current.scrollTo({ y: 0, animated: !still });
  }));
  useEffect(() => {
    coverMore(!!flow);
    return () => coverMore(false);
  }, [flow]);

  // A meet deleted in History, opened from here: its row closes, and Undo brings it back.
  useEffect(() => {
    const x = onScreen && takeNote();
    if (!x) return undefined;
    if (!still && x.row) setGhost({ ...x.row, go: false });
    say(x.text, () => {
      x.undo();
      setGhost(null);
      if (x.row) setLandAt({ id: x.row.row.id, n: ++n.current });
    });
    const h = setTimeout(() => setGhost((g) => g && { ...g, go: true }), 160);
    return () => clearTimeout(h);
  }, [onScreen]); // eslint-disable-line react-hooks/exhaustive-deps
  const noGhost = useCallback(() => setGhost(null), []);

  const history = (what) => {
    askHistory({ on: 'More', ...what });
    nav.navigate('History');
  };
  const openMeet = (id, from) => {
    const rows = meetsModel(coach, data, today);
    const at = rows.findIndex((r) => r.id === id);
    history({ id, from, back: 'Meets', row: { row: rows[at], at } });
  };
  const openNext = (from) => {
    setUnder('');
    setFlow({ page: nextMeet(coach, today).to, from, n: ++n.current });
  };
  const live = coach.liveSess();
  // A day opened from the plan is trained in the Workout tab.
  const onDay = (k, at) => {
    if (live && live[1].s === k) {
      openWorkoutDay(k);
      openFocus();
      setFlow(null);
      nav.navigate('Workout');
    } else openWorkoutDay(k, true, { at, onGo: () => { setFlow(null); nav.navigate('Workout'); } });
  };
  const add = async (plan) => {
    const was = (store.get().profile || {}).lastImport;
    const ids = Object.keys(plan.sessions);
    await store.replaceAll(undelete(withImport(store.get(), plan, today), ids), { quiet: false });
    setFresh(++n.current);
    pop('transfer');
    say(`${workouts(plan.count)} added to History`, () => store.replaceAll(withoutImport(store.get(), now(), ids, was), { quiet: false }));
  };
  const seeThem = () => {
    const d = imported(data).map((id) => data.sessions[id].date).sort();
    history({ month: ymOf(d[d.length - 1]) });
  };
  const wiped = useStable(() => {
    setPages((ps) => ps.slice(0, 1));
    nav.navigate('Home');
  });

  const draw = (p) => {
    switch (p.page) {
      case 'meets': return <Meets next={nextMeet(coach, today)} rows={meetsModel(coach, data, today)} unit={coach.unit()} onBack={back} onNext={openNext} onOpen={openMeet} ghost={ghost} onGhost={noGhost} landAt={landAt} />;
      case 'settings': return <Settings coach={coach} store={store} data={data} error={error} who={user ? user.email || user.name || 'Google account' : ''} onBack={back} onAccount={(from) => push('account', { how: 'grow', from })} onTransfer={(from) => { setFresh(0); push('transfer', { how: 'grow', from }); }} />;
      case 'account': return <Account store={store} say={say} onBack={back} onWiped={wiped} />;
      case 'transfer': return <Transfer coach={coach} store={store} data={data} today={today} say={say} fresh={fresh} onBack={back} onFile={(file) => push('import', { how: 'fade', file })} onSee={seeThem} />;
      case 'import': return <Import key={p.n || 0} coach={coach} data={data} file={p.file} today={today} say={say} onBack={back} onAdd={add} onAgain={(file) => setPages((ps) => ps.map((x) => (x.key === p.key ? { ...x, file, n: (x.n || 0) + 1 } : x)))} />;
      default: return <More m={moreModel(coach, data)} scroll={scroll} onHistory={(from) => history({ from })} onMeets={(from) => push('meets', { how: 'grow', from })} onSettings={(from) => push('settings', { how: 'grow', from })} />;
    }
  };
  return (
    <View testID={`screen-${tab.name}`} collapsable={false} style={{ flex: 1, backgroundColor: '#000000' }}>
      <View collapsable={false} style={{ flex: 1, opacity: flow && under === 'gone' ? 0 : 1 }} pointerEvents={flow ? 'none' : 'auto'} accessibilityElementsHidden={!!flow} importantForAccessibility={flow ? 'no-hide-descendants' : 'auto'}>
        <Held hold={!onScreen || (!!flow && under !== 'back')}><Pages nav={pages} draw={draw} /></Held>
      </View>
      {flow ? (
        <View key={flow.n} collapsable={false} style={StyleSheet.absoluteFill}>
          <PlanFlow
            coach={coach}
            data={data}
            store={store}
            clock={now}
            today={today}
            start={flow.page}
            grow={flow.from}
            home="Meets"
            front={onScreen}
            onDay={onDay}
            onBack={() => { setFlow(null); setUnder(''); }}
            onCover={() => setUnder('gone')}
            onReveal={(x) => { setUnder('back'); if (x && x.text) say(x.text, x.undo ? () => store.putProfile(x.undo) : undefined); }}
          />
          <FlyOver Text={T} />
        </View>
      ) : null}
    </View>
  );
}
