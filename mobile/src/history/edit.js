// Changing a past workout or meet: the numbers of its table, and what is saved. No drawing here.
// A draft is [{ n, k, rows }]. A row holds the text in its boxes, w, r and e, what they go back to
// when left empty (tw, tr, te), ok for a meet's attempt, and src, the saved set it came from.
import { LIFTS, PLAN_NAME } from '../home/bento';
import { resultModel } from '../meet/model';
import { maxSince } from '../program/builder';
import { num, writeRows } from '../workout/logCard';
import { rpeOk } from '../workout/pad';
import { historyOf, inUnit, liftKey } from './logic';

let ids = 0; // a row keeps its own id, so taking one out never looks like another one left
const rowOf = (s) => {
  const w = num(+s.w || 0);
  const r = String(+s.r || 0);
  const e = +s.e > 0 ? num(s.e) : '';
  return { id: ++ids, w, r, e, tw: w, tr: r, te: e, ok: +s.r > 0, src: s };
};
export function draftOf(coach, x) {
  if (!x.meet) return x.lifts.map((l) => ({ n: l.n, k: l.k, rows: l.sets.map(rowOf) }));
  // All three attempts, also one that was never taken.
  return LIFTS.map(([label]) => ({
    n: PLAN_NAME[label], k: PLAN_NAME[label], label,
    rows: [0, 1, 2].map((i) => {
      const a = ((x.meet.lifts || {})[label] || [])[i] || { w: 0, good: false };
      const w = +a.w > 0 ? num(inUnit(a.w, x.meet.unit, coach.unit())) : '';
      return { id: ++ids, w, r: '1', e: '', tw: w, tr: '1', te: '', ok: !!a.good, src: a };
    }),
  }));
}
// The boxes as they count: an empty one goes back to what was there.
export const settle = (r) => ({ ...r, w: r.w === '' || r.w === '.' ? r.tw : num(r.w), r: r.r === '' ? r.tr : r.r, e: rpeOk(r.e) || r.te });
const same = (r) => !!r.src && +r.w === +r.tw && +r.r === +r.tr && +r.e === +r.te;
export const keyOf = (draft) => JSON.stringify(draft.map((l) => [l.n, l.rows.map((r0) => { const r = settle(r0); return [+r.w, r.r, +r.e, r.ok]; })]));
// The first number a lift you added still needs: { i, k } or null.
export function missingAt(draft) {
  for (let i = 0; i < draft.length; i++) for (let k = 0; k < draft[i].rows.length; k++) if (settle(draft[i].rows[k]).r === '') return { i, k };
  return null;
}
const setOf = (r0) => {
  const r = settle(r0);
  if (same(r)) return r.src;
  if (!(+r.r > 0)) return { w: +r.w || 0, r: 0, miss: true };
  const out = { ...r.src, w: +r.w || 0, r: +r.r };
  delete out.miss;
  if (+r.e > 0) out.e = +r.e;
  else delete out.e;
  return out;
};
// The sets as they stand, for the line over the table.
export const setsNow = (draft, meet) => draft.map((l) => ({ k: l.k, sets: l.rows.filter((r) => !meet || +settle(r).w > 0).map((r) => (meet ? { w: +settle(r).w, r: r.ok ? 1 : 0 } : setOf(r))) }));

// One more set, like the one before it.
export const addRow = (l) => {
  const p = settle(l.rows[l.rows.length - 1]);
  return { ...l, rows: [...l.rows, { id: ++ids, w: p.w, r: p.r, e: p.e, tw: p.w, tr: p.r, te: p.e, ok: true }] };
};
export const dropRow = (draft, i, k) => (draft[i].rows.length < 2 ? draft.filter((_, j) => j !== i) : draft.map((l, j) => (j === i ? { ...l, rows: l.rows.filter((_, m) => m !== k) } : l)));
// Undo for dropRow: what you changed since then stays. l: the lift as it was.
export function putBack(draft, l, i, k) {
  const j = draft.findIndex((x) => x.n === l.n);
  if (j < 0) return [...draft.slice(0, i), l, ...draft.slice(i)];
  const { rows } = draft[j];
  return rows.some((r) => r.id === l.rows[k].id) ? draft : draft.map((x, m) => (m === j ? { ...x, rows: [...rows.slice(0, k), l.rows[k], ...rows.slice(k)] } : x));
}
// A lift added afterwards starts with what you last did before that day, or with empty boxes.
export function addLift(coach, x, n) {
  const k = liftKey(n);
  const { list } = historyOf(coach, coach.__data());
  const past = list.find((y) => !y.meet && !y.live && y.id !== x.id && y.date <= x.date && y.lifts.some((l) => l.k === k));
  const s = past && [...past.lifts.find((l) => l.k === k).sets].reverse().find((z) => +z.r > 0);
  const v = s ? { w: num(+s.w || 0), r: String(s.r), e: +s.e > 0 ? num(s.e) : '' } : { w: '', r: '', e: '' };
  return { n, k, rows: [{ id: ++ids, ...v, tw: v.w, tr: v.r, te: v.e, ok: true }] };
}

