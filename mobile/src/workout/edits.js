// Workout editing (build 2, Nheil 2026-12-05).
//
// During a live workout, swaps, added lifts and a new order are for TODAY only. They are
// saved on the session as a new field, ed = { list: [{ n, from?, add?, sets?, reps?, rm? }] }:
// today's lifts in order. from = the plan lift it replaced (a swap), add = a lift added today,
// sets / reps = today's target changed in the lift island (2026-12-06), rm = taken out today. At End the
// "Keep these for next <day>?" island lists the changes; Keep writes them into the plan or
// routine, Just today leaves the plan as it was.
// Outside a workout, dragging a lift in "Your order" changes the plan right away (with Undo).
//
// Plans and routines keep their old shapes: nothing here renames or removes a saved field.

import { editProgram } from '../program/logic';
import { blockAt, editV2, isBuilder, toV2 } from '../program/builder';
import { liftBase, renamed, rpeFrom, withBase } from '../program/own';
import { withCount, withReps, withoutKg } from '../program/each';
import { DEFAULT_REPS, DEFAULT_SETS, editRoutine, isRoutineKey, routineFor } from '../routines/logic';

// A plan lift's own name: a pain swap shows another lift but stays this one in the plan.
export const keyOf = (x) => x.porig || x.n;

// The coach's plan (curPlan) with today's edits applied. Lifts the list doesn't mention
// (the plan changed since) keep their place at the end; extra lifts logged today that the
// list names are folded in.
export function applyEdits(plan, ed) {
  if (!ed || !Array.isArray(ed.list) || !ed.list.length) return plan;
  const base = plan.filter((x) => !x.extra);
  const extras = plan.filter((x) => x.extra);
  const used = new Set();
  const usedX = new Set();
  const out = [];
  const names = new Set();
  const takeExtra = (n) => {
    const z = extras.find((e) => e.n === n && !usedX.has(e));
    if (z) usedX.add(z);
    return z;
  };
  for (const e of ed.list) {
    if (!e || !e.n || names.has(e.n)) continue;
    if (e.add) {
      const z = takeExtra(e.n);
      if (base.some((x) => !used.has(x) && keyOf(x) === e.n)) continue; // now in the plan itself
      out.push({ n: e.n, sets: Math.max(+e.sets || DEFAULT_SETS, z ? z.sets : 0), reps: e.reps || DEFAULT_REPS, rpe: null, added: true });
      names.add(e.n);
      continue;
    }
    const k = e.from || e.n;
    let x = base.find((z) => !used.has(z) && keyOf(z) === k);
    if (!x) continue;
    used.add(x);
    if (e.rm) continue; // taken out today
    if ((+e.sets > 0 && +e.sets !== +x.sets) || (e.reps && e.reps !== x.reps)) {
      let y = { ...x };
      if (+e.sets > 0 && +e.sets !== +x.sets) y = { ...withCount(y, +e.sets), tsets: +x.sets };
      if (e.reps && e.reps !== x.reps) y = { ...withReps(y, e.reps), treps: x.reps };
      x = y;
    }
    if (e.from && e.n !== e.from && !x.skip) {
      takeExtra(e.n);
      const y = { ...x, n: e.n, tfrom: e.from, orig: x.orig || e.from };
      // Your own program: a % of one lift's max says nothing about another lift.
      if (y.own && y.pct && liftBase(e.n) !== y.base) {
        y.rpe = rpeFrom(y.pct, y.reps);
        delete y.pct;
        delete y.each;
        delete y.base;
        delete y.note;
      }
      delete y.porig;
      delete y.top;
      delete y.pain;
      delete y.mild;
      out.push(y);
    } else out.push(x);
    names.add(out[out.length - 1].n);
  }
  for (const x of base) if (!used.has(x)) out.push(x);
  for (const z of extras) if (!usedX.has(z) && !out.some((x) => x.n === z.n)) out.push(z);
  return out;
}

// Today's list (one entry per card, same order) from the plan shown. ed: the session's
// edits, so lifts taken out today stay out.
export function listOf(plan, ed) {
  const l = plan.map((x) => {
    const e = x.tfrom ? { n: x.n, from: x.tfrom } : x.added || x.extra ? { n: x.n, add: true } : { n: keyOf(x) };
    if (x.tsets || (x.added && +x.sets !== DEFAULT_SETS)) e.sets = +x.sets;
    if (x.treps || (x.added && x.reps !== DEFAULT_REPS)) e.reps = x.reps;
    return e;
  });
  const rm = ed && Array.isArray(ed.list) ? ed.list.filter((e) => e && e.rm) : [];
  return [...l, ...rm.map((e) => ({ ...e }))];
}

