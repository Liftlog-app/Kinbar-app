import React, { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import Animated, { cubicBezier } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { fonts, useTheme } from '../theme';
import { Text } from '../components';
import { tap } from '../device/haptics';

// The onboarding's own pieces, measured from the interactive design (sizes, colours, motion).
export const C = { ink: '#f2f2ee', mute: '#969691', soft: '#b3b3ae', lime: '#c6f432', onLime: '#0b1200', gain: '#3ecf6e', drop: '#ff5a52', key: '#262626', card: '#141414', seg: '#242424', chip: '#2b2b2b', rule: '#242424', bg: '#000' };
// The room there is: `small` for a short phone, `typing` while the number pad is up.
export const RoomContext = createContext({ small: false, typing: false });
export const useRoom = () => useContext(RoomContext);
export const EASE = cubicBezier(0.16, 1, 0.3, 1);
const FAMILY = { 500: fonts.medium, 600: fonts.semibold, 700: fonts.bold, 800: fonts.extrabold };

// Text in the design's own terms: size, weight, colour, line height, tracking (em).
export function T({ s = 14, w = 500, c = C.ink, lh, ls = 0, center, style, ...rest }) {
  const t = useTheme();
  return (
    <Text
      style={[{ fontSize: s, lineHeight: lh || Math.round(s * 1.4), letterSpacing: s * ls, color: c, fontVariant: ['tabular-nums'], textTransform: 'none' }, t.fontsLoaded ? { fontFamily: FAMILY[w] } : { fontWeight: String(w) }, center ? { textAlign: 'center' } : null, style]}
      {...rest}
    />
  );
}
export const H = (p) => <T s={28} w={800} lh={32} ls={-0.04} accessibilityRole="header" {...p} />;
export const Card = ({ style, ...p }) => <View style={[{ backgroundColor: C.card, borderRadius: 24, padding: 16 }, style]} {...p} />;

// 50 px pill that gives a little under the thumb. A lime one that isn't ready stays tappable,
// so it can say what's missing.
export function Btn({ label, onPress, kind = 'lime', off = false, disabled = false, icon, style, testID, buzz = true }) {
  const [down, setDown] = React.useState(false);
  const bg = kind === 'google' ? (disabled ? '#d9d9d6' : '#fff') : off || kind !== 'lime' ? C.key : C.lime;
  const fg = kind === 'google' ? '#1f1f1f' : off ? C.mute : kind === 'lime' ? C.onLime : C.ink;
  return (
    <Animated.View style={[{ height: 50, borderRadius: 25, backgroundColor: bg, borderWidth: kind === 'google' ? 1 : 0, borderColor: '#747775', transform: [{ scale: down ? 0.97 : 1 }], transitionProperty: ['transform', 'backgroundColor'], transitionDuration: [120, 200], transitionTimingFunction: EASE }, style]}>
      <Pressable
        onPressIn={() => setDown(true)}
        onPressOut={() => setDown(false)}
        onPress={() => {
          if (buzz) tap();
          onPress();
        }}
        disabled={disabled || undefined}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: off || disabled }}
        testID={testID}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 }}
      >
        {icon}
        <T s={16} w={600} c={fg}>{label}</T>
      </Pressable>
    </Animated.View>
  );
}

// Text you can tap, 44 px tall.
export function Quiet({ label, onPress, testID, style }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" testID={testID} style={[{ height: 48, marginTop: 4, marginBottom: -12, alignItems: 'center', justifyContent: 'center' }, style]}>
      <T s={16} w={600} c={C.soft}>{label}</T>
    </Pressable>
  );
}

