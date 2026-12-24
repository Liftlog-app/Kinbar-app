import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { tap } from '../device/haptics';
import { meetWeeks } from '../setup/model';
import { OFF, blocks, fullD, longD, monthOf, monthsBetween, plural } from './model';
import { cardPts, ease, mix, toPath } from './geo';
import { Btn, C, Card, Check, Count, EASE, H, LinkRow, Names, Quiet, Steps, T, useRoom } from './parts';

const LIN = Easing.linear;
const BLURB = { meet: ['A meet', 'Pick the date. Kinbar peaks you for it.'], off: ['Off-season', 'No meet yet. Run training blocks and build your total.'] };

// What the dock says for a goal: weeks, the day and why the plan looks like that.
export function goalPlan(a, today) {
  if (a.kind === 'off') return { B: OFF, w: 12, day: 'No meet date', why: 'Then you pick the next block or add a meet.' };
  if (a.kind !== 'meet' || !a.meet) return null;
  const w = meetWeeks(today, a.meet);
  const why = w < 2 ? 'Meet week, so light work only.' : w < 6 ? 'Too short to build up. Straight to Peak.' : w > 16 ? 'Off-season blocks first, then 16 weeks of prep.' : 'You build up, peak, then ease off.';
  return { B: blocks(w), w, day: longD(a.meet), why };
}