// Change today's sets or reps of card i (the lift island in a workout).
export function opTarget(list, i, f, v) {
  const l = list.map((e) => ({ ...e }));
  if (l[i]) l[i][f] = f === 'sets' ? +v : String(v);
  return l;
}

// Take card i out of today's workout (an added lift just goes).
export function opRemove(list, i) {
  const l = list.map((e) => ({ ...e }));
  const e = l[i];
  if (!e) return l;
  l.splice(i, 1);
  if (!e.add) l.push({ n: e.from || e.n, rm: true });
  return l;
}

// Swap card i to name (back to the plan lift removes the swap).
export function opSwap(list, i, name) {
  const l = list.map((e) => ({ ...e }));
  const e = l[i];
  if (!e || !name) return l;
  if (e.add) e.n = name;
  else {
    const base = e.from || e.n;
    if (name === base) {
      delete e.from;
      e.n = base;
    } else {
      e.from = base;
      e.n = name;
    }
  }
  return l;
}

// Add lifts right after card `after` (names already in today's workout are skipped).
export function opAdd(list, after, names) {
  const l = list.map((e) => ({ ...e }));
  const have = new Set(l.map((e) => e.n));
  const add = [];
  for (const n of names || []) {
    if (!n || have.has(n)) continue;
    have.add(n);
    add.push({ n, add: true });
  }
  l.splice(Math.max(0, Math.min(l.length, after + 1)), 0, ...add);
  return l;
}

export function opMove(list, from, to) {
  const l = list.map((e) => ({ ...e }));
  if (from < 0 || from >= l.length || to < 0 || to >= l.length || from === to) return l;
  const [e] = l.splice(from, 1);
  l.splice(to, 0, e);
  return l;
}

const ORD = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
export const ordinal = ORD;

// "Lateral raise moved to 2nd" when one lift moved, else null. a = old order, b = new.
export function movedText(a, b) {
  if (a.length !== b.length || a.every((n, i) => n === b[i])) return null;
  // The lift that moved furthest, when taking it out leaves the others in their order.
  let best = null;
  for (let i = 0; i < b.length; i++) {
    const n = b[i];
    const ra = a.filter((z) => z !== n);
    const rb = b.filter((z) => z !== n);
    const d = Math.abs(a.indexOf(n) - i);
    if (ra.every((z, j) => z === rb[j]) && (!best || d > best.d)) best = { n, i, d };
  }
  return best ? `${best.n} moved to ${ORD(best.i + 1)}` : 'New order';
}

// What changed today, for the keep island: rows of { k: 'Swapped' | 'Added' | 'Order' |
// 'Sets', text }, and the final list to keep ({ n, from?, add?, sets? }).
// raw = the coach's plan without today's edits, plan = with them, logged(name) = sets logged,
// skipSets(name) = true when extra sets came from a back-off set (not the lifter's choice).
export function changesFor(raw, plan, logged, skipSets = () => false, ed = null) {
  const rows = [];
  const final = [];
  for (const x of plan) {
    if (x.extra && !x.added) continue;
    const e = x.tfrom ? { n: x.n, from: x.tfrom, orig: x.orig || x.tfrom } : x.added ? { n: x.n, add: true } : { n: keyOf(x) };
    // The top single comes on top of the planned sets.
    const got = x.skip ? 0 : Math.max(0, logged(x.n) - (x.top ? 1 : 0));
    if (x.added) {
      e.sets = Math.max(+x.sets || DEFAULT_SETS, got);
      if (x.reps && x.reps !== DEFAULT_REPS) e.reps = x.reps;
    } else if (x.tsets) {
      // Sets changed in the lift island today.
      e.sets = Math.max(+x.sets, got);
      rows.push({ k: 'Sets', text: `${x.n} ${x.tsets} → ${e.sets}` });
    } else if (got > (+x.sets || 0) && !skipSets(x.n) && x.sets > 0) {
      e.sets = got;
      rows.push({ k: 'Sets', text: `${x.n} ${x.sets} → ${got}` });
    }
    if (x.treps && !x.added) {
      e.reps = x.reps;
      rows.push({ k: 'Reps', text: `${x.n} ${x.treps} → ${x.reps}` });
    }
    if (x.tfrom) rows.unshift({ k: 'Swapped', text: `${x.tfrom} → ${x.n}` });
    final.push(e);
  }
  const added = final.filter((e) => e.add).map((e) => e.n);
  if (added.length) rows.splice(rows.filter((r) => r.k === 'Swapped').length, 0, { k: 'Added', text: added.join(', ') });
  const removed = ed && Array.isArray(ed.list) ? ed.list.filter((e) => e && e.rm && raw.some((x) => !x.extra && keyOf(x) === e.n)) : [];
  if (removed.length) {
    rows.splice(rows.filter((r) => r.k === 'Swapped' || r.k === 'Added').length, 0, { k: 'Removed', text: removed.map((e) => e.n).join(', ') });
    for (const e of removed) final.push({ n: e.n, rm: true });
  }
  const before = raw.filter((x) => !x.extra).map(keyOf);
  const after = final.filter((e) => !e.add && !e.rm).map((e) => e.from || e.n);
  const keep = new Set(after);
  const mv = movedText(
    before.filter((n) => keep.has(n)),
    after,
  );
  if (mv) {
    // Name the lift as it is today and count its place among all of today's lifts.
    const at0 = final.findIndex((e) => !e.add && !e.rm && (e.from || e.n) === mv.replace(/ moved to .*/, ''));
    const text = at0 < 0 ? mv : `${final[at0].n} moved to ${ORD(at0 + 1)}`;
    const at = rows.findIndex((r) => r.k === 'Sets');
    rows.splice(at < 0 ? rows.length : at, 0, { k: 'Order', text });
  }
  return { rows, final };
}

