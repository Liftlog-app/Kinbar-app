import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { tap } from '../device/haptics';
import { C, Check, Chevron, EASE, T } from './parts';
import { useReducedMotion } from '../device/motion';

// The frame every setup screen sits in, measured from the interactive design: one bar on top that
// fills as you go, the question in the middle, the main button at the bottom.
export const OUT4 = Easing.out(Easing.poly(4)); // the design's tween: 1 - (1 - t)^4
const FALL = Easing.bezier(0.4, 0, 1, 1); // a sheet that drops away
export const BAR_TOP = 10; // under the status bar (the design's 56 px, less its 46 px status bar)
export const MAIN_TOP = 66; // the design's 112 px, less the same 46
export const STEP_MS = 380;
const SLIDE = 28;

export function Bar({ at, of, onBack, hidden }) {
  const insets = useSafeAreaInsets();
  if (hidden) return null;
  return (
    <View style={{ position: 'absolute', zIndex: 2, top: 0, left: 0, right: 0, paddingTop: insets.top + BAR_TOP, paddingHorizontal: 24, backgroundColor: C.bg }}>
      <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Pressable
          onPress={onBack}
          disabled={!onBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          accessibilityElementsHidden={!onBack}
          importantForAccessibility={onBack ? 'auto' : 'no-hide-descendants'}
          testID="setup-back"
          hitSlop={{ left: 12, right: 4 }}
          style={{ width: 32, height: 44, justifyContent: 'center', opacity: onBack ? 1 : 0 }}
        >
          <Svg width={9} height={16} viewBox="0 0 9 16"><Path d="M8 1L1 8l7 7" fill="none" stroke={C.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /></Svg>
        </Pressable>
        <View accessible accessibilityRole="progressbar" accessibilityLabel="Setup" accessibilityValue={{ min: 1, max: of, now: at }} testID="setup-track" style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: C.chip, overflow: 'hidden' }}>
          <Animated.View style={{ height: 4, borderRadius: 2, backgroundColor: C.ink, transformOrigin: 'left', transform: [{ scaleX: at / of }], transitionProperty: 'transform', transitionDuration: 450, transitionTimingFunction: EASE }} />
        </View>
      </View>
    </View>
  );
}

// One screen: what scrolls, and the dock under it.
export function Step({ children, dock, top = MAIN_TOP, scrollRef, contentStyle, dockStyle, scroll = true, testID, onScroll }) {
  const insets = useSafeAreaInsets();
  const pad = { paddingTop: insets.top + top, paddingHorizontal: 24, paddingBottom: 24 };
  return (
    <View style={{ flex: 1 }} testID={testID}>
      {scroll ? (
        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={[pad, { flexGrow: 1 }, contentStyle]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" onScroll={onScroll} scrollEventThrottle={16}>
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, pad, contentStyle]}>{children}</View>
      )}
      {dock ? <View style={[{ paddingTop: 16, paddingHorizontal: 24, paddingBottom: 24 + insets.bottom, backgroundColor: C.bg }, dockStyle]}>{dock}</View> : null}
    </View>
  );
}

// Swaps screens: the old one is gone by 40% of the move, the new one comes from 25%, both
// sliding 28 px. `move` is a shared { from, to, dir }, `t` runs 0 to 1 with the easing in it.
// `out` is the old one's clock: it starts with the tap, `t` once the new screen is on the glass.
export function Slide({ id, move, t, out, children, active, ...rest }) {
  const style = useAnimatedStyle(() => {
    const { from, to, dir, still } = move.get();
    const x = t.get();
    if (id === to) return { opacity: Math.max(0, (x - 0.25) / 0.75), transform: [{ translateX: still ? 0 : dir * SLIDE * (1 - x) }] };
    if (id === from) return { opacity: Math.max(0, 1 - out.get() * 2.5), transform: [{ translateX: still || from === 'login' ? 0 : -dir * SLIDE * out.get() }] };
    return { opacity: 0, transform: [{ translateX: 0 }] };
  });
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, style]}
      pointerEvents={active ? 'auto' : 'none'}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      {...rest}
    >
      {children}
    </Animated.View>
  );
}

