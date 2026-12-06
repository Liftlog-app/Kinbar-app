import { act, render, screen, fireEvent } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { createCoach } from '../src/coach';
import { HOME_SWAPS, makePlan, pickPreset } from '../src/program/setup';
import { stepReps } from '../src/program/simple';
import { resetRestTimer } from '../src/workout/appRest';

// Guided program setup + simple Program page (Nheil, 2026-12-04).
const T0 = new Date(2026, 11, 2, 18, 0).getTime();
const PPL = { profile: { start: '2026-11-16', unit: 'lb' }, sessions: {} };
const MINE = {
  profile: {
    start: '2026-11-30',
    unit: 'lb',
    program: { name: 'Mine', periodize: false, days: [{ k: 'a', n: 'Day A', c: '#d8342c', ex: [{ n: 'Bench press', sets: 3, reps: '8' }, { n: 'Barbell row', sets: 3, reps: '6–8' }] }] },
  },
  sessions: {},
};
const coach = () => createCoach({ now: () => T0, data: PPL, view: { date: '2026-12-02', k: null } });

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
  await screen.findByTestId('day-title'); // the program opens on its up-next day (2026-12-06)
  return store;
}

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
});
afterEach(() => jest.useRealTimers());

describe('plan maker', () => {
  test('days pick the program; new lifters start on at most 4 days', () => {
    expect(pickPreset({ days: 3, exp: 'some' }).id).toBe('fb');
    expect(pickPreset({ days: 4, exp: 'some' }).id).toBe('ul');
    expect(pickPreset({ days: 5, exp: 'long' }).id).toBe('bro');
    expect(pickPreset({ days: 6, exp: 'some' }).id).toBe('ppl');
    expect(pickPreset({ days: 6, exp: 'new' })).toEqual({ id: 'ul', capped: true });
    const p = makePlan(coach(), { goal: 'muscle', days: 6, exp: 'new', place: 'gym' });
    expect(p.days).toHaveLength(4);
    expect(p.note).toMatch(/4 days/);
  });

  test('strength makes the first two lifts heavier; muscle keeps the plan', () => {
    const s = makePlan(coach(), { goal: 'strength', days: 4, exp: 'some', place: 'gym' }).patch.program;
    expect(s.days[0].ex[0]).toMatchObject({ n: 'Bench press', sets: 4, reps: '4–6' });
    expect(s.days[0].ex[2].reps).toBe('8–10'); // third lift unchanged
    const m = makePlan(coach(), { goal: 'muscle', days: 4, exp: 'some', place: 'gym' }).patch.program;
    expect(m.days[0].ex[0].reps).toBe('6–8');
  });

  test('home gym swaps machine and cable lifts', () => {
    const r = makePlan(coach(), { goal: 'muscle', days: 4, exp: 'some', place: 'home' });
    const names = r.patch.program.days.flatMap((d) => d.ex.map((e) => e.n));
    for (const n of Object.keys(HOME_SWAPS)) expect(names).not.toContain(n);
    expect(names).toContain('Chin-up');
    expect(r.patch.setup).toMatchObject({ goal: 'muscle', days: 4, exp: 'some', place: 'home' });
    // The 15-week PPL plan keeps its lifts and gets swaps instead.
    const ppl = makePlan(coach(), { goal: 'both', days: 6, exp: 'long', place: 'home' });
    expect(ppl.patch.program.ppl).toBe(true);
    expect(Object.values(ppl.patch.swaps)).toContain('Chin-up');
  });

  test('reps step up and down, ranges stay ranges', () => {
    expect(stepReps('6–8', 1)).toBe('7–9');
    expect(stepReps('8', -1)).toBe('7');
    expect(stepReps('1', -1)).toBeNull();
  });
});

