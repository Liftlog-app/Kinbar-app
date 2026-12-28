import React, { useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { fonts, useTheme } from '../theme';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { Pop } from '../components/Pop';
import { Card, Line, Push, ROW_PRESS } from '../home/parts';
import { useFace } from '../onboard/skFont';
import { monthOf, monthsBetween, plural, fullD, shortD } from '../onboard/model';
import { C, Chevron, EASE, T } from '../onboard/parts';
import { clamp01, usePageMove } from '../plan/move';
import { AddRow, Choice, Dots, FIELD, GoRow, Orb, Page, SheetRows, Sign } from '../plan/parts';
import { addDays } from '../plan/rules';
import { Top } from '../workout/LogSheets';
import { rowName, useStill } from '../workout/TabCards';
import { useLand } from '../workout/land';
import { LiftEditor } from '../edit/LiftEditor';
import { shift } from '../edit/numbers';
import { setsOf, withSets } from './each';
import { swapAsk } from './LiftPop';
import { MAX_BLOCKS, MAX_DAYS, MAX_WEEKS, WEEK_DAYS, compName, draftWeeks, edit, liftBase, renamed, setTarget, weekDraft } from './own';

// Build your own program, from the interactive design. One question first (days a week) gives a full
// week to change; then the week, and a day's lifts in the lift editor. What is typed and picked lives in a
// draft (own.js) that PlanFlow holds; nothing is saved until Save.
const slideIn = (x) => ({ animationName: { from: { opacity: 0, transform: [{ translateX: x }] }, to: { opacity: 1, transform: [{ translateX: 0 }] } }, animationDuration: 280, animationTimingFunction: EASE });
const FADE = { animationName: { from: { opacity: 0 }, to: { opacity: 1 } }, animationDuration: 280, animationTimingFunction: EASE };
const NOPE = { animationName: { '0%': { transform: [{ translateX: 0 }] }, '25%': { transform: [{ translateX: -6 }] }, '75%': { transform: [{ translateX: 6 }] }, '100%': { transform: [{ translateX: 0 }] } }, animationDuration: 140, animationIterationCount: 3 };

// A day of the week: its first lift, the rest under it.
function DayRow({ d, i, onPress, testID }) {
  const names = d.ex.map((e) => rowName(e.n));
  const day = useRef(null);
  const { width } = useWindowDimensions();
  const body = (
    <>
      {i ? <Line /> : null}
      <View style={{ flex: 1 }}>
        <View ref={day} collapsable={false} style={{ alignSelf: 'flex-start' }}><T c={C.soft} num="proportional">{`Day ${i + 1}`}</T></View>
        <T s={16} w={600} lh={22} num="proportional" c={names.length ? C.ink : C.soft} numberOfLines={1}>{names[0] || 'Add lifts'}</T>
        {names[1] ? <T c={C.soft} num="proportional" numberOfLines={1}>{names.slice(1).join(', ')}</T> : null}
      </View>
      {onPress ? <Chevron w={8} h={14} sw={1.8} /> : null}
    </>
  );
  const box = { minHeight: 72, marginHorizontal: -16, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 };
  if (!onPress) return <View accessible testID={testID} style={box}>{body}</View>;
  return (
    <Pressable onPress={() => { buzz(10); onPress(boxOf(day, width)); }} accessibilityRole="button" accessibilityLabel={`Day ${i + 1}, ${names.join(', ') || 'no lifts yet'}`} testID={testID} style={({ pressed }) => [box, { backgroundColor: pressed ? ROW_PRESS : 'transparent' }]}>{body}</Pressable>
  );
}

// Takes its new height in .28 s when what is inside changes.
function Grows({ children }) {
  const still = useStill();
  const [h, setH] = useState(null);
  return (
    <Animated.View style={h == null ? null : { marginHorizontal: -16, height: h, overflow: 'hidden', transitionProperty: 'height', transitionDuration: still ? 0 : 280, transitionTimingFunction: EASE }}>
      <View style={h == null ? null : { position: 'absolute', left: 16, right: 16, top: 0 }} onLayout={(e) => setH(e.nativeEvent.layout.height)}>{children}</View>
    </Animated.View>
  );
}

// "How many days a week?" programs: what can be copied, [{ pid, name }].
//   onUse(draft, y)   y: where the week's card stands, so the next page can start from there
export function Days({ back, programs, onBack, onUse, onEmpty, onCopy }) {
  const still = useStill();
  const [n, setN] = useState(4);
  const [was, setWas] = useState(4);
  const [copy, setCopy] = useState(false);
  const pop = useRef(null);
  const week = useRef(null);
  const draft = useMemo(() => weekDraft(n), [n]);
  return (
    <View style={{ flex: 1 }} collapsable={false}>
      <Page back={back} onBack={onBack} title="How many days a week?" testID="own-days" dock={<Push top={0} label="Use this week" onPress={() => onUse(draft, boxOf(week, 0))} testID="own-use" />}>
        <Choice items={WEEK_DAYS.map((d) => [d, String(d)])} value={n} onPick={(d) => { setWas(n); setN(d); }} label="Days a week" prefix="own-days-" />
        <View ref={week} collapsable={false} style={{ marginTop: 12 }}>
          <Card style={{ paddingVertical: 0, overflow: 'hidden' }}>
            <Grows>
              {draft.blocks[0].days.map((d, i) => <Animated.View key={i} style={i >= was && !still ? FADE : null}><DayRow d={d} i={i} testID={`own-week-${i}`} /></Animated.View>)}
            </Grows>
          </Card>
        </View>
        <Card style={{ marginTop: 12, paddingVertical: 0, overflow: 'hidden' }}>
          {programs.length ? <GoRow first title="Copy a program" onPress={() => setCopy(true)} testID="own-copy" /> : null}
          <GoRow first={!programs.length} title="Start empty" onPress={onEmpty} testID="own-empty" />
        </Card>
      </Page>
      {copy ? (
        <Pop ref={pop} label="Copy a program" onClosed={() => setCopy(false)} testID="own-copy-sheet">
          <Top title="Copy a program" onClose={() => pop.current.close()} />
          <ScrollView style={{ flexShrink: 1, marginHorizontal: -24 }} contentContainerStyle={{ paddingHorizontal: 24 }}>
            <SheetRows rows={programs.map((p) => [p.name, () => pop.current.close(() => onCopy(p.pid)), `own-copy-${p.pid}`])} />
          </ScrollView>
        </Pop>
      ) : null}
    </View>
  );
}

const Pen = () => <Svg width={20} height={20} viewBox="0 0 20 20"><Path d="M13.5 3.5l3 3L7 16l-4 1 1-4z" fill="none" stroke={C.mute} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" /></Svg>;

// The program: its name, its blocks, the week each one repeats.
//   d, put(d)       the draft;  bi, onBlock(i)  the block shown
//   nope            { bi, n }: that block still needs a lift
//   from            { y }: where the week's card stood on the page before
//   openMeet        the meet date is what you came for
export function Week({ d, put, bi, onBlock, isNew, today, back, nope, from, fly, openMeet, onBack, onDay, onAddDay, onSave, say, nameBox }) {
  const t = useTheme();
  useFace(700); // the wheels of a day have their numbers from the first frame
  const still = useStill();
  const [name, setName] = useState(d.name);
  const [typing, setTyping] = useState(false);
  const [side, setSide] = useState(0);
  const [sheet, setSheet] = useState(openMeet ? 'meet' : null); // 'block' | 'more' | 'name' | 'meet'
  const [label, setLabel] = useState('');
  const pop = useRef(null);
  const scroll = useRef(null);
  const rail = useRef(null);
  const spots = useRef({});
  const date = useLand({ knock: 16 });
  const b = d.blocks[bi];
  const many = d.blocks.length > 1;
  const show = (i) => { const p = spots.current[i]; if (p && rail.current) rail.current.scrollTo({ x: Math.max(0, p.x - 48), animated: !still }); };
  const go = (i, dir) => { setSide(dir); onBlock(i); setTimeout(() => show(i), 50); };
  const act = (fn) => () => pop.current.close(fn);
  const add = (copied) => act(() => {
    put(edit.putBlock(d, bi, copied));
    go(bi + 1, 1);
    if (scroll.current) scroll.current.scrollTo({ y: 0, animated: false });
  });
  const remove = act(() => {
    const was = d;
    const at = bi;
    put(edit.removeBlock(d, bi));
    go(Math.max(0, bi - 1), -1);
    say(`${b.name} removed`, () => { put(was); go(at, -1); });
  });
  const rename = act(() => { if (label.trim()) put(edit.block(d, bi, { name: label.trim() })); });
  const weeks = (n) => put(edit.block(d, bi, { weeks: Math.max(1, Math.min(MAX_WEEKS, b.weeks + n)) }));
  const nameOf = (v) => v.trim() || 'My program';

  // The week you chose goes from its old place to its new one; the rest fades in around it.
  const m = usePageMove();
  const { t: clock, out, swap } = m;
  const card = useRef(null);
  const by = useSharedValue(0);
  const seen = useRef(false);
  const measure = () => {
    if (seen.current || !swap || !from) return;
    const at = boxOf(card, 0);
    if (!at) return;
    seen.current = true;
    by.set(from.y - at.y);
  };
  const move = useAnimatedStyle(() => {
    const x = clock.get();
    const o = clamp01(1 - out.get() * 2.4);
    return x >= 1 ? { opacity: o, zIndex: 1, transform: [{ translateY: 0 }] } : { opacity: o, transform: [{ translateY: by.get() * (1 - x) }] };
  });
  const rest = [m.parts, m.rise];
  const bad = nope && nope.bi === bi ? nope.n : 0;
  const slide = !side || still ? null : slideIn(32 * side);
  return (
    <View style={{ flex: 1 }} collapsable={false}>
      <Page
        plain
        solid={swap}
        back={back}
        onBack={onBack}
        fly={fly}
        headAt={{ x: 0, y: 7, s: 28 }}
        top={12}
        testID="own-build"
        scroll={scroll}
        dock={<Push top={0} label={isNew ? 'Save program' : 'Save changes'} onPress={() => { Keyboard.dismiss(); onSave(); }} testID="own-save" />}
        head={
          <View ref={nameBox} collapsable={false} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, marginTop: -8, marginHorizontal: -12, paddingHorizontal: 12, borderRadius: 16, backgroundColor: typing ? FIELD : 'transparent' }}>
            {typing ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 16, borderWidth: 1.5, borderColor: C.ink }} /> : null}
            <TextInput value={name} onChangeText={(v) => { setName(v); put((x) => ({ ...x, name: nameOf(v) })); }} onFocus={() => setTyping(true)} onBlur={() => { setTyping(false); setName(nameOf(name)); }} maxLength={30} returnKeyType="done" selectionColor={C.lime} maxFontSizeMultiplier={1.3} accessibilityLabel="Program name" testID="own-name" style={[{ flex: 1, minWidth: 0, height: 48, padding: 0, color: C.ink, fontSize: 28, letterSpacing: -1.12 }, t.fontsLoaded ? { fontFamily: fonts.extrabold } : { fontWeight: '800' }]} />
            <View style={{ opacity: typing ? 0 : 1 }}><Pen /></View>
          </View>
        }
      >
        <View>
          {many ? (
            <Animated.View style={rest}>
              <ScrollView ref={rail} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -24, marginBottom: 12 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}>
                {d.blocks.map((x, i) => (
                  <Pressable key={i} onLayout={(e) => { spots.current[i] = e.nativeEvent.layout; }} onPress={() => { if (i === bi) return; buzz(10); go(i, i > bi ? 1 : -1); }} accessibilityRole="button" accessibilityState={{ selected: i === bi }} testID={`own-block-${i}`} style={({ pressed }) => ({ height: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', backgroundColor: i === bi ? C.ink : '#1f1f1f', transform: [{ scale: pressed ? 0.96 : 1 }] })}>
                    <T w={600} num="proportional" c={i === bi ? '#000' : C.soft}>{x.name}</T>
                  </Pressable>
                ))}
              </ScrollView>
            </Animated.View>
          ) : null}
          <Animated.View key={`q${bi}-${d.blocks.length}`} style={slide}>
            <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, m.parts]}>
              <T s={20} w={700} lh={26} ls={-0.02} accessibilityLiveRegion="polite" style={{ flex: 1 }} testID="own-weeks">{`${plural(b.weeks, 'week')} like this`}</T>
              <Orb off={b.weeks < 2} onPress={() => weeks(-1)} label="One week less" testID="own-week-less"><Sign kind="less" size={16} /></Orb>
              <Orb off={b.weeks >= MAX_WEEKS} onPress={() => weeks(1)} label="One week more" testID="own-week-more"><Sign kind="more" size={16} /></Orb>
              <Orb onPress={() => setSheet('more')} label={`${b.name} block, options`} testID="own-block-more"><Dots /></Orb>
            </Animated.View>
            <View ref={card} collapsable={false} onLayout={measure} style={{ marginTop: 12 }}>
              <Animated.View key={bad} style={bad && !still ? NOPE : null}>
                <Animated.View style={swap && from ? move : rest}>
                  <Card style={{ paddingVertical: 0, overflow: 'hidden' }} testID="own-week">
                    {b.days.map((x, i) => <DayRow key={i} d={x} i={i} onPress={(box) => onDay(i, box)} testID={`own-day-${i}`} />)}
                    {b.days.length < MAX_DAYS ? <AddRow label="Add a day" plus={false} onPress={onAddDay} testID="own-add-day" /> : null}
                    {bad ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 24, borderWidth: 2, borderColor: C.ink }} /> : null}
                  </Card>
                </Animated.View>
              </Animated.View>
            </View>
          </Animated.View>
          <Animated.View style={rest}>
            <Animated.View style={date.card}>
              <Card style={{ marginTop: 12, paddingVertical: 0, overflow: 'hidden' }}>
                {d.blocks.length < MAX_BLOCKS ? <GoRow first title={many ? 'Add a block' : 'Add another block'} onPress={() => setSheet('block')} testID="own-add-block" /> : null}
                <GoRow first={d.blocks.length >= MAX_BLOCKS} title="Meet date" label={`Meet date, ${d.meet ? fullD(d.meet) : 'optional'}`} onPress={() => setSheet('meet')} testID="own-meet">
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Animated.View style={date.thing}><T c={C.soft} num="proportional" testID="own-meet-value">{d.meet ? shortD(d.meet) : 'Optional'}</T></Animated.View>
                    <Chevron />
                  </View>
                </GoRow>
              </Card>
            </Animated.View>
          </Animated.View>
        </View>
      </Page>
      {sheet ? (
        <Pop key={sheet} ref={pop} label={sheet === 'block' ? 'Add a block' : sheet === 'meet' ? 'Meet date' : b.name} onClosed={() => setSheet((x) => (x === sheet ? null : x))} testID="own-sheet">
          {sheet === 'block' ? (
            <>
              <Top title="Add a block" onClose={() => pop.current.close()} />
              <SheetRows rows={[[`Copy ${b.name}`, add(true), 'own-block-copy'], ['Empty block', add(false), 'own-block-empty']]} />
            </>
          ) : sheet === 'more' ? (
            <>
              <Top title={b.name} onClose={() => pop.current.close()} />
              <SheetRows
                rows={[
                  ['Rename', () => { setLabel(b.name); setSheet('name'); }, 'own-block-rename'],
                  ...(d.blocks.length < MAX_BLOCKS ? [['Copy', add(true), 'own-block-copy']] : []),
                  ...(many ? [['Remove', remove, 'own-block-remove', true]] : []),
                ]}
              />
            </>
          ) : sheet === 'name' ? (
            <>
              <Top title="Rename block" onClose={() => pop.current.close()} />
              <TextInput value={label} onChangeText={setLabel} autoFocus selectTextOnFocus maxLength={20} returnKeyType="done" onSubmitEditing={rename} selectionColor={C.lime} maxFontSizeMultiplier={1.3} accessibilityLabel="Block name" testID="own-block-name" style={[{ height: 48, marginTop: 12, paddingVertical: 0, paddingHorizontal: 16, borderRadius: 16, borderWidth: 2, borderColor: C.ink, backgroundColor: FIELD, color: C.ink, fontSize: 16 }, t.fontsLoaded ? { fontFamily: fonts.medium } : null]} />
              <Push label="Save" onPress={rename} testID="own-block-save" />
            </>
          ) : (
            <Dates today={today} meet={d.meet} open={addDays(today, draftWeeks(d) * 7)} onClose={() => pop.current.close()} onPick={(iso) => { buzz(16); pop.current.close(() => { put({ ...d, meet: iso }); if (iso) date.land(); }); }} />
          )}
        </Pop>
      ) : null}
    </View>
  );
}

