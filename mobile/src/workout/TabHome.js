import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Chalk, DUST_MS, makeDust } from '../components/Chalk';
import { Card, Label, Push } from '../home/parts';
import { useTabSpace } from '../navigation/GlassTabBar';
import { C, T, useStable } from '../onboard/parts';
import { AfterCard, LifeCard } from '../plan/LifeCards';
import { planLive } from '../plan/settings';
import { planOf } from '../plan/view';
import { isOwn } from '../program/own';
import { FreeLive, FreeRow, PlanCard, Title, Toast, WeekCard } from './TabCards';
import { useToast } from './LiftOrder';
import { tabModel, weekModel } from './tab';

// The Workout tab, from the interactive Workout design: your plan, the week (or the card the plan
// needs first), and Free session. What it says is worked out in tab.js.
export const TabHome = React.memo(function TabHome({ coach, data, store, now, front, flash, news, fresh, onFresh, onSession, onLive, onPage, onSee, onGoOn, onFree }) {
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  const { width, height } = useWindowDimensions();
  const hour = Math.floor(now() / 36e5);
  const toast = useToast(5000);
  // A meet PR lands: the page takes the hit and chalk flies.
  const [dust, setDust] = useState(null);
  const dustT = useSharedValue(0);
  const hit = useSharedValue(1);
  const jolt = useAnimatedStyle(() => {
    const t = hit.get();
    const s = 9 * (1 - t) ** 2;
    return { transform: [{ translateX: t < 1 ? s * 0.5 * Math.sin(t * 46) : 0 }, { translateY: t < 1 ? s * Math.cos(t * 36) : 0 }] };
  });
  const strike = useStable((b) => {
    hit.set(0);
    hit.set(withTiming(1, { duration: 420, easing: Easing.linear }));
    if (b) setDust(makeDust(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, 'home'));
  });
  useEffect(() => {
    if (!dust) return undefined;
    dustT.set(0);
    let f = requestAnimationFrame(() => { f = requestAnimationFrame(() => dustT.set(withTiming(1, { duration: DUST_MS, easing: Easing.linear }))); });
    const h = setTimeout(() => setDust(null), DUST_MS + 200);
    return () => { cancelAnimationFrame(f); clearTimeout(h); };
  }, [dust, dustT]);
  const [week, setWeek] = useState(null); // the week a choice on the card moves the plan bar to
  const { m, broken } = useMemo(() => {
    try {
      return { m: tabModel(coach, now()) };
    } catch {
      return { m: { today: '', date: '', empty: true }, broken: true };
    }
  }, [coach, data, now, hour]); // eslint-disable-line react-hooks/exhaustive-deps
  // Just finished: the week that workout was in stands there first, also when it closed the week.
  const shown = useMemo(() => {
    if (!fresh || !m.week || m.week.days.some((d) => d.id === fresh)) return m.week;
    const s = (data.sessions || {})[fresh];
    const w = s ? weekModel(coach, m.today, now(), coach.sW(s)) : null;
    return w && w.days.some((d) => d.id === fresh) ? w : m.week;
  }, [coach, data, fresh, m, now]);
  const isFresh = !!(fresh && shown && shown.days.some((d) => d.id === fresh));
  const scroll = useRef(null);
  const page = useStable(onPage);
  const openPlan = useStable((bar) => onPage(undefined, { from: bar }));
  // The pencil on a day of this week: the editor opens straight on that day.
  const own = isOwn(coach.prog());
  const canEdit = own || !!planOf(coach.__data().profile || {});
  const editDay = useStable((k, box) => {
    if (own && planLive(coach)) return toast.show('Finish your workout first');
    return onPage('day', { day: k, from: box && box.y > 40 ? { x: box.x, y: box.y, s: 28 } : null });
  });
  // Something changed on a page of the plan: it says so here, and Undo brings that page back.
  useLayoutEffect(() => {
    if (!news) return;
    if (scroll.current && scroll.current.scrollTo) scroll.current.scrollTo({ y: 0, animated: false });
    toast.show(news.text, 'Undo', () => {
      toast.hide();
      if (typeof news.undo === 'function') news.undo();
      else store.putProfile(news.undo);
      if (news.page) onPage(news.page, { first: news.first });
    });
  }, [news]); // eslint-disable-line react-hooks/exhaustive-deps

  // On a short phone a long session puts its button under the tab bar: a copy stands above the bar
  // until the real one is on the screen (the design keeps the button there the same way).
  const short = height <= 800;
  const press = useRef(null);
  const place = useRef({ list: 0, card: 0, y: 0 });
  const [label, setLabel] = useState('');
  const [below, setBelow] = useState(false);
  const check = useStable(() => {
    const p = place.current;
    setBelow(short && p.card > 0 && p.list + p.card - 16 - p.y > height - tabSpace + 22);
  });

  const planCard = m.plan && !m.free ? (
    <PlanCard key="plan" plan={m.plan} at={week != null ? week - 0.5 : null} week={week} front={front} onPress={openPlan} />
  ) : null;
  const main = m.free ? <FreeLive key="free" free={m.free} onLive={onLive} />
    : m.life && !m.week ? <LifeCard key={`life-${m.life.kind}`} life={m.life} coach={coach} store={store} today={m.today} front={front} onStart={onSession} onPage={page} onWeek={setWeek} onStrike={strike} say={(text, undo) => toast.show(text, 'Undo', () => { toast.hide(); undo(); })} />
    : shown ? <WeekCard key="week" week={shown} coach={coach} now={now} fresh={isFresh && front ? fresh : null} onMoved={onFresh} onStart={(k, at) => onSession(k, true, at)} onLive={onLive} onSee={onSee} onGoOn={onGoOn} onEdit={canEdit ? editDay : null} main={press} onMain={setLabel} onSize={(e) => { place.current.card = e.nativeEvent.layout.y + e.nativeEvent.layout.height; check(); }} />
    : (
      <Card key="none" testID="wk-up-next">
        <Label>{broken ? 'Workout' : 'No plan yet'}</Label>
        <T c={C.soft} style={{ marginTop: 8 }} testID={broken ? 'wk-broken' : undefined}>
          {broken ? 'Part of your saved program couldn’t be read. Your workouts are safe.' : 'Set up your plan and the next session shows here.'}
        </T>
      </Card>
    );
  const after = m.week && m.week.recovery && m.life ? <AfterCard key="after" then={m.life.then} onPage={page} /> : null;
  // The plan always stands first, also on a short phone (Nheil 2026-12-30): the copy of the button covers those.
  const cards = [planCard, main, after];
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }} testID="wk-home">
      <ScrollView
        ref={scroll}
        testID="screen-Workout"
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={short ? (e) => { place.current.y = e.nativeEvent.contentOffset.y; check(); } : undefined}
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 24, paddingBottom: 16 + tabSpace }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
          <Title style={{ marginTop: 0 }}>Workout</Title>
          <T c={C.soft} testID="wk-date">{m.date}</T>
        </View>
        <Animated.View style={[{ gap: 12, paddingTop: 12 }, jolt]} onLayout={(e) => { place.current.list = e.nativeEvent.layout.y; check(); }}>
          {flash ? <T c={C.soft} testID="save-note" accessibilityLiveRegion="polite">{flash}</T> : null}
          {cards}
          {m.free ? null : <FreeRow done={m.freeDone} onPress={onFree} />}
        </Animated.View>
      </ScrollView>
      {below && label && shown && !m.free && !(m.life && !m.week) ? (
        <View style={{ position: 'absolute', left: 32, right: 32, bottom: tabSpace - 26, borderTopLeftRadius: 33, borderTopRightRadius: 33, padding: 8, paddingBottom: 18, backgroundColor: C.card }}>
          <Push top={0} play={label === 'Start session'} label={label} onPress={(btn) => press.current && press.current(btn)} testID="wk-main-copy" />
        </View>
      ) : null}
      {dust ? <View pointerEvents="none" style={StyleSheet.absoluteFill}><Chalk dust={dust} t={dustT} w={width} h={height} /></View> : null}
      <Toast toast={toast.toast} bottom={tabSpace} />
    </View>
  );
});