describe('in the app', () => {
  test('One day screen: opens on the up-next day, day cards pick another, menu holds plans and Advanced', async () => {
    await openProgram(PPL);
    expect(screen.getByTestId('day-title').props.children).toBe('Push A');
    expect(screen.getByTestId('day-line').props.children).toBe('Day 01 of 06 · Hypertrophy');
    expect(screen.getByTestId('week-line').props.children).toBe('Week 3 of 15');
    expect(screen.getByTestId('start')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('day-pick'));
    expect(screen.getByTestId('day-cards')).toBeTruthy();
    expect(screen.getByTestId('day-pushA').props.accessibilityLabel).toBe('Push A, Up next');
    await fireEvent.press(screen.getByTestId('day-legsA'));
    expect(screen.getByTestId('day-title').props.children).toBe('Legs A');
    expect(screen.getByTestId('day-line').props.children).toBe('Day 03 of 06 · Hypertrophy');
    expect(screen.getByTestId('start').props.accessibilityLabel).toBe('Start Legs A instead');
    await fireEvent.press(screen.getByTestId('program-menu'));
    expect(screen.getByTestId('program-plans')).toBeTruthy();
    expect(screen.getByTestId('program-advanced')).toBeTruthy();
  });

  test('Tap a lift: the island changes the plan for good, Remove has Undo, + Add exercise adds to the day', async () => {
    const store = await openProgram(MINE);
    expect(screen.getByTestId('day-title').props.children).toBe('Day A');
    await fireEvent.press(screen.getByTestId('ex-1'));
    expect(screen.getByTestId('lift-name').props.children).toBe('Barbell row');
    expect(screen.getByTestId('lift-eyebrow').props.children).toBe('Lift 02 · every Day A');
    await fireEvent.press(screen.getByTestId('lift-sets-up'));
    expect(store.get().profile.program.days[0].ex[1].sets).toBe(4);
    expect(screen.getByTestId('lift-sets').props.children).toBe('4');
    await fireEvent.press(screen.getByTestId('lift-reps-up'));
    expect(store.get().profile.program.days[0].ex[1].reps).toBe('7–9');
    await fireEvent.press(screen.getByTestId('lift-remove'));
    expect(screen.queryByTestId('lift-island')).toBeNull();
    expect(store.get().profile.program.days[0].ex.map((e) => e.n)).toEqual(['Bench press']);
    await fireEvent.press(screen.getByTestId('toast-island-action')); // Undo
    expect(store.get().profile.program.days[0].ex.map((e) => e.n)).toEqual(['Bench press', 'Barbell row']);
    await fireEvent.press(screen.getByTestId('day-add'));
    await fireEvent.changeText(screen.getByTestId('pick-search'), 'Leg press');
    await fireEvent.press(await screen.findByTestId('pick-ex-Leg press'));
    await fireEvent.press(screen.getByTestId('pick-add'));
    expect(store.get().profile.program.days[0].ex.map((e) => e.n)).toEqual(['Bench press', 'Barbell row', 'Leg press']);
  });

  test('Advanced still opens the full builder, and comes back', async () => {
    await openProgram(PPL);
    await fireEvent.press(screen.getByTestId('program-menu'));
    await fireEvent.press(screen.getByTestId('program-advanced'));
    expect(await screen.findByTestId('program-head')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('program-simple-link'));
    expect(await screen.findByTestId('program-simple')).toBeTruthy();
  });

  test('New plan: four answers make and start a plan', async () => {
    const store = await openProgram(PPL);
    await fireEvent.press(screen.getByTestId('program-menu'));
    await fireEvent.press(screen.getByTestId('program-plans'));
  await fireEvent.press(screen.getByTestId('program-new'));
    expect(screen.getByTestId('setup-step').props.children).toBe('1 of 4');
    await fireEvent.press(screen.getByTestId('setup-goal-strength'));
    await fireEvent.press(screen.getByTestId('setup-days-4'));
    await fireEvent.press(screen.getByTestId('setup-exp-some'));
    await fireEvent.press(screen.getByTestId('setup-place-gym'));
    expect(screen.getByTestId('setup-plan-name').props.children).toBe('Upper / Lower');
    await fireEvent.press(screen.getByTestId('setup-start'));
    const p = store.get().profile;
    expect(p.program.name).toBe('Upper / Lower');
    expect(p.setup).toMatchObject({ goal: 'strength', days: 4 });
    expect(await screen.findByTestId('simple-flash')).toBeTruthy();
    expect(screen.getByTestId('simple-name').props.children).toBe('Upper / Lower');
  });
});
