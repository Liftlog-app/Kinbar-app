import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedReaction, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { buzz } from '../device/haptics';
import { OUT4 } from './frame';
import { C, T } from './parts';

const H = 48;

const Item = React.memo(function Item({ i, pos, text }) {
  const s = useAnimatedStyle(() => {
    const d = i - pos.get();
    const a = Math.abs(d);
    return { opacity: a > 2 ? 0 : Math.max(0, 1 - a * 0.68), transform: [{ translateY: d * H * (1 - Math.min(a, 2) * 0.06) }, { scale: 1 - Math.min(0.45, a * 0.3) }] };
  }, [i]);
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: H, height: H, justifyContent: 'center' }, s]}>
      <T s={text.length > 4 ? 20 : 28} w={800} lh={H} ls={-0.04} center numberOfLines={1} maxFontSizeMultiplier={1.1}>{text}</T>
    </Animated.View>
  );
});

// A wheel you spin: drag, flick, or tap a neighbour. `order` delays its little spin on opening.
export function Wheel({ values, value, format = String, label, onPick, still, order = 0, testID }) {
  const texts = useMemo(() => values.map((v) => format(v)), [values]); // eslint-disable-line react-hooks/exhaustive-deps
  const at = Math.max(0, values.indexOf(value));
  const pos = useSharedValue(at);
  const quiet = useSharedValue(true); // moving by itself: nothing is picked and nothing buzzes
  const now = useRef({});
  now.current = { values, value, onPick };
  const last = useRef(at);
  const max = values.length - 1;
  const land = (n) => {
    if (n === last.current) return;
    last.current = n;
    buzz(3);
    now.current.onPick(now.current.values[n]);
  };
  const landRef = useRef(land);
  landRef.current = land;
  const say = useMemo(() => (n) => landRef.current(n), []);
  useAnimatedReaction(() => Math.max(0, Math.min(max, Math.round(pos.get()))), (n, was) => { if (was !== null && n !== was && !quiet.get()) scheduleOnRN(say, n); }, [max]);
  // Opening, or a new kind of target: it rolls the last few steps to its number.
  useEffect(() => {
    last.current = at;
    quiet.set(true);
    if (still) {
      pos.set(at);
      return;
    }
    pos.set(Math.max(0, at - 3) || Math.min(max, at + 2));
    pos.set(withDelay(60 + order * 70, withTiming(at, { duration: 620, easing: OUT4 })));
  }, [values]); // eslint-disable-line react-hooks/exhaustive-deps
  const end = useRef(null);
  useEffect(() => () => clearTimeout(end.current), []);
  const roll = (to, ms) => {
    const n = Math.max(0, Math.min(max, Math.round(to)));
    quiet.set(false);
    pos.set(still ? n : withTiming(n, { duration: ms, easing: OUT4 }));
    clearTimeout(end.current);
    if (still) land(n);
    else end.current = setTimeout(() => land(n), ms + 20);
  };
  const drag = useRef(null);
  return (
    <View
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        cancelAnimation(pos);
        clearTimeout(end.current);
        quiet.set(false);
        const { pageY, locationY, timestamp } = e.nativeEvent;
        drag.current = { y: pageY, at: locationY, l: pageY, t: timestamp, p: pos.get(), v: 0 };
      }}
      onResponderMove={(e) => {
        const g = drag.current;
        if (!g) return;
        const { pageY, timestamp } = e.nativeEvent;
        g.v += ((pageY - g.l) / Math.max(1, timestamp - g.t) - g.v) * 0.5;
        g.l = pageY;
        g.t = timestamp;
        pos.set(Math.max(-0.4, Math.min(max + 0.4, g.p - (pageY - g.y) / H)));
      }}
      onResponderRelease={(e) => {
        const g = drag.current;
        drag.current = null;
        if (!g) return;
        const p = pos.get();
        const tapped = Math.abs(e.nativeEvent.pageY - g.y) < 4;
        const to = tapped ? p + Math.round((g.at - H * 1.5) / H) : p - ((e.nativeEvent.timestamp - g.t < 80 ? g.v * 220 : 0) / H);
        roll(to, Math.min(1000, 240 + Math.abs(to - p) * 70));
      }}
      onResponderTerminate={() => { drag.current = null; roll(pos.get(), 160); }}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: texts[at] }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => roll(last.current + (e.nativeEvent.actionName === 'increment' ? 1 : -1), 160)}
      testID={testID}
      style={{ flex: 1, height: H * 3, overflow: 'hidden', borderRadius: 16 }}
    >
      {texts.map((x, i) => <Item key={x} i={i} pos={pos} text={x} />)}
    </View>
  );
}
export const WheelBand = () => <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: H, height: H, borderRadius: 16, backgroundColor: C.key }} />;
