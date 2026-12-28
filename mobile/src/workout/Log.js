import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { Chalk, DUST_MS, makeDust } from '../components/Chalk';
import { useReducedMotion } from '../device/motion';
import { C, EASE, T, useStable } from '../onboard/parts';
import { LIFTS_OF, half, heaviest } from '../home/lifts';
import { counts } from '../coach/maxes';
import { maxCheck, planMax } from '../program/builder';
import { LiftPop, swapAsk } from '../program/LiftPop';
import { liveText } from './logic';
import { opAdd, opRemove, opSwap, opTarget } from './edits';
import { setBest, weightStep } from './focusLog';
import { restView, useRestState } from './rest';
import { fxOf, moved, num, readRows, setName, verdict, withFx, writeRows } from './logCard';
import { logModel, saveLog } from './logModel';
import { noteFor } from './notes';
import { FocusList } from './FocusList';
import { LogDock } from './LogDock';
import { fitField, keyInto, rpeOk, stepField } from './pad';
import { HowTo, RemoveSheet } from './LogSheets';
import { setFocusProgress } from './nav';
import { lastOf } from './sumModel';

const KEEP = ['ex', 'miss', 'fx', 'ed'];

// The running workout (the interactive design's #log): the lifts, each set, the rest timer and the
// number pad. Every change is saved to the session as it happens, so there is nothing to lose.
export const Log = React.forwardRef(function Log({ coach, store, id, name, over, rest, now, intro, landing, dockRef, cellRef, onLeave, onFinish }, ref) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const still = useReducedMotion() || globalThis.__kinbarMotion === false;
  // Ended: it stands still as it was, under the summary that comes over it.
  const last = useRef(null);
  // Working the day out reads every workout you have, so it is done once per change, not per look.
  const made = useRef({});
  const model = () => {
    const data = coach.__data();
    const view = coach.__view();
    const c = made.current;
    // The coach wraps the data anew each time it gets it, so what is inside is compared.
    if (c.sessions !== data.sessions || c.profile !== data.profile || c.id !== id || c.date !== view.date || c.k !== view.k) made.current = { sessions: data.sessions, profile: data.profile, id, date: view.date, k: view.k, m: logModel(coach, id) };
    return made.current.m;
  };
  const m = over && last.current ? last.current : (last.current = model());
  const live = !!(m.doc && m.doc.live);
  const unit = coach.unit();
  const u = m.up;
  useEffect(() => {
    if (!over) setFocusProgress(live ? { id, done: m.done, total: m.sets } : null); // for the mini bar
  }, [over, live, id, m.done, m.sets]);
  const [pad, setPadState] = useState(null); // { i, k, f, fresh, w, r, e, was }
  const padRef = useRef(null);
  const setPad = (p) => { padRef.current = p; setPadState(p); };
  const [shut, setShut] = useState({}); // finished lifts you folded away yourself: none folds on its own
  const hits = useRef({}); // starts a tick or a card's dip with the tap, before anything is drawn
  const [sure, setSure] = useState(false);
  const [just, setJust] = useState(null); // the set just logged: { n, k, v: { name, text, tone } }
  const [marks, setMarks] = useState({}); // what moves next, by lift
  const [toast, setToast] = useState(null);
  const [held, setHeld] = useState(null); // the set you held: { i, k }
  const [how, setHow] = useState(null); // the lift whose how-to is open
  const [swapI, setSwapI] = useState(null);
  const [adding, setAdding] = useState(false);
  const [cover, setCover] = useState(130); // the dock's height
  const [padRoom, setPadRoom] = useState(130); // and how much room the list leaves for it
  const jobs = useRef({});
  const later = (k, ms, fn) => { clearTimeout(jobs.current[k]); jobs.current[k] = setTimeout(fn, ms); };
  useEffect(() => () => { for (const h of Object.values(jobs.current)) clearTimeout(h); }, []);
  const ids = useRef(1);
  const tapped = useRef(0);

  const say = (text, undo) => {
    setToast({ id: ++ids.current, text, undo });
    later('toast', undo ? 5000 : 1600, () => setToast(null));
  };
  const hush = () => { clearTimeout(jobs.current.toast); setToast(null); };
  const mark = (n, p) => setMarks((a) => ({ ...a, [n]: { ...a[n], ...p } }));

  // ---------- saving ----------
  const cur = () => store.get().sessions[id];
  const look = () => { coach.set({ data: store.get() }); return model(); };
  const save = (next, sets) => saveLog(store, coach, id, next, sets, now());
  // Undo puts the session back as it was, unless a set was logged after it.
  const undoTo = (was, then) => () => {
    hush();
    const c = cur();
    if (!c || !c.live) return;
    const n = (d) => Object.values(d.ex || {}).flat().length + Object.values(d.miss || {}).flat().length;
    if (n(c) > n(was)) { say('Already logged'); return; }
    if (padRef.current) setPad(null);
    const next = { ...c };
    for (const f of KEEP) { if (was[f]) next[f] = was[f]; else delete next[f]; }
    save(next, true);
    if (then) then();
  };
  // The weights that moved by themselves land in the table, and one line names the new one.
  const tell = (n, before, after) => {
    const a = before.cards.find((c) => c.x.n === n);
    const b = after.cards.find((c) => c.x.n === n);
    const t = moved(a, b, unit);
    if (!t) return;
    mark(n, { land: { id: ++ids.current, ks: t.ks, wait: 220, knock: 16 } });
    const R = rest.get();
    if (restView(R, now()).running && R.i === b.i) rest.patch({ why: t.text });
    else say(t.text);
  };

  // ---------- one set ----------
  const put = (i, k, set, keepTyped) => {
    const c = look().cards[i];
    const n = c.x.n;
    const doc = cur();
    const rows = readRows(doc, n);
    if (set) rows[k] = set; else delete rows[k];
    let next = writeRows(doc, n, rows);
    const typed = { ...(fxOf(next, n).typed || {}) };
    if (keepTyped) typed[k] = keepTyped; else delete typed[k];
    next = withFx(next, n, { typed });
    save(next, true);
  };
  // v: { w, r, e } as typed ('' = as suggested).
  function log(i, k, v, was) {
    const before = look();
    const c = before.cards[i];
    const row = c && c.rows[k];
    if (!row) return;
    const w = v.w !== '' ? v.w : row.phW;
    const r = v.r !== '' ? v.r : /^\d+$/.test(row.phR) ? row.phR : '';
    if (w === '' || r === '') {
      const f = w === '' ? 'w' : 'r';
      buzz(10);
      openPad(i, k, f);
      say(f === 'w' ? `Enter a weight first (0 for body weight)` : 'Add reps first');
      return;
    }
    const n = c.x.n;
    const miss = +r === 0;
    const typedE = miss ? '' : rpeOk(v.e);
    const fresh = !row.done;
    const e = typedE || rpeOk(row.phE);
    const set = miss ? { w: +w, r: 0, miss: true } : { w: +w, r: parseInt(r, 10), ...(e ? { e: +e } : {}), ...(coach.repsFor(c.x, 0) ? { t: +row.phE || coach.rpeFor(c.x) } : {}) };
    const v0 = said(c, row, set, typedE);
    // Felt and seen first: saving and drawing the set takes a moment, and must not hold these back.
    const full = c.rows.every((x) => x.done || x.k === k);
    if (fresh) {
      const pop = hits.current[`${i}|${k}`];
      const dip = hits.current[`card|${i}`];
      if (v0.record && !still) strike(); else buzz(full ? 48 : 30);
      if (pop) pop(miss);
      if (full && dip && !still) dip();
    } else buzz(10);
    setPad(null);
    setSure(false);
    hush();
    put(i, k, set);
    const after = look();
    const all = !after.up;
    if (fresh) {
      setJust({ n, k, v: v0.v });
      if (all) rest.stop();
      else if (coach.tm().auto) rest.afterSet(coach, i, k, miss ? 10 : typedE, c.x);
      else rest.stop();
      if (miss && coach.tm().auto && coach.tm().adapt && !all) rest.patch({ why: 'Longer rest after a miss.' });
    } else {
      if (just && just.n === n && just.k === k) setJust({ n, k, v: v0.v });
      if (typedE || miss) rest.readapt(coach, i, k, miss ? 10 : typedE);
    }
    tell(n, was || before, after);
    if (!fresh) return;
    if (v0.record && !still) {
      quietTill.current = now() + 1000;
      later('see', 1100, () => see());
      blast(i, k);
    }
  }
  // What the dock says about it. record: the heaviest this lifter has ever lifted.
  function said(c, row, set, typedE) {
    const n = c.x.n;
    const name = setName(row);
    const out = (text, tone, record) => ({ v: { name, text, tone }, record });
    if (!set.miss) {
      const label = LIFTS_OF[n];
      const data = store.get();
      const mine = label && ((data.profile || {}).maxes || {})[label];
      if (label) {
        const today = readRows(cur(), n).filter((s, j) => s && !s.miss && j !== row.k).map((s) => +s.w);
        const old = heaviest(coach, label, id);
        const best = Math.max(old ? old.w : 0, +mine || 0);
        if (best > 0 && set.w > Math.max(best, ...today)) return out(`Heaviest ever · ${num(set.w)} ${unit}`, 'gain', true);
        const max = planMax(coach, n);
        const ok = maxCheck(coach, n);
        if (max && set.e && counts(set) && !(ok && !ok.ok) && coach.estSet(set) > max * 1.005) return out(`New best · max ${num(half(coach.estSet(set)))} ${unit}`, 'gain');
      } else {
        const earlier = readRows(cur(), n).filter((s, j) => s && !s.miss && j !== row.k);
        if (setBest(coach, data, id, n, coach.__view().date, { ...set, e: typedE }, earlier)) return out('New best', 'gain');
      }
    }
    return { v: { name, ...verdict(row, { ...set, e: typedE }, unit) } };
  }
  function unlog(i, k) {
    const c = look().cards[i];
    const row = c && c.rows[k];
    if (!row || !row.done) return;
    buzz(10);
    const before = look();
    put(i, k, null);
    // Your numbers stay in the boxes. Compared with what is suggested now that the set is out.
    const open = look().cards[i].rows[k];
    const typed = {};
    if (row.w !== open.phW) typed.w = row.w;
    if (!row.miss && row.r !== open.phR) typed.r = row.r;
    if (!row.miss && row.e && row.e !== open.phE) typed.e = row.e;
    if (Object.keys(typed).length) put(i, k, null, typed);
    if (just && just.n === c.x.n && just.k === k) setJust(null);
    const R = rest.get();
    if (R.i === i && R.k === k) rest.stop();
    setSure(false);
    say(`${setName(row)} unlogged`);
    const t = moved(before.cards[i], look().cards[i], unit);
    if (t) mark(c.x.n, { land: { id: ++ids.current, ks: t.ks, wait: 220, knock: 16 } });
  }

  // ---------- the number pad ----------
  function openPad(i, k, f) {
    const p = padRef.current;
    if (p && (p.i !== i || p.k !== k)) commit();
    const at = padRef.current;
    if (at) { setPad({ ...at, f, fresh: true }); return; }
    const c = look().cards[i];
    const row = c && c.rows[k];
    if (!row) return;
    const v = { w: row.w !== '' ? row.w : row.phW, r: row.r !== '' ? row.r : /^\d+$/.test(row.phR) ? row.phR : '', e: row.miss ? '' : row.e };
    setPad({ i, k, f, fresh: true, ...v, was: v });
  }
  const typed = (p) => ({ w: p.w === p.was.w && !p.hand ? '' : p.w, r: p.r === p.was.r && p.r !== '0' ? '' : p.r, e: p.e });
  // Closing the pad keeps what you typed. An empty box goes back to the suggestion.
  function commit() {
    const p = padRef.current;
    if (!p) return;
    const before = look();
    const row = before.cards[p.i] && before.cards[p.i].rows[p.k];
    setPad(null);
    if (!row || (p.w === p.was.w && p.r === p.was.r && p.e === p.was.e)) return;
    if (row.done) {
      const w = p.w !== '' ? p.w : row.w;
      const r = p.r !== '' ? p.r : row.miss ? '0' : row.r;
      log(p.i, p.k, { w, r, e: rpeOk(p.e) || (p.e === '' ? '' : row.e) });
      return;
    }
    const old = fxOf(cur(), before.cards[p.i].x.n).typed || {};
    const t = { ...(old[p.k] || {}) };
    for (const f of ['w', 'r', 'e']) {
      if (p[f] === p.was[f]) continue;
      const v = f === 'e' ? rpeOk(p.e) : p[f] === '' ? '' : num(p[f]);
      if (v === '') delete t[f]; else t[f] = v;
    }
    const n = before.cards[p.i].x.n;
    save(withFx(cur(), n, { typed: { ...old, [p.k]: Object.keys(t).length ? t : undefined } }), false);
    tell(n, before, look());
  }
  const keyPress = useStable((k) => {
    const p = padRef.current;
    if (!p) return;
    const c = look().cards[p.i];
    const row = c && c.rows[p.k];
    if (!row) return;
    if (k === 'done') { log(p.i, p.k, row.done ? { w: p.w || row.w, r: p.r || (row.miss ? '0' : row.r), e: p.e } : typed(p)); return; }
    if (k === 'next') {
      const at = ['w', 'r', 'e'].indexOf(p.f);
      if (at < 2) setPad({ ...p, f: ['w', 'r', 'e'][at + 1], fresh: true });
      else if (c.rows[p.k + 1]) openPad(p.i, p.k + 1, 'w');
      else commit();
      return;
    }
    const plan = p.f === 'w' ? row.phW : p.f === 'r' ? row.phR : row.phE;
    const want = k === 'plus' || k === 'minus' ? stepField(p.f, p[p.f] !== '' ? p[p.f] : plan, weightStep(coach, c.x.n), k === 'plus' ? 1 : -1) : keyInto(p[p.f], k === 'dot' ? '.' : k, p.fresh);
    const got = fitField(p.f, want, p[p.f]);
    if (got === p[p.f] && got !== want) return; // a key that doesn't fit changes nothing
    setPad({ ...p, [p.f]: got, fresh: false, ...(p.f === 'w' ? { hand: true } : null) });
  });
  const close = useStable(commit);
  // What you typed is kept when the app goes away or the log closes.
  useEffect(() => {
    const s = AppState.addEventListener('change', (x) => x === 'background' && close());
    return () => { s.remove(); close(); };
  }, [close]);

  // ---------- sets and lifts ----------
  // Take a set out, or its whole lift when it is the only one.
  function remove(i, k) {
    const before = look();
    const c = before.cards[i];
    const row = c && c.rows[k];
    if (!row) return;
    setPad(null);
    setSure(false);
    const n = c.x.n;
    const doc = cur();
    const was = doc;
    const solo = c.rows.length < 2;
    const only = solo && before.on.length < 2;
    const shift = (o) => Object.fromEntries(Object.entries(o || {}).filter(([j]) => +j !== k).map(([j, v]) => [+j > k ? +j - 1 : +j, v]));
    let next;
    if (solo) {
      next = withFx(writeRows(doc, n, []), n, { typed: null, ...(only ? {} : { x: null, pr: null, bo: null, dl: null, up: null, nt: null }) });
      if (!only) next = { ...next, ed: { list: opRemove(before.list(), i) } };
    } else {
      const rows = readRows(doc, n);
      rows.splice(k, 1);
      const f = fxOf(doc, n);
      const p = { typed: shift(f.typed) };
      for (const s of ['pr', 'bo']) if (f[s] && f[s].k !== k) p[s] = { ...f[s], k: f[s].k - (f[s].k > k ? 1 : 0) };
      let ed = null;
      if (f.pr && f.pr.k === k) p.pr = null;
      else if (f.bo && f.bo.k === k) p.bo = null;
      else if (row.tag === 'Top') p.nt = 1;
      else if (f.x > 0 || c.dl || c.x.sets < 2) p.x = (f.x || 0) - 1;
      else ed = { list: opTarget(before.list(), i, 'sets', c.x.sets - 1) };
      next = withFx(writeRows(doc, n, rows), n, p);
      if (ed) next = { ...next, ed };
    }
    save(next, true);
    const R = rest.get();
    if (solo ? R.i === i : R.i === i && R.k === k) rest.stop();
    else if (R.i > i && solo && !only) rest.patch({ i: R.i - 1 });
    else if (R.i === i && R.k > k) rest.patch({ k: R.k - 1 });
    const j = just;
    if (j && j.n === n) setJust(solo || j.k === k ? null : j.k > k ? { ...j, k: j.k - 1 } : j);
    if (!look().up) rest.stop();
    say(only ? 'Set cleared' : solo ? `${n} removed` : `${setName(row)} removed`, undoTo(was, () => { setJust(j); if (!solo) mark(n, { land: { id: ++ids.current, ks: [k], wait: 280, knock: 16 } }); }));
  }
  function add(i) {
    commit();
    const n = look().cards[i].x.n;
    const doc = cur();
    save(withFx(doc, n, { x: (fxOf(doc, n).x || 0) + 1 }), false);
    setShut((o) => ({ ...o, [n]: false }));
  }
  function swap(i, to) {
    setSwapI(null);
    const before = look();
    const c = before.cards[i];
    if (!c || !to || to === c.x.n) return;
    const n = c.x.n;
    const was = cur();
    // The sets you've done stay in the card; what you hadn't done yet is suggested again.
    const f = fxOf(was, n);
    let next = withFx(writeRows(withFx(was, n, { typed: null, up: null, dl: null, pr: null, bo: null, nt: null, x: null }), n, []), n, { sore: f.sore });
    next = withFx(writeRows(next, to, readRows(was, n)), to, { x: f.x || null });
    next = { ...next, ed: { list: opSwap(before.list(), i, to) } };
    save(next, true);
    if (just && just.n === n) setJust({ ...just, n: to });
    const back = to === (c.x.orig || c.x.tfrom);
    say(back ? `Back to ${to}` : `${to} for today`, back ? undefined : undoTo(was, () => setJust(just)));
  }
  function addLifts(names) {
    setAdding(false);
    const list = (Array.isArray(names) ? names : [names]).filter((n) => n && !look().plan.some((x) => x.n === n));
    if (!list.length) return;
    const b = look();
    const at = b.up ? b.up.c.i : b.cards.length - 1;
    save({ ...cur(), ed: { list: opAdd(b.list(), at, list) } }, false);
    const R = rest.get();
    if (R.i > at) rest.patch({ i: R.i + list.length });
    say(list.length > 1 ? `${list.length} lifts added` : `${list[0]} added`);
  }
  // The button on a lift's note, with Undo.
  function act(i, note) {
    commit();
    if (note.a === 'swap') { setSwapI(i); return; }
    const b = look();
    const c = b.cards[i];
    const n = c.x.n;
    const was = cur();
    const set = (key, p, msg, k) => {
      save(withFx(was, key, p), false);
      const to = look().cards.find((x) => x.x.n === key) || look().cards[i];
      const at = k != null ? k : to && !to.skipped ? to.rows.findIndex((r) => !r.done) : -1;
      if (to && at >= 0) mark(to.x.n, { land: { id: ++ids.current, ks: [at], wait: 0, knock: k != null ? 30 : 16 } });
      setShut((o) => ({ ...o, [n]: false }));
      say(msg, undoTo(was));
      later('see', 60, () => see(to && at >= 0 ? { i: to.i, k: at } : null));
    };
    if (note.a === 'plan') { const p = c.x.porig || n; set(p, { sore: 1 }, c.skipped ? `${n} is back in` : `${p} as planned`); return; }
    const k = c.rows.length;
    if (note.a === 'pr') set(n, { pr: { k, w: note.w } }, 'PR single added', k);
    else if (note.a === 'back') {
      const l = [...c.rows].reverse().find((r) => !r.tag) || c.rows[0];
      set(n, { bo: { k, w: +l.tw > 0 ? coach.roundW(+l.tw * 0.82, n) : '', r: (parseInt(l.phR, 10) || 8) + 3 } }, 'Back-off set added', k);
    } else if (note.a === 'deload') set(n, { dl: 1, typed: null, x: null }, `${n} deloaded today`);
    else if (note.a === 'up') set(n, { up: note.w }, `${n} up ${num(note.w)} ${unit}`);
  }
  function undoDeload(i) {
    const c = look().cards[i];
    const was = cur();
    // In a week you ease back into, every lift starts deloaded: no is an answer too.
    const from = c.rows.filter((r) => r.done).length;
    save(withFx(was, c.x.n, { dl: fxOf(was, c.x.n).dl ? null : false, typed: null, from }), false);
    if (look().cards[i].dl) save(withFx(cur(), c.x.n, { dl: false }), false);
    setHow(null);
    say(`${c.x.n} as planned`, undoTo(was));
  }

  function finish() {
    commit();
    const b = look();
    if (!b.done) { setSure(false); say('Log a set first, or close it with the X'); return; }
    if (b.up && !sure) {
      buzz(10);
      setSure(true);
      later('sure', 4000, () => setSure(false));
      return;
    }
    clearTimeout(jobs.current.sure);
    setSure(false);
    hush();
    onFinish();
  }
  function hold(i, k) {
    commit();
    const b = look();
    const c = b.cards[i];
    if (!c || !c.rows[k]) return;
    if (c.rows.length < 2 && b.on.length < 2 && !c.rows[k].done) { say('A workout needs at least one set'); return; }
    buzz(10);
    hush();
    setHeld({ i, k });
  }

  // ---------- keeping the set that is up in view ----------
  const scroll = useRef(null);
  const area = useRef(null);
  const top = useRef(0);
  const quietTill = useRef(0);
  const rowsAt = useRef({});
  const cardsAt = useRef({});
  const keepRef = (at) => {
    const made = {};
    return (k) => made[k] || (made[k] = (el) => { if (el) at.current[k] = el; else delete at.current[k]; });
  };
  const rowRef = useMemo(() => keepRef(rowsAt), []);
  const liftRef = useMemo(() => keepRef(cardsAt), []);
  const see = useStable((to) => {
    if (!scroll.current || now() < quietTill.current) return;
    const at = to || padRef.current || (look().up && { i: look().up.c.i, k: look().up.r.k });
    if (!at) { scroll.current.scrollToEnd({ animated: !still }); return; }
    const g = boxOf(area, width);
    const a = boxOf({ current: rowsAt.current[`${at.i}|${at.k}`] }, width);
    const h = boxOf({ current: cardsAt.current[at.i] }, width);
    if (!g || !a || !h) return;
    const end = g.y + g.h - cover - 12;
    let d = 0;
    if (a.y + a.h > end) d = a.y + a.h - end + (padRef.current ? 0 : 44);
    if (h.y - d < g.y + 12 && a.y + a.h - (h.y - g.y - 12) < end) d = h.y - g.y - 12;
    else if (a.y - d < g.y + 12) d = a.y - g.y - 12;
    if (Math.abs(d) > 1) scroll.current.scrollTo({ y: Math.max(0, top.current + d), animated: !still && settled.current });
  });
  const upAt = u ? `${u.c.x.n}|${u.r.k}` : '';
  const padAt = pad ? `${pad.i}|${pad.k}` : '';
  // Opened again halfway: it stands at the next set from the start. A new one starts at the top.
  const seen = useRef(false);
  const settled = useRef(false);
  useEffect(() => {
    const h = setTimeout(() => { settled.current = true; }, 500);
    return () => clearTimeout(h);
  }, []);
  useEffect(() => {
    if (!seen.current) { seen.current = true; if (!m.done) return undefined; }
    const h = setTimeout(() => see(), 30);
    return () => clearTimeout(h);
  }, [upAt, padAt, cover, see]);
  // Room under the list grows at once and shrinks after the dock has come down.
  useEffect(() => {
    if (cover >= padRoom) { setPadRoom(cover); return undefined; }
    const h = setTimeout(() => setPadRoom(cover), 320);
    return () => clearTimeout(h);
  }, [cover]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- the heaviest ever ----------
  const [dust, setDust] = useState(null);
  const dustT = useSharedValue(0);
  const shake = useSharedValue(1);
  const jolt = useAnimatedStyle(() => {
    const t = shake.get();
    const s = 9 * (1 - t) ** 2;
    return { transform: [{ translateX: t < 1 ? s * 0.5 * Math.sin(t * 46) : 0 }, { translateY: t < 1 ? s * Math.cos(t * 36) : 0 }] };
  });
  const strike = () => {
    buzz([70, 40, 35]);
    shake.set(0);
    shake.set(withTiming(1, { duration: 420, easing: Easing.linear }));
  };
  const puff = () => {
    dustT.set(0);
    dustT.set(withTiming(1, { duration: DUST_MS, easing: Easing.linear }));
  };
  function blast(i, k) {
    const b = boxOf({ current: rowsAt.current[`${i}|${k}`] }, width);
    // The weight's box: after the set number and last time.
    const side = 8 + (width <= 380 ? 28 + 44 + 8 : 30 + 48 + 12);
    const w = b ? ((b.w - side - 36 - 8 - 18) * 1.35) / 3.35 : 0;
    if (b) setDust({ id: ++ids.current, d: makeDust(b.x + side + w / 2, b.y + 30, w / 2, 'home') });
    requestAnimationFrame(() => requestAnimationFrame(puff));
    later('dust', DUST_MS + 100, () => setDust(null));
  }

  // ---------- back ----------
  useImperativeHandle(ref, () => ({
    // True when Back was used up by something on top of the log.
    back() {
      if (held || how != null) { if (sheet.current) sheet.current.close(); return true; }
      if (padRef.current) { commit(); return true; }
      return false;
    },
    finish: onFinish,
  }));
  const sheet = useRef(null);

  // ---------- drawing ----------
  const R = useRestState(rest);
  const view = restView(R, now());
  const notes = ((coach.__data().profile || {}).liftNotes) || {};
  const lastText = (n, rows) => {
    const l = lastOf(coach, coach.__view().k, n, id, coach.__view().date);
    const st = l && l.sets ? l.sets.filter((s) => +s.r > 0) : [];
    return rows.map((r) => { const s = r.tag === 'PR' ? null : st[r.k]; return s ? `${+s.w ? `${num(s.w)}×` : ''}${s.r}` : ''; });
  };
  const list = m.on.map((c) => {
    const all = c.rows.every((r) => r.done);
    return { card: c, note: noteFor(coach, c, notes[c.x.n]), all, folded: all && !!shut[c.x.n], last: lastText(c.x.n, c.rows) };
  });
  const skipped = m.skipped.map((c) => ({ card: c, note: noteFor(coach, c) }));
  const at = pad && m.cards[pad.i] && !m.cards[pad.i].skipped ? m.cards[pad.i] : null;
  const j = just && m.on.some((c) => c.x.n === just.n && c.rows[just.k] && c.rows[just.k].done) ? just.v : null;
  const what = at && at.rows[pad.k]
    ? { kind: 'pad', pad, card: at, row: at.rows[pad.k], step: pad.f === 'w' ? num(weightStep(coach, at.x.n)) : pad.f === 'r' ? '1' : '0.5' }
    : view.running && u ? { kind: 'rest', rest: R, verdict: j, card: u.c, row: u.r }
    : !u ? { kind: 'end', verdict: j }
    : { kind: 'log', card: u.c, row: u.r, over: view.alarm, known: u.r.w !== '' || u.r.phW !== '' };
  const on = useStableAll({
    edit: (i, k, f) => { buzz(10); openPad(i, k, f); },
    tick: (i, k) => {
      const p = padRef.current;
      if (p && p.i === i && p.k === k) { keyPress('done'); return; }
      if (p) commit();
      const row = look().cards[i].rows[k];
      if (row.done) unlog(i, k); else log(i, k, row);
    },
    hold,
    number: (row) => row.done && say('Hold a set to remove it'),
    name: (i) => { commit(); hush(); buzz(10); setHow(look().cards[i].x.n); },
    fold: (i) => { const n = look().cards[i].x.n; buzz(10); setShut((o) => ({ ...o, [n]: !o[n] })); },
    swap: (i) => { commit(); buzz(10); hush(); setSwapI(i); },
    add,
    note: act,
    log: () => {
      // Without the rest timer the button stays, now for the next set: a double tap logs one.
      const t = performance.now();
      if (!coach.tm().auto && t - tapped.current < 300) return;
      tapped.current = t;
      const x = look().up;
      if (x) log(x.c.i, x.r.k, x.r);
    },
    finish,
    key: keyPress,
    field: (f) => setPad({ ...padRef.current, f, fresh: true }),
    close: () => { buzz(10); commit(); },
    del: () => { const p = padRef.current; if (p) remove(p.i, p.k); },
  });
  const heldCard = held && m.cards[held.i];
  const heldRow = heldCard && heldCard.rows && heldCard.rows[held.k];
  const howCard = how != null ? m.on.find((c) => c.x.n === how) : null;
  const edge = width <= 380 ? 16 : 24; // as the cards and the dock
  const lighter = coach.roughToday() || coach.backToday();

  return (
    // collapsable: Android lifts what has a zIndex (the dock) out of a plain View, over the summary.
    <View testID="focus" collapsable={false} style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: edge, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Round label="Leave. The workout keeps running" testID="focus-exit" onPress={() => { commit(); setSure(false); onLeave(); }}><Path d="M1.5 1.5l11 11M12.5 1.5l-11 11" /></Round>
        <T s={16} w={700} numberOfLines={1} accessibilityRole="header" testID="list-title" style={{ flex: 1 }}>{`${name}${lighter ? ' · lighter' : ''}`}</T>
        <Round label="Add a lift" testID="focus-add" onPress={() => { commit(); hush(); setSure(false); setAdding(true); }}><Path d="M7 1v12M1 7h12" /></Round>
        <Finish sure={sure} onPress={finish} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 12, marginHorizontal: edge }}>
        <Clock coach={coach} start={live ? m.doc.start : 0} now={now} />
        <T c={C.soft} testID="list-sets">{`${m.done} of ${m.sets} sets`}</T>
        <T c={C.soft} testID="list-volume">{`${Math.round(m.volume).toLocaleString('en-US')} ${unit}`}</T>
      </View>
      <View accessible={false} testID="focus-progress" style={{ flexDirection: 'row', gap: 4, height: 6, marginTop: 8, marginHorizontal: edge }}>
        {m.on.map((c) => (
          <View key={c.x.n} style={{ flexGrow: c.rows.length, flexBasis: 0, height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: '#2b2b2b' }}>
            <Animated.View style={{ height: 6, borderRadius: 3, backgroundColor: C.ink, transformOrigin: 'left', transform: [{ scaleX: c.rows.filter((r) => r.done).length / c.rows.length }], transitionProperty: 'transform', transitionDuration: still ? 0 : 280, transitionTimingFunction: EASE }} />
          </View>
        ))}
      </View>
      <View ref={area} collapsable={false} style={{ flex: 1 }}>
        <Animated.View style={[{ flex: 1 }, jolt]}>
          <FocusList
            cards={list}
            skipped={skipped}
            unit={unit}
            up={u ? { i: u.c.i, k: u.r.k } : null}
            pad={pad ? { i: pad.i, k: pad.k, f: pad.f, w: pad.w, r: pad.r, e: pad.e } : null}
            marks={marks}
            hits={hits}
            held={held}
            still={still}
            on={on}
            onAway={close}
            intro={intro}
            landing={landing}
            cellRef={cellRef}
            scrollRef={scroll}
            rows={rowRef}
            liftRef={liftRef}
            bottomPad={Math.max(cover, padRoom)}
            onScroll={(e) => { top.current = e.nativeEvent.contentOffset.y; }}
          />
        </Animated.View>
      </View>
      <LogDock ref={dockRef} what={what} coach={coach} unit={unit} timer={rest} now={now} still={still} bottom={insets.bottom} onHeight={setCover} on={on} />
      <LogToast toast={toast} bottom={cover + 12} />
      {dust ? <View pointerEvents="none" style={StyleSheet.absoluteFill}><Chalk key={dust.id} dust={dust.d} t={dustT} w={width} h={height} /></View> : null}
      {held && heldRow ? <RemoveSheet ref={sheet} title={`${heldCard.x.n} · ${setName(heldRow, false)}`} label={heldCard.rows.length > 1 ? 'Remove set' : m.on.length > 1 ? `Remove ${heldCard.x.n}` : 'Clear set'} onRemove={() => remove(held.i, held.k)} onClosed={() => setHeld(null)} /> : null}
      {how != null ? (
        <HowTo ref={sheet} coach={coach} card={howCard} name={how} unit={unit} note={notes[how] || ''} onNote={(text) => store.putProfile({ liftNotes: { ...notes, [how]: text } })} onUndoDeload={howCard && howCard.dl ? () => undoDeload(howCard.i) : null} onClosed={() => setHow(null)} />
      ) : null}
      <LiftPop
        coach={coach}
        data={coach.__data()}
        ask={adding ? { title: 'Add lifts', has: m.plan.map((x) => x.n) } : swapI != null && m.plan[swapI] ? swapAsk(coach, m.plan[swapI].n, { has: m.plan.map((x) => x.n), orig: m.plan[swapI].orig || m.plan[swapI].tfrom }) : null}
        onPick={(v) => (Array.isArray(v) ? addLifts(v) : swap(swapI, v))}
        onClose={() => { setAdding(false); setSwapI(null); }}
      />
    </View>
  );
});

