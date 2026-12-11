import { createCoach } from '../src/coach';
import { blockAt, build, hooks, pctFor, toV2, totalWeeks } from '../src/program/builder';
import { editProgram } from '../src/program/logic';
import { weightFor } from '../src/coach/rpeChart';

// Plan math that is in the app today, run many times (testing plan layer 2, 2026-12-11):
// Builder blocks and weeks, the 15-week periodized plan, estimated maxes, and the rule that
// editing a plan never rewrites logged workouts. Pure functions, no screens, so it is fast.
const T0 = new Date(2026, 11, 16, 18, 0).getTime(); // Wed 16 Dec 2026
const START = '2026-11-30'; // a Monday: 16 Dec is calendar week 3
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
const LEGACY = {
  name: 'Mine',
  periodize: false,
  days: [
    { k: 'a', n: 'Day A', c: '#d8342c', ex: [{ n: 'Back squat', sets: 4, reps: '5' }, { n: 'Bench press', sets: 3, reps: '8' }] },
    { k: 'b', n: 'Day B', c: '#2a63d4', ex: [{ n: 'Deadlift', sets: 3, reps: '3' }, { n: 'Barbell row', sets: 3, reps: '10' }] },
  ],
};
const coachWith = (program, sessions = {}, opts = {}) =>
  createCoach({ now: () => T0, data: { profile: { start: START, unit: 'kg', program }, sessions }, view: { date: '2026-12-16', k: null }, ...opts });

// A random Builder program: 1–6 blocks of 1–16 weeks.
function randomBuilder(r) {
  const p = toV2(LEGACY);
  const n = 1 + Math.floor(r() * 6);
  p.blocks = Array.from({ length: n }, (_, i) => ({
    name: `B${i + 1}`,
    weeks: 1 + Math.floor(r() * 16),
    days: { a: [{ n: 'Back squat', sets: 1 + i, reps: '5', tgt: 'pct', pct: 60 + i }], b: [{ n: 'Deadlift', sets: 1 + i, reps: '3' }] },
  }));
  return p;
}

describe('Builder blocks and weeks', () => {
  test('500 random programs: weeks walk every block in order, then the cycle repeats', () => {
    const r = rng(1);
    for (let i = 0; i < 500; i++) {
      const p = randomBuilder(r);
      const T = totalWeeks(p);
      expect(T).toBe(p.blocks.reduce((a, b) => a + b.weeks, 0));
      const seen = [];
      for (let wk = 1; wk <= T; wk++) {
        const { bi, wi } = blockAt(p, wk);
        expect(wi).toBeGreaterThanOrEqual(1);
        expect(wi).toBeLessThanOrEqual(p.blocks[bi].weeks);
        seen.push(`${bi}.${wi}`);
        expect(blockAt(p, wk + T)).toEqual(blockAt(p, wk)); // next cycle is the same
        expect(hooks.planFor(p, 'a', wk)[0].sets).toBe(bi + 1); // planFor reads that block
      }
      const expected = p.blocks.flatMap((b, bi) => Array.from({ length: b.weeks }, (_, j) => `${bi}.${j + 1}`));
      expect(seen).toEqual(expected);
    }
  });

  test('a plan’s own week count: week 1 on the week it started, +1 a week, wraps at the end', () => {
    const r = rng(2);
    for (let i = 0; i < 200; i++) {
      const p = { ...randomBuilder(r), w0: 1 + Math.floor(r() * 30) };
      const T = totalWeeks(p);
      expect(hooks.wkOf(p, p.w0)).toBe(1);
      for (let W = p.w0; W < p.w0 + 3 * T; W++) expect(hooks.wkOf(p, W)).toBe(((W - p.w0) % T) + 1);
    }
  });

  test('% waves repeat through a block', () => {
    const e = { prog: 'wave', wave: [70, 75, 80] };
    expect([1, 2, 3, 4, 5, 6, 7].map((wi) => pctFor(e, wi))).toEqual([70, 75, 80, 70, 75, 80, 70]);
    expect(pctFor({ tgt: 'pct', pct: 85 }, 9)).toBe(85);
    expect(pctFor({ tgt: 'rpe', rpe: 8 }, 1)).toBeNull();
  });
});

