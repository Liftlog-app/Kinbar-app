import {
  addDays, checkAttempts, checkEdit, checkMeetPlan, checkNoStacking, doneWeeksKept, heavyLowerClashes,
  isHeavyLower, mondayOf, weeksOut,
} from '../src/plan/rules';
import { buildMeetPlan } from '../test-support/refMeetPlan';

// The rule checkers themselves (src/plan/rules.js): each must pass a good plan and catch a
// plan that breaks its rule, or the meet-plan sweeps in plan-meet.test.js prove nothing.
const copy = (o) => JSON.parse(JSON.stringify(o));
const good = (weeks = 12, days = 4) => buildMeetPlan({ start: '2026-12-16', meet: addDays('2026-12-14', 7 * (weeks - 1) + 5), daysPerWeek: days });

describe('dates', () => {
  test('mondayOf and weeksOut', () => {
    expect(mondayOf('2026-12-16')).toBe('2026-12-14'); // Wed → Mon
    expect(mondayOf('2026-12-20')).toBe('2026-12-14'); // Sun → Mon
    expect(mondayOf('2026-12-14')).toBe('2026-12-14');
    expect(weeksOut('2026-12-16', '2026-12-19')).toBe(1); // meet this Saturday
    expect(weeksOut('2026-12-16', '2026-12-21')).toBe(2); // next Monday
    expect(weeksOut('2026-12-16', '2027-03-27')).toBe(15);
  });
  test('weeksOut is right across daylight saving and new year, for 400 days', () => {
    for (let i = 0; i < 400; i++) {
      const d = addDays('2026-10-01', i);
      expect(weeksOut('2026-10-01', d)).toBe(Math.floor((i + 3) / 7) + 1); // 2026-10-01 is a Thursday
    }
  });
});

describe('checkMeetPlan catches broken plans', () => {
  test('a good plan passes', () => expect(checkMeetPlan(good())).toEqual([]));
  test('wrong length', () => {
    const p = good();
    p.weeks.pop();
    expect(checkMeetPlan(p).join()).toMatch(/weeks out/);
  });
  test('meet week not a taper', () => {
    const p = good();
    p.weeks[p.weeks.length - 1].phase = 'peak';
    expect(checkMeetPlan(p).join()).toMatch(/not taper/);
  });
  test('taper too early', () => {
    const p = good();
    p.weeks[4].phase = 'taper';
    expect(checkMeetPlan(p).join()).toMatch(/taper week sits before the end|goes back/);
  });
  test('meet week keeps full volume', () => {
    const p = good();
    for (const d of p.weeks[p.weeks.length - 1].days) for (const l of d.lifts) if (l.slot === 'main') l.sets = 10;
    expect(checkMeetPlan(p).join()).toMatch(/does not cut main-lift sets/);
  });
  test('training on meet day', () => {
    const p = good();
    const w = p.weeks[p.weeks.length - 1];
    w.days.push({ k: 'X', date: p.meet, lifts: [] });
    expect(checkMeetPlan(p).join()).toMatch(/on or after the meet/);
  });
  test('a 4-week plan with a strength block (under 6 weeks = Peak + Taper only)', () => {
    const p = good(4);
    p.weeks[0].phase = 'build';
    expect(checkMeetPlan(p).join()).toMatch(/Peak \+ Taper only/);
  });
  test('a 20-week plan that starts meet prep straight away', () => {
    const p = good(20);
    p.weeks[0].phase = 'build';
    expect(checkMeetPlan(p).join()).toMatch(/should be off-season/);
  });
  test('stacked days in a week', () => {
    const p = good();
    p.weeks[2].days.push({ ...copy(p.weeks[1].days[0]), k: 'A2', date: addDays(p.weeks[2].start, 6) });
    expect(checkMeetPlan(p).join()).toMatch(/stacks 5 days/);
  });
});

describe('heavy lower-body days ~48 h apart', () => {
  const sq = (pct, reps = '3') => ({ n: 'Squat', slot: 'main', sets: 3, reps, pct });
  test('what counts as heavy', () => {
    expect(isHeavyLower(sq(85, '5'))).toBe(true);
    expect(isHeavyLower(sq(70, '2'))).toBe(true); // 3 reps or fewer
    expect(isHeavyLower(sq(70, '5'))).toBe(false);
    expect(isHeavyLower({ n: 'Deadlift', slot: 'second', sets: 3, reps: '5', rpe: 8 })).toBe(true);
    expect(isHeavyLower({ n: 'Leg press', slot: 'acc', sets: 3, reps: '2', rpe: 9 })).toBe(false); // accessories never
    expect(isHeavyLower({ n: 'Bench press', slot: 'main', sets: 3, reps: '1', pct: 95 })).toBe(false);
  });
  test('consecutive heavy days clash, two days apart is fine', () => {
    const d = (date, pct) => ({ date, lifts: [sq(pct)] });
    expect(heavyLowerClashes([d('2026-12-14', 85), d('2026-12-15', 85)])).toHaveLength(1);
    expect(heavyLowerClashes([d('2026-12-14', 85), d('2026-12-16', 85)])).toEqual([]);
    expect(heavyLowerClashes([d('2026-12-14', 85), { date: '2026-12-15', lifts: [sq(60, '5')] }])).toEqual([]); // light day between
  });
});

