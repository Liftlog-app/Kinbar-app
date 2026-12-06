import { render, screen, fireEvent } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { createCoach } from '../src/coach';
import { planWeek, plansModel, resumePlanPatch, startPlanPatch } from '../src/program/plans';
import { resetRestTimer } from '../src/workout/appRest';

// Plan switching (Nheil, 2026-12-04): new plan at week 1, old one paused, resume where you were.
const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026
const PPL = { profile: { start: '2026-10-19', unit: 'lb', swaps: { 'pushA|Bench press': 'DB bench press' } }, sessions: {} }; // week 7
const coachFor = (data) => createCoach({ now: () => T0, data, view: { date: '2026-12-02', k: null } });
const apply = (data, patch) => ({ ...data, profile: { ...data.profile, ...patch } });

describe('plan weeks', () => {
  test('a new plan starts at week 1 and the old one is paused with its week and swaps', () => {
    const c = coachFor(PPL);
    expect(planWeek(c)).toBe(7);
    const patch = startPlanPatch(c, c.fromPreset('ul'));
    const d2 = apply(PPL, patch);
    const c2 = coachFor(d2);
    expect(c2.curW()).toBe(7); // app weeks don't move, so no old workout counts twice
    expect(planWeek(c2)).toBe(1);
    expect(d2.profile.plans).toHaveLength(1);
    expect(d2.profile.plans[0]).toMatchObject({ wk: 7, swaps: { 'pushA|Bench press': 'DB bench press' } });
    expect(d2.profile.plans[0].program.ppl).toBe(true);
  });

  test('switching back picks up where you left off; paused weeks do not count', () => {
    const c = coachFor(PPL);
    const d2 = apply(PPL, startPlanPatch(c, c.fromPreset('ul')));
    // Three weeks later, switch back.
    const later = createCoach({ now: () => T0 + 21 * 864e5, data: d2, view: { date: '2026-12-23', k: null } });
    const pid = d2.profile.plans[0].pid;
    const m = plansModel(later);
    expect(m.paused[0].away).toBe(3);
    const d3 = apply(d2, resumePlanPatch(later, pid, { ease: true }));
    const c3 = createCoach({ now: () => T0 + 21 * 864e5, data: d3, view: { date: '2026-12-23', k: null } });
    expect(c3.prog().ppl).toBe(true);
    expect(c3.wkOf(c3.curW())).toBe(7); // the 15-week plan is back in week 7
    expect(d3.profile.swaps).toEqual({ 'pushA|Bench press': 'DB bench press' });
    expect(d3.profile.program.ease).toBe(c3.curW());
    expect(d3.profile.plans.map((x) => x.name)).toEqual(['Upper / Lower']); // the other one is paused now
    // Or start it over.
    const fresh = apply(d2, resumePlanPatch(later, pid, { fresh: true }));
    expect(coachFor(fresh).wkOf(createCoach({ now: () => T0 + 21 * 864e5, data: fresh, view: { date: '2026-12-23', k: null } }).curW())).toBeGreaterThan(0);
    const cf = createCoach({ now: () => T0 + 21 * 864e5, data: fresh, view: { date: '2026-12-23', k: null } });
    expect(cf.wkOf(cf.curW())).toBe(1);
  });

  test('plans without w0 (all older data) count weeks exactly as before', () => {
    const c = coachFor(PPL);
    for (const W of [1, 7, 15, 16, 31]) expect(c.wkOf(W)).toBe(((W - 1) % 15) + 1);
  });
});

function memStorage(initial = {}) {
  const mem = new Map(Object.entries(initial));
  return { getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}
async function openProgram(initial) {
  const store = createStore({ storage: memStorage({ [STORAGE_KEY]: JSON.stringify(initial) }), now: () => Date.now() });
  await render(<App store={store} />);
  await fireEvent.press(await screen.findByTestId('tab-Workout'));
  await fireEvent.press(await screen.findByTestId('wk-seg-programs'));
  await fireEvent.press(await screen.findByTestId('wk-p-edit'));
  await screen.findByTestId('day-title'); // the program opens on its up-next day
  return store;
}

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
});
afterEach(() => jest.useRealTimers());

describe('in the app', () => {
  test('Your plans: switch back to a paused plan in one tap', async () => {
    const c = coachFor(PPL);
    const data = apply(PPL, startPlanPatch(c, c.fromPreset('fb')));
    const pid = data.profile.plans[0].pid;
    const store = await openProgram(data);
    expect(screen.getByTestId('week-line').props.children).toBe('Week 1');
    await fireEvent.press(screen.getByTestId('program-menu'));
    await fireEvent.press(screen.getByTestId('program-plans'));
    expect((await screen.findByTestId('simple-eyebrow')).props.children).toBe('Week 1 · 3 days a week');
    expect(screen.getByTestId(`plans-${pid}`)).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`plans-${pid}`));
    expect(screen.getByTestId('plans-picks').props.children).toMatch(/Picks up at week 7/);
    expect(screen.queryByTestId('plans-ease')).toBeNull(); // only after 3+ weeks away
    await fireEvent.press(screen.getByTestId('plans-switch'));
    const p = store.get().profile;
    expect(p.program.ppl).toBe(true);
    expect(p.plans.map((x) => x.name)).toEqual(['Full Body']);
    expect(await screen.findByTestId('simple-flash')).toBeTruthy();
    expect(screen.getByTestId('simple-eyebrow').props.children).toMatch(/^Week 7 of 15/);
  });
});