// A sheet that slides up over the screen. It mounts first and moves once it has been measured.
// ref.close(then) slides it away. inMs / outMs are the design's own for each sheet; exit: it speeds up as it leaves.
export const Sheet = React.forwardRef(function Sheet({ children, onClosed, inMs = 420, outMs = 320, bg = C.bg, pad = 24, padTop = pad, padBottom = pad, height, label, dim: dark = 0.6, exit, testID = 'sheet' }, ref) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const [room, setRoom] = useState(0);
  const h = useSharedValue(0);
  const t = useSharedValue(0); // 0 out of sight, 1 up
  const state = useRef('new'); // new | open | closing
  const then = useRef(null);
  const ended = useCallback(() => {
    if (state.current === 'closed') return;
    state.current = 'closed';
    onClosed();
    if (then.current) then.current();
  }, [onClosed]);
  const close = useCallback((after) => {
    if (state.current === 'closing' || state.current === 'closed') return;
    state.current = 'closing';
    then.current = typeof after === 'function' ? after : null;
    if (still || globalThis.__kinbarMotion === false) {
      ended();
      return;
    }
    t.set(withTiming(0, { duration: outMs, easing: exit ? FALL : OUT4 }, (ok) => {
      'worklet';
      if (ok) scheduleOnRN(ended);
    }));
  }, [ended, exit, outMs, still, t]);
  // When what's inside is swapped for something taller or shorter, the sheet slides by the
  // difference: hold() before the change, slide() once the new content is laid out.
  const view = useRef(null);
  const held = useRef(0);
  const slip = useSharedValue(0);
  const tall = () => { try { return view.current.getBoundingClientRect().height; } catch { return 0; } };
  useImperativeHandle(ref, () => ({
    close,
    hold: () => { held.current = tall(); },
    slide: () => {
      if (!held.current || still) return;
      slip.set(tall() - held.current);
      held.current = 0;
      slip.set(withTiming(0, { duration: 320, easing: OUT4 }));
    },
  }), [close, still, slip]);
  const box = useAnimatedStyle(() => {
    const up = { transform: [{ translateY: (h.get() ? h.get() * (1 - t.get()) : 2000) + slip.get() }] };
    // Moves skip React Native's layout tree, so it still thinks the sheet is off screen and would
    // drop taps. Any style it does own brings it up to date: set one as the sheet lands.
    return t.get() >= 1 && !slip.get() ? { ...up, zIndex: 1 } : up;
  });
  const dim = useAnimatedStyle(() => ({ opacity: dark * t.get() }));
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 5 }]} onLayout={(e) => setRoom(e.nativeEvent.layout.height)}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, dim]}>
        <Pressable style={{ flex: 1 }} onPress={() => close()} accessibilityRole="button" accessibilityLabel="Close" testID={`${testID}-dim`} />
      </Animated.View>
      <Animated.View
        ref={view}
        collapsable={false}
        testID={testID}
        accessibilityViewIsModal
        accessibilityLabel={label}
        onLayout={(e) => {
          const first = !h.get();
          h.set(e.nativeEvent.layout.height);
          if (!first || state.current !== 'new') return;
          state.current = 'open';
          t.set(still ? 1 : withTiming(1, { duration: inMs, easing: OUT4 }));
        }}
        style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: room ? room - insets.top - 16 : '92%', height: height && room ? room * height : undefined, backgroundColor: bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, borderColor: C.chip, paddingHorizontal: 24, paddingTop: padTop, paddingBottom: padBottom + insets.bottom }, box]}
      >
        {children}
      </Animated.View>
    </View>
  );
});