// Many handlers that never change but always run their latest version, so a memoised row stays put.
function useStableAll(fns) {
  const last = useRef(fns);
  last.current = fns;
  return useMemo(() => Object.fromEntries(Object.keys(fns).map((k) => [k, (...a) => last.current[k](...a)])), []); // eslint-disable-line react-hooks/exhaustive-deps
}

function Round({ onPress, label, testID, children }) {
  const [down, setDown] = useState(false);
  return (
    <Animated.View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: down ? C.chip : '#1a1a1a', transform: [{ translateY: down ? 1 : 0 }, { scale: down ? 0.96 : 1 }], transitionProperty: ['transform', 'backgroundColor'], transitionDuration: [90, 150] }}>
      <Pressable onPressIn={() => { buzz(10); setDown(true); }} onPressOut={() => setDown(false)} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={14} height={14} viewBox="0 0 14 14" stroke={C.ink} strokeWidth={2} strokeLinecap="round" fill="none">{children}</Svg>
      </Pressable>
    </Animated.View>
  );
}
function Finish({ sure, onPress }) {
  const [down, setDown] = useState(false);
  return (
    <Animated.View style={{ height: 44, borderRadius: 22, backgroundColor: sure ? C.drop : '#1a1a1a', transform: [{ translateY: down ? 1 : 0 }, { scale: down ? 0.96 : 1 }], transitionProperty: ['transform', 'backgroundColor'], transitionDuration: [90, 150] }}>
      <Pressable onPressIn={() => setDown(true)} onPressOut={() => setDown(false)} onPress={onPress} accessibilityRole="button" accessibilityLabel={sure ? 'Tap again to end the workout' : 'Finish workout'} testID="end-top" style={{ flex: 1, paddingHorizontal: 16, justifyContent: 'center' }}>
        <T w={600} c={sure ? '#000' : C.ink} maxFontSizeMultiplier={1.3}>{sure ? 'Sure?' : 'Finish'}</T>
      </Pressable>
    </Animated.View>
  );
}

