import { createCoach } from '../src/coach';
import { bentoModel } from '../src/home/bento';
import { planMax } from '../src/program/builder';
import { defaults, setupPatch } from '../src/setup/model';

// Setup again starts from the maxes you have now, not the ones you typed the first time (2026-12-28).
const START = '2026-11-16';
const TODAY = '2026-12-21';
const at = (d) => new Date(`${d}T18:00:00`).getTime();
const coachAt = (d, profile, sessions = {}) => createCoach({ now: () => at(d), data: { profile, sessions }, view: { date: d, k: null, W: null } });
const setUp = (maxSrc) => {
  const c = coachAt(START, { unit: 'kg' });
  return { unit: 'kg', start: START, ...setupPatch(c, { ...defaults(c, START), maxes: { Squat: '200', Bench: '140.25', Deadlift: '240' }, maxSrc }, START) };
};
const did = (d, n, w) => ({ [`${d}_${n}`]: { date: d, s: 'A', updated: at(d), ex: { [n]: [{ w, r: 1, e: 8 }] } } });
const heavy = { ...did('2026-11-23', 'Squat', 200), ...did('2026-11-30', 'Squat', 205) };
const total = (c) => bentoModel(c).total;

test('it fills in what you lifted since, and leaves the rest as typed', () => {
  const c = coachAt(TODAY, setUp('tested'), heavy);
  const d = defaults(c, TODAY);
  expect(+d.maxes.Squat).toBeGreaterThan(200);
  expect(+d.maxes.Squat).toBe(Math.round(planMax(c, 'Squat') * 2) / 2);
  expect(d.maxes).toMatchObject({ Bench: '140.25', Deadlift: '240' });
  expect(d.maxSrc).toBe('tested');
});
test('going through setup without touching the maxes leaves the total alone', () => {
  // Also with a workout already done today, which the new plan reads again.
  for (const ss of [heavy, { ...heavy, ...did(TODAY, 'Squat', 210) }]) {
    const c = coachAt(TODAY, setUp('tested'), ss);
    const p2 = { ...c.__data().profile, ...setupPatch(c, defaults(c, TODAY), TODAY) };
    expect(Math.abs(total(coachAt(TODAY, p2, ss)) - total(c))).toBeLessThanOrEqual(0.5);
  }
});
test('a guess stays a guess until every lift is confirmed', () => {
  expect(defaults(coachAt(TODAY, setUp('est'), heavy), TODAY).maxSrc).toBe('est');
  const all = { ...heavy, ...did('2026-11-24', 'Bench press', 130), ...did('2026-12-01', 'Bench press', 130), ...did('2026-11-26', 'Deadlift', 225), ...did('2026-12-03', 'Deadlift', 225) };
  expect(defaults(coachAt(TODAY, setUp('est'), all), TODAY).maxSrc).toBe('tested');
});
test('the first time there is nothing to fill in', () => {
  expect(defaults(coachAt(START, { unit: 'kg' }), START)).toMatchObject({ maxes: { Squat: '', Bench: '', Deadlift: '' }, maxSrc: 'est' });
  expect(defaults(coachAt(START, null), START).maxSrc).toBe('est');
});
