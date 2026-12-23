import { createCoach } from '../src/coach';
import { planWeek, plansModel, resumePlanPatch, startPlanPatch } from '../src/program/plans';

// Plan switching (Nheil, 2026-12-04): new plan at week 1, old one paused, resume where you were.
const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026
const PPL = { profile: { start: '2026-10-19', unit: 'lb', swaps: { 'pushA|Bench press': 'DB bench press' } }, sessions: {} }; // week 7
// Your own program, saved long ago: week 7 too.
const OWN = { profile: { ...PPL.profile, program: { name: 'Mine', periodize: false, days: [{ k: 'pushA', n: 'Push', c: '#d8342c', ex: [{ n: 'Bench press', sets: 3, reps: '8' }] }] } }, sessions: {} };
const coachFor = (data) => createCoach({ now: () => T0, data, view: { date: '2026-12-02', k: null } });
const apply = (data, patch) => ({ ...data, profile: { ...data.profile, ...patch } });

describe('plan weeks', () => {
  test('a new plan starts at week 1 and the old one is paused with its week and swaps', () => {
    const c = coachFor(OWN);
    expect(planWeek(c)).toBe(7);
    const patch = startPlanPatch(c, c.fromPreset('ul'));
    const d2 = apply(OWN, patch);
    const c2 = coachFor(d2);
    expect(c2.curW()).toBe(7); // app weeks don't move, so no old workout counts twice
    expect(planWeek(c2)).toBe(1);
    expect(d2.profile.plans).toHaveLength(1);
    expect(d2.profile.plans[0]).toMatchObject({ wk: 7, swaps: { 'pushA|Bench press': 'DB bench press' } });
    expect(d2.profile.plans[0].program.name).toBe('Mine');
  });

  test('switching back picks up where you left off; paused weeks do not count', () => {
    const c = coachFor(OWN);
    const d2 = apply(OWN, startPlanPatch(c, c.fromPreset('ul')));
    // Three weeks later, switch back.
    const later = createCoach({ now: () => T0 + 21 * 864e5, data: d2, view: { date: '2026-12-23', k: null } });
    const pid = d2.profile.plans[0].pid;
    const m = plansModel(later);
    expect(m.paused[0].away).toBe(3);
    const d3 = apply(d2, resumePlanPatch(later, pid, { ease: true }));
    const c3 = createCoach({ now: () => T0 + 21 * 864e5, data: d3, view: { date: '2026-12-23', k: null } });
    expect(c3.prog().name).toBe('Mine');
    expect(planWeek(c3)).toBe(7); // back in week 7
    expect(d3.profile.swaps).toEqual({ 'pushA|Bench press': 'DB bench press' });
    expect(d3.profile.program.ease).toBe(c3.curW());
    expect(d3.profile.plans.map((x) => x.name)).toEqual(['Upper / Lower']); // the other one is paused now
    // Or start it over.
    const fresh = apply(d2, resumePlanPatch(later, pid, { fresh: true }));
    const cf = createCoach({ now: () => T0 + 21 * 864e5, data: fresh, view: { date: '2026-12-23', k: null } });
    expect(planWeek(cf)).toBe(1);
  });

  test('the old built-in Push Pull Legs plan is not kept when a new plan starts', () => {
    const c = coachFor(PPL);
    expect(startPlanPatch(c, c.fromPreset('ul')).plans || []).toHaveLength(0);
  });

  test('plans without w0 (all older data) count weeks exactly as before', () => {
    const c = coachFor(PPL);
    for (const W of [1, 7, 15, 16, 31]) expect(c.wkOf(W)).toBe(((W - 1) % 15) + 1);
  });
});
