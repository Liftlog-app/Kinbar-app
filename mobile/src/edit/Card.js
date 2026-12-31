import React, { useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Path } from 'react-native-svg';
import { buzz } from '../device/haptics';
import { C, EASE, T } from '../onboard/parts';
import { Dots, EDGE, FIELD, Sign } from '../plan/parts';
import { MOVE } from '../workout/FocusList';
import { rowName } from '../workout/TabCards';
import { PHOTO_FILES } from '../workout/photoFiles';
import { FIELD_NAME, cellText } from './numbers';

export const HOLD_MS = 450;
export const MOST = 10; // sets on a lift
const NO = 40; // the width of the "Set" column, under the photo
const center = { alignItems: 'center', justifyContent: 'center' };

export function Photo({ coach, name }) {
  const f = PHOTO_FILES[coach.PHOTOS[name]];
  return (
    <View style={[{ width: 40, height: 40, borderRadius: 12, overflow: 'hidden', backgroundColor: C.seg }, center]}>
      {f ? <Image source={f[0]} resizeMode="cover" style={{ width: 40, height: 40 }} /> : <Svg width={24} height={16} viewBox="0 0 24 16"><Path d="M6 8h12M4 3v10M20 3v10M1.5 5.5v5M22.5 5.5v5" stroke={C.soft} strokeWidth={2} strokeLinecap="round" /></Svg>}
    </View>
  );
}
const Flip = () => <Svg width={10} height={12} viewBox="0 0 10 12"><Path d="M2 4.2L5 1.4l3 2.8M2 7.8l3 2.8 3-2.8" fill="none" stroke={C.ink} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" /></Svg>;

// Your plan sets this lift's weight and reps.
const Lock = () => <Svg width={14} height={16} viewBox="0 0 14 16"><Path d="M4 7V4.5a3 3 0 0 1 6 0V7" fill="none" stroke={C.soft} strokeWidth={1.8} strokeLinecap="round" /><Path d="M3 7h8a1.5 1.5 0 0 1 1.5 1.5v5A1.5 1.5 0 0 1 11 15H3a1.5 1.5 0 0 1-1.5-1.5v-5A1.5 1.5 0 0 1 3 7z" fill={C.soft} /></Svg>;
// A number you can't change stands in the same box as one you can, in grey.
const Locked = ({ t, testID }) => (
  <View style={[{ height: 36, borderRadius: 10, borderWidth: 1, borderColor: EDGE, backgroundColor: FIELD, paddingHorizontal: 4 }, center]}>
    <T s={16} w={600} c={C.mute} num="tabular" maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} testID={testID}>{t}</T>
  </View>
);

// A grey pill with a thumb-sized target.
function Pill({ onPress, off, label, testID, style, children }) {
  const [down, setDown] = useState(false);
  return (
    <Pressable disabled={off} onPressIn={() => { buzz(10); setDown(true); }} onPressOut={() => setDown(false)} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off }} testID={testID} style={[{ height: 48, justifyContent: 'center' }, style]}>
      <Animated.View style={[{ height: 36, borderRadius: 18, backgroundColor: off ? 'transparent' : down ? '#333' : C.seg, transform: [{ translateY: down ? 1 : 0 }, { scale: down ? 0.96 : 1 }], transitionProperty: ['transform', 'backgroundColor'], transitionDuration: [90, 150] }, center]}>{children}</Animated.View>
    </Pressable>
  );
}

