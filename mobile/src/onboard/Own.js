import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { LinearTransition, FadeInDown } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { fonts, useTheme } from '../theme';
import { buzz, tap } from '../device/haptics';
import { LiftSheet } from '../program/LiftSheet';
import { likeOf, showName } from '../program/liftLibrary';
import { MAX_BLOCKS, MAX_DAYS, MAX_WEEKS, draftWeeks, edit, liftBase, newLift, renamed, setTarget } from '../program/own';
import { longD, plural } from './model';
import { Sheet, Step } from './frame';
import { Btn, C, Chevron, EASE, H, Seg, T } from './parts';
import { Wheel, WheelBand } from './Wheel';

// Your own program, on the draft model the program editor uses (src/program/own.js).
export const SETS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
export const REPS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '12', '15', '20', '6–8', '8–12', '10–15'];
export const PCTS = Array.from({ length: 25 }, (_, i) => 40 + i * 2.5);
export const RPES = Array.from({ length: 9 }, (_, i) => 6 + i * 0.5);
const COMPS = ['Squat', 'Bench press', 'Deadlift'];
// It starts as a week you can already use: one competition lift a day.
export const starter = () => ({ name: 'My program', meet: null, blocks: [{ name: 'Volume', weeks: 4, days: COMPS.map((n) => ({ ex: [newLift(n)] })) }] });
// The first day with nothing on it: { b, d }, or null.
export function emptyDay(draft) {
  for (let b = 0; b < draft.blocks.length; b++) {
    const d = draft.blocks[b].days.findIndex((x) => !x.ex.length);
    if (d >= 0) return { b, d };
  }
  return null;
}
const targetOf = (e) => (e.tgt === 'pct' ? `${e.pct}%` : `RPE ${e.rpe}`);

