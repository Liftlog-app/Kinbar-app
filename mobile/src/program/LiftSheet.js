import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { fonts, useTheme } from '../theme';
import { tap } from '../device/haptics';
import { cuesFor } from '../workout/cues';
import { ExercisePhoto } from '../workout/parts';
import { C, EASE, T } from '../onboard/parts';
import { COMP, GOES, GROUPS, LIB, POPULAR, groupOf, known, labelOf, liftOf, plain, search } from './liftLibrary';
import { useReducedMotion } from '../device/motion';

const X = ({ size = 14, color = C.ink }) => <Svg width={size} height={size} viewBox="0 0 14 14"><Path d="M1.5 1.5l11 11M12.5 1.5l-11 11" stroke={color} strokeWidth={2} strokeLinecap="round" /></Svg>;
const hasPhoto = (coach, x) => !!coach.PHOTOS[x.photo || x.n];

// How a lift is done, folded under its row: the two photos and three cues.
function How({ coach, x }) {
  const cue = cuesFor(x.n);
  const pic = hasPhoto(coach, x);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingTop: 4, paddingBottom: 16 }}>
      {pic ? <ExercisePhoto coach={coach} name={x.photo || x.n} size={120} radius={16} animate /> : null}
      {cue ? <View style={{ flex: 1, gap: 8 }}>{cue.cues.map((c) => <T key={c} lh={20} c="#d5d5d0">{c}</T>)}</View> : null}
    </View>
  );
}

