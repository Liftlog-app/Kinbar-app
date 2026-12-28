// Edit a day keeps your changes to itself until you leave. A draft is a list of changes without a
// week, a day or a scope ({ op, lift, ... }, see edits.js); this works out the day with them on it.
import { createCoach } from '../coach';
import { isComp } from './edits';
import { editsPatch } from './settings';
import { onDay, planned, rowsOf } from '../workout/tab';
import { planRows } from './page';
import { targetsOf } from './targets';
import { buildSpec } from './view';

// Adds a change. The same step on the same lift again takes the place of the last one.
export function push(draft, e) {
  const out = [...draft];
  for (let i = out.length - 1; i >= 0; i--) {
    const x = out[i];
    if (x.lift === e.lift && x.op === e.op && (e.op === 'sets' || e.op === 'kg')) {
      out[i] = e;
      return out;
    }
    if (x.op !== 'sets' && x.op !== 'kg') break;
  }
  return [...out, e];
}
export const asEdits = (draft, at, scope) => draft.map((e) => ({ week: at.week, k: at.k, scope, ...e }));

const sheetOf = (coach, at, edits) => buildSpec({ ...coach.__data().profile.plan, edits }).weeks[at.week - 1].days.find((d) => d.k === at.k).lifts;

// at: { week, k, W (the app week it is, only when its weights are known), now }
//   { lifts: [{ n, slot, sets, reps, base, line, w, auto }], dirty }   auto: Kinbar's own pick
export function draftDay(coach, clock, at, draft) {
  const pr = coach.__data().profile;
  const saved = pr.plan.edits || [];
  const unit = coach.unit();
  const all = [...saved, ...asEdits(draft, at, 'today')];
  const was = sheetOf(coach, at, saved);
  const lifts = sheetOf(coach, at, all);
  const rows = at.W == null ? null : weights(coach, clock, at, all);
  const word = (l) => planRows(l, targetsOf(pr), unit).pop().kg;
  const last = (r, l) => (r[l.n] ? r[l.n][r[l.n].length - 1] : null);
  return {
    dirty: JSON.stringify(was) !== JSON.stringify(lifts),
    lifts: lifts.map((l) => {
      const row = rows && last(rows, l);
      const kg = row ? row.kg || word(l) : word(l);
      return { ...l, comp: isComp(l.n), w: row ? row.w || null : l.kg || null, line: l.top ? `Top single, then ${kg}` : kg };
    }),
    // What Kinbar would load on accessory n: a number, or words when it can't say yet.
    auto: (n) => {
      const l = lifts.find((x) => x.n === n);
      const bare = all.filter((e) => !(e.op === 'kg' && e.lift === n && e.k === at.k));
      if (at.W != null) {
        const r = last(l.kg > 0 ? weights(coach, clock, at, bare) : rows, l);
        return r ? r.w || r.kg : 'Not set';
      }
      const { kg, ...free } = l; // eslint-disable-line no-unused-vars
      return word(free);
    },
  };
}

// The rows of the day as the Workout tab has them, by lift, with these edits in the plan.
function weights(coach, clock, at, edits) {
  const pr = coach.__data().profile;
  const c = createCoach({ now: clock });
  c.set({ data: { ...coach.__data(), profile: { ...pr, ...editsPatch(coach, edits) } } });
  const today = c.iso(c.today());
  return onDay(c, today, at.k, at.W, (id) => {
    const read = (plan) => Object.fromEntries(planned(c, plan, id).filter((l) => l.c).map((l) => [l.x.n, rowsOf(c, l.x, l.c)]));
    return { ...read(c.fullPlan()), ...(at.now ? read(c.curPlan()) : null) };
  });
}