// pad: { k, end, f, txt, fresh } while a box of this lift is typed in.
function Row({ i, id, name, s, k, cols, pad, on, rowRef, still }) {
  const now = pad && pad.k === k;
  const h = 44;
  return (
    <Animated.View ref={rowRef} layout={still ? undefined : MOVE} collapsable={false} testID={`${id}-row-${k}`} style={{ height: h, flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 12, backgroundColor: now ? '#242424' : 'transparent' }}>
      <T w={600} c={C.soft} center num="proportional" maxFontSizeMultiplier={1.2} style={{ width: NO }}>{k + 1}</T>
      {cols.map((c) => {
        if (!c.edit) return <Pressable key={c.f} accessible={false} onPress={on.plain} style={{ flex: 1, height: h, justifyContent: 'center' }}><Locked t={c.f === 'w' ? s.text : s.r} testID={`${id}-${c.f}-${k}-v`} /></Pressable>;
        const here = pad && pad.f === c.f && k >= pad.k && k <= pad.end;
        const ed = here && k === pad.k;
        const { t, soft } = here && !pad.fresh && pad.txt !== '' ? { t: pad.txt, soft: false } : cellText(s, c.f);
        return (
          <Pressable key={c.f} onPress={() => on.cell(i, k, c.f)} accessibilityRole="button" accessibilityLabel={`${name}, set ${k + 1} ${FIELD_NAME[c.f]}, ${t}`} accessibilityState={{ selected: !!ed }} testID={`${id}-${c.f}-${k}`} style={{ flex: 1, flexBasis: 0, minWidth: 0, height: h, justifyContent: 'center' }}>
            {({ pressed }) => (
              <View style={[{ height: 36, borderRadius: 10, backgroundColor: pressed ? '#2b2b2b' : FIELD, paddingHorizontal: 4 }, center]}>
                {/* The outline lies on top, so a thicker one never moves the number. */}
                <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 10, borderWidth: ed ? 2 : 1, borderColor: ed ? C.ink : here || now ? '#8a8a85' : EDGE }]} />
                <T s={soft ? 14 : 16} w={600} c={soft ? C.soft : C.ink} num="tabular" maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} testID={`${id}-${c.f}-${k}-v`}>{t}</T>
              </View>
            )}
          </Pressable>
        );
      })}
    </Animated.View>
  );
}

