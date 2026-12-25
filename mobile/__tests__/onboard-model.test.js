import { aheadModel, blocks, fmtN, heavyLine, monthOf, planBlocks, planWeeks, suggested } from '../src/onboard/model';
import { buildBlockPlan, buildMeetPlan } from '../src/plan/meet';
import { CURVE, N, flatPts, linePoints } from '../src/onboard/geo';
import { classLine, typeKey } from '../src/onboard/Weight';
import { columns } from '../src/onboard/Made';
import { climbLine, liftTitle, weekCards } from '../src/onboard/Plan';
import { nextEmpty, platesIn, snapTo } from '../src/onboard/Lifts';
import { firstMonth, sessionCurve } from '../src/onboard/Back';
import { endedState, endsOn, remindOn } from '../src/onboard/trial';
import { emptyDay, starter } from '../src/onboard/Own';
import { localUnit, pathOf } from '../src/onboard/Onboarding';
import { edit, toProgram } from '../src/program/own';
import { ALL, GROUPS, LIB, known, labelOf, likeOf, search, showName } from '../src/program/liftLibrary';
import { createCoach } from '../src/coach';
import { allExercises } from '../src/program/exercises';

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

test('the first week on the cards is the first week of the real plan', () => {
  const M = aheadModel(A, TODAY);
  const p = buildMeetPlan({ start: TODAY, meet: A.meet, daysPerWeek: 4, comp: A.comp, len: 75 });
  const a = { ...A, comp: { squat: 'high', bench: 'medium', dl: 'conv' } };
  const cards = weekCards(M, a, TODAY);
  const real = p.weeks[0].days.filter((d) => d.lifts.length);
  expect(cards.map((c) => c.k)).toEqual(real.map((d) => d.k));
  cards.forEach((c, i) => {
    expect(c.sets).toBe(`${real[i].lifts[0].sets} × ${real[i].lifts[0].reps}`);
    expect(c.more).toHaveLength(real[i].lifts.length - 1);
  });
  expect(cards[0].when).toBe('First workout, today');
  // Weights are the plan's % of your max, on a real plate step.
  for (const c of cards) expect(+c.w % 2.5).toBe(0);
  const lb = weekCards(aheadModel({ ...a, unit: 'lb' }, TODAY), { ...a, unit: 'lb' }, TODAY);
  for (const c of lb) expect(+c.w % 5).toBe(0);
});

test('the projection climbs from today to the end, inside its likely range', () => {
  const M = aheadModel(A, TODAY);
  expect(M.now).toBe(520);
  expect(M.end).toBeGreaterThan(M.now);
  expect(M.lo).toBeLessThanOrEqual(M.end);
  expect(M.hi).toBeGreaterThanOrEqual(M.end);
  const one = aheadModel({ ...A, meet: '2026-12-26' }, TODAY);
  expect([one.W, one.end]).toEqual([1, 520]);
  const far = aheadModel({ ...A, meet: '2027-07-10' }, TODAY);
  expect(planBlocks(far).map((b) => b.id)).toEqual(['off', 'prep']);
});

test('the heavy days and the calendar', () => {
  expect(heavyLine(4)).toBe('Heavy deadlift Tue, squat Thu, bench Sat.');
  expect(monthOf(TODAY, 0)).toMatchObject({ label: 'Dec', lead: 1, days: 31 });
  expect(monthOf(TODAY, 1).label).toBe('Jan 2027');
  expect(fmtN(1234.5)).toBe('1,234.5');
});

test('the login line keeps its points, so any shape can become any other', () => {
  const box = { x: 24, y: 700, w: 342, h: 48 };
  for (const p of [linePoints({ k: 'graph', a: 0, b: 1, box, curve: CURVE }, 0.5), flatPts(box), flatPts(box, 0.5)]) {
    expect(p).toHaveLength(N * 2);
    expect(p.every(Number.isFinite)).toBe(true);
  }
  expect(flatPts(box, 0.5)[N * 2 - 2]).toBeCloseTo(24 + 1 + 170);
});

test('which screens each lifter sees; the trial stays out until it is switched on', () => {
  const meet = ['goal', 'date', 'units', 'lifts', 'style', 'days', 'weight', 'made', 'program'];
  expect(pathOf('meet')).toEqual(meet);
  expect(pathOf('off')).toEqual(meet.filter((k) => k !== 'date'));
  expect(pathOf('own')).toEqual(['goal', 'own', 'units', 'lifts', 'weight']);
  expect(pathOf('meet', true)).toEqual([...meet, 'trial', 'remind']);
  expect(pathOf('own', true).slice(-2)).toEqual(['trial', 'remind']);
});

test('pounds for phones set to the US and Canada, kilograms everywhere else', () => {
  const was = globalThis.__kinbarLocale;
  const at = (l) => { globalThis.__kinbarLocale = l; return localUnit(); };
  expect(['en-US', 'en-CA', 'fr-CA', 'es_US', 'en-GB', 'de-DE', 'en-AU'].map(at)).toEqual(['lb', 'lb', 'lb', 'lb', 'kg', 'kg', 'kg']);
  globalThis.__kinbarLocale = was;
});

