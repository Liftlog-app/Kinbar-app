// What Kinbar would load on a routine's lifts, saved or not: the same numbers its log starts with.
import { createCoach } from '../coach';
import { onDay, planned, rowsOf } from '../workout/tab';
import { routineKey } from './logic';

const read = (coach, clock, r, ex) => {
  const data = coach.__data();
  const pr = data.profile || {};
  const c = createCoach({ now: clock });
  c.set({ data: { ...data, profile: { ...pr, routines: [...(pr.routines || []).filter((x) => x.id !== r.id), { ...r, ex }] } } });
  return onDay(c, c.iso(c.today()), routineKey(r.id), null, (id) => planned(c, c.curPlan(), id).map((l) => {
    const row = l.c ? rowsOf(c, l.x, l.c).pop() : null;
    return row && row.w > 0 ? { w: row.w } : { w: 0, word: c.equipOf(l.x.n) === 'Bodyweight' ? 'Bodyweight' : 'No weight yet' };
  }));
};
// One { w, word } a lift.
export const liftWeights = (coach, clock, r) => (r.ex.length ? read(coach, clock, r, r.ex) : []);
// Kinbar's own pick for lift i, without your weight: a number, or words when it can't say yet.
export function autoWeight(coach, clock, r, i) {
  const { kg, ...e } = r.ex[i]; // eslint-disable-line no-unused-vars
  const x = read(coach, clock, r, [e])[0];
  return x.w || (x.word === 'Bodyweight' ? x.word : 'Not set');
}
