import React, { useEffect, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { boxOf } from '../device/box';
import { coverBar } from '../navigation/barCover';
import { C, EASE, T, useStable, useTween } from '../onboard/parts';
import { useStill } from '../workout/TabCards';
import { Chev } from '../workout/FocusList';
import { Keys } from '../workout/LogDock';
import { fitField, keyInto } from '../workout/pad';
import { EDGE, FIELD } from '../plan/parts';
import { num } from '../home/today';
import { LIFTS } from './model';

// The weights of the attempts and the meet results: nine boxes, and the number pad they share.
const NAMES = LIFTS.map(([label]) => label);

// step: what a typed weight is rounded to. jump: what − and + do. valueOf(label, i): the weight now. onSave(label, i, w): a new one; returns that lift's three.
// Returns { at: { label, i, s, fresh } | null, open, shut, key, scroll… } for the page and the pad.
export function usePad({ step, jump = step, min, valueOf, onSave }) {
  const { width, height } = useWindowDimensions();
  const still = useStill();
  const now = useRef(null);
  const [at, setAt] = useState(null);
  const [typed, setTyped] = useState(null); // the weight just typed: its box doesn't roll to it
  const [h, setH] = useState(0);
  const [room, setRoom] = useState(0);
  const scroll = useRef(null);
  const y = useRef(0);
  const rows = useRef({});
  const set = (E) => { now.current = E; setAt(E); };
  // Takes what was typed, rounded to weights a bar can hold.
  const save = () => {
    const E = now.current;
    now.current = null;
    if (!E) return null;
    const w = Math.round((+E.s || 0) / step) * step;
    if (!(w >= min) || w === valueOf(E.label, E.i)) return null;
    setTyped({ id: `${E.label}|${E.i}`, w });
    return { label: E.label, att: onSave(E.label, E.i, w) };
  };
  const shut = useStable(() => {
    if (!now.current) return false;
    save();
    set(null);
    return true;
  });
  const open = useStable((label, i) => {
    const E = now.current;
    if (E && E.label === label && E.i === i) return void shut();
    const done = save();
    const w = done && done.label === label && done.att ? done.att[i] : valueOf(label, i);
    set({ label, i, s: w > 0 ? num(w) : '', fresh: true });
  });
  const key = useStable((k) => {
    const E = now.current;
    if (!E) return;
    if (k === 'done') return void shut();
    if (k === 'next') {
      const n = NAMES.indexOf(E.label) * 3 + E.i + 1;
      if (n < 9) open(NAMES[Math.floor(n / 3)], n % 3);
      else shut();
      return;
    }
    if (k === 'minus' || k === 'plus') {
      const w = Math.round(((+E.s || valueOf(E.label, E.i) || 0) + (k === 'plus' ? jump : -jump)) / jump) * jump;
      set({ ...E, s: num(Math.max(min, w)), fresh: false });
      return;
    }
    const cur = E.fresh ? '' : E.s;
    const s = fitField('w', keyInto(E.s, k === 'dot' ? '.' : k, E.fresh), cur);
    if (s !== cur || E.fresh) set({ ...E, s, fresh: false });
  });
  const up = !!at;
  useEffect(() => {
    coverBar(up);
    if (!up) return undefined;
    return () => coverBar(false);
  }, [up]);
  // The room under the page stays until the pad is down again.
  useEffect(() => {
    if (up) {
      setRoom(h ? h + 12 : 0);
      return undefined;
    }
    const x = setTimeout(() => setRoom(0), 260);
    return () => clearTimeout(x);
  }, [up, h]);
  // The number pad never covers the row that is typed in.
  const row = at && at.label;
  useEffect(() => {
    if (!row || !room) return undefined;
    let f = requestAnimationFrame(() => {
      f = requestAnimationFrame(() => {
        const b = boxOf({ current: rows.current[row] }, width);
        if (!b || !scroll.current) return;
        const over = b.y + b.h - (height - h - 12);
        if (over > 0 || b.y < 44) scroll.current.scrollTo({ y: Math.max(0, y.current + (over > 0 ? over : b.y - 60)), animated: !still });
      });
    });
    return () => cancelAnimationFrame(f);
  }, [row, room]); // eslint-disable-line react-hooks/exhaustive-deps
  return { at, up, typed, open, shut, key, onSize: setH, page: { scroll, room: room || undefined, onScroll: (e) => { y.current = e.nativeEvent.contentOffset.y; }, onBlank: shut }, rows, y, scroll };
}

// The pad: up from the bottom, over the tab bar. title: "Squat 2nd"; side: beside it; under: a line below.
export function WeightPad({ pad, step, title, side, under }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const still = useStill();
  const small = height <= 700;
  const [h, setH] = useState(0);
  const kept = useRef({}); // what it says stays while it goes down
  if (pad.up) kept.current = { title, side, under };
  const { title: t, side: s, under: u } = kept.current;
  const up = pad.up && (h > 0 || still);
  return (
    <Animated.View
      collapsable={false}
      pointerEvents={pad.up ? 'auto' : 'none'}
      accessibilityElementsHidden={!pad.up}
      importantForAccessibility={pad.up ? 'auto' : 'no-hide-descendants'}
      testID={pad.up ? 'keypad' : undefined}
      onLayout={(e) => { const v = e.nativeEvent.layout.height; setH(v); pad.onSize(v); }}
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 3, backgroundColor: C.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, borderColor: '#2a2a2a', paddingTop: 16, paddingHorizontal: width <= 380 ? 16 : 24, paddingBottom: (small ? 16 : 24) + insets.bottom, opacity: h || still ? 1 : 0, transform: [{ translateY: up ? 0 : (h || 400) + 8 }], transitionProperty: 'transform', transitionDuration: still ? 0 : up ? 280 : 240, transitionTimingFunction: up ? EASE : 'ease-in' }}
    >
      <View style={{ marginTop: -12, minHeight: 44, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <T c={C.soft} num="proportional" numberOfLines={1} testID="keypad-label"><T w={600}>{t || ' '}</T>{s ? ` · ${s}` : ''}</T>
          {u ? <T c={C.soft} num="proportional" numberOfLines={2} testID="keypad-under">{u}</T> : null}
        </View>
        <Pressable onPress={pad.shut} accessibilityRole="button" accessibilityLabel="Close number pad" testID="key-close" style={{ width: 44, height: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' }}><Chev /></Pressable>
      </View>
      <Keys step={step} small={small} onKey={pad.key} done="Save" doneBuzz={30} />
    </Animated.View>
  );
}

// A number that rolls to its new value. jump: a value it goes to at once (it was typed).
export function Roll({ value, jump, step = 0.5, text = num, ...rest }) {
  const still = useStill();
  const tween = useTween(still);
  const [n, setN] = useState(value);
  const shown = useRef(value);
  useEffect(() => {
    const from = shown.current;
    const put = (v) => { shown.current = v; setN(v); };
    if (from === value) return;
    if (!from || !value || jump === value) {
      tween.stop('n');
      put(value);
    } else tween('n', 280, (t) => put(t < 1 ? Math.round((from + (value - from) * t) / step) * step : value));
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return <T {...rest}>{text(n)}</T>;
}

// The narrow columns of the table: a name and three boxes.
export function useTable() {
  const { width } = useWindowDimensions();
  const slim = width <= 380;
  return { slim, name: slim ? 60 : 68, gap: slim ? 4 : 8, size: slim ? 16 : 20 };
}
export const Heads = ({ names, t }) => (
  <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', gap: t.gap }}>
    <View style={{ width: t.name }} />
    {names.map((n) => <T key={n} s={12} lh={16} c={C.soft} center num="proportional" numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ flex: 1 }}>{n}</T>)}
  </View>
);
// One weight in its box. e: what is being typed there. edge: red when it needs a look. wrap: the
// number's own view, for what moves it.
export function WeightCell({ h, t, e, edge, edgeID, label, onPress, testID, frame, children }) {
  const ring = e ? C.ink : edge ? C.drop : EDGE;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!e }} testID={testID} style={{ flex: 1, height: h, alignItems: 'center', justifyContent: 'center' }}>
      {({ pressed }) => (
        <>
          <Animated.View pointerEvents="none" testID={edge && !e ? edgeID : undefined} style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }, frame]}>
            <View style={{ flex: 1, borderRadius: 16, backgroundColor: pressed ? '#242424' : FIELD, borderWidth: e || edge ? 2 : 1, borderColor: ring }} />
          </Animated.View>
          {e ? (
            <View style={e.fresh ? { backgroundColor: '#4a4a46', borderRadius: 4, paddingVertical: 4, paddingHorizontal: t.slim ? 2 : 4 } : null}>
              <T s={t.size} w={700} lh={t.size + 2} ls={-0.02} maxFontSizeMultiplier={1.2} numberOfLines={1} testID="keypad-value">{e.s || ' '}</T>
            </View>
          ) : children}
        </>
      )}
    </Pressable>
  );
}
