import { aheadModel, blocks, fmtN, heavyLine, liftShape, loads, monthOf, planBlocks, planWeeks, suggested, totalAt, weekRows, weekShape } from '../src/onboard/model';
import { buildBlockPlan, buildMeetPlan } from '../src/plan/meet';
import { N, cardPts, dockPts, linePoints } from '../src/onboard/geo';

// The numbers behind the onboarding screens, checked against the interactive design's sample
// (Mon 21 Dec 2026, 182.5 / 122.5 / 215, 92.4 kg) and against the app's real plan.
const TODAY = '2026-12-21';
const A = { kind: 'meet', meet: suggested(TODAY), unit: 'kg', maxes: { Squat: '182.5', Bench: '122.5', Deadlift: '215' }, bw: '92.4', sex: 'M', days: 4, len: 75 };

test('the suggested meet and its blocks match the design', () => {
  expect(A.meet).toBe('2027-03-06');
  expect(blocks(11).map((b) => b.slice(0, 2))).toEqual([['Volume', 4], ['Strength', 3], ['Peak', 3], ['Taper', 1]]);
  expect(blocks(3).map((b) => b.slice(0, 2))).toEqual([['Peak', 2], ['Taper', 1]]);
  expect(blocks(1).map((b) => b[0])).toEqual(['Taper']);
  expect(blocks(24)[0].slice(0, 2)).toEqual(['Off-season', 8]);
});

test('the weeks on screen are the weeks the plan really has', () => {
  for (const W of [1, 2, 5, 6, 11, 16, 17, 24, 40]) {
    const meet = new Date(Date.parse(TODAY) + (7 * (W - 1) + 5) * 864e5).toISOString().slice(0, 10);
    const p = buildMeetPlan({ start: TODAY, meet, daysPerWeek: 4 });
    const ks = planWeeks('meet', W);
    expect(ks).toHaveLength(p.weeks.length);
    p.weeks.forEach((w, i) => {
      expect({ hyp: 'Hypertrophy', vol: 'Volume', str: 'Strength', peak: 'Peak', taper: 'Taper' }[ks[i].k]).toBe(w.block);
      expect(ks[i].rest).toBe(!!w.deload);
    });
  }
  expect(planWeeks('off', 12).map((w) => w.rest)).toEqual(buildBlockPlan({ start: TODAY, daysPerWeek: 4 }).weeks.map((w) => !!w.deload));
});

test('how heavy each week is = the squat days of the real plan', () => {
  const top = (p) => p.weeks.map((w) => Math.max(...w.days.flatMap((d) => d.lifts).filter((l) => l.n === 'Squat').map((l) => l.pct)));
  expect(loads(aheadModel(A, TODAY))).toEqual(top(buildMeetPlan({ start: TODAY, meet: A.meet, daysPerWeek: 4 })));
  expect(loads(aheadModel({ ...A, kind: 'off' }, TODAY))).toEqual(top(buildBlockPlan({ start: TODAY, daysPerWeek: 4 })));
});

test('the projection climbs from today to the end, inside its likely range', () => {
  const M = aheadModel(A, TODAY);
  expect(M.now).toBe(520);
  expect(M.end).toBeGreaterThan(M.now);
  expect(M.lo).toBeLessThanOrEqual(M.end);
  expect(M.hi).toBeGreaterThanOrEqual(M.end);
  expect(totalAt(M, 0)).toBe(520);
  expect(totalAt(M, M.W)).toBeCloseTo(M.end);
  expect(M.H[M.H.length - 1].x).toBe(M.W);
  expect(M.H.map((h) => h.t)).toContain('The weights get heavy');
  const one = aheadModel({ ...A, meet: '2026-12-26' }, TODAY);
  expect([one.W, one.end, one.H[0].t]).toEqual([1, 520, 'Opener practice']);
  const far = aheadModel({ ...A, meet: '2027-07-10' }, TODAY);
  expect(far.H.map((h) => h.t)).toContain('Meet prep starts');
  expect(planBlocks(far).map((b) => b.id)).toEqual(['off', 'prep']);
});

test('the week line, the total line and the calendar', () => {
  expect(weekShape(4, 75)).toEqual([0.5, 1, 0, 1, 0, 1, 0, 0.22]);
  expect(heavyLine(4)).toBe('Heavy deadlift Tue, squat Thu, bench Sat.');
  expect(weekRows(aheadModel(A, TODAY), 4, TODAY)[2]).toEqual(['Thu', 'Heavy squat · bench']);
  expect(liftShape({ Squat: '', Bench: '', Deadlift: '' })).toEqual([0, 0.36, 0.6]);
  expect(liftShape(A.maxes)[0]).toBe(3);
  expect(monthOf(TODAY, 0)).toMatchObject({ label: 'Dec', lead: 1, days: 31 });
  expect(monthOf(TODAY, 1).label).toBe('Jan 2027');
  expect(fmtN(1234.5)).toBe('1,234.5');
});

test('every line has the same number of points, so any one can become any other', () => {
  const box = { x: 24, y: 700, w: 342, h: 48 };
  expect(cardPts('meet', 300)).toHaveLength(N * 2);
  expect(dockPts(blocks(11), box)).toHaveLength(N * 2);
  for (const s of [{ k: 'lift', a: [0, 0.36, 0.6], b: [3, 0.35, 0.6], box }, { k: 'week', a: weekShape(3, 60), b: weekShape(6, 90), box }]) {
    const p = linePoints(s, 0.5);
    expect(p).toHaveLength(N * 2);
    expect(p.every(Number.isFinite)).toBe(true);
  }
});
