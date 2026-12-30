import React, { useEffect, useRef, useState } from 'react';
import { Pressable, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { Pop } from '../components/Pop';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { Card, Label, PRESS, Push } from '../home/parts';
import { C, T } from '../onboard/parts';
import { useTabSpace } from '../navigation/GlassTabBar';
import { Top } from '../workout/LogSheets';
import { useLand } from '../workout/land';
import { useStill } from '../workout/TabCards';

// The More pages' own pieces, measured from the interactive design (#more, #settings, #transfer).

// A card you can tap. It gives a little under the thumb and hands on its place.
export function Tap({ onPress, style, children, testID, say }) {
  const [down, setDown] = useState(false);
  const at = useRef(null);
  const { width } = useWindowDimensions();
  return (
    <Animated.View ref={at} collapsable={false} style={[{ borderRadius: 24, backgroundColor: down ? PRESS : C.card, transform: [{ translateY: down ? 1 : 0 }, { scale: down ? 0.98 : 1 }], transitionProperty: ['transform', 'backgroundColor'], transitionDuration: [90, 150], transitionTimingFunction: 'ease-out' }, style && style.flex ? { flex: style.flex } : null]}>
      <Pressable onPressIn={() => setDown(true)} onPressOut={() => setDown(false)} onPress={() => { buzz(10); onPress(boxOf(at, width)); }} accessibilityRole="button" accessibilityLabel={say} testID={testID} style={[{ padding: 16 }, style]}>{children}</Pressable>
    </Animated.View>
  );
}
export const line = { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 };

// A card of rows under a small title.
export const Group = ({ title, children, testID, style }) => (
  <Card testID={testID} style={[{ paddingVertical: 0, overflow: 'hidden' }, style]}>
    {title ? <Label style={{ paddingTop: 16, paddingBottom: 4 }}>{title}</Label> : null}
    {children}
  </Card>
);

// What is inside is lifted for a beat and set down each time `at` changes.
export function Lands({ at, knock = 48, children, style }) {
  const still = useStill();
  const { land, thing } = useLand();
  const was = useRef(at);
  useEffect(() => {
    if (was.current === at) return;
    was.current = at;
    if (at != null && !still) land(knock);
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Animated.View style={[{ transformOrigin: 'left bottom' }, thing, style]}>{children}</Animated.View>;
}

export const Tick = ({ color = C.gain }) => <Svg width={12} height={12} viewBox="0 0 12 12"><Path d="M2 6.4l2.8 2.8L10 3.4" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /></Svg>;

// The red button of a question that takes something away. It makes no buzz.
function Red({ label, onPress, off, testID }) {
  const [down, setDown] = useState(false);
  return (
    <Animated.View style={{ height: 50, borderRadius: 25, backgroundColor: C.drop, opacity: off ? 0.5 : 1, transform: [{ translateY: down ? 1 : 0 }, { scale: down ? 0.97 : 1 }], transitionProperty: 'transform', transitionDuration: 90, transitionTimingFunction: 'ease-out' }}>
      <Pressable disabled={off} onPressIn={() => setDown(true)} onPressOut={() => setDown(false)} onPress={onPress} accessibilityRole="button" accessibilityState={{ disabled: !!off }} testID={testID} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <T s={16} w={700} c="#000">{label}</T>
      </Pressable>
    </Animated.View>
  );
}

// One question or one thing to do, in a sheet. kind: 'red' takes something away, 'lime' goes on,
// 'quiet' otherwise. err: what went wrong, in place of the words. onYes(close) closes it itself.
export const Ask = React.forwardRef(function Ask({ title, text, err, label, kind = 'red', busy, onYes, onClosed, testID, yesID }, ref) {
  const pop = useRef(null);
  const set = (r) => { pop.current = r; if (typeof ref === 'function') ref(r); else if (ref) ref.current = r; };
  const yes = () => { if (!busy) onYes((then) => pop.current && pop.current.close(then)); };
  return (
    <Pop ref={set} label={title} onClosed={onClosed} testID={testID}>
      <Top title={title} onClose={() => pop.current.close()} />
      {err ? <T c={C.drop} num="proportional" accessibilityRole="alert" accessibilityLiveRegion="polite" testID={`${testID}-err`} style={{ marginBottom: 12 }}>{err}</T> : <T c={C.soft} num="proportional" style={{ marginTop: 4, marginBottom: 20 }}>{text}</T>}
      {kind === 'red' ? <Red label={label} off={busy} onPress={yes} testID={yesID} /> : <Push top={0} lime={kind === 'lime'} label={label} onPress={yes} testID={yesID} />}
    </Pop>
  );
});

// A row that unfolded under the tab bar scrolls into sight. Returns { scroll, onScroll, show }: show(ref)
// once it has opened.
export function useShow(ms = 270) {
  const still = useStill();
  const tabs = useTabSpace();
  const { height } = useWindowDimensions();
  const scroll = useRef(null);
  const y = useRef(0);
  const h = useRef(null);
  useEffect(() => () => clearTimeout(h.current), []);
  const show = (row) => {
    clearTimeout(h.current);
    h.current = setTimeout(() => {
      const b = boxOf(row, 0);
      const over = b ? b.y + b.h + 16 - (height - tabs + 12) : 0;
      if (over > 0 && scroll.current) scroll.current.scrollTo({ y: y.current + over, animated: !still });
    }, still ? 0 : ms);
  };
  return { scroll, onScroll: (e) => { y.current = e.nativeEvent.contentOffset.y; }, show, stop: () => clearTimeout(h.current) };
}
