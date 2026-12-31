import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Text } from '../components';
import { Chalk, DUST_MS, makeDust } from '../components/Chalk';
import { useData, useStore } from '../data';
import { createCoach } from '../coach';
import { useNewDay } from '../device/newDay';
import { askHistory } from '../history/nav';
import { canGoOn, goOn } from '../workout/end';
import { SummaryModal } from '../workout/Summary';
import { sumModel } from '../workout/sumModel';
import { openFocus, openPlanPage, openWorkoutDay, useFocusOpen, workoutReady } from '../workout/nav';
import { lifeModel } from '../plan/life';
import { LifeCard, MeetAskSheet } from '../plan/LifeCards';
import { Toast } from '../workout/TabCards';
import { useToast } from '../workout/LiftOrder';
import { heroModel } from './logic';
import { PainCheck } from '../body/PainCheck';
import { HealthAsk } from '../health/HealthAsk';
import { healthOk } from '../health/consent';
import { recentMeet } from '../meet/model';
import { MeetCard } from '../meet/MeetCards';
import { useTabSpace } from '../navigation/GlassTabBar';
import { PlanSetup } from '../setup/PlanSetup';
import { needsSetup, saveSetup } from '../setup/model';
import { useStable } from '../onboard/parts';
import { BodyCards, HeroCard, LiftsCard, SessionCard, WeekCard } from './Cards';
import { LiftPage } from './LiftPage';
import { liftPage } from './lifts';
import { part, useMoment } from './moment';
import { homeModel } from './today';
import { appNow } from '../device/clock';

// Home, from the interactive design (artifact 37b09024): the big number, today's session, weeks on
// plan, the three maxes (each opens its own page) and the body row. What it says is worked out in
// today.js; what moves after a workout is one clock in moment.js. One lime button: Start.
const TOP = 8;

