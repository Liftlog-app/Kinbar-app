import { rpeAt, pctOfMax } from '../src/coach/rpeChart';
import { lastSameDay, vsTarget } from '../src/workout/focusLog';

// Workout list on Kinbar's plan (Nheil 2026-12-21): a grey RPE hint per set, a logged set
// checked against the plan's target, and "Last" = the same plan day last time.
describe('RPE hint from the plan %', () => {
  test('a set at a chart cell reads back its RPE', () => {
    expect(rpeAt(pctOfMax(3, 8) * 100, 3)).toBe(8);
    expect(rpeAt(pctOfMax(1, 9) * 100, 1)).toBe(9);
  });
  test('plan numbers: 3 at 85 %, a 92.5 % single, light volume', () => {
    expect(rpeAt(85, 3)).toBe(7.5);
    expect(rpeAt(92.5, 1)).toBe(8);
    expect(rpeAt(62.5, 8)).toBe(6);
    expect(rpeAt(null, 3)).toBeNull();
  });
});

describe('logged set against the target', () => {
  const row = { phW: '150', phR: '3' };
  test('the plan weight and reps are on target, not a drop', () => {
    expect(vsTarget(row, '150', '3', 'kg')).toEqual({ text: 'On target', tone: 'same' });
  });
  test('under is red, over is green', () => {
    expect(vsTarget(row, '147.5', '3', 'kg')).toEqual({ text: '▼ 2.5 kg under target', tone: 'drop' });
    expect(vsTarget(row, '150', '2', 'kg')).toEqual({ text: '▼ 1 rep under target', tone: 'drop' });
    expect(vsTarget(row, '150', '5', 'kg')).toEqual({ text: '▲ 2 reps over target', tone: 'gain' });
  });
  test('no target (free weights, rep ranges): no answer', () => {
    expect(vsTarget({ phW: '', phR: '3' }, '100', '3', 'kg')).toBeNull();
    expect(vsTarget({ phW: '100', phR: '' }, '100', '3', 'kg')).toBeNull();
  });
});

test('last time on a plan = the same day last time, not the last squat', () => {
  const sessions = {
    a: { date: '2026-12-07', s: 'C', ex: { Squat: [{ w: 150, r: 3 }] } },
    b: { date: '2026-12-10', s: 'A', ex: { Squat: [{ w: 120, r: 6 }] } },
    c: { date: '2026-12-14', s: 'A', ex: { Squat: [{ w: 122.5, r: 6 }] } },
    now: { date: '2026-12-16', s: 'C', live: true, ex: { Squat: [{ w: 152.5, r: 3 }] } },
  };
  expect(lastSameDay(sessions, 'C', 'Squat', 'now', '2026-12-16')).toEqual({ date: '2026-12-07', sets: [{ w: 150, r: 3 }] });
  expect(lastSameDay(sessions, 'A', 'Squat', 'now', '2026-12-16').date).toBe('2026-12-14');
  expect(lastSameDay(sessions, 'D', 'Squat', 'now', '2026-12-16')).toBeNull();
});

describe('plan weights come from a steady max', () => {
  const { createCoach } = require('../src/coach');
  const { ruleWeight } = require('../src/program/builder');
  const T = new Date(2026, 11, 9, 18).getTime(); // Wed 9 Dec
  const coachOf = (sessions) => {
    const c = createCoach({ now: () => T });
    c.set({ data: { profile: { units: 'kg', maxes: { Squat: '200', Bench: '140', Deadlift: '240' } }, sessions }, view: { tab: 'home', date: '2026-12-09', k: null, W: null } });
    return c;
  };
  const x = { n: 'Squat', sets: 3, reps: '6', pct: 65 };

  test('a light set logged today without an RPE does not cut the rest of the day', () => {
    const today = { t: { date: '2026-12-09', s: 'A', live: true, ex: { Squat: [{ w: 130, r: 6 }] } } };
    expect(ruleWeight(coachOf(today), x).w).toBe(ruleWeight(coachOf({}), x).w);
  });
  test('last week: sets without an RPE are not read as max efforts; with one, the max moves 2.5 % at most', () => {
    const noRpe = { a: { date: '2026-12-02', s: 'A', ex: { Squat: [{ w: 130, r: 6 }] } } };
    expect(ruleWeight(coachOf(noRpe), x).w).toBe(ruleWeight(coachOf({}), x).w);
    // a light day logged at the recommended RPE 6 leaves the max alone too
    const light = { a: { date: '2026-12-02', s: 'A', ex: { Squat: [{ w: 130, r: 6, e: 6 }] } } };
    expect(ruleWeight(coachOf(light), x).w).toBe(ruleWeight(coachOf({}), x).w);
    const easy = { a: { date: '2026-12-02', s: 'C', ex: { Squat: [{ w: 170, r: 3, e: 7 }] } } };
    const m = ruleWeight(coachOf(easy), x);
    expect(m.why).toMatch(/^65% of your estimated max \(202 /);
  });
});