export const Chevron = ({ dir = 'right', color = C.mute, w = 7, h = 12, sw = 1.8 }) => (
  <Svg width={w} height={h} viewBox="0 0 7 12">
    <Path d={dir === 'right' ? 'M1 1l5 5-5 5' : 'M6 1L1 6l5 5'} fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export function LinkRow({ text, link, onPress, testID, style }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={`${text} ${link}`} testID={testID} style={[{ height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, style]}>
      <T c={C.soft}>{text} <T w={600}>{link}</T></T>
      <Chevron />
    </Pressable>
  );
}

// The five steps, with Back (or Close) beside them.
export function Steps({ at, onBack, close }) {
  const bars = (
    <View accessible accessibilityRole="image" accessibilityLabel={`Step ${at} of 5`} style={{ flex: 1, flexDirection: 'row', gap: 8 }}>
      {[1, 2, 3, 4, 5].map((i) => <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= at ? C.ink : C.chip }} />)}
    </View>
  );
  if (!onBack) return <View style={{ height: 4, flexDirection: 'row' }}>{bars}</View>;
  return (
    <View style={{ height: 44, marginVertical: -20, zIndex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Pressable onPress={() => { tap(); onBack(); }} accessibilityRole="button" accessibilityLabel={close ? 'Close' : 'Back'} testID="setup-back" hitSlop={8} style={{ width: 32, height: 44, justifyContent: 'center' }}>
        {close ? (
          <Svg width={14} height={14} viewBox="0 0 14 14"><Path d="M1 1l12 12M13 1L1 13" stroke={C.ink} strokeWidth={2} strokeLinecap="round" /></Svg>
        ) : (
          <Svg width={9} height={16} viewBox="0 0 9 16"><Path d="M8 1L1 8l7 7" fill="none" stroke={C.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /></Svg>
        )}
      </Pressable>
      {bars}
    </View>
  );
}

// Segmented control with a sliding white thumb.
export function Seg({ items, value, onPick, label, prefix, h = 44, r = h / 2, inner = r - 4, size = 14, weight = 600, style }) {
  const n = items.length;
  const at = Math.max(0, items.findIndex(([v]) => v === value));
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[{ height: h, borderRadius: r, backgroundColor: C.seg, padding: 4 }, style]}>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: `${100 / n}%`, borderRadius: inner, backgroundColor: C.ink, transform: [{ translateX: `${at * 100}%` }], transitionProperty: 'transform', transitionDuration: 250, transitionTimingFunction: EASE }} />
        {items.map(([v, lab], i) => (
          <Pressable
            key={v}
            onPress={() => {
              if (v === value) return;
              tap();
              onPick(v);
            }}
            accessibilityRole="radio"
            accessibilityLabel={lab}
            accessibilityState={{ checked: i === at }}
            testID={`${prefix}${v}`}
            hitSlop={{ top: 4, bottom: 4 }}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
          >
            <T s={size} w={weight} c={i === at ? '#000' : C.soft} numberOfLines={1}>{lab}</T>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

// A number box with its unit, white ring while typing. Tapping anywhere in it starts typing.
export const NumField = React.forwardRef(function NumField({ value, onChange, unit, label, testID, style, onSubmit, onFocus, next, filled = false }, ref) {
  const t = useTheme();
  const own = useRef(null);
  const input = ref || own;
  const [on, setOn] = React.useState(false);
  return (
    <Pressable accessible={false} onPress={() => input.current && input.current.focus()} style={[{ flexDirection: 'row', alignItems: 'center', width: 136, height: 52, paddingHorizontal: 14, borderRadius: 16, backgroundColor: C.seg, borderWidth: 2, borderColor: on ? C.ink : C.seg }, style]}>
      {/* An import fades its number in. */}
      <Animated.View style={[{ flex: 1, minWidth: 0 }, filled ? { animationName: { from: { opacity: 0 }, to: { opacity: 1 } }, animationDuration: 380, animationTimingFunction: EASE } : null]}>
        <TextInput
          ref={input}
          value={value}
          onChangeText={(v) => onChange(v.replace(/[^0-9.,]/g, '').slice(0, 6))}
          onFocus={() => {
            setOn(true);
            if (onFocus) onFocus();
          }}
          onBlur={() => setOn(false)}
          onSubmitEditing={onSubmit}
          submitBehavior={next ? 'submit' : 'blurAndSubmit'}
          returnKeyType={next ? 'next' : 'done'}
          keyboardType="decimal-pad"
          selectTextOnFocus
          placeholder="0"
          placeholderTextColor="#6f6f6b"
          selectionColor={C.lime}
          maxFontSizeMultiplier={1.3}
          accessibilityLabel={label}
          testID={testID}
          style={[{ height: 48, padding: 0, textAlign: 'right', color: C.ink, fontSize: 20, letterSpacing: -0.4 }, t.fontsLoaded ? { fontFamily: FAMILY[800] } : { fontWeight: '800' }]}
        />
      </Animated.View>
      <T c={C.mute} style={{ marginLeft: 4 }}>{unit}</T>
    </Pressable>
  );
});

export const Check = () => (
  <Svg width={24} height={24} viewBox="0 0 24 24">
    <Circle cx={12} cy={12} r={12} fill={C.ink} />
    <Path d="M7 12.4l3.4 3.4L17 9" fill="none" stroke="#000" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export function Toast({ text }) {
  const [last, setLast] = React.useState('');
  useEffect(() => {
    if (text) setLast(text);
  }, [text]);
  return (
    <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" style={{ minHeight: 50, justifyContent: 'center', backgroundColor: C.ink, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 16, opacity: text ? 1 : 0, transform: [{ translateY: text ? 0 : 8 }], transitionProperty: ['opacity', 'transform'], transitionDuration: 200, transitionTimingFunction: EASE }}>
      <T w={600} c="#000" testID="setup-toast">{text || last}</T>
    </Animated.View>
  );
}

// Names under a line: [text, where it starts (0-1), end?]. One that would run into its
// neighbour is left out.
export function placeNames(items, width) {
  const box = items.map(([n, at, end]) => {
    const w = n.length * 6.6;
    return { n, end, x: end ? width - w : at * width, w };
  });
  const keep = [];
  for (let i = box.length - 1; i >= 0; i--) if (!keep.length || box[i].x + box[i].w + 4 <= keep[0].x) keep.unshift(box[i]);
  return keep;
}
export function Names({ items, width, style }) {
  return (
    <View style={[{ height: 20 }, style]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {placeNames(items, width).map((q) => (
        <T key={q.n + q.x} s={12} lh={18} c={C.mute} numberOfLines={1} style={{ position: 'absolute', ...(q.end ? { right: 0 } : { left: q.x }) }}>{q.n}</T>
      ))}
    </View>
  );
}

// A number that counts to its new value. It keeps the counting to itself, so the screen around it
// doesn't redraw every frame. Changing `reset` (kg to lb) jumps instead.
export function Count({ value, ms, reset, still, text, ...rest }) {
  const tween = useTween(still);
  const [n, setN] = React.useState(value);
  const last = useRef({ value, reset });
  useEffect(() => {
    const was = last.current;
    last.current = { value, reset };
    if (was.value && value && was.value !== value && was.reset === reset) tween('n', ms, (t) => setN(t < 1 ? Math.round(was.value + (value - was.value) * t) : value));
    else {
      tween.stop('n');
      setN(value);
    }
  }, [value, reset]); // eslint-disable-line react-hooks/exhaustive-deps
  return <T {...rest}>{text(value ? n || value : 0)}</T>;
}

// Small movements that change text, on the JS thread: one of each name at a time. Only for a
// component as small as the text itself; anything bigger moves on the UI thread.
export function useTween(still) {
  const jobs = useRef({}).current;
  useEffect(() => () => Object.values(jobs).forEach((id) => cancelAnimationFrame(id)), [jobs]);
  return useMemo(() => {
    const tween = (name, ms, step, done, wait = 0) => {
      cancelAnimationFrame(jobs[name]);
      if (still) {
        step(1);
        if (done) done();
        return;
      }
      const t0 = Date.now() + wait;
      const f = () => {
        const x = Math.min(1, Math.max(0, (Date.now() - t0) / ms));
        step(1 - Math.pow(1 - x, 4));
        if (x < 1) jobs[name] = requestAnimationFrame(f);
        else if (done) done();
      };
      jobs[name] = requestAnimationFrame(f);
    };
    tween.stop = (name) => cancelAnimationFrame(jobs[name]);
    return tween;
  }, [jobs, still]);
}
