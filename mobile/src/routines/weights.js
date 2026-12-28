// What Kinbar would load on a routine's lifts, saved or not: the same numbers its log starts with.
import { createCoach } from '../coach';
import { withoutKg } from '../program/each';
import { onDay, planned, rowsOf } from '../workout/tab';
import { routineKey } from './logic';

const read = (coach, clock, r, ex, one) => {
  const data = coach.__data();
  const pr = data.profile || {};
  const c = createCoach({ now: clock });
  c.set({ data: { ...data, profile: { ...pr, routines: [...(pr.routines || []).filter((x) => x.id !== r.id), { ...r, ex }] } } });
  return onDay(c, c.iso(c.today()), routineKey(r.id), null, (id) => planned(c, c.curPlan(), id).map((l) => one(c, l)));
};
const last = (c, l) => {
  const row = l.c ? rowsOf(c, l.x, l.c).pop() : null;
  return row && row.w > 0 ? { w: row.w, kg: row.kg } : { w: 0, word: c.equipOf(l.x.n) === 'Bodyweight' ? 'Bodyweight' : 'No weight yet' };
};
// One { w, word } a lift.
export const liftWeights = (coach, clock, r) => (r.ex.length ? read(coach, clock, r, r.ex, last) : []);
// Kinbar's own pick for every set, without your weights: [[80, 80, 85], ['Bodyweight', ...]].
export const autoSets = (coach, clock, r) => (r.ex.length ? read(coach, clock, r, r.ex.map(withoutKg), (c, l) => {
  const word = c.equipOf(l.x.n) === 'Bodyweight' ? 'Bodyweight' : 'Not set';
  return l.c ? l.c.rows.map((row) => +row.phW || word) : [];
}) : []);
