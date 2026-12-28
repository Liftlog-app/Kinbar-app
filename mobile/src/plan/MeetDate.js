import React, { useMemo, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { Card, Down, Line, Push } from '../home/parts';
import { Calendar } from '../onboard/Goal';
import { longD, plural, shortD } from '../onboard/model';
import { C, Count, EASE, T } from '../onboard/parts';
import { namesFor, useStill } from '../workout/TabCards';
import { clamp01, useMove } from './move';
import { Fold, Page } from './parts';
import { addDays } from './rules';
import { dateModel, firstMeet } from './settings';

// The meet date, from the interactive design: a calendar, then how many weeks that leaves and the
// blocks they become. A new meet starts with nothing picked (Nheil 2026-12-26); a meet that is
// still ahead starts on its own date.
const GAP = 4;

function Bars({ segs, inner, id }) {
  const { fontScale } = useWindowDimensions();
  const still = useStill();
  const { t } = useMove();
  const grow = useAnimatedStyle(() => ({ transform: [{ scaleX: still ? 1 : clamp01((t.get() - 0.4) / 0.6) }] }));
  const n = segs.reduce((a, s) => a + s[1], 0) || 1;
  const one = (inner - GAP * (segs.length - 1)) / n;
  const k = Math.max(1, fontScale);
  // The last ones keep their place as weeks come and go, as the blocks nearest the meet do.
  let x = 0;
  const at = segs.map(([name, len], i) => {
    const b = { key: `${name}${segs.length - i}`, x, w: len * one };
    x += len * one + GAP;
    return b;
  });
  return (
    <View accessible accessibilityLabel={segs.map(([name, len]) => `${name}, ${plural(len, 'week')}`).join(', ')} testID="move-bar" style={{ marginTop: 8, height: 8 + 16 * k }}>
      {at.map((b) => (
        <Animated.View key={b.key} style={{ position: 'absolute', top: 0, height: 4, width: b.w, left: b.x, transitionProperty: ['width', 'left'], transitionDuration: still ? 0 : 280, transitionTimingFunction: EASE }}>
          <Animated.View style={[{ height: 4, borderRadius: 2, backgroundColor: C.ink, transformOrigin: 'left' }, grow]} />
        </Animated.View>
      ))}
      <Animated.View key={id} style={[{ position: 'absolute', left: 0, right: 0, top: 8, height: 16 * k }, still ? null : { animationName: { from: { opacity: 0 }, to: { opacity: 1 } }, animationDuration: 280, animationTimingFunction: EASE }]}>
        {namesFor(segs, one, inner, k).map((b) => (
          <T key={b.i} s={12} lh={16} num="proportional" c={C.soft} numberOfLines={1} style={[{ position: 'absolute' }, b.last ? { right: 0 } : { left: b.x }]}>{b.name}</T>
        ))}
      </Animated.View>
    </View>
  );
}

// first: a date to open on (Undo brings your choice back).
export function MeetDate({ coach, today, back, first, say, onBack, onSet }) {
  const { width, height } = useWindowDimensions();
  const still = useStill();
  const spec = coach.__data().profile.plan;
  const was = spec.kind === 'meet' ? spec.meet : null;
  const [min] = useState(() => firstMeet(coach, today));
  const [meet, setMeet] = useState(first || (was && was >= min ? was : null));
  const [open, setOpen] = useState(false);
  const scroll = useRef(null);
  const day = useRef(null);
  const guess = was ? addDays(was, 7) : addDays(min, 75);
  const v = useMemo(() => dateModel(coach, meet || (guess >= min ? guess : min), today), [coach, meet, guess, min, today]);
  const same = !!meet && meet === was;
  const go = () => {
    if (!meet) say('Pick your meet date first');
    else if (!same) onSet(meet, boxOf(day, width));
  };
  const low = height <= 720;
  return (
    <Page
      back={back}
      onBack={onBack}
      title={was ? 'Move your meet' : 'When’s your meet?'}
      testID="move-page"
      scroll={scroll}
      dockH={128}
      dock={
        <>
          <View style={{ opacity: meet ? 1 : 0 }} accessibilityElementsHidden={!meet} importantForAccessibility={meet ? 'auto' : 'no-hide-descendants'}>
            <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
              <Count value={v.weeks} ms={280} still={still} reset={!!meet} text={(n) => plural(n, 'week')} s={28} w={700} lh={36} ls={-0.03} testID="move-weeks" />
              {meet ? (
                <View style={{ flexDirection: 'row' }} accessible accessibilityLabel={longD(meet)} testID="move-date">
                  <T s={16} w={600} lh={24}>{longD(meet).slice(0, 5)}</T>
                  <View ref={day} collapsable={false}><T s={16} w={600} lh={24} testID="move-day">{shortD(meet)}</T></View>
                </View>
              ) : null}
            </View>
            <Bars segs={v.segs} inner={width - 48} id={meet || 'none'} />
          </View>
          <Push label={was ? 'Move meet' : 'Set meet date'} off={!meet || same} onPress={go} testID="move-go" />
        </>
      }
    >
      <Calendar today={today} meet={meet} min={min} was={was} open={guess >= min ? guess : min} still={still} low={low} onPick={setMeet} />
      {was && meet && !v.same ? (
        <Card style={{ marginTop: 12, paddingVertical: 0 }} testID="move-changes">
          <Pressable
            onPress={() => {
              buzz(10);
              setOpen(!open);
              if (!open) setTimeout(() => scroll.current && scroll.current.scrollToEnd({ animated: !still }), still ? 0 : 290);
            }}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            testID="move-what"
            style={{ height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <T w={600}>What changes</T>
            <Down open={open} />
          </Pressable>
          <Fold open={open}>
            {v.rows.map(([name, a, b]) => (
              <View key={name} accessible testID={`move-row-${name}`} style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Line />
                <T style={{ flex: 1 }}>{name}</T>
                <T c={C.soft}>{a}</T>
                <T w={600} style={{ width: 72, textAlign: 'right' }}>{b}</T>
              </View>
            ))}
          </Fold>
        </Card>
      ) : null}
    </Page>
  );
}