// A big choice card with a tick: goal and units.
export function Option({ title, sub, on, onPress, testID }) {
  const [down, setDown] = useState(false);
  return (
    <Animated.View style={{ borderRadius: 24, backgroundColor: C.card, transform: [{ scale: down ? 0.985 : 1 }], transitionProperty: 'transform', transitionDuration: 120, transitionTimingFunction: EASE }}>
      <Pressable onPressIn={() => setDown(true)} onPressOut={() => setDown(false)} onPress={() => { tap(); onPress(); }} accessibilityRole="radio" accessibilityState={{ checked: !!on }} accessibilityLabel={`${title}, ${sub}`} testID={testID} style={{ paddingVertical: 24, paddingLeft: 16, paddingRight: 56 }}>
        <T s={20} w={800} lh={24} ls={-0.03}>{title}</T>
        <T c={C.soft} style={{ marginTop: 4, maxWidth: 264 }}>{sub}</T>
      </Pressable>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 24, borderWidth: 2, borderColor: C.ink, opacity: on ? 1 : 0, transitionProperty: 'opacity', transitionDuration: 200 }]} />
      <Animated.View pointerEvents="none" style={{ position: 'absolute', right: 16, top: 16, opacity: on ? 1 : 0, transform: [{ scale: on ? 1 : 0.6 }], transitionProperty: ['opacity', 'transform'], transitionDuration: [150, 250], transitionTimingFunction: EASE }}>
        <Check />
      </Animated.View>
    </Animated.View>
  );
}

// "Already have a program? Use your own": quiet words, one part in white, an arrow at the end.
export function OwnRow({ text, link, onPress, testID, style }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={`${text} ${link}`} testID={testID} style={[{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, style]}>
      <T c={C.soft} style={{ flexShrink: 1 }}>{text} <T w={600}>{link}</T></T>
      <Chevron />
    </Pressable>
  );
}

// Pills that wrap: how you squat, bench and pull.
export function Pills({ items, value, onPick, label, prefix }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {items.map(([v, lab]) => {
        const on = v === value;
        return (
          <Animated.View key={v} style={{ height: 44, borderRadius: 22, backgroundColor: on ? C.ink : C.chip, transitionProperty: 'backgroundColor', transitionDuration: 150 }}>
            <Pressable onPress={() => { if (!on) { tap(); onPick(v); } }} accessibilityRole="radio" accessibilityState={{ checked: on }} testID={`${prefix}${v}`} style={{ height: 44, paddingHorizontal: 16, justifyContent: 'center' }}>
              <T w={600} c={on ? '#000' : C.ink} numberOfLines={1}>{lab}</T>
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

// The dark message: at the bottom, or on top for the new-account strip. `action` is a word to tap.
export function Note({ note }) {
  const insets = useSafeAreaInsets();
  const [last, setLast] = useState(note);
  useEffect(() => { if (note) setLast(note); }, [note]);
  const n = note || last;
  if (!n) return null;
  const { text, action, onAction, top } = n;
  return (
    <Animated.View
      pointerEvents={note && action ? 'box-none' : 'none'}
      accessibilityLiveRegion="polite"
      style={{ position: 'absolute', zIndex: 6, left: 24, right: 24, ...(top ? { top: insets.top + 6 } : { bottom: insets.bottom + 24 }), minHeight: 50, flexDirection: 'row', alignItems: 'center', backgroundColor: C.ink, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 16, opacity: note ? 1 : 0, transform: [{ translateY: note ? 0 : 8 }], transitionProperty: ['opacity', 'transform'], transitionDuration: 200, transitionTimingFunction: EASE }}
    >
      <T w={600} c="#000" numberOfLines={top ? 1 : undefined} testID="setup-toast" style={{ flex: 1 }}>{text}</T>
      {action ? (
        <Pressable onPress={() => { tap(); onAction(); }} accessibilityRole="button" testID="setup-toast-action" style={{ height: 44, marginVertical: -12, paddingHorizontal: 8, justifyContent: 'center' }}>
          <T w={700} c="#000" style={{ textDecorationLine: 'underline' }}>{action}</T>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}
