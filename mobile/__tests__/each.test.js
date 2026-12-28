import { createCoach } from '../src/coach';
import { convertUnits } from '../src/data/units';
import { trimLift } from '../src/coach/today';
import { applyEdits as planEdits } from '../src/plan/edits';
import { liftWeights } from '../src/routines/weights';
import { routineKey, routinePlan, withSwap } from '../src/routines/logic';
import { atSet, eachOf, setsOf, setsText, withCount, withSets } from '../src/program/each';
import { draftOf, liftLine, renamed, setTarget, toProgram } from '../src/program/own';
import { applyEdits, keepPatch } from '../src/workout/edits';
import { logCard } from '../src/workout/logCard';
import { cardModel } from '../src/workout/logic';
import { onDay, planned, rowsOf } from '../src/workout/tab';

// Different numbers on each set of a lift (the editing screen, Nheil 2026-12-28).
const T0 = new Date(2026, 11, 2, 18, 0).getTime();
const TODAY = '2026-12-02';
const clock = () => T0;
const CURL = { n: 'Barbell curl', sets: 3, reps: '8', kg: 30, each: [{ r: '8', kg: 30 }, { r: '8', kg: 30 }, { r: '6', kg: 35 }] };
const coachWith = (profile) => {
  const c = createCoach({ now: clock });
  c.set({ data: { profile: { unit: 'kg', ...profile }, sessions: {} } });
  return c;
};
const routine = (ex) => ({ id: 'a', name: 'Arms', at: T0, ex });