const ICON = { less: 'M2 8h12', more: 'M2 8h12M8 2v12', x: 'M3 3l10 10M13 3L3 13', up: 'M8 13V3M4 7l4-4 4 4' };
function Orb({ icon, label, onPress, off, testID }) {
  const [down, setDown] = useState(false);
  return (
    <Animated.View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.key, opacity: off ? 0.35 : 1, transform: [{ scale: down ? 0.9 : 1 }], transitionProperty: ['transform', 'opacity'], transitionDuration: [120, 200], transitionTimingFunction: EASE }}>
      <Pressable disabled={off} onPressIn={() => setDown(true)} onPressOut={() => setDown(false)} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off }} testID={testID} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={16} height={16} viewBox="0 0 16 16"><Path d={ICON[icon]} fill="none" stroke={C.ink} strokeWidth={icon === 'less' || icon === 'more' ? 2.4 : 2} strokeLinecap="round" strokeLinejoin="round" /></Svg>
      </Pressable>
    </Animated.View>
  );
}
function Press({ children, style, onPress, ...p }) {
  const [down, setDown] = useState(false);
  return (
    <Animated.View style={{ transform: [{ scale: down ? 0.97 : 1 }], transitionProperty: 'transform', transitionDuration: 120, transitionTimingFunction: EASE }}>
      <Pressable onPressIn={() => setDown(true)} onPressOut={() => setDown(false)} onPress={() => { tap(); onPress(); }} accessibilityRole="button" style={style} {...p}>{children}</Pressable>
    </Animated.View>
  );
}
const AddRow = ({ label, onPress, testID }) => (
  <View style={{ marginTop: 8 }}><Press onPress={onPress} testID={testID} style={{ height: 52, borderRadius: 24, borderWidth: 1, borderColor: '#333', alignItems: 'center', justifyContent: 'center' }}><T s={16} w={600}>{label}</T></Press></View>
);
const Plain = ({ label, onPress, testID }) => (
  <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" testID={testID} style={{ height: 44, marginTop: 4, paddingHorizontal: 16, alignSelf: 'center', justifyContent: 'center' }}><T w={600} c={C.soft}>{label}</T></Pressable>
);
const Rise = ({ i, still, children }) => (
  <Animated.View style={still ? null : { animationName: { from: { opacity: 0, transform: [{ translateY: 12 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } }, animationDuration: 500, animationDelay: i * 60, animationTimingFunction: EASE, animationFillMode: 'backwards' }}>{children}</Animated.View>
);

// The whole program: blocks, their days, an optional meet.
//   ref.shake({ b, d }) shows the day that still needs a lift
export const Own = React.forwardRef(function Own({ draft, bi, still, onDraft, onBlock, onDay, onAddDay, onMeet, onNext, say }, ref) {
  const t = useTheme();
  const block = draft.blocks[bi];
  const [name, setName] = useState(draft.name);
  const [typing, setTyping] = useState(false);
  const [sheet, setSheet] = useState(null); // 'add' | 'rename'
  const [title, setTitle] = useState('');
  const [nope, setNope] = useState(-1);
  const [side, setSide] = useState(0); // which way the days came in from
  const up = useRef(null);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { if (!typing) setName(draft.name); }, [draft.name, typing]);
  const go = (i) => { setSide(i > bi ? 1 : -1); onBlock(i); };
  useImperativeHandle(ref, () => ({
    shake: ({ b, d }) => {
      if (b !== bi) go(b);
      setNope(d);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setNope(-1), 900);
    },
    back: () => { if (!sheet) return false; up.current.close(); return true; },
  }));
  const weeks = (d) => { buzz(4); onDraft(edit.block(draft, bi, { weeks: Math.max(1, Math.min(MAX_WEEKS, block.weeks + d)) })); };
  const add = (copied) =>
    up.current.close(() => {
      const next = copied ? edit.copyBlock(draft, bi) : edit.addBlock(draft);
      // A copy lands right after its block; an empty one starts with one day.
      const at = copied ? bi + 1 : next.blocks.length - 1;
      onDraft(copied ? next : edit.block(next, at, { days: [{ ex: [] }] }));
      setSide(1);
      onBlock(at);
    });
  const save = () => {
    const v = title.trim();
    if (v) onDraft(edit.block(draft, bi, { name: v }));
    up.current.close();
  };
  const field = (extra) => [{ padding: 0, color: C.ink }, t.fontsLoaded ? { fontFamily: fonts.extrabold } : { fontWeight: '800' }, extra];
  return (
    <View style={{ flex: 1 }}>
      <Step testID="step-own" dock={<Btn label="Next" onPress={onNext} testID="setup-next" />}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <TextInput value={name} onChangeText={(v) => { setName(v); onDraft({ ...draft, name: v.trim() || 'My program' }); }} onFocus={() => setTyping(true)} onBlur={() => { setTyping(false); setName(draft.name); }} maxLength={24} returnKeyType="done" selectionColor={C.lime} accessibilityLabel="Program name" testID="own-name" maxFontSizeMultiplier={1.3} style={field({ flex: 1, minWidth: 0, height: 44, marginVertical: -4, fontSize: 28, letterSpacing: -1.12 })} />
          {typing ? null : <Svg width={20} height={20} viewBox="0 0 20 20"><Path d="M13.5 3.5l3 3L7 16l-4 1 1-4z" fill="none" stroke={C.mute} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" /></Svg>}
        </View>
        <T s={16} lh={22} c={C.soft} style={{ marginTop: 4 }} accessibilityLiveRegion="polite" testID="own-sum">{`${plural(draftWeeks(draft), 'week')}, ${plural(block.days.length, 'day')} a week`}</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginTop: 20, marginHorizontal: -24 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}>
          {draft.blocks.map((b, i) => (
            <Press key={i} onPress={() => { if (i === bi) { setTitle(b.name); setSheet('rename'); } else go(i); }} accessibilityState={{ selected: i === bi }} testID={`own-block-${i}`} style={{ height: 44, minWidth: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', backgroundColor: i === bi ? C.ink : C.seg }}>
              <T w={600} c={i === bi ? '#000' : C.soft}>{b.name}</T>
            </Press>
          ))}
          {draft.blocks.length < MAX_BLOCKS ? (
            <Press onPress={() => setSheet('add')} accessibilityLabel="Add a block" testID="own-add-block" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.seg, alignItems: 'center', justifyContent: 'center' }}>
              <Svg width={16} height={16} viewBox="0 0 16 16"><Path d={ICON.more} stroke={C.ink} strokeWidth={2.4} strokeLinecap="round" /></Svg>
            </Press>
          ) : null}
        </ScrollView>
        <Animated.View key={bi} style={!side || still ? null : { animationName: { from: { opacity: 0, transform: [{ translateX: side * 56 }] }, to: { opacity: 1, transform: [{ translateX: 0 }] } }, animationDuration: 420, animationTimingFunction: EASE }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20, marginBottom: 12 }}>
            <Animated.View key={block.weeks} style={[{ flex: 1, transformOrigin: 'left' }, still ? null : { animationName: { from: { transform: [{ scale: 1.18 }] }, to: { transform: [{ scale: 1 }] } }, animationDuration: 320, animationTimingFunction: EASE }]}><T s={20} w={800} lh={28} ls={-0.03} testID="own-weeks">{plural(block.weeks, 'week')}</T></Animated.View>
            <Orb icon="less" label="One week less" off={block.weeks < 2} onPress={() => weeks(-1)} testID="own-week-less" />
            <Orb icon="more" label="One week more" off={block.weeks >= MAX_WEEKS} onPress={() => weeks(1)} testID="own-week-more" />
          </View>
          {block.days.map((d, i) => {
            const names = d.ex.map((e) => showName(e.n));
            return (
              <Rise key={i} i={i} still={still || side !== 0}>
                <Animated.View key={nope === i ? 'nope' : 'ok'} style={[{ marginTop: i ? 8 : 0 }, nope === i && !still ? { animationName: { '0%': { transform: [{ translateX: 0 }] }, '25%': { transform: [{ translateX: -6 }] }, '75%': { transform: [{ translateX: 6 }] }, '100%': { transform: [{ translateX: 0 }] } }, animationDuration: 140, animationIterationCount: 3 } : null]}>
                  <Press onPress={() => onDay(i)} testID={`own-day-${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 80, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 24, borderWidth: 2, borderColor: nope === i ? C.ink : C.card, backgroundColor: C.card }}>
                    <View style={{ flex: 1 }}>
                      <T lh={20} num="proportional" c={C.soft}>{`Day ${i + 1}`}</T>
                      <T s={20} w={names.length ? 800 : 600} lh={28} ls={-0.03} c={names.length ? C.ink : C.soft}>{names[0] || 'No lifts yet'}</T>
                      {names[1] ? <T lh={20} c={C.soft} numberOfLines={1}>{names.slice(1).join(', ')}</T> : null}
                    </View>
                    <Chevron />
                  </Press>
                </Animated.View>
              </Rise>
            );
          })}
          {block.days.length < MAX_DAYS ? <AddRow label="+ Add day" onPress={onAddDay} testID="own-add-day" /> : null}
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
            <Plain label="Rename block" onPress={() => { setTitle(block.name); setSheet('rename'); }} testID="own-rename" />
            {draft.blocks.length > 1 ? <Plain label="Remove block" onPress={() => { const old = draft; const was = bi; onDraft(edit.removeBlock(draft, bi)); setSide(-1); onBlock(Math.max(0, bi - 1)); say(`${block.name} removed`, () => { onDraft(old); onBlock(was); }); }} testID="own-remove-block" /> : null}
          </View>
        </Animated.View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, borderTopWidth: 1, borderTopColor: C.rule, paddingTop: 8 }}>
          <Pressable onPress={() => { tap(); onMeet(); }} accessibilityRole="button" testID="own-meet" style={{ flex: 1, height: 48, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <T c={C.soft} style={{ flex: 1 }}>Meet date</T>
            <T w={draft.meet ? 600 : 500} c={draft.meet ? C.ink : C.soft} testID="own-meet-date">{draft.meet ? longD(draft.meet) : 'Optional'}</T>
            {draft.meet ? null : <Chevron />}
          </Pressable>
          {draft.meet ? <View style={{ marginLeft: 12 }}><Orb icon="x" label="Remove the meet date" onPress={() => { tap(); onDraft({ ...draft, meet: null }); }} testID="own-meet-x" /></View> : null}
        </View>
      </Step>
      {sheet ? (
        <Sheet ref={up} outMs={260} onClosed={() => setSheet(null)} label={sheet === 'add' ? 'Add a block' : 'Rename block'} testID="own-sheet">
          <T s={20} w={800} lh={28} ls={-0.03} accessibilityRole="header">{sheet === 'add' ? 'Add a block' : 'Rename block'}</T>
          {sheet === 'add' ? (
            <View style={{ gap: 8, marginTop: 16 }}>
              {[[`Copy ${block.name}`, 'Same days and lifts.', true], ['Empty block', 'Start from nothing.', false]].map(([a, b, c]) => (
                <Press key={a} onPress={() => add(c)} testID={c ? 'own-copy' : 'own-empty'} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 80, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 24, backgroundColor: '#1a1a19' }}>
                  <View style={{ flex: 1 }}><T s={20} w={800} lh={28} ls={-0.03}>{a}</T><T lh={20} c={C.soft}>{b}</T></View>
                  <Chevron />
                </Press>
              ))}
            </View>
          ) : (
            <>
              <TextInput autoFocus value={title} onChangeText={setTitle} selectTextOnFocus maxLength={16} returnKeyType="done" onSubmitEditing={save} selectionColor={C.lime} accessibilityLabel="Block name" testID="own-block-name" style={[{ height: 52, marginTop: 16, paddingHorizontal: 16, paddingVertical: 0, borderRadius: 16, backgroundColor: C.seg, borderWidth: 2, borderColor: C.ink, color: C.ink, fontSize: 20 }, t.fontsLoaded ? { fontFamily: fonts.semibold } : null]} />
              <Btn label="Save" onPress={save} testID="own-block-save" style={{ marginTop: 12 }} />
            </>
          )}
        </Sheet>
      ) : null}
    </View>
  );
});

// One lift: closed it is a line, open it is three wheels.
function LiftCard({ e, i, open, still, onOpen, onEdit, onSwap, onUp, onRemove }) {
  const pct = e.tgt === 'pct';
  const can = !!liftBase(e.n);
  const reps = useMemo(() => (REPS.includes(String(e.reps)) ? REPS : [...REPS, String(e.reps)]), []); // eslint-disable-line react-hooks/exhaustive-deps
  const name = showName(e.n);
  const [h, setH] = useState(0);
  return (
    <Animated.View layout={still ? undefined : LinearTransition.duration(460)} entering={still ? undefined : FadeInDown.duration(460)} testID={`own-lift-${e.n}`} style={{ borderRadius: 24, backgroundColor: C.card, marginBottom: 8, overflow: 'hidden' }}>
      <Pressable onPress={() => { tap(); onOpen(); }} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${name}, ${e.sets} × ${e.reps} at ${targetOf(e)}`} testID={`own-open-${e.n}`} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, minHeight: 64, paddingVertical: 12, paddingHorizontal: 16 }}>
        <T s={20} w={800} lh={24} ls={-0.03} style={{ flexGrow: 1, flexShrink: 1 }}>{name}</T>
        <Animated.View style={{ opacity: open ? 0 : 1, transitionProperty: 'opacity', transitionDuration: 200 }}><T s={16} w={600} c={C.soft} testID={`own-line-${e.n}`}>{`${e.sets} × ${e.reps} at ${targetOf(e)}`}</T></Animated.View>
      </Pressable>
      <Animated.View style={{ height: open ? h || undefined : 0, overflow: 'hidden', transitionProperty: 'height', transitionDuration: still ? 0 : 420, transitionTimingFunction: EASE }}>
        {open ? (
          <View onLayout={(x) => setH(x.nativeEvent.layout.height)} style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
            <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants">
              {['Sets', 'Reps', pct ? '% of max' : 'RPE'].map((x) => <T key={x} c={C.soft} center style={{ flex: 1 }}>{x}</T>)}
            </View>
            <View style={{ flexDirection: 'row', marginTop: 4 }}>
              <WheelBand />
              <Wheel values={SETS} value={e.sets} label="Sets" onPick={(v) => onEdit((x) => ({ ...x, sets: v }))} still={still} order={0} testID="wheel-sets" />
              <Wheel values={reps} value={String(e.reps)} label="Reps" onPick={(v) => onEdit((x) => ({ ...x, reps: v }))} still={still} order={1} testID="wheel-reps" />
              <Wheel key={e.tgt} values={pct ? PCTS : RPES} value={pct ? e.pct : e.rpe} format={(v) => (pct ? `${v}%` : String(v))} label={pct ? 'Percent of max' : 'RPE'} onPick={(v) => onEdit((x) => (x.tgt === 'pct' ? { ...x, pct: v } : { ...x, rpe: v }))} still={still} order={2} testID="wheel-target" />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 }}>
              {can ? <Seg items={[['pct', '%'], ['rpe', 'RPE']]} value={e.tgt} onPick={(v) => onEdit((x) => setTarget(x, v))} label="Target" prefix="own-tgt-" style={{ width: 136, flexShrink: 1 }} /> : null}
              <Pressable onPress={() => { tap(); onSwap(); }} accessibilityRole="button" accessibilityLabel={`Swap ${name}`} testID="own-swap" style={{ marginLeft: can ? 'auto' : 0, height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: C.key, justifyContent: 'center' }}><T w={600}>Swap</T></Pressable>
              {can ? null : <View style={{ flex: 1 }} />}
              {i ? <Orb icon="up" label={`Move ${name} up`} onPress={() => { tap(); onUp(); }} testID="own-up" /> : null}
              <Orb icon="x" label={`Remove ${name}`} onPress={() => { tap(); onRemove(); }} testID="own-remove" />
            </View>
          </View>
        ) : null}
      </Animated.View>
    </Animated.View>
  );
}

