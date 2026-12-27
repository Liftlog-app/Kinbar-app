import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, LinearTransition, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { Card } from '../home/parts';
import { mix, part } from '../home/moment';
import { C, EASE, T } from '../onboard/parts';
import { OUT4 } from '../onboard/frame';
import { buzz } from '../device/haptics';
import { doneLine, setName } from './logCard';
import { useLand } from './land';
import { IntroItem, IntroNumber } from './StartFx';
import { rpeOk } from './pad';

export { fitField, keyInto, rpeOk, stepField } from './pad';

// The log's list: one card per lift with its sets (the interactive design, #log). Every value you
// can type sits in an outlined box; the row that is up is lighter. Holding a set removes it.
const FIELDS = ['w', 'r', 'e'];
export const MOVE = LinearTransition.duration(280).easing(OUT4);
const COLS = { no: 30, la: 48, w: 1.35, gap: 6 };
const NARROW = { no: 28, la: 44, w: 1.4, gap: 4 }; // 380 wide and under
const HOLD_MS = 450;

const Swap = () => <Svg width={18} height={18} viewBox="0 0 18 18"><Path d="M2 6h13l-3.4-3.4M16 12H3l3.4 3.4" fill="none" stroke={C.soft} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" /></Svg>;
const Info = () => <Svg width={18} height={18} viewBox="0 0 16 16"><Circle cx={8} cy={8} r={6.6} fill="none" stroke={C.mute} strokeWidth={1.4} /><Path d="M8 7.4v3.4M8 5v.1" fill="none" stroke={C.mute} strokeWidth={1.4} strokeLinecap="round" /></Svg>;
const Ticked = () => <Svg width={18} height={18} viewBox="0 0 24 24"><Circle cx={12} cy={12} r={12} fill={C.ink} /><Path d="M7 12.4l3.4 3.4L17 9" fill="none" stroke="#000" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" /></Svg>;
export const Chev = ({ up }) => (
  <Animated.View style={{ transform: [{ rotate: up ? '180deg' : '0deg' }], transitionProperty: 'transform', transitionDuration: 280, transitionTimingFunction: EASE }}>
    <Svg width={12} height={8} viewBox="0 0 12 8"><Path d="M1 1.5l5 5 5-5" fill="none" stroke={C.soft} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" /></Svg>
  </Animated.View>
);

// Opens and closes to its own height; what is below moves with it (every card has MOVE).
export function Fold({ open, still, children, style, testID }) {
  return (
    <Animated.View layout={still ? undefined : MOVE} testID={testID} pointerEvents={open ? 'auto' : 'none'} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'} style={[{ overflow: 'hidden', opacity: open ? 1 : 0, transitionProperty: 'opacity', transitionDuration: still ? 0 : 200 }, open ? null : { height: 0 }, style]}>
      {children}
    </Animated.View>
  );
}

