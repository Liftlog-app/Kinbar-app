import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, TextInput, View, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Modal } from '../components/Modal';
import { Pop } from '../components/Pop';
import { boxOf } from '../device/box';
import { appNow } from '../device/clock';
import { buzz } from '../device/haptics';
import { Push } from '../home/parts';
import { coverBar } from '../navigation/barCover';
import { useTabSpace } from '../navigation/GlassTabBar';
import { C, T, useStable } from '../onboard/parts';
import { BAR_H, DockCtx, EDGE, FIELD, Page, SheetRows } from '../plan/parts';
import { LiftPop } from '../program/LiftPop';
import { fonts, useTheme } from '../theme';
import { HowTo, Top } from '../workout/LogSheets';
import { rowName, useStill } from '../workout/TabCards';
import { ordinal } from '../workout/edits';
import { Bar, Discard } from './Bar';
import { LiftCard, MOST, useRefs } from './Card';
import { H, Mover, STEP } from './Mover';
import { Pad } from './Pad';
import { allAuto, bareSets, readText, runEnd, sameSets, setValue, shift, textOf, typeKey, valueOf } from './numbers';

const GAP = 12;
const Plus = () => <Svg width={16} height={16} viewBox="0 0 16 16"><Path d="M8 2v12M2 8h12" stroke={C.ink} strokeWidth={2} strokeLinecap="round" /></Svg>;

