// Clicks through the prototype's workout logic: start, log sets, PR, rest, summary.
import { PLAN, startWorkout, nextSet, logSet, summary } from '../workout';

const T0 = new Date('2026-11-28T10:00:00').getTime();

test('sample Push day: suggestion, PR, rest and summary', () => {
  let wo = startWorkout(T0);
  expect(PLAN.map((x) => x.n)).toEqual(['Bench press', 'Seated DB shoulder press', 'Triceps pushdown']);

  const n0 = nextSet(wo, 0);
  expect(n0).toMatchObject({ k: 0, w: 195, reps: 8, rpe: 8, src: 'last', plates: '45 + 25 + 5 per side' });

  // Heavier than suggested at RPE 9: beats the sample best e1RM (259) -> PR, longer rest
  let r = logSet(wo, 0, { w: '205', r: '8', e: 9 });
  expect(r.error).toBeUndefined();
  expect(r.pr).toBe(true);
  expect(r.rest).toEqual({ sec: 225, why: 'longer: RPE 9 set' });
  wo = r.wo;
  expect(wo.sets['Bench press']).toEqual([{ w: 205, r: 8, t: 8, e: 9, pr: true }]);

  // Next set now uses today's set: 266.5 / (1 + 10/30) = 199.9 -> 200
  expect(nextSet(wo, 0).w).toBe(200);
  r = logSet(wo, 0, {}); // blank = take the suggestion
  expect(r.set).toEqual({ w: 200, r: 8, t: 8 });
  expect(r.pr).toBe(false);
  expect(r.rest.sec).toBe(180);
  wo = r.wo;

  // Accessory: not a barbell lift, rounds to 5 lb; no plate text
  const n1 = nextSet(wo, 1);
  expect(n1.w).toBe(55); // 55 x 10 @ 8 last time -> 77 / 1.4
  expect(n1.plates).toBe('');
  r = logSet(wo, 1, { w: '55', r: '10', e: 8 });
  expect(r.pr).toBe(false);
  expect(r.rest.sec).toBe(90);
  wo = r.wo;

  expect(logSet(wo, 2, { w: 'abc' }).error).toBe('Enter a weight');
  expect(logSet(wo, 2, { w: '50', r: '2.5' }).error).toBe('Enter whole reps');

  const s = summary(wo, T0 + 47 * 60000);
  expect(s).toEqual({ mins: 47, sets: 3, volume: 205 * 8 + 200 * 8 + 55 * 10, prs: [{ n: 'Bench press', w: 205, r: 8, e1rm: 267 }] });
});