describe('15-week periodized plan (Hypertrophy, Strength, Peak, test week)', () => {
  const coach = coachWith(LEGACY);
  const ex = LEGACY.days[0].ex;
  const plan = (wk) => coach.periodize(ex, wk);
  const top = (x) => +String(x.note || '').match(/(\d+)%/)[1];

  test('deload weeks 5 and 10: half the sets, RPE 6', () => {
    for (const wk of [5, 10]) for (const [i, x] of plan(wk).entries()) {
      expect(x.rpe).toBe(6);
      expect(x.sets).toBe(Math.ceil(plan(wk - 1)[i].sets / 2));
    }
  });
  test('RPE never drops inside a block; deloads are lighter than the weeks around them', () => {
    for (const [a, b] of [[1, 4], [6, 9], [11, 14]]) {
      for (let wk = a + 1; wk <= b; wk++) expect(plan(wk)[0].rpe).toBeGreaterThanOrEqual(plan(wk - 1)[0].rpe);
    }
    for (const wk of [5, 10]) expect(plan(wk)[0].rpe).toBeLessThan(Math.min(plan(wk - 1)[0].rpe, plan(wk + 1)[0].rpe));
  });
  test('peak block: the main lift’s % of max climbs every week and reps come down', () => {
    for (let wk = 12; wk <= 14; wk++) expect(top(plan(wk)[0])).toBeGreaterThan(top(plan(wk - 1)[0]));
    expect(plan(11)[0].reps).toBe('4');
    expect(plan(13)[0].reps).toBe('2');
  });
  test('week 15 tests the main lift only', () => {
    expect(plan(15)).toHaveLength(1);
    expect(plan(15)[0]).toMatchObject({ n: 'Back squat', test: true, rpe: 10 });
  });
  test('weeks count 1–15 then start again, for 10 years of weeks', () => {
    for (let W = 1; W <= 520; W++) expect(coach.wkOf(W)).toBe(((W - 1) % 15) + 1);
  });
});

describe('estimated max (RPE chart, Nheil 2026-12-11)', () => {
  const coach = coachWith(LEGACY);
  test('a single at RPE 10 is exactly the weight lifted', () => {
    for (let w = 20; w <= 400; w += 2.5) expect(coach.e1(w, 1, 10)).toBeCloseTo(w, 9);
  });
  test('the chart’s published cells (Tuchscherer / RTS)', () => {
    const pct = (r, rpe) => Math.round((1000 * 1000) / coach.e1(1000, r, rpe)) / 10;
    expect(pct(1, 10)).toBe(100);
    expect(pct(2, 10)).toBe(95.5);
    expect(pct(3, 10)).toBe(92.2);
    expect(pct(1, 8)).toBe(92.2); // 3 @ 10 and 1 @ 8 are the same cell
    expect(pct(1, 6.5)).toBe(87.8);
    expect(pct(5, 8)).toBe(81.1);
    expect(pct(10, 10)).toBe(73.9);
  });
  test('more reps, or reps in reserve (lower RPE), always mean a higher estimate, 1–20 reps', () => {
    for (let r = 1; r < 20; r++) expect(coach.e1(100, r + 1, 9)).toBeGreaterThan(coach.e1(100, r, 9));
    for (let rpe = 5; rpe < 10; rpe += 0.5) expect(coach.e1(100, 3, rpe)).toBeGreaterThan(coach.e1(100, 3, rpe + 0.5));
  });
  test('no jump where the chart ends (10 reps @ 6.5) and the formula takes over', () => {
    const a = coach.e1(100, 10, 6.5);
    const b = coach.e1(100, 10, 6.25);
    const c = coach.e1(100, 10.5, 6.5);
    expect(Math.abs(b - a) / a).toBeLessThan(0.02);
    expect(Math.abs(c - a) / a).toBeLessThan(0.02);
  });
  test('estimate → suggested weight → estimate comes back to the same max (one table both ways)', () => {
    const r = rng(4);
    for (let i = 0; i < 1000; i++) {
      const est = 60 + r() * 300;
      const reps = 1 + Math.floor(r() * 12);
      const rpe = 6 + Math.floor(r() * 9) / 2;
      const w = weightFor(est, reps, rpe);
      expect(coach.e1(w, reps, rpe)).toBeCloseTo(est, 6);
    }
  });
  test('a set logged without RPE counts as RPE 10', () => {
    expect(coach.estSet({ w: 100, r: 5 })).toBe(coach.e1(100, 5, 10));
    expect(coach.estSet({ w: 100, r: 5, e: 8 })).toBe(coach.e1(100, 5, 8));
  });
  test('the HTML app keeps Epley (it is being retired)', () => {
    const html = coachWith(LEGACY, {}, { html: true });
    expect(html.e1(200, 1, 10)).toBeCloseTo((200 * 31) / 30, 9);
  });
});

