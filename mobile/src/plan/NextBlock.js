import React, { useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { Card, Push } from '../home/parts';
import { C, EASE, T } from '../onboard/parts';
import { useStill } from '../workout/TabCards';
import { clamp01, useMove } from './move';
import { GoRow, Page } from './parts';
import { nextBlockModel } from './settings';

// Pick your next block, from the interactive design: the three blocks with the one that comes next
// picked, or a meet date, or a program of your own.
const WHAT = { hyp: 'Build muscle', str: 'Lift heavier', test: 'Test your maxes' };
const wk = (n) => `${n} week${n === 1 ? '' : 's'}`;

// Each card comes up a little further than the one over it.
const Up = ({ i, children }) => {
  const { t, still } = useMove();
  const up = useAnimatedStyle(() => {
    const x = still ? 1 : t.get();
    return x >= 1 ? { zIndex: 1, transform: [{ translateY: 0 }] } : { transform: [{ translateY: (1 - x) * (8 + i * 8) }] };
  });
  return <Animated.View style={up}>{children}</Animated.View>;
};

// ended: the block that ran out by itself. first: the block to open on.
export function NextBlock({ coach, today, ended, first, back, onBack, onPrograms, onMeet, onStart }) {
  const { width } = useWindowDimensions();
  const still = useStill();
  const { t } = useMove();
  const m = nextBlockModel(coach.__data().profile.plan, today, null, ended);
  const [pick, setPick] = useState(first || m.suggested);
  const [boxes, setBoxes] = useState({}); // each card's place in the list, for the ring
  const names = useRef({});
  const ring = useAnimatedStyle(() => ({ opacity: still ? 1 : clamp01((t.get() - 0.8) * 5) }));
  const left = m.now.of - m.now.week + 1;
  const chosen = m.options.find((o) => o.k === pick);
  const at = boxes[pick];
  const small = width <= 340;
  return (
    <Page
      back={back}
      onBack={onBack}
      title="Pick your next block"
      sub={!ended && m.now.k ? `Ends ${m.now.name} ${wk(left)} early` : ''}
      testID="next-page"
      dock={<Push top={0} label={`Start ${chosen.name}`} onPress={() => onStart(chosen, boxOf(names.current[pick] || {}, width))} testID="nb-start" />}
    >
      <View accessibilityRole="radiogroup" accessibilityLabel="Next block" style={{ gap: 12 }}>
        {m.options.map((o, i) => {
          const on = o.k === pick;
          const weeks = <T w={600} testID={`nb-weeks-${o.k}`}>{wk(o.weeks)}</T>;
          return (
            <View key={o.k} onLayout={(e) => { const { y, height } = e.nativeEvent.layout; setBoxes((b) => (b[o.k] && b[o.k].y === y && b[o.k].h === height ? b : { ...b, [o.k]: { y, h: height } })); }}>
              <Up i={i}>
                <Pressable onPress={() => { if (!on) { buzz(10); setPick(o.k); } }} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${o.name}, ${WHAT[o.k]}, ${wk(o.weeks)}${o.k === m.suggested ? ', suggested' : ''}`} testID={`nb-opt-${o.k}`}>
                  <Animated.View style={{ minHeight: 92, borderRadius: 24, padding: 16, backgroundColor: on ? '#212121' : C.card, flexDirection: 'row', alignItems: 'center', gap: 12, transitionProperty: 'backgroundColor', transitionDuration: 200 }}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View ref={(names.current[o.k] = names.current[o.k] || React.createRef())} collapsable={false} style={{ flexShrink: 1 }}><T s={20} w={700} lh={26} ls={-0.02}>{o.name}</T></View>
                        {o.k === m.suggested ? <View style={{ backgroundColor: '#333', borderRadius: 10, paddingHorizontal: 8 }}><T s={12} w={600} lh={20}>Suggested</T></View> : null}
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                        <T c={C.soft} style={{ flexShrink: 1 }}>{WHAT[o.k]}</T>
                        {small ? weeks : null}
                      </View>
                    </View>
                    {small ? null : weeks}
                  </Animated.View>
                </Pressable>
              </Up>
            </View>
          );
        })}
        {at ? (
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0 }, ring]}>
            <Animated.View style={{ height: at.h, borderRadius: 24, borderWidth: 2, borderColor: C.ink, transform: [{ translateY: at.y }], transitionProperty: 'transform', transitionDuration: still ? 0 : 280, transitionTimingFunction: EASE }} />
          </Animated.View>
        ) : null}
      </View>
      <Up i={3}>
        <Card style={{ marginTop: 12, paddingVertical: 0, overflow: 'hidden' }}>
          <GoRow first title="Set a meet date" onPress={onMeet} testID="nb-meet" />
          <GoRow title="Your programs" onPress={onPrograms} testID="nb-programs" />
        </Card>
      </Up>
    </Page>
  );
}
