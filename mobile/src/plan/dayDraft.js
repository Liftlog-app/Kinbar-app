// Edit a day keeps your changes to itself until you leave. A draft is a list of changes without a
// week, a day or a scope ({ op, lift, ... }, see edits.js); this works out the day with them on it.
import { createCoach } from '../coach';
import { isComp } from './edits';
import { editsPatch } from './settings';
import { num } from '../edit/numbers';
import { eachOf, setsOf, withoutKg } from '../program/each';
import { onDay, planned } from '../workout/tab';
import { planRows } from './page';
import { targetsOf } from './targets';
import { buildSpec } from './view';

// Adds a change. The same step on the same lift again takes the place of the last one.
const ONE = ['sets', 'kg', 'rows'];
export function push(draft, e) {
  const out = [...draft];
  for (let i = out.length - 1; i >= 0; i--) {
    const x = out[i];
    if (!ONE.includes(x.op)) break;
    if (x.lift !== e.lift) continue;
    if (x.op !== e.op) break;
    out[i] = e;
    return out;
  }
  return [...out, e];
}
// The changes that take an accessory from sets `was` to `next`, the smallest that will do: the plan
// keeps deciding what you didn't touch.
export function setOps(lift, was, next) {
  const flat = (l) => l.every((s) => s.r === l[0].r && s.kg === l[0].kg);
  if (!flat(was) || !flat(next) || was[0].r !== next[0].r) return [{ op: 'rows', lift, v: next }];
  return [
    ...(was.length !== next.length ? [{ op: 'sets', lift, sets: next.length }] : []),
    ...(was[0].kg !== next[0].kg ? [{ op: 'kg', lift, v: next[0].kg ?? null }] : []),
  ];
}
export const asEdits = (draft, at, scope) => draft.map((e) => ({ week: at.week, k: at.k, scope, ...e }));

const sheetOf = (coach, at, edits) => buildSpec({ ...coach.__data().profile.plan, edits }).weeks[at.week - 1].days.find((d) => d.k === at.k).lifts;

// at: { week, k, W (the app week it is, only when its weights are known), now }
//   { lifts: [{ n, slot, comp, sets, cols, top, swap, del }] as the editor wants them, dirty }
// Your plan sets the reps and weights of the main and second lifts, so there only the number of sets
// changes; an accessory's sets are yours, with Kinbar's own pick (auto) until you type a weight.
export function draftDay(coach, clock, at, draft) {
  const pr = coach.__data().profile;
  const saved = pr.plan.edits || [];
  const unit = coach.unit();
  const all = [...saved, ...asEdits(draft, at, 'today')];
  const was = sheetOf(coach, at, saved);
  const lifts = sheetOf(coach, at, all);
  const known = at.W != null;
  const has = (l) => l.kg > 0 || (eachOf(l) || []).some((s) => s.kg > 0);
  const real = known ? weights(coach, clock, at, all) : {};
  // The same day with your own weights off it.
  const bare = known && lifts.some(has) ? weights(coach, clock, at, all.map((e) => (e.op === 'kg' ? { ...e, v: null } : e.op === 'rows' ? { ...e, v: e.v.map(({ kg, ...s }) => s) } : e))) : real; // eslint-disable-line no-unused-vars
  const word = (l) => planRows(withoutKg(l), targetsOf(pr), unit).pop().kg;
  const set = (list, k) => (list && list.length ? list[Math.min(k, list.length - 1)] : null);
  return {
    dirty: JSON.stringify(was) !== JSON.stringify(lifts),
    lifts: lifts.map((l) => {
      const mine = l.slot === 'acc';
      const rows = real[l.n] || null;
      const work = rows && rows.filter((r) => !r.top);
      const top = rows && rows.find((r) => r.top);
      const auto = bare[l.n] && bare[l.n].filter((r) => !r.top);
      const none = coach.equipOf(l.n) === 'Bodyweight' ? 'Bodyweight' : known ? 'Not set' : word(l);
      const plan = word(l);
      const kg = work && work.some((r) => r.w);
      const head = mine || kg || none === 'Bodyweight' ? unit : /%/.test(plan) ? '% of max' : 'RPE';
      const text = (k) => (kg ? num((set(work, k) || {}).w) : none === 'Bodyweight' ? 'BW' : plan.replace(/%|RPE /g, ''));
      return {
        n: l.n,
        slot: l.slot,
        comp: isComp(l.n),
        base: l.base,
        cols: [{ f: 'w', head, edit: mine }, { f: 'r', head: 'Reps', edit: mine }],
        top: l.top ? { r: '1', text: top && top.w ? num(top.w) : head === 'RPE' ? String(l.top) : `RPE ${l.top}` } : null,
        sets: setsOf(l).map((s, k) => (mine ? { ...s, auto: (set(auto, k) || {}).w || none } : { r: s.r, text: text(k) })),
        swap: l.slot !== 'main',
        del: mine,
      };
    }),
  };
}

// The sets of the day as the log starts them, by lift, with these edits in the plan.
function weights(coach, clock, at, edits) {
  const pr = coach.__data().profile;
  const c = createCoach({ now: clock });
  c.set({ data: { ...coach.__data(), profile: { ...pr, ...editsPatch(coach, edits) } } });
  const today = c.iso(c.today());
  return onDay(c, today, at.k, at.W, (id) => {
    const read = (plan) => Object.fromEntries(planned(c, plan, id).filter((l) => l.c).map((l) => [l.x.n, l.c.rows.map((r) => ({ top: r.label === 'Top', w: +r.phW || 0 }))]));
    return { ...read(c.fullPlan()), ...(at.now ? read(c.curPlan()) : null) };
  });
}