// One function for good: a new one each time would work out all of Home again on every draw.
export function HomeScreen({ now = appNow }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  const win = useWindowDimensions();
  const nav = useNavigation();
  const onScreen = useIsFocused();
  const store = useStore();
  const { data } = useData();
  useNewDay(now);
  const coach = useMemo(() => createCoach({ now }), [now]);
  const td = coach.iso(coach.today());
  const hour = Math.floor(now() / 36e5); // a late workout's result goes after a few hours
  coach.set({ data, view: { tab: 'home', date: td, k: null, W: null } });

  // Home is the first screen, so one unreadable part of the saved data (say, a program day
  // without exercises) must not take the whole app down: each part falls back on its own.
  // Under an open workout nobody sees Home: it waits, so logging a set stays quick.
  const away = useFocusOpen();
  const shown = useRef(data);
  if (!away) shown.current = data;
  const seen = shown.current;
  const { m, life, meetDone, broken } = useMemo(() => {
    coach.set({ data: seen });
    let bad = false;
    const safe = (fn, fallback) => {
      try {
        return fn();
      } catch {
        bad = true;
        return fallback;
      }
    };
    let model = safe(() => homeModel(coach, now()), null);
    if (!model) {
      const hero = safe(() => heroModel(coach, now()), { kind: 'empty' });
      model = { bare: true, state: hero.kind, hero, session: { k: hero.k, name: hero.name, top: '' } };
    }
    return {
      m: model,
      // The plan needs something first, or this week is different (wireframes 14, 19, 20, 29).
      life: model.state === 'live' ? null : safe(() => lifeModel(coach, td), null),
      // Home after a meet (wireframe 30): the meet's result for 4 weeks.
      meetDone: safe(() => recentMeet(seen.profile || {}, td), null),
      broken: bad,
    };
  }, [coach, seen, now, td, hour]); // eslint-disable-line react-hooks/exhaustive-deps

  const [askOff, setAskOff] = useState(false); // the meet question was closed for now
  const toast = useToast(5000);
  const [painOpen, setPainOpen] = useState(false);
  const [painOk, setPainOk] = useState(false); // health answers agreed to (src/health)
  const openPain = () => { setPainOk(healthOk(store.get().profile)); setPainOpen(true); };
  // Setup: on its own until a plan is made; again from Build your plan.
  const [setupOpen, setSetupOpen] = useState(false);
  const firstRun = needsSetup(data);
  const [lift, setLift] = useState(null);

  // ---------- the first look after a workout ----------
  const top = m.top;
  const kind = !m.done ? null : m.state === 'record' || m.state === 'week' ? m.state : top.kind === 'gain' ? 'gain' : 'bar';
  const root = useRef(null);
  const number = useRef(null);
  const [dust, setDust] = useState(null);
  const { moment, skip } = useMoment({
    id: m.done ? m.done.id : null,
    at: m.done ? m.done.end : 0,
    kind,
    amount: kind === 'record' ? top.to - top.from : kind === 'gain' ? top.to : 0,
    onScreen,
    onPlay: () => {
      if (kind !== 'record') return;
      let box = { x: 40, y: insets.top + 60, w: 160, h: 72 };
      try {
        const a = number.current.getBoundingClientRect();
        const b = root.current.getBoundingClientRect();
        if (a.width) box = { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height };
      } catch { /* tests have no layout */ }
      setDust(makeDust(box.x + box.w / 2, box.y + box.h * 0.7, box.w / 2, 'home'));
    },
  });
  const { t: clock, tl } = moment;
  const dustT = useDerivedValue(() => part(clock.get(), tl.hit, tl.hit + DUST_MS), [tl]);
  const jolt = useAnimatedStyle(() => {
    const z = tl.kind === 'record' ? part(clock.get(), tl.hit, tl.hit + 420) : 1;
    const s = z > 0 && z < 1 ? 9 * (1 - z) * (1 - z) : 0;
    return { transform: [{ translateX: s * 0.5 * Math.sin(z * 46) }, { translateY: s * Math.cos(z * 36) }] };
  }, [tl]);

  // ---------- where things lead ----------
  // The next page opens out of the card, over Home; the tab changes under it. Closing readiness
  // leaves you here.
  const openDay = useStable((k, start, at) => {
    const go = () => nav.navigate('Workout');
    if (at && workoutReady()) {
      openWorkoutDay(k, start, { at, onGo: go });
      return;
    }
    openWorkoutDay(k, start);
    if (!start) openFocus();
    go();
  });
  const openPage = useStable((page) => {
    openPlanPage(page);
    nav.navigate('Workout');
  });
  const openHistory = useStable((what) => {
    askHistory(what);
    nav.navigate('History');
  });
  // A finished workout's summary, and going on with it when sets were left.
  const [see, setSee] = useState(null);
  const openSee = useStable((id) => {
    const sm = sumModel(coach, id, now());
    if (sm) setSee({ id, m: sm });
  });
  const goOnWith = useStable(async (id) => {
    const day = await goOn(store, id, now());
    // The tabs are made a moment after Home: until then it opens the plain way.
    if (workoutReady()) openWorkoutDay(day, false, { at: {}, onGo: () => { setSee(null); nav.navigate('Workout'); } });
    else {
      setSee(null);
      openDay(day, false);
    }
  });
  const seeMonth = useCallback((from) => openHistory({ from }), [openHistory]);
  const openLift = useStable((label) => {
    const page = liftPage(coach, label, td);
    if (page) setLift(page);
  });

  const session = life ? (
    <LifeCard key="session" life={life} coach={coach} store={store} today={td} hero={m.hero} front={onScreen} onStart={(at) => openDay(m.hero.k, true, at)} onPage={openPage} say={(text, undo) => toast.show(text, 'Undo', () => { toast.hide(); undo(); })} testID="hero-card" />
  ) : (
    <SessionCard
      key="session"
      m={m}
      moment={moment}
      now={now}
      mmss={coach.mmss}
      onStart={(k, at) => openDay(k, true, at)}
      onContinue={(at) => openDay(m.hero.k, false, at)}
      onBuild={() => setSetupOpen(true)}
      onSee={openSee}
      onNext={() => nav.navigate('Workout')}
      onPain={openPain}
    />
  );
  const inner = win.width - 48 - 32;
  const meet = meetDone ? <MeetCard key="meet" m={meetDone} home testID="home-meet" /> : null;
  const hero = m.bare ? null : <HeroCard key="hero" top={top} unit={m.unit} moment={moment} width={inner} tall={win.height} numRef={number} />;
  const week = m.bare || !m.week.days.length ? null : <WeekCard key="week" weeks={m.weeks} week={m.week} moment={moment} width={inner} onPress={seeMonth} />;
  // What matters most comes first: something to act on, a closed week, else the number.
  const first = life || m.state === 'rest' || m.state === 'live' || m.state === 'empty';
  const cards = m.state === 'week' && !life ? [week, session, meet, hero] : first ? [session, meet, hero, week] : [hero, session, meet, week];

  return (
    <View ref={root} collapsable={false} style={{ flex: 1, backgroundColor: '#000' }} onTouchStart={skip}>
      <ScrollView
        testID="screen-Home"
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + TOP, paddingHorizontal: 24, paddingBottom: 16 + tabSpace }}
      >
        <Text variant="hero" accessibilityRole="header" style={{ position: 'absolute', opacity: 0, height: 1 }}>Home</Text>
        <Animated.View style={[{ gap: 12 }, jolt]}>
          {broken ? (
            <Text tone="danger" testID="home-broken" style={{ color: t.colors.drop }}>
              Part of your saved program couldn't be read, so some of Home is hidden. Your workouts are safe.
            </Text>
          ) : null}
          {cards}
          {m.bare ? null : <LiftsCard lifts={m.lifts} unit={m.unit} gains={m.done && m.done.gains} moment={moment} onOpen={openLift} isNew={m.state === 'new'} />}
          {m.bare ? null : <BodyCards ready={m.ready} painLine={m.painLine} onPain={openPain} />}
        </Animated.View>
      </ScrollView>
      <Toast toast={toast.toast} bottom={tabSpace} />
      {dust ? <Chalk dust={dust} t={dustT} w={win.width} h={win.height} /> : null}
      {lift ? <LiftPage page={lift} onClosed={() => setLift(null)} /> : null}
      {see ? <SummaryModal m={see.m} onGoOn={canGoOn(coach, see.id, now()) ? () => goOnWith(see.id) : null} onClosed={() => setSee(null)} /> : null}
      {painOpen && !painOk ? <HealthAsk store={store} onDone={(said) => { if (said !== 'yes') setPainOpen(false); setPainOk(said === 'yes'); }} /> : null}
      {painOpen && painOk ? <PainCheck coach={coach} store={store} onClose={() => setPainOpen(false)} /> : null}
      {life && life.kind === 'ask' && !askOff && !firstRun ? <MeetAskSheet coach={coach} store={store} today={td} meet={life.meet} own={!!life.own} onPage={openPage} onClose={() => setAskOff(true)} /> : null}
      {firstRun || setupOpen ? (
        <PlanSetup
          coach={coach}
          store={store}
          visible
          today={td}
          onClose={firstRun ? null : () => setSetupOpen(false)}
          onDone={async (a) => {
            await saveSetup(coach, store, a, td);
            setSetupOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}