// A month at a time. Only days after today; your date can be taken out again.
function Dates({ today, meet, open, onPick, onClose }) {
  const still = useStill();
  const [m, setM] = useState(() => Math.max(0, Math.min(12, monthsBetween(today, meet && meet > today ? meet : open))));
  const [side, setSide] = useState(0);
  const M = useMemo(() => monthOf(today, m), [today, m]);
  const cells = [...Array(M.lead).fill(0), ...Array.from({ length: M.days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(0);
  const rows = Array.from({ length: cells.length / 7 }, (_, r) => cells.slice(r * 7, r * 7 + 7));
  const arrow = (d, off) => <Pressable disabled={off} onPress={() => { buzz(10); setSide(d); setM(m + d); }} accessibilityRole="button" accessibilityLabel={d < 0 ? 'Month before' : 'Month after'} testID={`own-month-${d < 0 ? 'prev' : 'next'}`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.3 : 1 }}><Chevron dir={d < 0 ? 'left' : 'right'} color={C.ink} w={8} h={14} /></Pressable>;
  return (
    <>
      <Top title="Meet date" onClose={onClose} />
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
        {arrow(-1, m === 0)}
        <T s={16} w={600} center accessibilityLiveRegion="polite" style={{ flex: 1 }} testID="own-month">{fullD(M.first).replace(/^\w+, (\w+) \d+, /, '$1 ')}</T>
        {arrow(1, m === 12)}
      </View>
      <View style={{ minHeight: 284, marginTop: 4 }}>
        <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <T key={i} s={12} w={600} lh={20} c={C.mute} center style={{ flex: 1 }}>{d}</T>)}
        </View>
        <Animated.View key={m} style={side && !still ? slideIn(32 * side) : null}>
          {rows.map((r, j) => (
            <View key={j} style={{ flexDirection: 'row' }}>
              {r.map((d, i) => {
                if (!d) return <View key={i} style={{ flex: 1, height: 44 }} />;
                const iso = addDays(M.first, d - 1);
                const on = iso === meet;
                const off = iso <= today;
                return (
                  <Pressable key={i} disabled={off} onPress={() => onPick(iso)} accessibilityRole="button" accessibilityLabel={fullD(iso)} accessibilityState={{ selected: on, disabled: off }} testID={`own-date-${iso}`} style={{ flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.ink : 'transparent' }}>
                    <T s={16} num="proportional" w={on || (i > 4 && !off) ? 700 : 500} c={on ? '#000' : off ? '#4d4d4a' : i > 4 ? C.ink : '#a5a5a0'}>{d}</T>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </Animated.View>
      </View>
      {meet ? <Push lime={false} label="Remove the date" onPress={() => onPick(null)} testID="own-meet-clear" /> : null}
    </>
  );
}

// ---------- one day ----------
const SAY = { Squat: 'squat', 'Bench press': 'bench', Deadlift: 'deadlift' };
// A day's lifts in the one lift editor: reps, and how the weight is set (% of your max, or how hard it
// should be). Tapping that column's name switches it for the lift.
// dirty: this day has changed since it opened. isNew: it was just added. start: 'add' opens the lift list.
//   onDone() the button;  onDrop() Cancel;  onCopy() onRemoveDay()
export function Day({ coach, data, store, d, put, bi, di, dirty, start, fly, guard, say, hush, onDone, onDrop, onCopy, onRemoveDay }) {
  const days = d.blocks[bi].days;
  const { ex } = days[di];
  const mem = useRef({}); // a lift's other target, as you left it, while this one hasn't changed since
  const title = useLand({ knock: 16 });
  const latest = useRef(d);
  latest.current = d;
  const has = ex.map((e) => e.n);
  const lifts = ex.map((e) => {
    const pct = e.tgt === 'pct';
    const base = liftBase(e.n);
    const head = pct ? (base && base !== e.n ? `% of ${SAY[base]} max` : '% of max') : 'RPE';
    return { n: e.n, swap: true, del: true, cols: [{ f: 'r', head: 'Reps', edit: true }, { f: pct ? 'p' : 'e', head, edit: true, flip: !base ? '' : pct ? 'RPE' : 'percent of max' }], sets: setsOf(e, pct ? 'pct' : 'rpe') };
  });
  const lift = (i, fn) => put((now) => edit.lift(now, bi, di, i, fn));
  const flip = (i) => {
    const e = ex[i];
    const old = mem.current[e.n];
    const next = old && old.at === JSON.stringify(e) ? old.e : setTarget(e, e.tgt === 'pct' ? 'rpe' : 'pct');
    mem.current[e.n] = { e, at: JSON.stringify(next) };
    lift(i, () => next);
  };
  const other = [];
  if (days.length < MAX_DAYS && ex.length) other.push(['Copy this day', () => { onCopy(); title.land(); }, 'own-day-copy']);
  if (days.length > 1) other.push(['Remove this day', onRemoveDay, 'own-day-remove']);
  return (
    <LiftEditor
      key={di}
      coach={coach}
      data={data}
      store={store}
      lifts={lifts}
      dirty={dirty}
      guard={guard}
      say={say}
      hush={hush}
      onDrop={onDrop}
      onSave={onDone}
      undoTo={() => { const was = latest.current; return () => put(was); }}
      on={{
        sets: (i, sets) => lift(i, (e) => withSets(e, sets)),
        move: (a, b) => put((now) => edit.ex(now, bi, di, (l) => shift(l, a, b))),
        remove: (i) => put((now) => edit.removeLift(now, bi, di, i)),
        swap: (i, v) => lift(i, (e) => renamed(e, compName(v))),
        add: (names) => put((now) => edit.addLifts(now, bi, di, names.map(compName))),
        flip,
      }}
      ask={{
        add: () => ({ title: ex.length ? 'Add lifts' : `Lifts for day ${di + 1}`, has }),
        swap: (i) => swapAsk(coach, ex[i].n, { has }),
      }}
      adding={start === 'add' && !ex.length}
      after={other.length ? (
        <Card style={{ paddingVertical: 0, overflow: 'hidden' }}>
          {other.map(([label, go, id], i) => <GoRow key={id} first={!i} title={label} onPress={go} testID={id}><View /></GoRow>)}
        </Card>
      ) : null}
      page={{
        top: 24,
        testID: 'own-day',
        fly: fly && { ...fly, s: 14 },
        headAt: { x: 0, y: 0, s: 28 },
        head: <Animated.View style={[{ alignSelf: 'flex-start', transformOrigin: 'left' }, title.thing]}><T s={28} w={800} lh={31} ls={-0.04} accessibilityRole="header" testID="own-day-title">{`Day ${di + 1}`}</T></Animated.View>,
      }}
    />
  );
}

// "Save this program?" when you go with changes. gap: it can't be saved yet.
export function LeaveSheet({ isNew, gap, onSave, onDrop, onClosed }) {
  const pop = useRef(null);
  const title = isNew ? 'Save this program?' : 'Save your changes?';
  return (
    <Pop ref={pop} label={title} onClosed={onClosed} testID="own-leave">
      <Top title={title} onClose={() => pop.current.close()} />
      <Push label={gap ? 'Keep editing' : 'Save'} onPress={() => pop.current.close(gap ? undefined : onSave)} testID={gap ? 'own-leave-stay' : 'own-leave-save'} />
      <Push top={8} lime={false} label={isNew ? 'Don’t save' : 'Discard changes'} onPress={() => pop.current.close(onDrop)} testID="own-leave-drop" />
    </Pop>
  );
}