test('the lift dial: real steps, plates a side, the next lift still empty', () => {
  expect([snapTo(183.4, 'kg'), snapTo(-20, 'kg'), snapTo(9999, 'kg'), snapTo(403, 'lb')]).toEqual([182.5, 2.5, 550, 405]);
  expect([platesIn(59, 'kg'), platesIn(182.5, 'kg'), platesIn(405, 'lb')]).toEqual([0, 4, 4]);
  expect([nextEmpty([1, 0, 0], 0), nextEmpty([1, 0, 1], 2), nextEmpty([1, 1, 1], 1)]).toEqual([1, 1, -1]);
});

test('bodyweight: the class in both units, and the number pad', () => {
  expect(classLine('92.4', 'kg', 'M')).toBe('93 kg class');
  expect(classLine('', 'kg', 'M')).toBe('Drag or type');
  expect(classLine('203.5', 'lb', 'M')).toBe('205 lb class (93 kg)');
  let v = '80';
  for (const k of ['9', '2', '.', '4']) v = typeKey(v, k, { step: 0.5, fresh: v === '80' });
  expect(v).toBe('92.4');
  expect(typeKey('92.4', 'del', { step: 0.5 })).toBe('92.');
});

test('the big number rolls from today to the end, digit by digit', () => {
  const cols = columns(520, 537.5);
  expect(cols.length).toBeGreaterThan(2);
  expect(climbLine(aheadModel(A, TODAY), 390, 200).d.startsWith('M')).toBe(true);
  expect(climbLine(aheadModel({ ...A, meet: '2027-07-10' }, TODAY), 390, 200).d).not.toMatch(/NaN/);
  expect(typeof liftTitle('Squat', { squat: 'high', bench: 'medium', dl: 'conv' })).toBe('string');
});

test('coming back: the line is their own workouts, first month to today', () => {
  const Y = sessionCurve(['2026-06-01', '2026-03-02', '2026-12-20'], TODAY);
  expect(firstMonth(['2026-06-01', '2026-03-02'])).toBe('Mar 2026');
  expect(Y[Y.length - 1]).toBeCloseTo(0.92);
  Y.forEach((y, i) => expect(y).toBeGreaterThanOrEqual(i ? Y[i - 1] : 0));
  expect(sessionCurve([TODAY], TODAY).every(Number.isFinite)).toBe(true);
});

test('the trial: reminder two days before the first payment; the end screen never invents a gain', () => {
  expect([remindOn(TODAY), endsOn(TODAY)]).toEqual(['2027-01-02', '2027-01-04']);
  expect([endedState({ gain: 5, sessions: 1 }), endedState({ gain: 0, sessions: 6 }), endedState({ gain: -2, sessions: 1 })]).toEqual(['up', 'flat', 'idle']);
});

test('your own program starts as a week you can use, and says which day is empty', () => {
  const d = starter();
  expect(emptyDay(d)).toBeNull();
  expect(emptyDay(edit.addDay(d, 0))).toEqual({ b: 0, d: 3 });
  expect(toProgram(d)).toMatchObject({ own: true, name: 'My program' });
  expect(toProgram(d).days).toHaveLength(3);
});

describe('the lift list', () => {
  const coach = createCoach({ now: () => Date.parse(TODAY) });
  test('every lift saves a name the app knows, once', () => {
    const app = new Set([...allExercises(coach), 'Squat']);
    const variants = ALL.map((x) => x.n).filter((n) => !app.has(n));
    const photos = ALL.filter((x) => coach.PHOTOS[x.photo || x.n]).length;
    expect(new Set(ALL.map((x) => x.n)).size).toBe(ALL.length);
    // Names Kinbar's own plans use, or a lifter could already type in: they work like any lift you add by name.
    expect(variants).toEqual(['Box squat', 'Pin squat', 'Larsen press', 'Spoto press', 'Pin press', 'Pause deadlift', 'Deficit deadlift', 'Block pull', 'Glute-ham raise', 'Back extension', 'Reverse hyper']);
    expect(ALL.length - photos).toBe(10); // these show the drawn figure
    expect(GROUPS[0]).toBe('Squat');
    expect(LIB.Bench[0].n).toBe('Bench press');
  });
  test('search forgives short names, typos and order; the exact lift comes first', () => {
    const first = (q) => (search(q)[0] ? labelOf(search(q)[0]) : null);
    expect(first('bench')).toBe('Bench press');
    expect(first('squat')).toBe('Squat');
    expect(first('rdl')).toBe('Romanian deadlift');
    expect(first('deadlfit')).toBe('Deadlift');
    expect(search('dumbbell').length).toBeGreaterThan(5);
    expect(search('press incline').map(labelOf)).toContain('Incline bench press');
    expect(search('zzz')).toEqual([]);
    expect(search('my lift', ['My lift 2'])[0].n).toBe('My lift 2');
    expect([known('Squat'), known('  bench PRESS '), known('My lift')]).toEqual([true, true, false]);
  });
  test('a swap offers lifts for the same job, and names show the friendly way', () => {
    expect(likeOf('Leg curl')).toContain('Seated leg curl');
    expect(likeOf('Leg curl')).not.toContain('Leg curl');
    expect(showName('DB bench press')).toBe('Dumbbell bench press');
    expect(showName('Something else')).toBe('Something else');
  });
});