// One lift: its photo and name, a menu, its sets. Holding it anywhere picks it up (Lifts.js).
// drag: { on(i, y), y (shared: the finger), end(ok) }.
export const LiftCard = React.memo(function LiftCard({ coach, l, i, n, note, pad, on, drag, cardRef, rows, still, from, fresh, going }) {
  const press = useSharedValue(1);
  const active = useSharedValue(false);
  const { grab, end, finger } = drag;
  const pan = usePanGesture({
    activateAfterLongPress: HOLD_MS,
    maxPointers: 1,
    enabled: n > 1,
    onBegin: () => {
      'worklet';
      press.set(withDelay(100, withTiming(0.6, { duration: 350 })));
    },
    onActivate: (e) => {
      'worklet';
      active.set(true);
      finger.set({ from: e.absoluteY, at: e.absoluteY });
      scheduleOnRN(grab, i, e.y);
    },
    onUpdate: (e) => {
      'worklet';
      if (active.get()) finger.set({ from: finger.get().from, at: e.absoluteY });
    },
    onFinalize: (e) => {
      'worklet';
      press.set(withTiming(1, { duration: 90 }));
      if (!active.get()) return;
      active.set(false);
      scheduleOnRN(end, !e.canceled);
    },
  });
  const dim = useAnimatedStyle(() => ({ opacity: press.get() }));
  const many = l.sets.length;
  const locked = !l.cols.some((c) => c.edit);
  const name = rowName(l.n);
  const id = `ed-${l.n}`;
  const word = (t) => <T key={t} s={12} c={C.mute} center maxFontSizeMultiplier={1.2} numberOfLines={1} style={{ flex: 1 }}>{t}</T>;
  const enter = still ? null
    : from ? { animationName: { from: { opacity: from.held ? 1 : 0.2, transform: [{ translateY: from.y }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } }, animationDuration: 280, animationTimingFunction: EASE }
    : fresh ? { animationName: { from: { opacity: 0, transform: [{ translateY: -12 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } }, animationDuration: 280, animationTimingFunction: EASE }
    : null;
  return (
    <Animated.View layout={still ? undefined : MOVE} style={{ opacity: going ? 0 : 1, transitionProperty: 'opacity', transitionDuration: still ? 0 : 120 }}>
      <Animated.View style={enter}>
        <GestureDetector gesture={pan}>
          <View ref={cardRef} collapsable={false} testID={id} style={{ backgroundColor: C.card, borderRadius: 24, paddingVertical: 8, paddingHorizontal: 16 }}>
            <Animated.View style={[{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 }, dim]}>
              <Pressable
                onPress={() => on.name(i)}
                accessibilityRole="button"
                accessibilityLabel={`${name}${locked ? ', your plan sets the weight and reps' : ''}, how to${n > 1 ? '. Hold and drag to reorder' : ''}`}
                accessibilityActions={[...(i ? [{ name: 'moveUp', label: 'Move up' }] : []), ...(i < n - 1 ? [{ name: 'moveDown', label: 'Move down' }] : [])]}
                onAccessibilityAction={(e) => { const d = { moveUp: -1, moveDown: 1 }[e.nativeEvent.actionName]; if (d && i + d >= 0 && i + d < n) on.move(i, i + d); }}
                testID={`${id}-name`}
                style={{ flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 }}
              >
                <Photo coach={coach} name={l.n} />
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <T s={16} w={700} lh={21} style={{ flexShrink: 1 }}>{name}</T>
                  {locked ? <View testID={`${id}-lock`}><Lock /></View> : null}
                </View>
              </Pressable>
              <Pressable onPress={() => { buzz(10); on.menu(i); }} accessibilityRole="button" accessibilityLabel={`Options, ${name}`} testID={`${id}-menu`} style={({ pressed }) => [{ width: 44, height: 44, marginRight: -12, borderRadius: 22, backgroundColor: pressed ? C.chip : 'transparent' }, center]}><Dots /></Pressable>
            </Animated.View>
            {note ? <T c={C.soft} num="proportional" testID={`${id}-note`} style={{ marginTop: 4, marginBottom: 8 }}>{note}</T> : null}
            <View style={{ height: 24, marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T s={12} c={C.mute} center maxFontSizeMultiplier={1.2} style={{ width: NO }}>Set</T>
              {l.cols.map((c) => (c.flip ? (
                <Pressable key={c.f} onPress={() => { buzz(10); on.flip(i); }} accessibilityRole="button" accessibilityLabel={`${c.head}. Switch to ${c.flip}`} hitSlop={{ top: 12, bottom: 8 }} testID={`${id}-flip`} style={{ flex: 1, height: 24, flexDirection: 'row', gap: 4, ...center }}>
                  <T s={12} w={600} maxFontSizeMultiplier={1.2} numberOfLines={1} style={{ flexShrink: 1 }}>{c.head}</T><Flip />
                </Pressable>
              ) : word(c.head)))}
            </View>
            {l.top ? (
              <View testID={`${id}-top`} style={{ height: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <T w={600} c={C.soft} center maxFontSizeMultiplier={1.2} style={{ width: NO }}>Top</T>
                {l.cols.map((c) => <Pressable key={c.f} accessible={false} onPress={on.plain} style={{ flex: 1, height: 44, justifyContent: 'center' }}><Locked t={c.f === 'w' ? l.top.text : l.top.r} /></Pressable>)}
              </View>
            ) : null}
            {l.sets.map((s, k) => <Row key={k} i={i} id={id} name={name} s={s} k={k} cols={l.cols} pad={pad} on={on} rowRef={rows(`${l.n}|${k}`)} still={still} />)}
            <Animated.View layout={still ? undefined : MOVE} style={{ flexDirection: 'row', gap: 8 }}>
              {many > 1 ? <Pill onPress={() => on.less(i)} label={`Remove the last set, ${name}`} testID={`${id}-less`} style={{ width: NO }}><Sign kind="less" /></Pill> : <View style={{ width: NO }} />}
              <Pill onPress={() => on.more(i)} off={many >= MOST} label={`Add a set, ${name}`} testID={`${id}-more`} style={{ flex: 1 }}><T w={600} c={many >= MOST ? '#a5a5a0' : C.ink} maxFontSizeMultiplier={1.3}>{many >= MOST ? '10 sets is the most' : '+ Add set'}</T></Pill>
            </Animated.View>
          </View>
        </GestureDetector>
      </Animated.View>
    </Animated.View>
  );
}, (a, b) => a.sig === b.sig && a.pad === b.pad && a.from === b.from);

// A lift while the order changes: one line.
export const Line1 = ({ coach, name, lit }) => (
  <View style={{ height: 64, borderRadius: 16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: lit ? C.chip : C.card }}>
    <Photo coach={coach} name={name} />
    <T s={16} w={700} numberOfLines={1} style={{ flex: 1 }}>{rowName(name)}</T>
  </View>
);
export const useRefs = () => {
  const all = useRef({});
  return useRef((k) => (all.current[k] = all.current[k] || React.createRef())).current;
};