describe('done weeks never change: plan edits leave logged workouts alone', () => {
  const sessions = {
    '2026-11-30_a': { date: '2026-11-30', s: 'a', ex: { 'Back squat': [{ w: 140, r: 5, e: 8 }] } },
    '2026-12-03_b': { date: '2026-12-03', s: 'b', ex: { Deadlift: [{ w: 180, r: 3, e: 8 }] } },
  };
  test('300 random Builder edits: every patch is the program only, never sessions', () => {
    const r = rng(3);
    let program = toV2(LEGACY);
    const snap = JSON.stringify(sessions);
    for (let i = 0; i < 300; i++) {
      const coach = coachWith(program, JSON.parse(snap));
      const ops = [
        () => build.addBlock(coach),
        () => build.blockWeeks(coach, 0, r() < 0.5 ? 1 : -1),
        () => build.field(coach, 0, Math.floor(r() * 2), 0, 'sets', String(1 + Math.floor(r() * 8))),
        () => build.field(coach, 0, 0, 0, 'pct', String(60 + Math.floor(r() * 35))),
        () => build.addEx(coach, 0, 1, 'Leg press'),
        () => build.removeEx(coach, 0, 1, 1),
        () => build.move(coach, 0, 0, 0, 1),
      ];
      const patch = ops[Math.floor(r() * ops.length)]();
      if (!patch) continue;
      expect(Object.keys(patch).filter((k) => k !== 'program' && k !== 'swaps')).toEqual([]);
      program = patch.program;
    }
    expect(JSON.stringify(sessions)).toBe(snap);
  });
  test('editing the periodized plan is the program only too', () => {
    const coach = coachWith({ ...LEGACY, periodize: true }, sessions);
    const patch = editProgram(coach, (p) => { p.days[0].ex[0].sets = 6; });
    expect(Object.keys(patch)).toEqual(['program']);
  });
});

describe('weeks follow the calendar; missed days are skipped, never stacked (PRD scheduling)', () => {
  const logged = (date, s) => ({ date, s, ex: { x: [{ w: 100, r: 5 }] } });
  // Week 1 fully done, week 2 only Day A, today is in calendar week 3.
  const sessions = { w1a: logged('2026-11-30', 'a'), w1b: logged('2026-12-02', 'b'), w2a: logged('2026-12-07', 'a') };
  test('a week with every day logged is done; one with a day missing is not', () => {
    const coach = coachWith(LEGACY, sessions);
    expect(coach.weekDone(1)).toBe(true);
    expect(coach.weekDone(2)).toBe(false);
  });
  test('week 2’s Day B is skipped and week 3 starts on time', () => {
    const coach = coachWith(LEGACY, sessions);
    expect(coach.curW()).toBe(3);
    expect(coach.curW()).toBe(coachWith(LEGACY, sessions, { html: true }).curW());
    expect(LEGACY.days.filter((d) => coach.planFor(d.k, coach.wkOf(3)).length)).toHaveLength(2); // nothing added
  });
  test('any gap, 1–40 weeks: the plan is on the calendar week, for every mix of missed days', () => {
    const r = rng(5);
    for (let i = 0; i < 300; i++) {
      const weeks = 1 + Math.floor(r() * 40);
      const ss = {};
      for (let w = 0; w < weeks; w++) {
        for (const [k, off] of [['a', 0], ['b', 2]]) {
          if (r() < 0.6) {
            const d = new Date(Date.UTC(2026, 10, 30 + 7 * w + off)).toISOString().slice(0, 10);
            ss[`${d}_${k}`] = logged(d, k);
          }
        }
      }
      const now = Date.UTC(2026, 10, 30 + 7 * weeks + 3, 12);
      const c = createCoach({ now: () => now, data: { profile: { start: START, unit: 'kg', program: LEGACY }, sessions: ss }, view: { date: null, k: null } });
      const cal = c.wOf(c.iso(c.today()));
      expect(c.curW()).toBe(c.weekDone(cal) ? cal + 1 : cal); // calendar, or the next one if this week is already done
    }
  });
});