describe('sets with their own numbers', () => {
  test('are only written when they differ, and the entry stays readable without them', () => {
    const e = withSets({ n: 'Barbell curl', sets: 3, reps: '8–12', kg: 20 }, [{ r: 8, kg: 30 }, { r: 8, kg: 30 }, { r: 6, kg: 35 }]);
    expect(e).toEqual(CURL);
    expect(withSets(e, [{ r: 8 }, { r: 8 }])).toEqual({ n: 'Barbell curl', sets: 2, reps: '8' });
    expect(setsOf(e)).toEqual(CURL.each);
    expect(setsOf({ n: 'Squat', sets: 3, reps: '5, 3, 1' }).map((s) => s.r)).toEqual(['5', '3', '1']);
    expect(atSet(e, 9)).toEqual({ n: 'Barbell curl', sets: 3, reps: '6', kg: 35 });
    expect(setsText(e)).toBe('3 sets');
  });

  test('stop counting when something changes only the sets, reps or weight', () => {
    expect(eachOf({ ...CURL, sets: 4 })).toBe(null);
    expect(eachOf({ ...CURL, reps: '10' })).toBe(null);
    expect(eachOf({ ...CURL, kg: 25 })).toBe(null);
    expect(withCount(CURL, 4).each.map((s) => s.r)).toEqual(['8', '8', '6', '6']);
    expect(withCount(CURL, 2)).toEqual({ n: 'Barbell curl', sets: 2, reps: '8', kg: 30 });
  });

  test('a routine: every set comes up with its own reps and weight', () => {
    const c = coachWith({ routines: [routine([CURL])] });
    const x = routinePlan(c.__data(), routineKey('a'))[0];
    onDay(c, TODAY, routineKey('a'), null, (id) => {
      const card = cardModel(c, x, 0, id, null);
      expect(card.rows.map((r) => [r.phW, r.phR])).toEqual([['30', '8'], ['30', '8'], ['35', '6']]);
      expect(cardModel(c, x, 0, id, null, [], 0, { dl: true }).rows.map((r) => r.phW)).toEqual(['17.5', '17.5']);
      const log = logCard(c, x, 0, id, null);
      expect(log.rows.map((r) => r.phW)).toEqual(['30', '30', '35']);
      expect(log.tagline).toBe('3 sets');
      const [l] = planned(c, [x], id);
      expect(rowsOf(c, l.x, l.c)[0]).toMatchObject({ sets: '3 sets', kg: '30–35 kg' });
      expect(rowsOf(c, l.x, l.c, true)[0].kg).toBe('30 kg');
    });
    expect(liftWeights(c, clock, routine([CURL]))[0].kg).toBe('30–35 kg');
  });

  test('without a weight of your own Kinbar picks one for each set’s reps', () => {
    const c = coachWith({});
    c.set({ data: { profile: { unit: 'kg' }, sessions: { a: { date: '2026-11-30', s: 'x', ex: { 'Barbell curl': [{ w: 40, r: 8, e: 8 }] } } } } });
    const x = { n: 'Barbell curl', sets: 2, reps: '12', rpe: null, each: [{ r: '12' }, { r: '5' }] };
    const [a, b] = cardModel(c, x, 0, 'z', null).rows;
    expect(+a.phW).toBeLessThan(+b.phW);
    expect([a.phR, b.phR]).toEqual(['12', '5']);
  });

  test('another lift keeps the reps, not the weights', () => {
    expect(withSwap(routine([CURL]), 0, 'Hammer curl').ex[0]).toEqual({ n: 'Hammer curl', sets: 3, reps: '8', each: [{ r: '8' }, { r: '8' }, { r: '6' }] });
  });

  test('your own program: % by set, and the same effort as RPE', () => {
    const e = { n: 'Squat', sets: 2, reps: '5', tgt: 'pct', pct: 70, rpe: 7, each: [{ r: '5', pct: 70 }, { r: '3', pct: 80 }] };
    expect(liftLine(e)).toBe('Squat 2 sets @ 70–80%');
    const rpe = setTarget(e, 'rpe');
    expect(eachOf(rpe).map((s) => s.pct)).toEqual([undefined, undefined]);
    expect(rpe.each[0].rpe).toBe(rpe.rpe);
    expect(eachOf(setTarget(rpe, 'pct'))).toHaveLength(2);
    expect(eachOf(renamed(e, 'Leg press'))[1].rpe).toBeGreaterThan(5);
    const p = toProgram({ name: 'Mine', meet: null, blocks: [{ name: 'A', weeks: 4, days: [{ ex: [e] }] }] });
    expect(p.days[0].ex[0]).toEqual({ n: 'Squat', sets: 2, reps: '5' }); // the shape older readers know
    expect(draftOf(p).blocks[0].days[0].ex[0].each).toEqual(e.each);
    const c = coachWith({ maxes: { Squat: 200, Bench: 100, Deadlift: 220 }, program: p });
    const x = c.planFor(p.days[0].k, 1)[0];
    expect(cardModel(c, x, 0, 'z', null).rows.map((r) => [r.phW, r.phR])).toEqual([['140', '5'], ['160', '3']]);
  });

  test('a plan day: sets one by one on an accessory only', () => {
    const plan = { weeks: [{ block: 'A', days: [{ k: 'd', lifts: [{ n: 'Squat', slot: 'main', sets: 3, reps: '5', pct: 70 }, { n: 'Leg curl', slot: 'acc', sets: 3, reps: '8–12', rpe: 7 }] }] }] };
    const v = [{ r: '10', kg: 40 }, { r: '8', kg: 45 }];
    const at = { week: 1, k: 'd', scope: 'today', op: 'rows', v };
    const [squat, curl] = planEdits(plan, [{ ...at, lift: 'Squat' }, { ...at, lift: 'Leg curl' }]).weeks[0].days[0].lifts;
    expect(squat.sets).toBe(3);
    expect(curl).toMatchObject({ sets: 2, reps: '10', kg: 40, each: [{ r: '10', kg: 40 }, { r: '8', kg: 45 }] });
    const swap = planEdits(plan, [{ ...at, lift: 'Leg curl' }, { ...at, op: 'swap', lift: 'Leg curl', n: 'Leg press' }]).weeks[0].days[0].lifts[1];
    expect(swap.kg).toBe(undefined);
    expect(swap.each.every((s) => !s.kg)).toBe(true);
  });

  test('a lighter day takes the last set, today’s changes keep the rest', () => {
    expect(trimLift(CURL)).toMatchObject({ sets: 2, reps: '8', kg: 30 });
    const [y] = applyEdits([CURL], { list: [{ n: 'Barbell curl', sets: 4 }] });
    expect(eachOf(y)).toHaveLength(4);
    const [z] = applyEdits([CURL], { list: [{ n: 'Barbell curl', reps: '10' }] });
    expect(z).toMatchObject({ reps: '10', sets: 3 });
    expect(z.each).toBe(undefined);
    const c = coachWith({ routines: [routine([CURL])] });
    const kept = keepPatch(c, c.__data(), routineKey('a'), 1, [{ n: 'Hammer curl', from: 'Barbell curl', sets: 4 }], []);
    expect(kept.routines[0].ex[0].each).toEqual([{ r: '8' }, { r: '8' }, { r: '6' }, { r: '6' }]);
  });

  test('pounds and back', () => {
    const data = { profile: { unit: 'kg', routines: [routine([CURL])], plan: { edits: [{ op: 'rows', lift: 'Leg curl', v: [{ r: '8', kg: 40 }, { r: '6' }] }] } }, sessions: {} };
    const lb = convertUnits(data, 'lb', 1);
    expect(eachOf(lb.profile.routines[0].ex[0])[2].kg).toBeCloseTo(77.16, 1);
    expect(lb.profile.plan.edits[0].v[0].kg).toBeCloseTo(88.18, 1);
    const back = convertUnits(lb, 'kg', 1);
    expect(back.profile.routines[0].ex[0].each).toEqual(CURL.each);
  });
});
