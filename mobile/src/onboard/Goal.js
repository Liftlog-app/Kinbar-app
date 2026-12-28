import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { tap } from '../device/haptics';
import { addDays } from '../plan/rules';
import { meetWeeks } from '../setup/model';
import { blocks, fullD, longD, monthOf, monthsBetween, plural, suggested } from './model';
import { ease } from './geo';
import { Option, OwnRow, Step } from './frame';
import { Btn, C, Card, Count, EASE, H, Quiet, T } from './parts';

const LIN = Easing.linear;

// Goal: a meet or off-season, nothing picked for you.
export function Goal({ kind, onKind, onOwn, onNext, onToast }) {
  const ok = kind === 'meet' || kind === 'off';
  const small = useWindowDimensions().height <= 720;
  return (
    <Step testID="step-goal" dock={<Btn label="Next" off={!ok} onPress={() => (ok ? onNext() : onToast('Pick a meet or off-season first'))} testID="setup-next" />}>
      <H testID="setup-question">What are you training for?</H>
      <View accessibilityRole="radiogroup" style={{ gap: 12, marginTop: small ? 16 : 24 }}>
        <Option title="A meet" sub="Peak for a date" on={kind === 'meet'} onPress={() => onKind('meet')} testID="setup-kind-meet" />
        <Option title="Off-season" sub="Build your total" on={kind === 'off'} onPress={() => onKind('off')} testID="setup-kind-off" />
      </View>
      <OwnRow text="Already have a program?" link="Use your own" onPress={onOwn} testID="setup-own" style={{ marginTop: 12 }} />
    </Step>
  );
}

const Day = React.memo(function Day({ d, iso, on, now, was, off, we, low, onPick }) {
  const r = low ? 34 : 40;
  return (
    <Pressable onPress={() => onPick(iso)} disabled={off} accessibilityRole="button" accessibilityLabel={`${fullD(iso)}${now ? ', today' : ''}${was ? ', your meet was here' : ''}`} accessibilityState={{ selected: on, disabled: off }} testID={`setup-day-${iso}`} style={{ flex: 1, height: low ? 36 : 44, alignItems: 'center', justifyContent: 'center' }}>
      {was && !on ? <View style={{ position: 'absolute', width: r, height: r, borderRadius: r / 2, borderWidth: 2, borderColor: '#62625e' }} /> : null}
      <Animated.View style={{ position: 'absolute', width: r, height: r, borderRadius: r / 2, backgroundColor: C.ink, opacity: on ? 1 : 0, transform: [{ scale: on ? 1 : 0.7 }], transitionProperty: ['opacity', 'transform'], transitionDuration: [120, 250], transitionTimingFunction: EASE }} />
      <T s={16} num="proportional" w={on || (we && !off) ? 700 : 500} c={on ? '#000' : off ? '#4d4d4a' : we ? C.ink : '#a5a5a0'}>{d}</T>
      {now ? <View style={{ position: 'absolute', bottom: low ? 0 : 4, width: 4, height: 4, borderRadius: 2, backgroundColor: C.ink }} /> : null}
    </Pressable>
  );
});

