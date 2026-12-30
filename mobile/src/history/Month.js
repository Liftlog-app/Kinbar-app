import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Top } from '../workout/LogSheets';
import { useLand } from '../workout/land';
import { useStill } from '../workout/TabCards';
import { Pop } from '../components/Pop';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { OUT4 } from '../onboard/frame';
import { C, Chevron, EASE, T, useStable } from '../onboard/parts';
import { Facts } from '../plan/LifeCards';
import { FoldRow, Leaving, Page } from '../plan/parts';
import { dayTitle } from './logic';
import { Arrow, Glass, INK, Item, Nothing, Pill, Rows } from './parts';

// The month: its calendar, its workouts, and how it went, folded away (the interactive design's
// #history).
const CELL = 44;
const DOWS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const mid = { position: 'absolute', left: '50%', top: '50%' };
const ring = (d, w, color) => ({ ...mid, width: d, height: d, marginLeft: -d / 2, marginTop: -d / 2, borderRadius: d / 2, borderWidth: w, borderColor: color });

// land: { id, date, hide } sets the number of a day down: an old workout back, or a new one's first look.
const Day = React.memo(function Day({ c, land, onDay }) {
  const [down, setDown] = useState(false);
  const at = useRef(null);
  const { width } = useWindowDimensions();
  const { land: set, thing } = useLand();
  const id = land && !land.hide ? land.id : 0;
  useEffect(() => { if (id) set(land.knock); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!c.ids.length) {
    return (
      <View style={{ height: CELL, alignItems: 'center', justifyContent: 'center' }} testID={`hd-${c.date}`}>
        {c.today ? <View style={ring(36, 2, '#62625e')} /> : null}
        <T w={c.today ? 700 : 500} num="proportional" maxFontSizeMultiplier={1.2} c={c.today ? C.ink : c.future ? '#5c5c58' : '#8a8a85'}>{c.day}</T>
      </View>
    );
  }
  return (
    <Animated.View ref={at} collapsable={false} style={[thing, { opacity: land && land.hide ? 0 : 1 }]}>
      <Pressable onPressIn={() => setDown(true)} onPressOut={() => setDown(false)} onPress={() => { buzz(10); onDay(c, boxOf(at, width)); }} accessibilityRole="button" accessibilityLabel={c.say} testID={`hd-${c.date}`} style={{ height: CELL, alignItems: 'center', justifyContent: 'center' }}>
        {c.today && !c.live ? <View style={ring(44, 2, '#85857f')} /> : null}
        <Animated.View style={[c.live ? ring(36, 2, C.ink) : { ...ring(36, 0, C.ink), backgroundColor: C.ink }, { transform: [{ scale: down ? 0.9 : 1 }], transitionProperty: 'transform', transitionDuration: 90 }]} />
        <T w={700} num="proportional" maxFontSizeMultiplier={1.2} c={c.live ? C.ink : '#000'}>{c.day}</T>
        {c.pr ? <View testID={`hd-pr-${c.date}`} style={{ ...mid, width: 14, height: 14, marginLeft: 6, marginTop: -21, borderRadius: 7, borderWidth: 2, borderColor: C.card, backgroundColor: C.gain }} /> : null}
      </Pressable>
    </Animated.View>
  );
}, (a, b) => a.onDay === b.onDay && a.land === b.land && JSON.stringify(a.c) === JSON.stringify(b.c));

export function WorkoutRow({ r, first, onPress, tight, landAt }) {
  const { land, thing } = useLand();
  useEffect(() => { if (landAt) land(16); }, [landAt]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Item h={72} pad={12} first={first} onPress={onPress} say={r.say} testID={`hw-${r.id}`} style={{ gap: tight ? 8 : 12 }}>
      <View style={{ width: 44, alignItems: 'center' }}>
        <Animated.View style={thing}><T s={20} w={800} lh={24} ls={-0.03} maxFontSizeMultiplier={1.2}>{r.day}</T></Animated.View>
        <T s={12} lh={17} c={C.mute} maxFontSizeMultiplier={1.2}>{r.wd}</T>
      </View>
      <View style={{ flex: 1 }}>
        <T s={16} w={600} num="proportional" numberOfLines={1}>{r.name}</T>
        {r.line ? <T w={r.up ? 600 : 500} c={r.up ? C.gain : C.soft} num="proportional" numberOfLines={1} testID={`hw-line-${r.id}`}>{r.line}</T> : null}
      </View>
      <Chevron />
    </Item>
  );
}

// ghost: { row, at } a workout just deleted: its row closes where it was. landing: the day that lands.
export function Month({ mm, back, onBack, onMonth, onOpen, onRecords, onSearch, ghost, onGhost, landing, rowLand }) {
  const still = useStill();
  const { width } = useWindowDimensions();
  const tight = width < 350;
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState(null); // several workouts on one day: { date, ids }
  const pop = useRef(null);
  const scroll = useRef(null);
  // A new month comes in from its side, 32 px. It is out of sight before it is drawn.
  const p = useSharedValue(1);
  const dir = useSharedValue(0);
  const was = useRef(mm.m);
  const go = useStable((k) => {
    if (k > 0 ? !mm.canNext : !mm.canPrev) return;
    if (!still) { dir.set(k); p.set(0); }
    onMonth(k);
  });
  useEffect(() => {
    if (was.current === mm.m) return undefined;
    was.current = mm.m;
    if (scroll.current && scroll.current.scrollTo) scroll.current.scrollTo({ y: 0, animated: false });
    const h = requestAnimationFrame(() => p.set(withTiming(1, { duration: 280, easing: OUT4 })));
    return () => cancelAnimationFrame(h);
  }, [mm.m, p]);
  const slide = useAnimatedStyle(() => (p.get() >= 1 ? { opacity: 1, zIndex: 0, transform: [{ translateX: 0 }] } : { opacity: p.get(), transform: [{ translateX: dir.get() * 32 * (1 - p.get()) }] }));
  const fade = useAnimatedStyle(() => ({ opacity: p.get() }));
  const swiped = useStable((k) => { if (k > 0 ? mm.canNext : mm.canPrev) { buzz(10); go(k); } });
  const pan = usePanGesture({
    activeOffsetX: [-16, 16],
    failOffsetY: [-16, 16],
    maxPointers: 1,
    onDeactivate: (e) => {
      'worklet';
      if (Math.abs(e.translationX) >= 48) scheduleOnRN(swiped, e.translationX < 0 ? 1 : -1);
    },
  });
  const onDay = useStable((c, box) => { if (c.ids.length === 1) onOpen(c.ids[0], box); else setDay({ date: c.date, ids: c.ids }); });
  const cells = useMemo(() => [...mm.cells, ...Array.from({ length: mm.weeks * 7 - mm.cells.length }, () => null)], [mm]);
  const list = mm.rows.map((r) => ({ r }));
  if (ghost) list.splice(Math.min(ghost.at, list.length), 0, { r: ghost.row, gone: ghost.go });
  const goneAt = list.findIndex((x) => x.gone != null);
  const closed = useCallback(() => onGhost(), [onGhost]);
  return (
    <>
      <Page
        scroll={scroll}
        back={back}
        onBack={onBack}
        backID="back-More"
        testID="hist-page"
        aside={mm.any ? <><Pill label="Records" onPress={onRecords} testID="hist-records" /><Pill say="Search" onPress={onSearch} testID="hist-search"><Glass /></Pill></> : null}
        head={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
            <Animated.View style={[{ flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 8 }, fade]} accessible accessibilityRole="header" accessibilityLabel={`${mm.name}${mm.year ? ` ${mm.year}` : ''}`} testID="hist-month">
              <T s={28} w={800} lh={34} ls={-0.04} numberOfLines={1} adjustsFontSizeToFit style={{ flexShrink: 1 }}>{mm.name}</T>
              {mm.year ? <T s={16} w={600} c={C.mute}>{mm.year}</T> : null}
            </Animated.View>
            <Pill say="Previous month" off={!mm.canPrev} onPress={() => go(-1)} testID="hist-prev"><Arrow dir="left" /></Pill>
            <Pill say="Next month" off={!mm.canNext} onPress={() => go(1)} testID="hist-next"><Arrow dir="right" /></Pill>
          </View>
        }
      >
        <GestureDetector gesture={pan}>
          <View collapsable={false} testID="hist-cal" style={{ borderRadius: 24, backgroundColor: C.card, paddingTop: 16, paddingHorizontal: 16, paddingBottom: mm.count ? 0 : 16, overflow: 'hidden' }}>
            <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              {DOWS.map((d, i) => <T key={i} s={12} w={600} lh={20} c={C.mute} maxFontSizeMultiplier={1.2} style={{ flex: 1, textAlign: 'center' }}>{d}</T>)}
            </View>
            <Animated.View style={{ marginTop: 4, height: mm.weeks * CELL, transitionProperty: 'height', transitionDuration: still ? 0 : 280, transitionTimingFunction: EASE }}>
              <Animated.View style={slide}>
                {Array.from({ length: mm.weeks }, (_, w) => (
                  <View key={w} style={{ flexDirection: 'row' }}>
                    {cells.slice(w * 7, w * 7 + 7).map((c, i) => <View key={i} style={{ flex: 1, height: CELL }}>{c ? <Day key={c.date} c={c} onDay={onDay} land={landing && landing.date === c.date ? landing : null} /> : null}</View>)}
                  </View>
                ))}
              </Animated.View>
            </Animated.View>
            {mm.count ? (
              <View style={{ marginTop: 12 }}>
                <FoldRow title={mm.title} big open={open} onPress={() => setOpen(!open)} testID="hist-count">
                  <Facts top={0} rows={[['Lifted', mm.lifted, 'hist-lifted'], ...(mm.change == null ? [] : [[mm.changeLabel, <T key="c" w={600} num="proportional" c={INK[mm.change > 0 ? 'up' : mm.change < 0 ? 'down' : ''] || C.mute} testID="hist-change">{mm.changeText}</T>]])]} />
                  <View style={{ height: 8 }} />
                </FoldRow>
              </View>
            ) : null}
          </View>
        </GestureDetector>
        <Animated.View style={slide}>
          {list.length ? (
            <Rows testID="hist-rows">
              {list.map(({ r, gone }, i) => {
                const row = <WorkoutRow key={r.id} r={r} first={!i || (goneAt === 0 && i === 1)} tight={tight} onPress={(box) => onOpen(r.id, box)} landAt={rowLand && rowLand.id === r.id ? rowLand.n : 0} />;
                return gone != null ? <Leaving key={`gone-${r.id}`} gone={gone} apart onGone={closed}><View pointerEvents="none">{row}</View></Leaving> : row;
              })}
            </Rows>
          ) : <Nothing testID="hist-empty">{mm.any ? 'No workouts this month' : 'Your first workout lands here'}</Nothing>}
        </Animated.View>
      </Page>
      {day ? (
        <Pop ref={pop} label={dayTitle(day.date)} onClosed={() => setDay(null)} testID="hist-day-sheet">
          <Top title={dayTitle(day.date)} onClose={() => pop.current.close()} />
          <View style={{ marginTop: 8, marginHorizontal: -24 }}>
            {mm.rows.filter((r) => day.ids.includes(r.id)).map((r, i) => <WorkoutRow key={r.id} r={r} first={!i} tight={tight} onPress={(box) => pop.current.close(() => onOpen(r.id, box))} />)}
          </View>
        </Pop>
      ) : null}
    </>
  );
}