// ---------- saving a workout ----------
// lifts: [{ n, sets }] as they should be saved. A lift that is gone takes its notes along.
export function docWith(doc, lifts, now) {
  const has = new Set(lifts.map((l) => l.n));
  const count = (d) => Object.values(d.ex || {}).flat().length + Object.values(d.miss || {}).flat().length;
  let out = { ...doc, ex: {}, miss: {} };
  if (doc.fx) out.fx = Object.fromEntries(Object.entries(doc.fx).filter(([n]) => has.has(n)));
  if (doc.lite) out.lite = doc.lite.filter((n) => has.has(n));
  for (const { n, sets } of lifts) out = writeRows(out, n, sets);
  // Going on with it counted on the sets it had.
  if (out.left && count(out) !== count(doc)) delete out.left;
  return { ...out, updated: Math.max(now, (doc.updated || 0) + 1) };
}
export const liftsOf = (draft) => draft.map((l) => ({ n: l.n, sets: l.rows.map(setOf) }));
export const changedLifts = (draft, x) => draft.filter((l) => { const old = x.lifts.find((y) => y.n === l.n); return !old || old.sets.length !== l.rows.length || l.rows.some((r, i) => (x.meet ? r.ok !== !!r.src.good || +settle(r).w !== +r.tw : setOf(r) !== old.sets[i])); }).map((l) => l.n);

// ---------- saving a meet ----------
const FIELDS = ['meets', 'maxes', 'maxSrc', 'maxAt', 'maxLog'];
// What Undo puts back.
export const profileBefore = (pr) => Object.fromEntries(FIELDS.map((f) => [f, pr[f]]));

// The maxes a meet gave count from its day, until you gave new ones: they are in use now, or among
// the ones before. They are worked out again from the maxes before the meet; no other is touched.
export function meetPatch(pr, unit, date, draft) {
  const old = pr.meets.find((x) => x.date === date);
  const lifts = Object.fromEntries(draft.map((l) => [l.label, l.rows.map((r0) => { const r = settle(r0); return { ...r.src, w: +r.w === +r.tw ? +r.src.w || 0 : inUnit(r.w, unit, old.unit), good: !!r.ok }; })]));
  const m = resultModel({ ...pr, bw: old.bw, meets: [] }, old.unit, lifts);
  const redo = (maxes0) => {
    const maxes = { ...maxes0 };
    const was = {};
    for (const [label] of LIFTS) {
      const [a, b] = (old.was && old.was[label]) || [];
      const raised = b != null;
      // A max you changed since stays as it is.
      if (raised && Math.abs(inUnit(b, old.unit, unit) - +maxes[label]) > (old.unit === unit ? 0 : 1.5)) { was[label] = old.was[label]; continue; }
      const before = raised ? (a == null ? 0 : inUnit(a, old.unit, unit)) : +maxes[label] || 0;
      const best = inUnit(m.best[label], old.unit, unit);
      if (best > before) {
        was[label] = [raised ? a : maxes[label] == null ? null : inUnit(maxes[label], unit, old.unit), m.best[label]];
        maxes[label] = best;
      } else if (raised) {
        if (a == null) delete maxes[label];
        else maxes[label] = before;
      }
    }
    return { maxes, was };
  };
  let was = old.was || {};
  const out = {};
  if (maxSince(pr) === date) {
    const r = redo(pr.maxes || {});
    was = r.was;
    out.maxes = r.maxes;
  } else if ((pr.maxLog || []).some((x) => x.at === date)) {
    out.maxLog = pr.maxLog.map((x) => { if (x.at !== date) return x; const r = redo(x.maxes); was = r.was; return { ...x, maxes: r.maxes }; });
  }
  const { bw } = old;
  out.meets = pr.meets.map((x) => (x === old ? { ...old, lifts, total: m.total, dots: bw ? m.dots : null, gl: bw ? m.gl : null, was } : x));
  return out;
}
// A meet that is taken out takes its maxes along: the ones before it count again.
export function dropMeet(pr, unit, date) {
  const old = pr.meets.find((x) => x.date === date);
  const meets = pr.meets.filter((x) => x !== old);
  const log = pr.maxLog || [];
  if (maxSince(pr) !== date) return log.some((x) => x.at === date) ? { meets, maxLog: log.filter((x) => x.at !== date) } : { meets };
  const last = log[log.length - 1];
  if (last) return { meets, maxes: last.maxes, maxSrc: last.src, maxAt: last.at, maxLog: log.slice(0, -1) };
  const maxes = { ...(pr.maxes || {}) };
  for (const [label, [a]] of Object.entries(old.was || {})) { if (a == null) delete maxes[label]; else maxes[label] = inUnit(a, old.unit, unit); }
  return { meets, maxes };
}