// min: the first day you can pick. was: where the meet was, ringed. open: the month it opens on
// when nothing is picked. low: smaller days, for a short phone.
export function Calendar({ today, meet, onPick, still, min = addDays(today, 1), was: before, open = suggested(today), low }) {
  const [month, setMonth] = useState(() => Math.max(0, Math.min(12, monthsBetween(today, meet || open))));
  const months = useMemo(() => Array.from({ length: 13 }, (_, i) => monthOf(today, i)), [today]);
  const rail = useRef(null);
  const spots = useRef({});
  const railW = useRef(0);
  const slide = useSharedValue(1);
  const dir = useSharedValue(1);
  const swipe = useRef(null);
  const swiped = useRef(0);
  const center = (m, animated) => {
    const b = spots.current[m];
    if (b && rail.current) rail.current.scrollTo({ x: Math.max(0, b.x - (railW.current - b.width) / 2), animated: animated && !still });
  };
  const turn = (to) => {
    const m = Math.max(0, Math.min(12, to));
    if (m === month) return;
    dir.set(Math.sign(m - month));
    if (!still) slide.set(0);
    setMonth(m);
    center(m, true);
  };
  // The new month slides in once it's drawn, so a slow frame doesn't eat the start.
  const was = useRef(month);
  useLayoutEffect(() => {
    if (was.current === month) return;
    was.current = month;
    if (!still) slide.set(withTiming(1, { duration: 260, easing: LIN }));
  }, [month]); // eslint-disable-line react-hooks/exhaustive-deps
  // One function for every day, so only the days that change draw again.
  const pickRef = useRef(null);
  pickRef.current = (x) => {
    if (Date.now() - swiped.current <= 80) return;
    tap();
    onPick(x);
  };
  const pickDay = useCallback((x) => pickRef.current(x), []);
  const move = useAnimatedStyle(() => {
    const e = ease(slide.get());
    return { opacity: e, transform: [{ translateX: dir.get() * (1 - e) * 32 }] };
  });
  const M = months[month];
  const cells = [...Array(M.lead).fill(0), ...Array.from({ length: M.days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(0);
  const rows = Array.from({ length: cells.length / 7 }, (_, r) => cells.slice(r * 7, r * 7 + 7));
  return (
    <Card>
      <ScrollView
        ref={rail}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onLayout={(e) => {
          railW.current = e.nativeEvent.layout.width;
          center(month, false);
        }}
        onContentSizeChange={() => center(month, false)}
        style={{ marginTop: -8, marginBottom: 8, marginHorizontal: -16, flexGrow: 0 }}
        contentContainerStyle={{ gap: 4, paddingHorizontal: 12 }}
      >
        {months.map((x, i) => (
          <Pressable key={x.first} onLayout={(e) => { spots.current[i] = e.nativeEvent.layout; }} onPress={() => { tap(); turn(i); }} accessibilityRole="button" accessibilityState={{ selected: i === month }} testID={`setup-month-${i}`} style={{ height: 44, paddingHorizontal: 12, borderRadius: 22, justifyContent: 'center', backgroundColor: i === month ? C.chip : 'transparent' }}>
            <T w={600} c={i === month ? C.ink : C.mute}>{x.label}</T>
          </Pressable>
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <T key={i} s={12} w={600} lh={20} c={C.mute} center style={{ flex: 1 }}>{d}</T>)}
      </View>
      <View
        onTouchStart={(e) => { swipe.current = [e.nativeEvent.pageX, e.nativeEvent.pageY]; }}
        onTouchEnd={(e) => {
          const s = swipe.current;
          swipe.current = null;
          if (!s) return;
          const x = e.nativeEvent.pageX - s[0];
          const y = e.nativeEvent.pageY - s[1];
          if (Math.abs(x) > 40 && Math.abs(x) > 2 * Math.abs(y)) {
            swiped.current = Date.now();
            turn(month - Math.sign(x));
          }
        }}
        style={{ minHeight: low ? 180 : 220 }}
      >
        <Animated.View style={move}>
          {rows.map((r, i) => (
            <View key={i} style={{ flexDirection: 'row' }}>
              {r.map((d, j) => {
                if (!d) return <View key={j} style={{ flex: 1, height: low ? 36 : 44 }} />;
                const iso = M.day(d);
                return <Day key={j} d={d} iso={iso} on={iso === meet} now={iso === today} was={iso === before} low={low} off={iso < min} we={j > 4} onPick={pickDay} />;
              })}
            </View>
          ))}
        </Animated.View>
      </View>
    </Card>
  );
}

// Why the plan looks the way it does, only when the date makes it unusual.
export const whyLine = (w) => (w < 2 ? 'Meet week, so light work only.' : w < 6 ? 'Too short to build up. Straight to Peak.' : w > 16 ? 'Off-season blocks first, then 16 weeks of prep.' : '');

// Meet date, nothing picked for you: the calendar opens around 11 weeks out and Next waits for a
// day (Nheil 2026-12-27). own: the date is for your own program, so nothing is said about
// Kinbar's plan.
export function DateStep({ meet, today, own, onMeet, onNext, onToast, still }) {
  const w = meet ? meetWeeks(today, meet) : 0;
  const small = useWindowDimensions().height <= 720;
  return (
    <Step
      testID="step-date"
      dock={
        <>
          <View accessibilityLiveRegion="polite">
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, minHeight: 32 }}>
              {meet ? (
                <>
                  <Count value={w} ms={300} still={still} text={(n) => plural(n, 'week')} s={28} w={800} lh={32} ls={-0.04} testID="setup-weeks" />
                  <T s={16} w={600} num="tabular" c={C.soft} testID="setup-meet-date">{longD(meet)}</T>
                </>
              ) : null}
            </View>
            {own || !meet || !whyLine(w) ? <View style={{ height: 16 }} /> : <T c={C.soft} style={{ marginTop: 4, marginBottom: 16 }} testID="setup-why">{whyLine(w)}</T>}
          </View>
          <Btn label="Next" off={!meet} onPress={() => (meet ? onNext() : onToast('Pick your meet date first'))} testID="setup-next" />
        </>
      }
    >
      <H testID="setup-question">When’s the meet?</H>
      <View style={{ marginTop: small ? 16 : 24 }}><Calendar today={today} meet={meet} onPick={onMeet} still={still} /></View>
    </Step>
  );
}

// Under 6 weeks: what that means, before going on.
export function ShortSheet({ meet, today, onOk, onClose }) {
  const w = meetWeeks(today, meet);
  return (
    <View testID="short-sheet">
      <H>Short prep</H>
      <T s={16} c={C.soft} style={{ marginTop: 8 }}>{w < 2 ? 'Your meet is this week, so Kinbar keeps you fresh: light work only.' : `${w} weeks is too short to build up, so Kinbar goes straight to peaking.`}</T>
      <Card style={{ marginTop: 16, paddingTop: 28 }}>
        <Rows items={blocks(w).map(([n, x]) => [n, plural(x, 'week')])} />
      </Card>
      <T c={C.soft} style={{ marginTop: 16 }}>Under 6 weeks out it’s Peak and Taper only. Expect openers close to your current best.</T>
      <Btn label="Sounds good" onPress={onOk} testID="short-ok" style={{ marginTop: 24 }} />
      <Quiet label="Change date" onPress={onClose} testID="short-change" />
    </View>
  );
}

// Name on the left, value on the right, a hairline between rows.
export function Rows({ items }) {
  return items.map(([a, b, c], i) => (
    <View key={a} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingTop: i ? 12 : 0, paddingBottom: i < items.length - 1 ? 12 : 0, borderTopWidth: i ? 1 : 0, borderTopColor: C.rule }}>
      <T s={16} w={600}>{a}</T>
      <View style={{ flex: 1, alignItems: 'flex-end' }}>{typeof b === 'string' ? <T c={C.soft}>{b}</T> : b}</View>
      {c ? <T w={700} num="tabular" c={C.gain} style={{ width: 52, textAlign: 'right' }}>{c}</T> : null}
    </View>
  ));
}