// The clock redraws by itself once a second; nothing around it does.
export function clockText(coach, startMs, nowMs) {
  const age = Math.max(0, nowMs - startMs);
  if (age > 4 * 36e5) return liveText(coach, startMs, nowMs);
  const s = Math.floor(age / 1000);
  const h = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}
function Clock({ coach, start, now }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const h = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(h);
  }, []);
  return <T w={600} numberOfLines={1} testID="list-clock" style={{ flexShrink: 1 }}>{start ? clockText(coach, start, now()) : '0:00'}</T>;
}

// The line above the dock: what happened, and Undo for 5 seconds.
const LogToast = React.memo(function LogToast({ toast, bottom }) {
  const last = useRef(toast);
  const [, redraw] = useState(0);
  if (toast) last.current = toast;
  // Drawn under the edge first, so it can come up.
  const [up, setUp] = useState(false);
  useEffect(() => {
    if (!toast) {
      setUp(false);
      const h = setTimeout(() => { last.current = null; redraw((n) => n + 1); }, 220);
      return () => clearTimeout(h);
    }
    const h = requestAnimationFrame(() => setUp(true));
    redraw((n) => n + 1);
    return () => cancelAnimationFrame(h);
  }, [toast]);
  const x = last.current;
  if (!x) return null;
  const on = !!toast && up;
  return (
    <Animated.View pointerEvents={toast ? 'box-none' : 'none'} style={{ position: 'absolute', left: 24, right: 24, bottom, opacity: on ? 1 : 0, transform: [{ translateY: on ? 0 : 8 }], transitionProperty: ['opacity', 'transform'], transitionDuration: 200, transitionTimingFunction: EASE }}>
      <View accessibilityLiveRegion="polite" testID={toast ? 'toast' : undefined} style={{ minHeight: 44, borderRadius: 16, paddingLeft: 16, paddingRight: x.undo ? 4 : 16, backgroundColor: C.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <T w={600} num="proportional" c="#000" style={{ flexShrink: 1, paddingVertical: 12 }}>{x.text}</T>
        {x.undo ? (
          <Pressable onPress={() => { if (toast) { buzz(10); x.undo(); } }} accessibilityRole="button" testID="toast-action" style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' }}>
            <T w={800} c="#000" style={{ textDecorationLine: 'underline' }}>Undo</T>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
});