// Something that is lifted and set down when `at` changes: { id, wait, knock }.
function Lands({ at, up = 1.12, lift = 80, children }) {
  const { land, thing } = useLand({ up, lift, knock: 0 });
  const id = at ? at.id : 0;
  const was = useRef(id);
  useEffect(() => {
    if (!id || was.current === id) return undefined;
    was.current = id;
    const h = setTimeout(() => land(at.knock), at.wait || 0);
    return () => clearTimeout(h);
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Animated.View style={thing}>{children}</Animated.View>;
}

const MISS = '#3a1d1c';
// The check of a set. When a set is logged the box jumps once and the check is drawn, left to right.
// It starts with the tap itself, in its new colour: `hits` lets the log reach it without waiting
// for the set to be saved and drawn.
const POP = 320;
const useHit = (hits, key, fn) => {
  useEffect(() => {
    const all = hits.current;
    all[key] = fn;
    return () => { if (all[key] === fn) delete all[key]; };
  }, [hits, key, fn]);
};
function Check({ row, now, still, hits, at }) {
  const t = useSharedValue(POP);
  const tint = useSharedValue('');
  const pop = useCallback((miss) => {
    if (still) return;
    tint.set(miss ? MISS : C.ink);
    t.set(0);
    t.set(withTiming(POP, { duration: POP, easing: Easing.linear }));
  }, [still, t, tint]);
  useHit(hits, at, pop);
  const fill = row.miss ? MISS : row.done ? C.ink : now ? '#3a3a3a' : '#212121';
  const box = useAnimatedStyle(() => {
    const p = t.get() / POP;
    const s = p >= 1 ? 1 : p < 0.38 ? mix(1, 1.18, part(p, 0, 0.38)) : p < 0.62 ? mix(1.18, 1, part(p, 0.38, 0.62) ** 2) : p < 0.78 ? mix(1, 0.95, part(p, 0.62, 0.78)) : mix(0.95, 1, part(p, 0.78, 1));
    return { backgroundColor: p < 1 && tint.get() ? tint.get() : fill, transform: [{ scale: s }] };
  });
  const win = useAnimatedStyle(() => ({ transform: [{ translateX: -18 * (1 - t.get() / POP) ** 4 }] }));
  const back = useAnimatedStyle(() => ({ transform: [{ translateX: 18 * (1 - t.get() / POP) ** 4 }] }));
  const ink = row.miss ? C.drop : row.done ? '#000' : now ? C.ink : C.mute;
  return (
    <Animated.View style={[{ width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, box]}>
      <Animated.View style={[{ width: 18, height: 18, overflow: 'hidden' }, win]}>
        <Animated.View style={back}>
          <Svg width={18} height={18} viewBox="0 0 20 20"><Path d={row.miss ? 'M5.5 5.5l9 9M14.5 5.5l-9 9' : 'M4.5 10.5l3.8 3.8 7.2-8.3'} fill="none" stroke={ink} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" /></Svg>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

// What a box shows: { v } typed, logged or suggested, or { hint } when it is empty.
export function boxText(row, pad, f) {
  const plan = f === 'w' ? row.phW : f === 'r' ? row.phR : row.phE;
  if (pad) return pad[f] === '' ? { hint: plan || '–' } : { v: pad[f] };
  if (f === 'e') return row.miss ? { v: '–' } : rpeOk(row.e) || (row.done && row.e) ? { v: String(row.e) } : { hint: row.done ? '–' : row.phE || '–' };
  const v = row[f] !== '' ? row[f] : plan;
  if (v === '' || v == null) return { hint: '–' };
  return { v: f === 'w' && +v === 0 ? 'BW' : v };
}

const LiftRow = React.memo(function LiftRow({ i, name, row, now, last, pad, cols, still, land, hits, on, intro, landing, cellRef, rowRef, held }) {
  const [down, setDown] = useState('');
  const lit = now || !!pad;
  const label = row.tag || row.label;
  const say = setName(row);
  const hold = { delayLongPress: HOLD_MS, onLongPress: () => on.hold(i, row.k) };
  return (
    <Animated.View ref={rowRef} layout={still ? undefined : MOVE} collapsable={false} testID={`lrow-${i}-${row.k}`} style={{ height: 44, flexDirection: 'row', alignItems: 'center', gap: cols.gap, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 12, backgroundColor: held ? '#2b2b2b' : lit ? '#242424' : 'transparent', transitionProperty: 'backgroundColor', transitionDuration: 200 }}>
      <Pressable {...hold} onPress={() => on.number(row)} accessibilityRole="button" accessibilityLabel={`${say}${row.done ? ', logged' : ''}. Hold to remove`} accessibilityActions={[{ name: 'longpress', label: 'Remove' }]} onAccessibilityAction={hold.onLongPress} testID={`lset-${i}-${row.k}`} style={{ width: cols.no, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <T w={600} c={C.soft} num="proportional" maxFontSizeMultiplier={1.2} numberOfLines={1}>{label}</T>
      </Pressable>
      <Pressable {...hold} accessible={false} style={{ width: cols.la, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <T s={12} c={C.mute} num="proportional" maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ width: cols.la + 8, maxWidth: cols.la + 8, textAlign: 'center' }}>{last || '–'}</T>
      </Pressable>
      {FIELDS.map((f) => {
        const { v, hint } = boxText(row, pad, f);
        const ed = pad && pad.f === f;
        const ink = v == null ? C.mute : f === 'r' && row.miss && !pad ? C.drop : lit || row.done ? C.ink : C.soft;
        const text = <T s={16} w={600} c={ed && v != null ? C.ink : ink} num="proportional" maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} testID={`val-${f}-${i}-${row.k}`}>{v == null ? hint : v}</T>;
        const number = f === 'w' ? <Lands at={land}>{text}</Lands> : text;
        return (
          <Pressable key={f} {...hold} onPressIn={() => setDown(f)} onPressOut={() => setDown('')} onPress={() => on.edit(i, row.k, f)} accessibilityRole="button" accessibilityLabel={`${name}, ${say.toLowerCase()} ${f === 'w' ? 'weight' : f === 'r' ? 'reps' : 'RPE'}, ${v == null ? `suggested ${hint}` : v}`} testID={`cell-${f}-${i}-${row.k}`} style={{ flex: f === 'w' ? cols.w : 1, flexBasis: 0, minWidth: 0, height: 44, justifyContent: 'center' }}>
            <View style={{ height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: down === f ? '#2b2b2b' : '#0a0a0a' }}>
              {/* The outline lies on top, so a thicker one never moves the number. */}
              <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 10, borderWidth: ed ? 2 : 1, borderColor: ed ? C.lime : lit ? '#8a8a85' : '#62625e' }]} />
              {cellRef && f === 'w' && intro ? <IntroNumber ref={cellRef} intro={intro} landing={landing}>{number}</IntroNumber> : number}
            </View>
          </Pressable>
        );
      })}
      <Pressable {...hold} onPress={() => on.tick(i, row.k)} accessibilityRole="button" accessibilityLabel={row.miss ? `${say} missed. Tap to unlog` : row.done && !pad ? `${say} logged. Tap to unlog` : `Log ${say.toLowerCase()}`} accessibilityState={{ checked: row.done }} hitSlop={{ right: 8 }} testID={`tick-${i}-${row.k}`} style={{ width: 36, height: 44, justifyContent: 'center' }}>
        <Check row={row} now={lit} still={still} hits={hits} at={`${i}|${row.k}`} />
      </Pressable>
    </Animated.View>
  );
}, (a, b) => a.sig === b.sig);

// Pain, a stalled lift, a chance at more, or your own words: one line with at most one button.
export function NoteRow({ note, onPress, testID }) {
  const [down, setDown] = useState(false);
  const own = note.k === 'own';
  return (
    <View testID={testID} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: own ? 28 : 44, marginVertical: own ? 0 : 4 }}>
      {own ? null : <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: note.k === 'pain' ? C.drop : note.k === 'good' ? C.gain : C.mute }} />}
      <T w={own ? 500 : 600} c={own ? C.soft : C.ink} num="proportional" textBreakStrategy="balanced" style={{ flex: 1 }}>{note.t}</T>
      {note.b ? (
        <Pressable onPressIn={() => setDown(true)} onPressOut={() => setDown(false)} onPress={() => { buzz(10); onPress(note); }} accessibilityRole="button" accessibilityLabel={note.b} testID={testID && `${testID}-btn`} style={{ height: 44, justifyContent: 'center' }}>
          <Animated.View style={{ height: 36, borderRadius: 18, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: C.chip, transform: [{ scale: down ? 0.96 : 1 }], transitionProperty: 'transform', transitionDuration: 90 }}>
            <T w={600} num="proportional" numberOfLines={1}>{note.b}</T>
          </Animated.View>
        </Pressable>
      ) : null}
    </View>
  );
}