// One of the two goal cards. open: 1 = tall with its line, 0 = small and side by side. They
// shrink first, then the second slides up beside the first, so they never cross.
function Option({ k, i, W, open, on, hideLine, onPress }) {
  const half = (W - 12) / 2;
  const box = useAnimatedStyle(() => {
    const o = open.get();
    const p = Math.min(1, (1 - o) / 0.65);
    const q = Math.max(0, (1 - o - 0.65) / 0.35);
    return { width: mix(W, half, p), height: mix(168, 56, p), transform: [{ translateX: i * (half + 12) * p }, { translateY: i * mix(mix(180, 68, p), 0, q) }] };
  }, [W]);
  const title = useAnimatedStyle(() => ({ transform: [{ scale: mix(0.8, 1, open.get()) }] }));
  const more = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.min(1, (1 - open.get()) / 0.65) * 1.8) }));
  const w = W - 32;
  const P = useMemo(() => cardPts(k, w), [k, w]);
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0, borderRadius: 24, backgroundColor: C.card, overflow: 'hidden' }, box]}>
      <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${BLURB[k][0]}. ${BLURB[k][1]}`} testID={`setup-kind-${k}`} style={{ flex: 1 }}>
        <Animated.View style={[{ position: 'absolute', left: 16, top: 16, transformOrigin: '0% 50%' }, title]}><T s={20} w={800} lh={24} ls={-0.03} numberOfLines={1}>{BLURB[k][0]}</T></Animated.View>
        <Animated.View style={[{ position: 'absolute', left: 16, top: 44, width: w }, more]}><T c={C.soft}>{BLURB[k][1]}</T></Animated.View>
        <Animated.View style={[{ position: 'absolute', left: 16, top: 96 }, more]}>
          <Svg width={w} height={56} style={{ overflow: 'visible', opacity: hideLine ? 0 : 1 }}>
            <Path d={toPath(P)} fill="none" stroke={C.ink} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
            <Circle cx={P[P.length - 2]} cy={P[P.length - 1]} r={4.5} fill={k === 'meet' ? C.lime : C.ink} />
          </Svg>
        </Animated.View>
        <Animated.View style={{ position: 'absolute', right: 16, top: 16, opacity: on && W >= 300 ? 1 : 0, transform: [{ scale: on ? 1 : 0.6 }], transitionProperty: ['opacity', 'transform'], transitionDuration: [150, 250], transitionTimingFunction: EASE }}><Check /></Animated.View>
        <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 24, borderWidth: 2, borderColor: C.ink, opacity: on ? 1 : 0, transitionProperty: 'opacity', transitionDuration: 200 }} />
      </Pressable>
    </Animated.View>
  );
}

const Day = React.memo(function Day({ d, iso, on, now, off, we, onPick }) {
  return (
    <Pressable onPress={() => onPick(iso)} disabled={off} accessibilityRole="button" accessibilityLabel={`${fullD(iso)}${now ? ', today' : ''}`} accessibilityState={{ selected: on, disabled: off }} testID={`setup-day-${iso}`} style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', width: 40, height: 40, borderRadius: 20, backgroundColor: C.ink, opacity: on ? 1 : 0, transform: [{ scale: on ? 1 : 0.7 }], transitionProperty: ['opacity', 'transform'], transitionDuration: [120, 250], transitionTimingFunction: EASE }} />
      <T s={16} w={on || (we && !off) ? 700 : 500} c={on ? '#000' : off ? '#4d4d4a' : we ? C.ink : '#a5a5a0'}>{d}</T>
      {now ? <View style={{ position: 'absolute', bottom: 4, width: 4, height: 4, borderRadius: 2, backgroundColor: C.ink }} /> : null}
    </Pressable>
  );
});

function Calendar({ today, meet, onPick, still }) {
  const [month, setMonth] = useState(() => Math.max(0, Math.min(12, monthsBetween(today, meet))));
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
        style={{ minHeight: 220 }}
      >
        <Animated.View style={move}>
          {rows.map((r, i) => (
            <View key={i} style={{ flexDirection: 'row' }}>
              {r.map((d, j) => {
                if (!d) return <View key={j} style={{ flex: 1, height: 44 }} />;
                const iso = M.day(d);
                return <Day key={j} d={d} iso={iso} on={iso === meet} now={iso === today} off={iso <= today} we={j > 4} onPick={pickDay} />;
              })}
            </View>
          ))}
        </Animated.View>
      </View>
    </Card>
  );
}

const OFF_ROWS = [['Hypertrophy', 'More sets at moderate weight', '5 weeks'], ['Strength', 'Fewer reps, heavier weight', '4 weeks'], ['Peak & test', 'Ends with new maxes', '3 weeks']];

const OPEN_ROOM = 292; // how much taller the two cards are before you pick one

// Screen 2.
export function Goal({ a, today, W, open, hideLine, slotRef, optsRefs, scrollRef, onBack, onKind, onMeet, onOwn, onNext, onToast, still }) {
  const p = goalPlan(a, today);
  const w = p ? p.w : 0;
  // A new pick fades its card, reason and block names in; the first one waits for the cards to
  // make room. Coming back to this screen shows them as they were.
  const seen = useRef({ kind: a.kind, wait: 0, moved: false }).current;
  if (seen.kind !== a.kind) Object.assign(seen, { kind: a.kind, wait: seen.kind ? 0 : 140, moved: true });
  const fade = { still: still || !seen.moved, wait: seen.wait };
  // As the cards shrink, what's below slides up with them. Only a transform moves, so the calendar
  // isn't laid out again every frame; the room left at the end is taken off the page's length.
  const below = useAnimatedStyle(() => ({ transform: [{ translateY: (open.get() - 1) * OPEN_ROOM }] }));
  let u = 0;
  const cuts = p ? p.B.map(([, n]) => { const x = u / w; u += n; return x; }) : [];
  const names = !p ? [] : w > 16 && a.kind === 'meet' ? [['Off-season', 0], ['Meet prep', (w - 16) / w]] : p.B.map(([n], i) => [n, cuts[i], n === 'Taper' && p.B.length > 1]);
  const { small } = useRoom();
  const picked = a.kind === 'meet' || a.kind === 'off';
  return (
    <View style={{ flex: 1 }}>
      <Steps at={1} onBack={onBack} close />
      <ScrollView ref={scrollRef} style={{ marginHorizontal: -24, marginTop: onBack ? 6 : 12 }} contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
        <H testID="setup-question">What are you training for?</H>
        <View style={{ marginTop: 16, height: 56 + OPEN_ROOM }} accessibilityRole="radiogroup">
          {['meet', 'off'].map((k, i) => (
            <View key={k} ref={optsRefs[k]} collapsable={false} style={{ position: 'absolute', left: 16, top: i * 180 + 96, width: W - 32, height: 56 }} pointerEvents="none" />
          ))}
          {['meet', 'off'].map((k, i) => <Option key={k} k={k} i={i} W={W} open={open} on={a.kind === k} hideLine={hideLine === k} onPress={() => { tap(); onKind(k); }} />)}
        </View>
        <Animated.View style={[picked ? { marginBottom: -OPEN_ROOM } : null, below]}>
        {picked ? (
          <Appear key={a.kind} {...fade} style={{ marginTop: 12 }}>
            {a.kind === 'meet' ? (
              <Calendar today={today} meet={a.meet} onPick={onMeet} still={still} />
            ) : (
              <Card>
                {OFF_ROWS.map(([n, s, x], i) => (
                  <View key={n} style={{ flexDirection: 'row', alignItems: 'center', paddingTop: i ? 12 : 0, paddingBottom: i < 2 ? 12 : 0, borderTopWidth: i ? 1 : 0, borderTopColor: C.rule }}>
                    <View style={{ flex: 1 }}><T s={16} w={600}>{n}</T><T c={C.mute}>{s}</T></View>
                    <T w={600}>{x}</T>
                  </View>
                ))}
              </Card>
            )}
          </Appear>
        ) : null}
        {picked ? <T c={C.mute} style={{ marginTop: 12 }}>You can add or move a meet any time.</T> : null}
        <LinkRow text="Already have a program?" link="Use your own" onPress={onOwn} testID="setup-own" />
        </Animated.View>
      </ScrollView>
      <Dock>
        {p ? (
          <View>
            <View accessibilityLiveRegion="polite">
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                <Count value={w} ms={300} still={still} text={(n) => plural(n, 'week')} s={20} w={800} lh={24} ls={-0.03} testID="setup-weeks" />
                <T s={16} w={600} testID="setup-meet-date">{p.day}</T>
              </View>
              <Appear key={a.kind} {...fade}><T c={C.soft} style={{ marginTop: 4 }}>{p.why}</T></Appear>
            </View>
            <Slot slotRef={slotRef} cuts={cuts.slice(1)} />
            <Appear key={`${a.kind}-names`} {...fade}><Names items={names} width={W} style={{ marginTop: 4, marginBottom: small ? 8 : 16 }} /></Appear>
          </View>
        ) : null}
        <Btn label="Next" off={!p} onPress={() => (p ? onNext() : onToast('Pick a meet or off-season first'))} testID="setup-next" />
      </Dock>
    </View>
  );
}

// Fades in once.
export function Appear({ children, still, wait = 0, style }) {
  return <Animated.View style={[still ? null : { animationName: { from: { opacity: 0 }, to: { opacity: 1 } }, animationDuration: 320, animationDelay: wait, animationFillMode: 'both', animationTimingFunction: EASE }, style]}>{children}</Animated.View>;
}
export function Dock({ children }) {
  const { small, typing } = useRoom();
  return <View style={{ marginHorizontal: -24, paddingHorizontal: 24, paddingTop: small || typing ? 12 : 16, borderTopWidth: 1, borderTopColor: '#1f1f1f', backgroundColor: C.bg }}>{children}</View>;
}
// The text and graph above Next. While the number pad is up they fold away, so the screen keeps
// its room: they stay laid out, only unseen, so the line knows where to come back to.
export function DockGraph({ children }) {
  const { typing } = useRoom();
  return (
    <View collapsable={false} pointerEvents={typing ? 'none' : 'auto'} accessibilityElementsHidden={typing} importantForAccessibility={typing ? 'no-hide-descendants' : 'auto'} style={typing ? { position: 'absolute', left: 24, right: 24, top: 12, opacity: 0 } : null}>
      {children}
    </View>
  );
}
// Next, or one slim row while typing: what the numbers add up to, and Next beside it.
export function DockNext({ title, note, ...btn }) {
  const { typing } = useRoom();
  const row = typing && !!title;
  return (
    <View style={row ? { flexDirection: 'row', alignItems: 'center', gap: 16 } : null}>
      {row ? (
        <View style={{ flex: 1 }} testID="dock-slim">
          <T s={20} w={800} lh={24} ls={-0.03} numberOfLines={1}>{title}</T>
          {note ? <T c={C.soft} numberOfLines={1}>{note}</T> : null}
        </View>
      ) : null}
      <Btn label="Next" testID="setup-next" {...btn} style={row ? { width: 112 } : null} />
    </View>
  );
}
// Where a dock's line is drawn, with a hairline between its parts (0-1).
export function Slot({ slotRef, cuts, h }) {
  const { small } = useRoom();
  return (
    <View ref={slotRef} collapsable={false} testID="setup-slot" style={{ height: h || (small ? 32 : 48), marginTop: 12 }}>
      {cuts.map((x, i) => <View key={i} style={{ position: 'absolute', top: 0, bottom: 0, left: `${x * 100}%`, width: 1, backgroundColor: C.chip }} />)}
    </View>
  );
}

// Under 6 weeks: the plan's line rises into this sheet, and drops back when it closes.
export function ShortSheet({ a, today, slotRef, bottom, onOk, onClose }) {
  const w = meetWeeks(today, a.meet);
  const B = blocks(w);
  return (
    <View style={{ padding: 24, paddingBottom: 24 + bottom }} accessibilityViewIsModal testID="short-sheet">
      <H>Short prep</H>
      <T s={16} c={C.soft} style={{ marginTop: 8 }}>{w < 2 ? 'Your meet is this week, so Kinbar keeps you fresh: light work only.' : `${w} weeks is too short to build up, so Kinbar goes straight to peaking.`}</T>
      <Card style={{ marginTop: 16 }}>
        <View ref={slotRef} collapsable={false} style={{ height: 48 }} />
        <View style={{ flexDirection: 'row', marginTop: 8 }}>
          {B.map(([n, x]) => <T key={n} s={12} c={C.soft} numberOfLines={1} style={{ flexGrow: x, flexShrink: 0 }}>{`${n} · ${x} wk`}</T>)}
        </View>
      </Card>
      <T c={C.soft} style={{ marginTop: 16 }}>Under 6 weeks out it’s Peak and Taper only. Expect openers close to your current best.</T>
      <Btn label="Sounds good" onPress={onOk} testID="short-ok" style={{ marginTop: 24 }} />
      <Quiet label="Change date" onPress={onClose} testID="short-change" />
    </View>
  );
}