const Row = React.memo(function Row({ coach, x, note, added, at, one, open, onPick, onOpen }) {
  const name = labelOf(x);
  const more = hasPhoto(coach, x) || !!cuesFor(x.n);
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable disabled={!more} onPress={() => { tap(); onOpen(x.n); }} accessibilityRole="button" accessibilityState={{ expanded: open, disabled: !more }} accessibilityLabel={`How to do ${name}`} testID={`lib-how-${x.n}`} style={{ width: 52, height: 52, marginVertical: 6, borderRadius: 12, borderWidth: open ? 2 : 0, borderColor: C.ink, overflow: 'hidden' }}>
          <ExercisePhoto coach={coach} name={x.photo || x.n} size={52} radius={open ? 10 : 12} />
          {more ? (
            <View pointerEvents="none" style={{ position: 'absolute', right: 4, bottom: 4, width: 14, height: 14, borderRadius: 7, backgroundColor: 'rgba(0,0,0,.72)' }}>
              <Svg width={14} height={14} viewBox="0 0 14 14"><Path d="M7 6.6v3.4M7 4v.01" stroke={C.ink} strokeWidth={1.8} strokeLinecap="round" /></Svg>
            </View>
          ) : null}
        </Pressable>
        <Pressable disabled={added} onPress={() => { tap(); onPick(x.n); }} accessibilityRole={one ? 'button' : 'checkbox'} accessibilityState={one ? { disabled: added } : { checked: at >= 0, disabled: added }} accessibilityLabel={`${name}, ${note || x.equip}`} testID={`lib-${x.n}`} style={{ flex: 1, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T s={16} w={600} lh={22} c={added ? C.mute : C.ink}>{name}</T>
            <T lh={20} c={C.mute}>{note || (added ? 'Added' : x.equip)}</T>
          </View>
          {one || added ? null : (
            <Animated.View key={at >= 0 ? 'on' : 'off'} style={[{ width: 28, height: 28, borderRadius: 14, borderWidth: at >= 0 ? 0 : 2, borderColor: '#62625e', backgroundColor: at >= 0 ? C.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }, at >= 0 ? { animationName: { from: { transform: [{ scale: 1.3 }] }, to: { transform: [{ scale: 1 }] } }, animationDuration: 280, animationTimingFunction: EASE } : null]}>
              {at >= 0 ? <T w={700} c="#000">{at + 1}</T> : null}
            </Animated.View>
          )}
        </Pressable>
      </View>
      {open ? <Animated.View style={{ animationName: { from: { opacity: 0, transform: [{ translateY: -12 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } }, animationDuration: 280, animationTimingFunction: EASE }}><How coach={coach} x={x} /></Animated.View> : null}
    </View>
  );
});

// The one pop-up that adds, swaps or matches a lift. It fills the sheet it is put in.
//   one    a tap picks and closes (swap, match); otherwise ticks add up and Add, top right, adds them
//   has    lifts already there       cur   the one being swapped      sug   names to put first
//   own    names typed in before     onPick(names) or onPick(name)
//   only   just these, no search: a second lift stays in its family. It is as tall as its list.
//   top    [name, note]: the lift the plan has here, first in the list
export function LiftSheet({ coach, title, one = false, has = [], cur, sug, only, top, own = [], onPick, onClose }) {
  const t = useTheme();
  const still = useReducedMotion();
  const [cat, setCat] = useState('Suggested');
  const [q, setQ] = useState('');
  const [picks, setPicks] = useState([]);
  const [open, setOpen] = useState(null);
  const [dir, setDir] = useState(0);
  const [focus, setFocus] = useState(false);
  const list = useRef(null);
  const rail = useRef(null);
  const spots = useRef({});
  const railW = useRef(0);
  useEffect(() => { if (list.current && list.current.scrollTo) list.current.scrollTo({ y: 0, animated: false }); }, [cat]);

  const mine = useMemo(() => own.filter((n) => !liftOf(n)), [own]);
  const typed = q.trim();
  const isHere = (n) => has.some((h) => plain(h) === plain(n));
  const parts = useMemo(() => {
    if (only) return [['', only.map((n) => liftOf(n) || { n, equip: 'Barbell' })]];
    if (typed) {
      const hits = search(typed, mine);
      const mineToo = typed[0].toUpperCase() + typed.slice(1);
      return [['', hits], ...(known(typed, [...mine, ...has]) ? [] : [[hits.length ? 'Not here?' : '', [{ n: mineToo, equip: 'Add as your own lift' }]]])];
    }
    if (cat !== 'Suggested') return [['', LIB[cat]]];
    const seen = new Set([cur, ...has]);
    const take = (names) => names.map((n) => liftOf(n) || { n, equip: 'Your own lift' }).filter((x) => !seen.has(x.n) && seen.add(x.n));
    const first = top ? [['', take([top[0]]).map((x) => ({ ...x, note: top[1] }))]] : [];
    const alt = sug ? take(sug) : [];
    if (alt.length) return [['', [...first.flatMap((p) => p[1]), ...alt]], ['Your own', take([...mine].reverse())]];
    const out = [...first];
    if (!one && !has.length) {
      out.push(['Competition lifts', take(COMP)]);
      const m = groupOf(picks.find((n) => COMP.includes(n)));
      if (m) out.push([`Goes with ${m.toLowerCase()}`, take(GOES[m])]);
    } else if (!one) {
      const g = has.map(groupOf);
      const m = g.find((x) => GOES[x]) || g.map((x) => ({ Chest: 'Bench', Legs: 'Squat', Back: 'Deadlift' }[x])).find(Boolean);
      if (m) out.push([`Goes with ${m.toLowerCase()}`, take(GOES[m])]);
    }
    out.push(['Your own', take([...mine].reverse())], ['Popular', take(POPULAR)]);
    return out;
  }, [typed, cat, mine, has, cur, sug, only, top, one, picks]);

  const pick = (n) => {
    // On a phone the keyboard can lie over the Add button, and a pop-up isn't always told it is up.
    Keyboard.dismiss();
    if (one) onPick(n);
    else setPicks((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n]));
  };
  const go = (c) => {
    const K = ['Suggested', ...GROUPS];
    setDir(Math.sign(K.indexOf(c) - K.indexOf(cat)));
    setCat(c);
    setQ('');
    setOpen(null);
    const b = spots.current[c];
    if (b && rail.current) rail.current.scrollTo({ x: Math.max(0, b.x - railW.current / 2 + b.width / 2), animated: !still });
  };
  const n = picks.length;
  return (
    <View style={only ? null : { flex: 1 }} testID="lift-library">
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 }}>
        {one ? (
          <>
            <T s={20} w={700} lh={26} ls={-0.02} accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>{title}</T>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" testID="lib-close" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.seg, alignItems: 'center', justifyContent: 'center' }}><X /></Pressable>
          </>
        ) : (
          // Cancel and Add on top, like Cancel and Update in the editor. At the bottom the button
          // could not be seen on a phone (builds 35 and 36).
          <>
            <Pressable onPress={onClose} accessibilityRole="button" testID="lib-close" style={{ height: 48, paddingRight: 16, justifyContent: 'center' }}>
              <T s={16} w={600} maxFontSizeMultiplier={1.3}>Cancel</T>
            </Pressable>
            <Pressable disabled={!n} onPress={() => { tap(); onPick(picks); }} accessibilityRole="button" accessibilityState={{ disabled: !n }} testID="lib-add" style={{ height: 48, justifyContent: 'center' }}>
              <View style={{ minHeight: 40, borderRadius: 20, paddingHorizontal: 20, justifyContent: 'center', backgroundColor: n ? C.lime : C.key }}>
                <T s={16} w={600} c={n ? C.onLime : '#a5a5a0'} maxFontSizeMultiplier={1.3}>{n ? `Add ${n} lift${n > 1 ? 's' : ''}` : 'Add lifts'}</T>
              </View>
            </Pressable>
          </>
        )}
      </View>
      {only ? null : <View style={{ marginTop: 8, height: 52, borderRadius: 16, backgroundColor: '#0a0a0a', borderWidth: focus ? 2 : 1, borderColor: focus ? C.ink : '#62625e', flexDirection: 'row', alignItems: 'center', paddingLeft: 16 }}>
        <Svg width={18} height={18} viewBox="0 0 18 18"><Circle cx={8} cy={8} r={6} fill="none" stroke={C.mute} strokeWidth={2} /><Path d="M12.5 12.5L16 16" stroke={C.mute} strokeWidth={2} strokeLinecap="round" /></Svg>
        <TextInput
          value={q}
          onChangeText={(v) => { setQ(v); setDir(0); setOpen(null); }}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          maxLength={60}
          placeholder="Search or type your own"
          placeholderTextColor={C.mute}
          accessibilityLabel="Search lifts, or type your own"
          autoCorrect={false}
          returnKeyType="search"
          selectionColor={C.ink}
          maxFontSizeMultiplier={1.4}
          testID="lib-search"
          style={[{ flex: 1, height: 48, marginLeft: 12, padding: 0, color: C.ink, fontSize: 16 }, t.fontsLoaded ? { fontFamily: fonts.medium } : null]}
        />
        {q ? <Pressable onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel="Clear search" testID="lib-clear" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><X size={12} color={C.soft} /></Pressable> : null}
      </View>}
      {only ? null : <ScrollView ref={rail} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" onLayout={(e) => { railW.current = e.nativeEvent.layout.width; }} style={{ flexGrow: 0, marginTop: 12, marginHorizontal: -24 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}>
        {['Suggested', ...GROUPS].map((c) => {
          const on = !typed && c === cat;
          return (
            <Pressable key={c} onLayout={(e) => { spots.current[c] = e.nativeEvent.layout; }} onPress={() => { tap(); go(c); }} accessibilityRole="button" accessibilityState={{ selected: on }} testID={`lib-cat-${c}`} style={{ height: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', backgroundColor: on ? C.ink : C.seg }}>
              <T w={600} c={on ? '#000' : '#d5d5d0'}>{c}</T>
            </Pressable>
          );
        })}
      </ScrollView>}
      <ScrollView ref={list} style={{ flex: only ? undefined : 1, flexShrink: 1, marginTop: 8, marginHorizontal: -24 }} contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: only ? 0 : 24 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Animated.View key={typed ? 'search' : cat} style={!dir || still ? null : { animationName: { from: { opacity: 0, transform: [{ translateX: dir * 24 }] }, to: { opacity: 1, transform: [{ translateX: 0 }] } }, animationDuration: 280, animationTimingFunction: EASE }}>
          {parts.filter((p) => p[1].length).map(([head, xs], i) => (
            <View key={head || i}>
              {head ? <T w={600} lh={20} c={C.soft} style={{ paddingTop: i ? 16 : 8, paddingBottom: 4 }}>{head}</T> : null}
              {xs.map((x) => <Row key={x.n} coach={coach} x={x} note={x.note} added={isHere(x.n)} at={picks.indexOf(x.n)} one={one} open={open === x.n} onPick={pick} onOpen={(k) => setOpen((o) => (o === k ? null : k))} />)}
            </View>
          ))}
        </Animated.View>
      </ScrollView>
    </View>
  );
}