describe('done weeks and stacking', () => {
  test('a changed done week is caught, matched by date not number', () => {
    const a = good();
    const b = copy(a);
    expect(doneWeeksKept(a, b, [a.weeks[0].start, a.weeks[1].start])).toEqual([]);
    b.weeks[1].days[0].lifts[0].sets += 1;
    expect(doneWeeksKept(a, b, [a.weeks[1].start])).toEqual([`done week ${a.weeks[1].start} changed`]);
  });
  test('a missed day pushed into next week is caught', () => {
    const a = good(12, 3);
    const b = copy(a);
    b.weeks[3].days.push({ ...copy(a.weeks[2].days[0]), k: 'A-missed' });
    expect(checkNoStacking(a, b, 3).join()).toMatch(/gained 1 missed day/);
  });
});

describe('edit scope', () => {
  // good(12): weeks 1–8 strength, 9–11 peak, 12 taper (meet on the Saturday).
  const p = good(12);
  const ed = (scope, slot, kind, lift, k) => ({ week: 3, k, lift, slot, kind, scope });
  const setAll = (plan, cells, lift, sets) => {
    const q = copy(plan);
    for (const [wn, k] of cells) q.weeks[wn - 1].days.find((d) => d.k === k).lifts.find((l) => l.n === lift).sets = sets;
    return q;
  };
  test('Just today: only that day changes', () => {
    const e = ed('today', 'main', 'sets', 'Squat', 'A');
    expect(checkEdit(p, setAll(p, [[3, 'A']], 'Squat', 9), e)).toEqual([]);
    expect(checkEdit(p, setAll(p, [[3, 'A'], [4, 'A']], 'Squat', 9), e).join()).toMatch(/outside its scope/);
  });
  test('From now on, Main sets: rest of this block only, never the next block', () => {
    const e = ed('forward', 'main', 'sets', 'Squat', 'A');
    const block = [3, 4, 5, 6, 7, 8].map((n) => [n, 'A']); // weeks 1–8 are the strength block
    expect(checkEdit(p, setAll(p, block, 'Squat', 9), e)).toEqual([]);
    expect(checkEdit(p, setAll(p, [...block, [9, 'A']], 'Squat', 9), e).join()).toMatch(/week 9 day A, outside/);
    expect(checkEdit(p, setAll(p, [[3, 'A']], 'Squat', 9), e).join()).toMatch(/missed week 4/);
  });
  test('From now on, accessory: carries into every later block', () => {
    const e = ed('forward', 'acc', 'sets', 'Leg press', 'A');
    const all = [3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => [n, 'A']);
    const cells = all.concat(p.weeks[11].days.some((d) => d.k === 'A') ? [[12, 'A']] : []);
    expect(checkEdit(p, setAll(p, cells, 'Leg press', 4), e)).toEqual([]);
  });
  test('done weeks never change, whatever the scope', () => {
    const e = { ...ed('everywhere', 'acc', 'sets', 'Leg press', 'A'), week: 1 };
    const cells = p.weeks.filter((w) => w.days.some((d) => d.k === 'A')).map((w) => [w.n, 'A']);
    expect(checkEdit(p, setAll(p, cells, 'Leg press', 4), e, [p.weeks[0].start]).join()).toMatch(/done week .* changed/);
  });
});

describe('attempts', () => {
  test('opener ≤ 2nd ≤ 3rd', () => {
    expect(checkAttempts({ opener: 200, second: 210, third: 217.5 }, { recentBest: 205, best: 215 }).errors).toEqual([]);
    expect(checkAttempts({ opener: 210, second: 200, third: 217.5 }, { recentBest: 215, best: 215 }).errors.join()).toMatch(/opener ≤ 2nd ≤ 3rd/);
  });
  test('opener capped at a weight lifted in the last 3 weeks', () => {
    expect(checkAttempts({ opener: 207.5, second: 215, third: 220 }, { recentBest: 205, best: 215 }).errors.join()).toMatch(/last 3 weeks/);
  });
  test('3rd more than ~2.5% over the best warns, does not error', () => {
    const r = checkAttempts({ opener: 200, second: 212.5, third: 222.5 }, { recentBest: 205, best: 215 });
    expect(r.errors).toEqual([]);
    expect(r.warnings.join()).toMatch(/2.5% over your best/);
    expect(checkAttempts({ opener: 200, second: 212.5, third: 220 }, { recentBest: 205, best: 215 }).warnings).toEqual([]);
  });
});