// ref.pick() opens the lift list, ref.back() closes it
export const OwnDay = React.forwardRef(function OwnDay({ coach, draft, bi, di, still, onDraft, onDone, onRemoveDay, say }, ref) {
  const ex = draft.blocks[bi].days[di].ex;
  const [open, setOpen] = useState(ex.length === 1 ? ex[0].n : null);
  const [lib, setLib] = useState(null); // { swap: name | null }
  const up = useRef(null);
  const now = useRef(draft);
  now.current = draft;
  const put = (d) => { now.current = d; onDraft(d); };
  useImperativeHandle(ref, () => ({ pick: () => setLib({ swap: null }), back: () => { if (!lib) return false; up.current.close(); return true; } }));
  const mine = useMemo(() => [...new Set(draft.blocks.flatMap((b) => b.days.flatMap((d) => d.ex.map((e) => e.n))))], [draft]);
  const has = useMemo(() => ex.map((e) => e.n), [ex]);
  const picked = (v) =>
    up.current.close(() => {
      const d = now.current;
      if (lib.swap) {
        const k = ex.findIndex((e) => e.n === lib.swap);
        buzz(10);
        put(edit.lift(d, bi, di, k, (e) => renamed(e, v)));
        if (open === lib.swap) setOpen(v);
        return;
      }
      buzz(30);
      put(edit.addLifts(d, bi, di, v));
      setOpen(v.length === 1 ? v[0] : null);
    });
  return (
    <View style={{ flex: 1 }}>
      <Step testID="step-oday" dock={<Btn label="Done" onPress={onDone} testID="setup-next" />}>
        <H testID="setup-question">{`Day ${di + 1}`}</H>
        <View style={{ marginTop: 20 }}>
          {ex.map((e, i) => (
            <LiftCard
              key={e.n}
              e={e}
              i={i}
              open={open === e.n}
              still={still}
              onOpen={() => setOpen(open === e.n ? null : e.n)}
              onEdit={(fn) => put(edit.lift(now.current, bi, di, i, fn))}
              onSwap={() => setLib({ swap: e.n })}
              onUp={() => put(edit.moveUp(now.current, bi, di, i))}
              onRemove={() => { const old = now.current; put(edit.removeLift(old, bi, di, i)); setOpen(null); say(`${showName(e.n)} removed`, () => put(old)); }}
            />
          ))}
        </View>
        <AddRow label="+ Add lifts" onPress={() => setLib({ swap: null })} testID="own-add-lifts" />
        {draft.blocks[bi].days.length > 1 ? <Plain label="Remove this day" onPress={onRemoveDay} testID="own-remove-day" /> : null}
      </Step>
      {lib ? (
        <Sheet ref={up} outMs={260} bg={C.card} height={0.88} padTop={16} onClosed={() => setLib(null)} label={lib.swap ? 'Swap a lift' : 'Add lifts'} testID="lib-sheet">
          <LiftSheet coach={coach} title={lib.swap ? `Swap ${showName(lib.swap)}` : 'Add lifts'} one={!!lib.swap} cur={lib.swap} has={has} sug={lib.swap ? likeOf(lib.swap) : null} own={mine} onPick={picked} onClose={() => up.current.close()} />
        </Sheet>
      ) : null}
    </View>
  );
});