// The one lift editor: a day of the plan, a routine or an empty workout, a day of your own program.
// It is the log's set table without Last and the check. An outlined box can be changed, a plain number
// is the plan's. The page around it says what a lift looks like and keeps the changes; nothing is
// saved until Update. Cancel, and the phone's Back, ask first when something changed.
//   lifts   [{ n, sets, cols: [{ f, head, edit, flip }], top: { r, text }, swap, del }]  (numbers.js)
//   page    what plan/parts.js Page needs   word  the button's   dirty, ready (default: dirty)
//   before  between the lifts and "Add lifts"   after  under it   addLabel   fixed  said when a plain number is tapped
//   ask     what the lift pop-up is asked: { add: () => ask, swap: (i) => ask }; adding: open it at once
//   risk(go)  a question before work is added
//   on      { sets(i, sets), move(from, to), remove(i), swap(i, name), add(names), flip(i) }
//   undoTo()  → what puts the lifts back as they are now
//   onSave(box), onDrop(), guard (a ref: Back asks it), say(text, undo), hush()
export function LiftEditor({ coach, data, store, lifts, page, word = 'Update', dirty, ready = dirty, before, after, addLabel = 'Add lifts', fixed, ask, adding, risk = (go) => go(), on, undoTo, onSave, onDrop, guard, say, hush, children }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tabs = useTabSpace();
  const still = useStill();
  const tell = React.useContext(DockCtx);
  const unit = coach.unit();
  const step = unit === 'kg' ? 2.5 : 5;
  const notes = ((data.profile || {}).liftNotes) || {};
  const [pad, setPad] = useState(null); // { n, k, end, f, txt, fresh, hit }
  const now = useRef(null);
  const [padH, setPadH] = useState(0);
  const [room, setRoom] = useState(0);
  const [wish, setWish] = useState(null); // what waits until the last number is in
  const [sheet, setSheet] = useState(null); // 'leave' | { menu } | { note } | { how }
  const [pick, setPick] = useState(null); // the lift pop-up: { ask, i }
  const [fresh, setFresh] = useState([]);
  const [going, setGoing] = useState(null);
  const [held, setHeld] = useState(null);
  const [drop, setDrop] = useState({ gen: 0, from: {} });
  const pop = useRef(null);
  const root = useRef(null);
  const list = useRef(null);
  const scroll = useRef(null);
  const y = useRef(0);
  const cards = useRefs();
  const rows = useRefs();
  const finger = useSharedValue({ from: 0, at: 0 });
  const out = useSharedValue(null);
  const hi = insets.top + BAR_H;
  const edge = 24;
  const type = (P) => { now.current = P; setPad(P); };
  const at = (n) => lifts.findIndex((l) => l.n === n);

  // ---------- the number pad ----------
  // Takes what was typed. Nothing, or a number that can't be, leaves it as it was.
  const take = () => {
    const P = now.current;
    now.current = null;
    const i = P ? at(P.n) : -1;
    if (i < 0 || !P.hit) return null;
    const v = readText(P.f, P.txt, unit);
    if (v === undefined) return null;
    const { sets } = lifts[i];
    if (v === valueOf(sets[P.k], P.f)) return null;
    const next = setValue(sets, P.k, P.end, P.f, v);
    on.sets(i, bareSets(next));
    return { i, sets: next };
  };
  const shut = useStable(() => {
    if (!now.current) return false;
    take();
    setPad(null);
    return true;
  });
  const open = useStable((i, k, f) => {
    if (sheet || held) return;
    Keyboard.dismiss();
    const P = now.current;
    if (P && P.n === lifts[i].n && P.k === k && P.f === f) return void shut();
    const did = take();
    const sets = did && did.i === i ? did.sets : lifts[i].sets;
    if (!sets[k]) return void setPad(null);
    type({ n: lifts[i].n, k, end: runEnd(sets, k, f), f, txt: textOf(sets[k], f), fresh: true, hit: false });
  });
  const key = useStable((name) => {
    const P = now.current;
    const i = P ? at(P.n) : -1;
    if (i < 0) return;
    if (name === 'done') return void shut();
    if (name === 'next') {
      const fields = lifts[i].cols.filter((c) => c.edit).map((c) => c.f);
      const f = fields[fields.indexOf(P.f) + 1];
      if (f) open(i, P.k, f);
      else if (lifts[i].sets[P.k + 1]) open(i, P.k + 1, fields[0]);
      else shut();
      return;
    }
    const txt = typeKey(P.f, name, P, lifts[i].sets[P.k], P.f === 'w' ? step : 1);
    if (txt !== P.txt || P.fresh) type({ ...P, txt, fresh: false, hit: P.hit || txt !== P.txt || name === 'del' });
  });
  const autoAll = () => {
    const P = now.current;
    const i = at(P.n);
    const sets = allAuto(lifts[i].sets);
    on.sets(i, bareSets(sets));
    type({ ...P, end: runEnd(sets, P.k, 'w'), txt: textOf(sets[P.k], 'w'), fresh: true, hit: false });
  };
  const bin = () => {
    const { n, k } = now.current;
    now.current = null; // what was typed goes with the set
    setPad(null);
    cut(at(n), k);
  };
  const up = !!pad;
  useEffect(() => {
    coverBar(up);
    return up ? () => coverBar(false) : undefined;
  }, [up]);
  // The room under the page stays until the pad is down again; the toast stands above it.
  useEffect(() => {
    if (up) {
      setRoom(padH ? padH + 16 : 0);
      tell(Math.max(0, padH + 12 - tabs));
      return undefined;
    }
    tell(0);
    const x = setTimeout(() => setRoom(0), 260);
    return () => clearTimeout(x);
  }, [up, padH, tell, tabs]);
  // The box you type in is never covered, and its lift's name stays in view when both fit.
  const spot = pad && `${pad.n}|${pad.k}`;
  useEffect(() => {
    if (!spot || !room) return undefined;
    let f = requestAnimationFrame(() => {
      f = requestAnimationFrame(() => {
        const r = boxOf(rows(spot), width);
        const c = boxOf(cards(spot.split('|')[0]), width);
        if (!r || !c) return;
        const low = height - padH - 12;
        const top = hi + 8;
        const end = r.y + r.h;
        let d = Math.max(0, end - low);
        if (c.y - d < top) d = end - c.y < low - top ? c.y - top : Math.max(d, Math.min(0, r.y - top));
        if (Math.abs(d) > 1) roll(d);
      });
    });
    return () => cancelAnimationFrame(f);
  }, [spot, room]); // eslint-disable-line react-hooks/exhaustive-deps
  const roll = (d, animated = !still) => scroll.current && scroll.current.scrollTo({ y: Math.max(0, y.current + d), animated });
  // What came under the tab bar comes up. Two frames later: it has its place by then.
  const show = (n) => setTimeout(() => {
    const b = boxOf(cards(n), width);
    const d = b ? b.y + b.h + GAP - (height - tabs) : 0;
    if (d > 0) roll(d);
  }, still ? 50 : 300);

  // ---------- sets ----------
  const undo = (text, go) => {
    const back = undoTo();
    go();
    say(text, () => { setFresh([]); setDrop((d) => ({ gen: d.gen + 1, from: {} })); back(); });
  };
  const cut = (i, k) => {
    const { sets } = lifts[i];
    const go = () => on.sets(i, bareSets(sets.filter((_, j) => j !== k)));
    // A set just like the one next to it comes back with one tap on Add set.
    if (sameSets(sets[k], sets[k - 1] || sets[k + 1])) go();
    else undo(`Set ${k + 1} removed`, go);
  };
  const more = (i) => risk(() => {
    const { n, sets } = lifts[i];
    if (sets.length >= MOST) return;
    on.sets(i, bareSets([...sets, sets[sets.length - 1]]));
    show(n);
  });

  // ---------- lifts ----------
  const move = (from, to) => {
    undo(`${rowName(lifts[from].n)} is now ${ordinal(to + 1)}`, () => on.move(from, to));
  };
  const remove = (i) => {
    const { n } = lifts[i];
    const go = () => { setGoing(null); undo(`${rowName(n)} removed`, () => on.remove(i)); };
    if (still) return go();
    setGoing(n);
    return setTimeout(go, 120);
  };
  const picked = (v) => {
    const { i } = pick;
    setPick(null);
    if (i == null) {
      const names = v.filter((n) => at(n) < 0);
      if (!names.length) return;
      risk(() => {
        setFresh(names);
        undo(names.length > 1 ? `${names.length} lifts added` : `${rowName(names[0])} added`, () => on.add(names));
        show(names[names.length - 1]);
      });
      return;
    }
    if (v === lifts[i].n || at(v) >= 0) return;
    setFresh([v]);
    undo(`${rowName(v)} instead of ${rowName(lifts[i].n)}`, () => on.swap(i, v));
  };
  const openAdd = () => { shut(); Keyboard.dismiss(); setPick({ ask: ask.add() }); };
  useEffect(() => {
    if (!adding) return undefined;
    const x = setTimeout(openAdd, still ? 0 : 460);
    return () => clearTimeout(x);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- holding a lift ----------
  const quiet = useRef(0); // letting go is not a tap
  const grab = useStable((i, inY) => {
    shut();
    Keyboard.dismiss();
    hush();
    const o = boxOf(root, width) || { y: 0 };
    const tops = lifts.map((l) => { const b = boxOf(cards(l.n), width); return b ? b.y - o.y : 0; });
    buzz(10);
    out.set(null);
    setHeld({ i, y0: tops[i] + inY, tops });
  });
  const end = useStable((ok) => {
    const h = held;
    if (!h) return;
    quiet.current = appNow();
    const s = out.get() || { to: h.i, base: h.y0 - h.i * STEP - H / 2, y: h.y0 };
    const to = ok ? s.to : h.i;
    const o = boxOf(root, width);
    const l = boxOf(list, width);
    setHeld(null);
    setFresh([]);
    // The lift opens again where you let go of it, and the others from the lines they were.
    const from = {};
    if (o && l) {
      const order = shift(lifts, h.i, to);
      const tall = order.map((x) => (boxOf(cards(x.n), width) || { h: 0 }).h);
      const tops = tall.map((_, j) => l.y - o.y + tall.slice(0, j).reduce((a, v) => a + v + GAP, 0));
      const want = Math.max(hi + 8, Math.min(height - tabs - 160, s.y - H / 2));
      const d = Math.max(-y.current, tops[to] - want);
      const line = (j) => (j === to ? s.y - H / 2 : s.base + j * STEP);
      order.forEach((x, j) => { from[x.n] = { y: Math.max(-240, Math.min(240, line(j) - (tops[j] - d))), held: j === to }; });
      if (Math.abs(d) > 1) roll(d, false);
    }
    setDrop((g) => ({ gen: g.gen + 1, from }));
    if (to === h.i) return;
    buzz(16);
    move(h.i, to);
  });
  const drag = useMemo(() => ({ grab, end, finger }), [grab, end, finger]);
  // A number still in the pad goes into the draft first, and the button works on that draft.
  const doing = { less: (i) => cut(i, lifts[i].sets.length - 1), more, flip: (i) => on.flip(i) };
  const next = (op, i) => { if (shut()) setWish({ op, i }); else doing[op](i); };
  const tap = (go) => (...a) => { if (!held && appNow() - quiet.current > 60) go(...a); };
  const ops = {
    cell: useStable(tap(open)),
    name: useStable(tap((i) => { shut(); setSheet({ how: lifts[i].n }); })),
    menu: useStable(tap((i) => { shut(); setSheet({ menu: lifts[i].n }); })),
    less: useStable(tap((i) => next('less', i))),
    more: useStable(tap((i) => next('more', i))),
    flip: useStable(tap((i) => next('flip', i))),
    plain: useStable(tap(() => { if (!shut() && fixed) say(fixed); })),
    move: useStable((a, b) => { setDrop((d) => ({ gen: d.gen + 1, from: {} })); move(a, b); }),
  };
  const calls = useRef(ops).current;

  // ---------- Cancel and Update ----------
  const leave = useStable(() => { shut(); setWish({ leave: true }); return true; });
  const save = useStable((box) => { shut(); setWish({ save: box || true }); });
  // Once the last number typed is in the draft.
  useEffect(() => {
    if (!wish) return;
    setWish(null);
    if (wish.op) doing[wish.op](wish.i);
    else if (wish.save) { if (ready) onSave(wish.save === true ? null : wish.save); }
    else if (dirty) setSheet('leave');
    else onDrop();
  }, [wish]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    guard.current = leave;
    return () => { if (guard.current === leave) guard.current = null; };
  }, [guard, leave]);

  const P = pad && lifts.find((l) => l.n === pad.n);
  const S = P && P.sets[pad.k];
  const live = S && (pad.f === 'w' && !pad.fresh && pad.txt !== '' ? +pad.txt : valueOf(S, pad.f));
  const mine = S && pad.f === 'w' && pad.fresh && S.kg != null && S.kg !== S.auto ? S.auto || 'Not set' : null;
  const menu = sheet && sheet.menu && lifts.find((l) => l.n === sheet.menu);
  const shutSheet = (s) => () => setSheet((x) => (x === s ? null : x));
  const note = (n, text) => store.putProfile({ liftNotes: { ...notes, [n]: text } });
  return (
    <View ref={root} style={{ flex: 1 }} collapsable={false}>
      <Page {...page} bar={<Bar word={word} ready={ready || !!(pad && pad.hit)} onCancel={leave} onSave={save} />} scroll={scroll} onScroll={(e) => { y.current = e.nativeEvent.contentOffset.y; }} room={room || undefined} onBlank={shut}>
        <View ref={list} collapsable={false} testID="edit-lifts" style={{ gap: GAP }}>
          {lifts.map((l, i) => {
            const mark = pad && pad.n === l.n ? pad : null;
            return (
              <LiftCard
                key={`${drop.gen}|${l.n}`}
                sig={JSON.stringify([i, lifts.length, l, notes[l.n], still, going === l.n, fresh.includes(l.n)])}
                coach={coach}
                l={l}
                i={i}
                n={lifts.length}
                note={notes[l.n]}
                pad={mark}
                on={calls}
                drag={drag}
                cardRef={cards(l.n)}
                rows={rows}
                still={still}
                from={drop.from[l.n]}
                fresh={fresh.includes(l.n)}
                going={going === l.n}
              />
            );
          })}
        </View>
        <View style={{ gap: GAP, marginTop: lifts.length ? GAP : 0 }}>
          {before}
          <Push top={0} h={44} s={14} lime={false} icon={<Plus />} label={addLabel} onPress={openAdd} testID="edit-add" />
          {after}
        </View>
      </Page>
      {held ? <Mover coach={coach} names={lifts.map((l) => l.n)} held={held} finger={finger} out={out} clip={hi} hi={hi + 4} lo={height - tabs - 4} pad={edge} still={still} /> : null}
      <Pad at={pad} name={pad ? pad.n : ''} live={live} auto={mine} many={!!P && P.sets.length > 1} coach={coach} step={!pad ? 1 : pad.f === 'w' ? step : pad.f === 'p' ? 2.5 : pad.f === 'r' ? 1 : 0.5} onKey={key} onAuto={autoAll} onBin={bin} onSize={setPadH} />
      <LiftPop ask={pick && pick.ask} coach={coach} data={data} onPick={picked} onClose={() => setPick(null)} />
      {menu ? (
        <Pop ref={pop} label={rowName(menu.n)} onClosed={shutSheet(sheet)} testID="edit-menu">
          <Top title={rowName(menu.n)} onClose={() => pop.current.close()} />
          <SheetRows
            rows={[
              ...(menu.swap ? [['Swap', () => pop.current.close(() => { const i = at(menu.n); setPick({ i, ask: ask.swap(i) }); }), 'edit-swap']] : []),
              [notes[menu.n] ? 'Edit note' : 'Add note', () => pop.current.close(() => setSheet({ note: menu.n })), 'edit-note'],
              ...(menu.del ? [['Remove', () => pop.current.close(() => remove(at(menu.n))), 'edit-remove', true]] : []),
            ]}
          />
        </Pop>
      ) : null}
      {sheet && sheet.note ? <Note name={sheet.note} text={notes[sheet.note] || ''} onSave={(v) => note(sheet.note, v)} onClosed={shutSheet(sheet)} /> : null}
      {sheet && sheet.how ? (
        <Modal visible transparent animationType="none" onRequestClose={() => pop.current && pop.current.close()} statusBarTranslucent navigationBarTranslucent>
          <GestureHandlerRootView style={{ flex: 1 }}>
            <HowTo ref={pop} coach={coach} name={sheet.how} unit={unit} note={notes[sheet.how] || ''} onNote={(v) => note(sheet.how, v)} onClosed={shutSheet(sheet)} />
          </GestureHandlerRootView>
        </Modal>
      ) : null}
      {sheet === 'leave' ? <Discard onDiscard={() => { hush(); onDrop(); }} onClosed={shutSheet('leave')} /> : null}
      {children}
    </View>
  );
}

// Your own words on a lift. They belong to the lift, not to this day, so they are saved right away.
function Note({ name, text, onSave, onClosed }) {
  const t = useTheme();
  const pop = useRef(null);
  const [v, setV] = useState(text);
  const [keys, setKeys] = useState(0);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', (e) => setKeys((e.endCoordinates && e.endCoordinates.height) || 0));
    const b = Keyboard.addListener('keyboardDidHide', () => setKeys(0));
    return () => { a.remove(); b.remove(); };
  }, []);
  const done = () => { Keyboard.dismiss(); if (v.trim() !== text) onSave(v.trim()); pop.current.close(); };
  return (
    <Pop ref={pop} label={name} padBottom={keys ? keys + 12 : 24} onClosed={onClosed} testID="edit-note-sheet">
      <Top title={rowName(name)} onClose={() => { Keyboard.dismiss(); pop.current.close(); }} />
      <T c={C.soft} style={{ marginTop: 4 }}>Your note</T>
      <TextInput value={v} onChangeText={setV} autoFocus maxLength={200} placeholder="What to remember on this lift" placeholderTextColor={C.mute} returnKeyType="done" onSubmitEditing={done} selectionColor={C.lime} maxFontSizeMultiplier={1.3} accessibilityLabel="Your note" testID="edit-note-input" style={[{ height: 48, marginTop: 8, borderRadius: 16, borderWidth: 1, borderColor: EDGE, backgroundColor: FIELD, color: C.ink, fontSize: 16, paddingHorizontal: 16, paddingVertical: 0 }, t.fontsLoaded ? { fontFamily: fonts.medium } : null]} />
      <Push label="Save note" onPress={done} testID="edit-note-save" />
    </Pop>
  );
}
