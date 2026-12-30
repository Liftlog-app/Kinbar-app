import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeOut, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Pop } from '../components/Pop';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { Card, Label, Line, Push, Row } from '../home/parts';
import { coverBar } from '../navigation/barCover';
import { useTabSpace } from '../navigation/GlassTabBar';
import { OUT4 } from '../onboard/frame';
import { C, T, useStable } from '../onboard/parts';
import { Facts } from '../plan/LifeCards';
import { DockCtx, Dots, Fold, FoldRow, Page, Quiet } from '../plan/parts';
import { LiftPop } from '../program/LiftPop';
import { rowName } from '../program/liftLibrary';
import { MOVE } from '../workout/FocusList';
import { LogDock } from '../workout/LogDock';
import { Top } from '../workout/LogSheets';
import { useStill } from '../workout/TabCards';
import { weightStep } from '../workout/focusLog';
import { num } from '../workout/logCard';
import { useLand } from '../workout/land';
import { fitField, keyInto, stepField } from '../workout/pad';
import { addLift, addRow, changedLifts, draftOf, dropRow, keyOf, missingAt, putBack, setsNow, settle } from './edit';
import { headOf } from './logic';
import { Chip, INK, Pill, Remove, SetWords } from './parts';

// A past workout or meet, and changing it in place (the interactive design's #history-<date> and
// its Edit). The sets fold into a table with the log's own number pad; nothing is saved until Save
// changes.
const HOLD_MS = 450;
const OUT = FadeOut.duration(200);
const FIELDS = ['w', 'r', 'e'];
let lands = 0;
// A saved set keeps its id for as long as it is the same set.
const seen = new WeakMap();
const idOf = (s) => { if (!seen.has(s)) seen.set(s, `s${++lands}`); return seen.get(s); };

// Lights up behind a lift for a moment: the one you came for, or what just changed.
const Lit = ({ on }) => (on ? <Animated.View key={on} pointerEvents="none" style={[StyleSheet.absoluteFill, { left: -16, right: -16, backgroundColor: 'transparent', animationName: { '0%': { backgroundColor: 'rgba(36,36,36,1)' }, '40%': { backgroundColor: 'rgba(36,36,36,1)' }, '100%': { backgroundColor: 'rgba(36,36,36,0)' } }, animationDuration: 1200, animationTimingFunction: 'ease-out' }]} /> : null);