// Write a day's lift list: arr = the saved entries, final = [{ n, from?, add?, sets? }].
// Saved entries are matched by name so their own fields (reps, RPE, rest, notes) stay.
function rebuild(arr, final, own = false) {
  const src = Array.isArray(arr) ? arr : [];
  const used = new Set();
  const out = [];
  for (const e of final) {
    if (e.add) {
      if (!out.some((z) => z.n === e.n)) out.push({ n: String(e.n).slice(0, 60), sets: Math.min(10, +e.sets || DEFAULT_SETS), reps: e.reps || DEFAULT_REPS });
      continue;
    }
    const k = e.from || e.n;
    const i = src.findIndex((z, j) => !used.has(j) && z && z.n === k);
    if (i < 0) continue;
    used.add(i);
    if (e.rm) continue; // removed for good
    let z = own ? withBase(renamed(src[i], e.n)) : { ...src[i], n: e.n };
    if (e.n !== src[i].n) z = withoutKg(z); // your own weight was for the old lift
    if (e.sets > 0) z = withCount(z, Math.min(10, e.sets));
    if (e.reps) z = withReps(z, e.reps);
    out.push(z);
  }
  src.forEach((z, j) => {
    if (!used.has(j)) out.push(z);
  });
  return out;
}

// The profile patch that makes final the plan for day k (wk = the program week shown):
// a routine's lifts, the Builder block running that week, or the program day.
export function keepPatch(coach, data, k, wk, final, rows) {
  if (isRoutineKey(k)) {
    const r = routineFor(data, k);
    if (!r) return null;
    return editRoutine(data, r.id, (q) => {
      q.ex = rebuild(q.ex, final);
      return q;
    });
  }
  const p = coach.prog();
  const di = p.days.findIndex((d) => d.k === k);
  if (di < 0) return null;
  // The built-in 15-week PPL plan keeps swaps in profile.swaps (as the swap sheet always
  // did), so swaps alone don't turn it into a custom copy.
  if (p.ppl && coach.B1[k] && rows && rows.length && rows.every((r) => r.k === 'Swapped')) {
    const sw = { ...coach.swaps() };
    for (const e of final) {
      if (!e.from) continue;
      const base = e.orig || e.from;
      if (e.n === base) delete sw[k + '|' + base];
      else sw[k + '|' + base] = e.n;
    }
    return { swaps: sw };
  }
  if (isBuilder(p)) {
    const { bi } = blockAt(toV2(p), wk);
    return editV2(coach, (q) => {
      const b = q.blocks[bi];
      if (!b) return false;
      b.days[k] = rebuild(b.days[k], final, !!q.own);
    });
  }
  return editProgram(coach, (q) => {
    q.days[di].ex = rebuild(q.days[di].ex, final);
  });
}

// Outside a workout: move lift `from` to `to` in the plan (or routine) for good.
export function reorderPatch(coach, data, k, wk, plan, from, to) {
  const list = plan.filter((x) => !x.extra).map((x) => ({ n: keyOf(x) }));
  if (from >= list.length || to >= list.length) return null;
  return keepPatch(coach, data, k, wk, opMove(list, from, to));
}

// The profile fields a patch would change, as they are now, for Undo.
export function undoOf(profile, patch) {
  const o = {};
  for (const key of Object.keys(patch || {})) o[key] = profile && key in profile ? profile[key] : undefined;
  return o;
}