const LiftCard = React.memo(function LiftCard({ card, unit, note, folded, all, up, pad, last, cols, still, marks, hits, on, intro, landing, cellRef, rows, held }) {
  const { i, x } = card;
  // The last note stays while its row closes.
  const kept = useRef(note);
  if (note) kept.current = note;
  // Its last set: the card takes the hit, with the buzz.
  const { land: dip, card: hit } = useLand({ up: 1, lift: 0, drop: 0, knock: 0 });
  useHit(hits, `card|${i}`, dip);
  return (
    <Animated.View layout={still ? undefined : MOVE}>
      <Animated.View style={hit}>
        <Animated.View layout={still ? undefined : MOVE} testID={`lcard-${i}`} style={{ backgroundColor: C.card, borderRadius: 24, paddingVertical: 8, paddingHorizontal: 16, overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Pressable onPress={() => (folded ? on.fold(i) : on.name(i))} accessibilityRole="button" accessibilityLabel={folded ? `${x.n}, done. Show its sets` : `${x.n}, how to`} testID={`lname-${i}`} style={{ flex: 1, minHeight: 44, paddingVertical: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <T s={16} w={700} numberOfLines={1} accessibilityRole="header" style={{ flexShrink: 1 }}>{x.n}</T>
                {folded ? <Ticked /> : <Info />}
              </View>
              <T c={C.soft} num="proportional" testID={`ltag-${i}`}>{folded ? doneLine(card, unit) : card.tagline}</T>
            </Pressable>
            {all || card.canSwap ? (
              <Pressable onPress={() => (all ? on.fold(i) : on.swap(i))} accessibilityRole="button" accessibilityLabel={all ? (folded ? 'Show sets' : 'Hide sets') : `Swap ${x.n}`} testID={all ? `lfold-${i}` : `lswap-${i}`} style={({ pressed }) => ({ width: 44, height: 44, marginRight: -12, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? C.chip : 'transparent' })}>
                {all ? <Chev up={!folded} /> : <Swap />}
              </Pressable>
            ) : null}
          </View>
          <Fold open={!!note} still={still}>{kept.current ? <NoteRow note={kept.current} onPress={(n) => on.note(i, n)} testID={`lnote-${i}`} /> : null}</Fold>
          <Fold open={!folded} still={still} style={{ marginHorizontal: -8, paddingHorizontal: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: cols.gap, height: 24, marginTop: 4 }}>
              {[['Set', { width: cols.no }], ['Last', { width: cols.la }], [unit, { flex: cols.w, flexBasis: 0 }], ['Reps', { flex: 1, flexBasis: 0 }], ['RPE', { flex: 1, flexBasis: 0 }], ['', { width: 36 }]].map(([t, s], k) => <T key={k} s={12} c={C.mute} center maxFontSizeMultiplier={1.2} numberOfLines={1} style={s}>{t}</T>)}
            </View>
            {card.rows.map((r) => {
              const now = !!up && up.k === r.k;
              const mine = pad && pad.k === r.k ? pad : null;
              const mark = { land: marks.land && marks.land.ks.includes(r.k) ? { ...marks.land, knock: marks.land.ks[0] === r.k ? marks.land.knock : 0 } : null };
              const here = now && intro;
              return (
                <LiftRow
                  key={`${r.tag}${r.k}`}
                  sig={JSON.stringify([i, x.n, r, now, mine, last[r.k], cols.no, still, mark, held === r.k, !!here])}
                  i={i}
                  name={x.n}
                  row={r}
                  now={now}
                  pad={mine}
                  last={last[r.k]}
                  cols={cols}
                  still={still}
                  land={mark.land}
                  hits={hits}
                  on={on}
                  held={held === r.k}
                  intro={here ? intro : null}
                  landing={landing}
                  cellRef={here ? cellRef : null}
                  rowRef={rows(`${i}|${r.k}`)}
                />
              );
            })}
            <Animated.View layout={still ? undefined : MOVE}>
              <Pressable onPress={() => { buzz(10); on.add(i); }} accessibilityRole="button" accessibilityLabel="Add set" testID={`ladd-${i}`} style={{ minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' }}>
                <T w={600} c={C.soft}>+ Add set</T>
              </Pressable>
            </Animated.View>
          </Fold>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}, (a, b) => a.sig === b.sig);

// cards: { card, note, folded, all, last } in order; skipped: lifts the pain check took out.
export function FocusList({ cards, skipped, unit, up, pad, marks, held, still, on, onAway, intro, landing, cellRef, scrollRef, rows, liftRef, bottomPad, onScroll, hits }) {
  const narrow = useWindowDimensions().width <= 380;
  const cols = narrow ? NARROW : COLS;
  const first = up ? cards.findIndex((c) => c.card.i === up.i) : 0;
  return (
    <ScrollView ref={scrollRef} testID="focus-list-view" style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16}>
      {/* A tap anywhere that isn't a button or a box closes the number pad. */}
      <Pressable accessible={false} onPress={onAway} testID="focus-away" style={{ flexGrow: 1, paddingHorizontal: narrow ? 16 : 24, paddingTop: 12, paddingBottom: bottomPad + 24, gap: 12 }}>
        {cards.map(({ card, note, folded, all, last }, at) => {
          const { i, x } = card;
          const row = up && up.i === i ? up : null;
          const mine = pad && pad.i === i ? pad : null;
          const h = held && held.i === i ? held.k : -1;
          const m = marks[x.n] || {};
          return (
            <IntroItem key={x.n} intro={intro} i={Math.max(0, at - first)}>
              <View ref={liftRef(i)} collapsable={false}>
                <LiftCard
                  sig={JSON.stringify([i, x.n, card.tagline, card.canSwap, card.rows, note, folded, all, last, row, mine, h, m, unit, narrow, still])}
                  card={card}
                  unit={unit}
                  note={note}
                  folded={folded}
                  all={all}
                  last={last}
                  up={row}
                  pad={mine}
                  held={h}
                  marks={m}
                  hits={hits}
                  cols={cols}
                  still={still}
                  on={on}
                  intro={intro}
                  landing={landing}
                  cellRef={cellRef}
                  rows={rows}
                />
              </View>
            </IntroItem>
          );
        })}
        {skipped.map(({ card, note }, j) => (
          <IntroItem key={`skip-${card.x.n}`} intro={intro} i={cards.length + j - first}>
            <Card testID={`lcard-${card.i}`} style={{ paddingVertical: 8 }}>
              <T s={16} w={700} c={C.soft} style={{ marginTop: 4 }}>{card.x.n}</T>
              <NoteRow note={note} onPress={(n) => on.note(card.i, n)} testID={`lnote-${card.i}`} />
            </Card>
          </IntroItem>
        ))}
      </Pressable>
    </ScrollView>
  );
}