function SetChip({ s, id, held, onHold, landAt, still }) {
  const { land, thing } = useLand();
  useEffect(() => { if (landAt) land(16); }, [landAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const hold = onHold ? { onLongPress: onHold, delayLongPress: HOLD_MS, accessibilityHint: 'Hold to remove', accessibilityActions: [{ name: 'longpress', label: 'Remove' }], onAccessibilityAction: onHold } : null;
  return (
    <Animated.View layout={still ? undefined : MOVE} exiting={still ? undefined : OUT} style={{ marginHorizontal: -8, marginVertical: -4 }}>
      <Pressable {...hold} disabled={!onHold} testID={id} style={({ pressed }) => ({ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, backgroundColor: held ? '#333' : pressed ? C.chip : 'transparent' })}>
        <Animated.View style={thing}><SetWords s={s} testID={s.best ? `${id}-best` : undefined} /></Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const MARK = { true: ['M3 8.6l3.3 3.3L13 4.6', C.gain], false: ['M4 4l8 8M12 4l-8 8', C.drop] };
const COLS = { flexDirection: 'row', alignItems: 'center', gap: 6 };
const Cap = (p) => <T s={12} w={600} lh={17} c={C.mute} num="proportional" maxFontSizeMultiplier={1.2} {...p} style={[{ textAlign: 'center' }, p.style]} />;

function Box({ v, hint, at, lit, onPress, say, testID, flex, onHold }) {
  const [down, setDown] = useState(false);
  return (
    <Pressable onPressIn={() => setDown(true)} onPressOut={() => setDown(false)} onPress={onPress} onLongPress={onHold} delayLongPress={HOLD_MS} accessibilityRole="button" accessibilityLabel={`${say}, ${v || 'empty'}`} testID={testID} style={{ flex, flexBasis: 0, minWidth: 0, height: 44, justifyContent: 'center' }}>
      <View style={{ height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: down ? C.chip : '#0a0a0a' }}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 10, borderWidth: at ? 2 : 1, borderColor: at ? C.lime : lit ? '#8a8a85' : '#62625e' }]} />
        <T s={16} w={600} num="proportional" c={v ? C.ink : C.mute} maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} testID={`${testID}-v`}>{v || hint || '–'}</T>
      </View>
    </Pressable>
  );
}
const shownIn = (r, f) => (f === 'w' && r.w !== '' && +r.w === 0 ? 'BW' : r[f]);
const EditRow = React.forwardRef(function EditRow({ l, i, k, r, ed, meet, held, on, landAt, still }, ref) {
  const { land, thing } = useLand();
  useEffect(() => { if (landAt) land(16); }, [landAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = rowName(l.k);
  const word = `${name}, ${meet ? 'attempt' : 'set'} ${k + 1}`;
  const hold = meet ? undefined : () => on.hold(i, k);
  const box = (f, flex) => {
    const at = !!ed && ed.f === f;
    const v = at && ed.fresh === false ? r[f] : shownIn(r, f);
    return <Box key={f} v={v} hint={f === 'w' ? r.tw : f === 'r' ? r.tr : r.te} at={at} lit={!!ed} flex={flex} say={`${word} ${f === 'w' ? 'weight' : f === 'r' ? 'reps' : 'RPE'}`} onPress={() => on.box(i, k, f)} onHold={hold} testID={`he-${f}-${i}-${k}`} />;
  };
  return (
    <Animated.View ref={ref} collapsable={false} layout={still ? undefined : MOVE} exiting={still ? undefined : OUT} testID={`he-${i}-${k}`} style={[COLS, { height: 44, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 12, backgroundColor: held ? '#333' : ed ? '#242424' : 'transparent', transitionProperty: 'backgroundColor', transitionDuration: 200 }]}>
      <Pressable onLongPress={hold} delayLongPress={HOLD_MS} disabled={meet} accessibilityLabel={`${word}${meet ? '' : '. Hold to remove'}`} accessibilityActions={meet ? undefined : [{ name: 'longpress', label: 'Remove' }]} onAccessibilityAction={hold} testID={`he-n-${i}-${k}`} style={{ width: meet ? 56 : 36, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={thing}><T w={600} c={C.soft} num="proportional" maxFontSizeMultiplier={1.2}>{k + 1}</T></Animated.View>
      </Pressable>
      {meet ? box('w', 1) : [box('w', 1.35), box('r', 1), box('e', 1)]}
      {meet ? (
        <Pressable onPressIn={() => buzz(10)} onPress={() => on.good(i, k)} accessibilityRole="button" accessibilityLabel={`${word}, ${r.ok ? 'good' : 'missed'}`} testID={`he-good-${i}-${k}`} style={{ width: 56, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: '#212121', alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={16} height={16} viewBox="0 0 16 16"><Path d={MARK[!!r.ok][0]} fill="none" stroke={MARK[!!r.ok][1]} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" /></Svg>
          </View>
        </Pressable>
      ) : null}
    </Animated.View>
  );
});

// The block at the bottom while you edit: it comes up from the edge and goes back under it.
function Dock({ up, still, onGone, ...rest }) {
  const y = useSharedValue(still ? 0 : 1);
  useEffect(() => {
    if (still) { if (!up) onGone(); return undefined; }
    const h = requestAnimationFrame(() => y.set(withTiming(up ? 0 : 1, { duration: 280, easing: OUT4 })));
    const x = up ? 0 : setTimeout(onGone, 290);
    return () => { cancelAnimationFrame(h); clearTimeout(x); };
  }, [up]); // eslint-disable-line react-hooks/exhaustive-deps
  const move = useAnimatedStyle(() => (y.get() === 0 ? { zIndex: 2, transform: [{ translateY: 0 }] } : { zIndex: 2, transform: [{ translateY: 130 * y.get() }] }));
  return <Animated.View collapsable={false} pointerEvents={up ? 'box-none' : 'none'} style={[StyleSheet.absoluteFill, move]}><LogDock still={still} {...rest} /></Animated.View>;
}

// w: workoutModel. lit: { names, n } lifts to light up. ref.leave(): Back is asked for; true when
// this page takes care of it itself (the pad, or changes that aren't saved yet).
export const Past = React.forwardRef(function Past({ w, coach, back, onBack, onDelete, onSave, onRemove, say, lit, setLit, startEdit }, ref) {
  const still = useStill();
  const insets = useSafeAreaInsets();
  const tabs = useTabSpace();
  const { height } = useWindowDimensions();
  const unit = coach.unit();
  const { meet } = w;
  const [draft, setDraft] = useState(null); // while you edit
  const [here, setHere] = useState(false); // the dock is on the screen, also on its way out
  const [ed, setEd] = useState(null); // { i, k, f, fresh }: the box being typed in
  const [sheet, setSheet] = useState(null); // 'menu', 'ask' or { hold }
  const [adding, setAdding] = useState(false);
  const [land, setLand] = useState(null); // { at, n }: the set that is back
  const [covers, setCovers] = useState(96);
  const key0 = useRef('');
  const pop = useRef(null);
  const scroll = useRef(null);
  const y = useRef(0);
  const rows = useRef({});
  const tell = React.useContext(DockCtx);
  const editing = !!draft;
  const dirty = editing && keyOf(draft) !== key0.current;
  const last = useRef(null);
  if (draft) last.current = draft;
  const table = draft || last.current;

  useEffect(() => {
    if (!editing) return undefined;
    coverBar(true);
    return () => coverBar(false);
  }, [editing]);
  // The note stands over the dock, which has no tab bar under it.
  useEffect(() => { tell(editing ? covers + 12 - tabs : 0); return () => tell(0); }, [editing, covers, tabs, tell]);

  const open = useStable(() => {
    const d = draftOf(coach, w.x);
    key0.current = keyOf(d);
    setEd(null);
    setDraft(d);
    setHere(true);
  });
  useEffect(() => { if (startEdit) open(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const shut = () => { setEd(null); setDraft(null); };
  const shutPad = useStable(() => { if (ed) { setDraft((d) => tidy(d, ed)); setEd(null); } });
  const save = useStable(() => {
    const d = ed ? tidy(draft, ed) : draft;
    if (!d.length || keyOf(d) === key0.current) return;
    const gap = missingAt(d);
    if (gap) {
      setDraft(d);
      setEd({ ...gap, f: 'r', fresh: true });
      say(`How many reps for ${rowName(d[gap.i].k)}?`);
      return;
    }
    const names = changedLifts(d, w.x);
    shut();
    onSave(d);
    buzz(16);
    setLit(names);
  });
  const leave = useStable(() => {
    if (!editing) return false;
    if (ed) { shutPad(); return true; }
    if (dirty) setSheet('ask'); else shut();
    return true;
  });
  useImperativeHandle(ref, () => ({ leave }), [leave]);
  const cancel = useStable(() => { shutPad(); if (dirty) setSheet('ask'); else shut(); });

  // ---------- typing ----------
  const at = useStable((next) => {
    setDraft((d) => (ed && (!next || ed.i !== next.i || ed.k !== next.k || ed.f !== next.f) ? tidy(d, ed) : d));
    setEd(next);
  });
  const key = useStable((k) => {
    if (!ed) return;
    const { i, k: j, f } = ed;
    const l = draft[i];
    if (k === 'done') { at(null); return; }
    if (k === 'next') {
      const F = meet ? ['w'] : FIELDS;
      const f2 = F[F.indexOf(f) + 1];
      at(f2 ? { i, k: j, f: f2, fresh: true } : l.rows[j + 1] ? { i, k: j + 1, f: 'w', fresh: true } : null);
      return;
    }
    const r = l.rows[j];
    const plan = f === 'w' ? r.tw : f === 'r' ? r.tr : r.te;
    const want = k === 'plus' || k === 'minus' ? stepField(f, r[f] !== '' ? r[f] : plan, weightStep(coach, l.n), k === 'plus' ? 1 : -1) : keyInto(r[f], k === 'dot' ? '.' : k, ed.fresh);
    const got = fitField(f, want, r[f]);
    if (got === r[f] && got !== want) return; // a key that doesn't fit changes nothing
    setDraft(put(draft, i, j, { [f]: got }));
    setEd({ ...ed, fresh: false });
  });
  const remove = useStable((i, k) => {
    const was = ed ? tidy(draft, ed) : draft;
    const l = was[i];
    const solo = l.rows.length < 2;
    setEd(null);
    setDraft(dropRow(was, i, k));
    say(solo ? `${rowName(l.k)} removed` : `${rowName(l.k)} set ${k + 1} removed`, () => { setEd(null); setDraft((d) => d && putBack(d, l, i, k)); setLand({ at: `${i}-${k}`, n: ++lands }); });
  });
  const on = {
    box: useStable((i, k, f) => { buzz(10); at({ i, k, f, fresh: true }); }),
    good: useStable((i, k) => { setDraft((d) => put(ed ? tidy(d, ed) : d, i, k, { ok: !d[i].rows[k].ok })); }),
    hold: useStable((i, k) => {
      shutPad();
      const l = draft[i];
      const solo = l.rows.length < 2;
      ask({ at: `${i}-${k}`, title: `${rowName(l.k)} · set ${k + 1}`, label: solo ? `Remove ${rowName(l.k)}` : 'Remove set', go: () => remove(i, k) });
    }),
  };
  const ask = (hold) => { buzz(10); setSheet({ hold }); };
  // Holding a set in the finished workout: it is taken out and saved at once, with Undo.
  const holdSet = (i, k) => {
    const l = w.lifts[i];
    const solo = l.sets.length < 2;
    const only = solo && w.lifts.length < 2;
    ask({ at: `r${i}-${k}`, title: `${l.name} · ${l.sets[k].text}`, label: only ? 'Delete workout' : solo ? `Remove ${l.name}` : 'Remove set', go: () => { if (only) { onDelete(); return; } const undo = onRemove(i, k); say(solo ? `${l.name} removed` : `${l.name} set ${k + 1} removed`, () => { undo(); setLand({ at: `r${i}-${k}`, n: ++lands }); }); } });
  };

  // The row being typed in stays above the number pad, and what you came for in sight.
  const show = (i, k) => {
    const q = boxOf({ current: rows.current[`${i}-${k}`] });
    if (!q || !scroll.current || !scroll.current.scrollTo) return;
    const low = q.y + q.h - (height - covers - 16);
    const by = low > 0 ? low : Math.min(0, q.y - insets.top - 72);
    if (by) scroll.current.scrollTo({ y: Math.max(0, y.current + by), animated: !still });
  };
  useEffect(() => { if (ed) show(ed.i, ed.k); }, [ed && ed.i, ed && ed.k, covers]); // eslint-disable-line react-hooks/exhaustive-deps

  const head = editing ? headOf(coach, w.x, setsNow(draft, meet)) : w.head;
  const list = editing ? draft : null;
  const held = sheet && sheet.hold ? sheet.hold.at : '';
  const isLit = (n) => (lit && lit.names.includes(n) ? lit.n : 0);
  // One row per lift: its words, or its table. A lift taken out or added while you edit is a row too.
  const lifts = list ? list.map((l) => ({ ...(w.lifts.find((x) => x.n === l.n) || { n: l.n, k: l.k, name: rowName(l.k), sets: [], right: { text: '' } }) })) : w.lifts;
  const tableOf = (n) => table && table.find((l) => l.n === n);
  const row = ed && draft && draft[ed.i] ? draft[ed.i].rows[ed.k] : null;
  const what = row
    ? { kind: 'pad', title: `${rowName(draft[ed.i].k)} · ${meet ? 'attempt' : 'set'} ${ed.k + 1}`, fields: meet ? ['w'] : null, done: 'Done', pad: { ...row, f: ed.f }, card: { x: { n: draft[ed.i].n } }, row: { w: row.tw, r: row.tr, e: row.te, phW: row.tw || '–', phR: row.tr || '–', phE: row.te, label: ed.k + 1, done: !meet }, step: ed.f === 'w' ? num(weightStep(coach, draft[ed.i].n)) : ed.f === 'r' ? '1' : '0.5' }
    : { kind: 'own', body: <Push top={0} quiet={!dirty} off={!dirty || !(draft && draft.length)} label="Save changes" onPress={save} testID="hist-save" /> };
  return (
    <View style={{ flex: 1 }} collapsable={false}>
      <Page
        scroll={scroll}
        onScroll={(e) => { y.current = e.nativeEvent.contentOffset.y; }}
        testID="hist-workout"
        back={back}
        backID="back-History"
        onBack={onBack}
        room={editing ? covers + 24 : undefined}
        onBlank={ed ? shutPad : undefined}
        lead={editing ? <Pressable onPress={cancel} accessibilityRole="button" testID="hist-cancel-edit" style={{ height: 44, justifyContent: 'center', paddingRight: 16 }}><T c={C.soft}>Cancel</T></Pressable> : null}
        aside={editing ? null : <><Pill label="Edit" onPress={open} testID="hist-edit" /><Pill say="Workout options" onPress={() => setSheet('menu')} testID="hist-menu"><Dots /></Pill></>}
        head={
          <View style={{ marginTop: 4 }}>
            <T c={C.mute} num="proportional" testID="hist-meta">{w.meta}</T>
            <T s={28} w={800} lh={31} ls={-0.04} accessibilityRole="header" textBreakStrategy="balanced" style={{ marginTop: 4 }} testID="hist-name">{w.name}</T>
            <T c={C.soft} num="proportional" style={{ marginTop: 8 }} testID="hist-head">{head.bold ? <T w={600} num="proportional">{head.bold}</T> : null}{head.bold && head.rest ? ' · ' : ''}{head.rest}</T>
          </View>
        }
      >
        {lifts.length ? (
            <Card style={{ paddingTop: 12, paddingBottom: 4, overflow: 'hidden' }}>
              <Fold open={!editing}><Row><Label testID="hist-cap">{w.cap}</Label>{w.versus ? <T s={12} c={C.mute} num="proportional">vs last time</T> : null}</Row></Fold>
              {lifts.map((l, i) => (
                <Animated.View key={l.n} layout={still ? undefined : MOVE} exiting={still ? undefined : OUT} testID={`hl-${l.n}`} style={{ paddingVertical: 12 }}>
                  <Lit on={isLit(l.n)} />
                  {i ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0 }}><Line /></View> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                    <View style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <T s={16} w={600} num="proportional" style={{ flexShrink: 1 }}>{l.name}</T>
                      {l.record && !editing ? <Chip testID={`hist-rec-${l.n}`}>Record</Chip> : null}
                    </View>
                    {l.right.text && !editing ? <T w={600} num="proportional" c={INK[l.right.dir] || C.mute} testID={`hwc-${l.n}`}>{l.right.text}</T> : null}
                  </View>
                  <Fold open={!editing}>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4, marginTop: 4, paddingVertical: 0 }}>
                      {l.sets.map((s, k) => <SetChip key={idOf(s.src)} s={s} still={still} id={`hws-${l.n}-${k}`} held={held === `r${i}-${k}`} landAt={land && land.at === `r${i}-${k}` ? land.n : 0} onHold={meet || editing ? undefined : () => holdSet(i, k)} />)}
                    </View>
                  </Fold>
                  <Fold open={editing} bleed={8}>
                    {tableOf(l.n) ? (
                      <View style={{ paddingHorizontal: 8 }}>
                        <View style={[COLS, { height: 25, marginTop: 4 }]}>
                          <Cap style={{ width: meet ? 56 : 36 }}>{meet ? 'Attempt' : 'Set'}</Cap>
                          <Cap style={{ flex: meet ? 1 : 1.35, flexBasis: 0 }}>{unit}</Cap>
                          {meet ? <Cap style={{ width: 56 }}>Good</Cap> : <><Cap style={{ flex: 1, flexBasis: 0 }}>Reps</Cap><Cap style={{ flex: 1, flexBasis: 0 }}>RPE</Cap></>}
                        </View>
                        {tableOf(l.n).rows.map((r, k) => <EditRow key={r.id} ref={(v) => { rows.current[`${i}-${k}`] = v; }} l={tableOf(l.n)} i={i} k={k} r={r} still={still} meet={meet} ed={ed && ed.i === i && ed.k === k ? ed : null} held={held === `${i}-${k}`} landAt={land && land.at === `${i}-${k}` ? land.n : 0} on={on} />)}
                        {meet ? null : (
                          <Pressable onPressIn={() => buzz(10)} onPress={() => { const d = ed ? tidy(draft, ed) : draft; setEd(null); setDraft(d.map((x, j) => (j === i ? addRow(x) : x))); }} accessibilityRole="button" testID={`he-add-${i}`} style={{ height: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingRight: 24 }}>
                            <T w={600} c={C.soft} num="proportional">+ Add set</T>
                          </Pressable>
                        )}
                      </View>
                    ) : null}
                  </Fold>
                </Animated.View>
              ))}
            </Card>
        ) : null}
        {editing && !meet ? (
          <Animated.View style={still ? null : { animationName: { from: { opacity: 0 }, to: { opacity: 1 } }, animationDuration: 280 }}>
            <Pressable onPress={() => { shutPad(); buzz(10); setAdding(true); }} accessibilityRole="button" testID="he-lift" style={({ pressed }) => ({ minHeight: 52, marginTop: lifts.length ? 12 : 0, borderRadius: 24, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: pressed ? '#1e1e1e' : C.card })}><T w={600} c={C.soft} num="proportional">+ Add lift</T></Pressable>
          </Animated.View>
        ) : null}
        {w.scores && !editing ? <Scores rows={w.scores} /> : null}
      </Page>
      {here ? (
        <Dock up={editing} onGone={() => setHere(false)} what={what} coach={coach} unit={unit} still={still} bottom={insets.bottom} onHeight={setCovers} on={{ key, field: (f) => at({ i: ed.i, k: ed.k, f, fresh: true }), close: shutPad, del: () => remove(ed.i, ed.k) }} />
      ) : null}
      {sheet ? (
        <Pop ref={pop} label={sheet === 'menu' ? w.name : sheet === 'ask' ? 'Save your changes?' : sheet.hold.title} onClosed={() => setSheet(null)} testID={sheet === 'menu' ? 'hist-menu-sheet' : sheet === 'ask' ? 'hist-ask-sheet' : 'hist-hold-sheet'}>
          <Top title={sheet === 'menu' ? w.name : sheet === 'ask' ? 'Save your changes?' : sheet.hold.title} onClose={() => pop.current.close()} />
          {sheet === 'menu' ? <Remove label="Delete workout" onPress={() => pop.current.close(onDelete)} testID="hist-delete" />
            : sheet === 'ask' ? (
              <>
                <Push label="Save changes" off={!draft || !draft.length} onPress={() => { if (draft && draft.length) pop.current.close(save); }} testID="hist-ask-save" />
                <Quiet s={16} label="Discard changes" onPress={() => pop.current.close(shut)} style={{ marginTop: 16, height: 50, borderRadius: 25 }} testID="hist-ask-drop" />
              </>
            ) : <Remove label={sheet.hold.label} onPress={() => pop.current.close(sheet.hold.go)} testID="hist-hold-go" />}
        </Pop>
      ) : null}
      <LiftPop
        ask={adding && draft ? { title: 'Add lifts', has: draft.map((l) => l.n) } : null}
        coach={coach}
        data={coach.__data()}
        onPick={(names) => {
          setAdding(false);
          setDraft((d) => [...d, ...names.map((n) => addLift(coach, w.x, n))]);
          say(names.length > 1 ? `${names.length} lifts added` : `${rowName(names[0])} added`);
        }}
        onClose={() => setAdding(false)}
      />
    </View>
  );
});
const put = (d, i, k, patch) => d.map((l, j) => (j === i ? { ...l, rows: l.rows.map((r, m) => (m === k ? { ...r, ...patch } : r)) } : l));
const tidy = (d, { i, k }) => (d[i] && d[i].rows[k] ? put(d, i, k, settle(d[i].rows[k])) : d);

function Scores({ rows }) {
  const [open, setOpen] = useState(false);
  return (
    <Card style={{ marginTop: 12, paddingVertical: 0, overflow: 'hidden' }}>
      <FoldRow first title="DOTS and IPF GL" open={open} onPress={() => setOpen(!open)} testID="hist-scores"><Facts top={0} rows={rows} /><View style={{ height: 8 }} /></FoldRow>
    </Card>
  );
}
