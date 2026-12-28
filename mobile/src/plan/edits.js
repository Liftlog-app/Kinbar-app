// Edit a day (wireframes 23 / 24): your own changes on top of Kinbar's plan. They live in the
// plan recipe (profile.plan.edits), so every rebuild of the plan puts them back.
//   { week, k, scope, op, ... }  week = plan week number, k = day, scope 'today' | 'on'
//   op swap { lift, n } | sets { lift, sets } | reps { lift, reps } | add { n } | remove { lift } | order { names }
//      kg { lift, v }  your own weight on an accessory, in the app's unit (null: Kinbar picks again)
//      rows { lift, v: [{ r, kg? }] }  an accessory's sets one by one (program/each.js)
// "From now on" is this day in this and later weeks. Sets and reps on a main or second lift stop at
// the end of the block, because the next block has its own. The comp lifts can't
// be swapped or removed.
import { withCount, withReps, withSets, withoutKg } from '../program/each';

export const MIN_SETS = 1;
export const MAX_SETS = 10;
export const NEW_ACC = { slot: 'acc', sets: 3, reps: '8–12', rpe: 7 };

export function applyEdits(plan, edits, from = 0) {
  if (!edits || !edits.length) return plan;
  const weeks = plan.weeks.map((w, i) => (i < from ? w : { ...w, days: w.days.map((d) => ({ ...d, lifts: d.lifts.map((l) => ({ ...l })) })) }));
  for (const e of edits) {
    const at = plan.weeks[e.week - 1];
    for (let i = Math.max(from, e.week - 1); i < weeks.length; i++) {
      if (e.scope === 'today' && i !== e.week - 1) break;
      const d = weeks[i].days.find((x) => x.k === e.k);
      if (d) d.lifts = editLifts(d.lifts, e, !!at && weeks[i].block === at.block);
    }
  }
  return { ...plan, weeks };
}

function editLifts(lifts, e, sameBlock) {
  if (e.op === 'add') return lifts.some((l) => l.n === e.n) ? lifts : [...lifts, { ...NEW_ACC, n: e.n, ...(e.sets ? { sets: e.sets } : {}), ...(e.reps ? { reps: e.reps } : {}) }];
  if (e.op === 'order') {
    const at = (l) => (e.names.includes(l.n) ? e.names.indexOf(l.n) : 99);
    return lifts.map((l, i) => [l, i]).sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1]).map((x) => x[0]);
  }
  const l = lifts.find((x) => x.n === e.lift);
  if (!l) return lifts;
  if (e.op === 'sets') {
    if (l.slot !== 'acc' && !sameBlock) return lifts;
    return lifts.map((x) => (x === l ? withCount(x, Math.min(MAX_SETS, Math.max(MIN_SETS, e.sets))) : x));
  }
  if (e.op === 'reps') {
    if (l.slot !== 'acc' && !sameBlock) return lifts;
    return lifts.map((x) => (x === l ? withReps(x, e.reps) : x));
  }
  if (e.op === 'kg') {
    if (l.slot !== 'acc') return lifts;
    const { kg, each, ...rest } = l; // eslint-disable-line no-unused-vars
    return lifts.map((x) => (x === l ? (+e.v > 0 ? { ...rest, kg: +e.v } : withoutKg(l)) : x));
  }
  if (e.op === 'rows') {
    if (l.slot !== 'acc' || !Array.isArray(e.v) || !e.v.length) return lifts;
    return lifts.map((x) => (x === l ? withSets(x, e.v.slice(0, MAX_SETS)) : x));
  }
  if (l.slot === 'main') return lifts;
  if (e.op === 'swap') return lifts.some((x) => x.n === e.n) ? lifts : lifts.map((x) => (x === l ? swapped(x, e.n) : x));
  if (e.op === 'remove') return lifts.filter((x) => x !== l);
  return lifts;
}

// A second lift's weight is a % of its comp lift, which only makes sense for a variation of
// that lift. Anything else (a dumbbell or machine press, say) goes by RPE instead.
function swapped(was, n) {
  const l = withoutKg(was);
  if (!l.pct || (FAMILY[l.base] || []).includes(n)) return { ...l, n };
  const { pct, base, ...rest } = l;
  return { ...rest, n, rpe: 7 };
}

export const isComp = (n) => !!FAMILY[n];

// Second lifts stay in the family of their comp lift, so that lift keeps its practice.
const FAMILY = {
  Squat: ['Pause squat', 'Front squat', 'Safety-bar squat', 'Pin squat'],
  'Bench press': ['Close-grip bench', 'Larsen press', 'Spoto press', 'Pin press'],
  Deadlift: ['Romanian deadlift', 'Deficit deadlift', 'Pause deadlift', 'Block pull'],
};
export const secondOptions = (l) => (FAMILY[l.base] || []).filter((n) => n !== l.n).map((n) => ({ n, equip: 'Barbell' }));

// End's changes without what the plan can't keep: a comp lift swapped or removed was for
// today only, so "Keep these for next ...?" doesn't offer it.
export function planKeep({ rows, final }) {
  const gone = final.filter((x) => x.rm && !isComp(x.n)).map((x) => x.n);
  const back = final.filter((x) => isComp(x.from) && x.from !== x.n);
  return {
    rows: rows
      .filter((r) => !back.some((x) => r.text === `${x.from} → ${x.n}` || r.text.startsWith(`${x.n} `)))
      .map((r) => (r.k === 'Removed' ? { ...r, text: gone.join(', ') } : r))
      .filter((r) => r.text),
    final: final.filter((x) => !(x.rm && isComp(x.n))).map((x) => (back.includes(x) ? { n: x.from } : x)),
  };
}

// The changes kept at the end of a workout ("Keep these for next ...?") as plan edits.
export function keepEdits(final, week, k) {
  const at = { week, k, scope: 'on' };
  const out = [];
  for (const x of final || []) {
    if (x.rm) out.push({ ...at, op: 'remove', lift: x.n });
    else if (x.add) out.push({ ...at, op: 'add', n: x.n, ...(x.sets ? { sets: x.sets } : {}), ...(x.reps ? { reps: x.reps } : {}) });
    else {
      if (x.from && x.from !== x.n) out.push({ ...at, op: 'swap', lift: x.from, n: x.n });
      if (x.sets) out.push({ ...at, op: 'sets', lift: x.n, sets: x.sets });
      if (x.reps) out.push({ ...at, op: 'reps', lift: x.n, reps: x.reps });
    }
  }
  out.push({ ...at, op: 'order', names: (final || []).filter((x) => !x.rm).map((x) => x.n) });
  return out;
}
