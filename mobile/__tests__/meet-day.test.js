import { act, render, screen, fireEvent } from '@testing-library/react-native';
import App from '../App';
import { createStore } from '../src/data';
import { createCoach } from '../src/coach';
import { resetRestTimer } from '../src/workout/appRest';
import { attemptsModel, blankResult, liftFacts, maxesToBeat, resultModel, resultPatch, savedResult, suggest, useWeight } from '../src/meet/model';
import { defaults, setupPatch } from '../src/setup/model';

// Attempts (13) and Meet results (15).
const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026
const TODAY = '2026-12-02';
function memStorage() {
  const mem = new Map();
  return { getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}
const coachWith = (profile = {}, sessions = {}) => {
  const c = createCoach({ now: () => T0 });
  c.set({ data: { profile, sessions }, view: { tab: 'home', date: TODAY, k: null, W: null } });
  return c;
};
const MAXES = { Squat: 200, Bench: 140, Deadlift: 240 };
const sess = (date, ex) => ({ [date + '_A']: { date, s: 'A', ex } });

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
});
afterEach(() => {
  globalThis.__kinbarTest = true;
  jest.useRealTimers();
});

describe('attempts', () => {
  test('from the setup maxes: about 91 / 96 / 101 %, opener rounded down to the plate step', () => {
    const m = attemptsModel(coachWith({ maxes: MAXES, unit: 'kg', bw: 92, sex: 'M' }), TODAY);
    expect(m.lifts.map((l) => l.att)).toEqual([
      [180, 192.5, 202.5],
      [125, 135, 142.5],
      [217.5, 230, 242.5],
    ]);
    expect(m.total).toBe(587.5);
    expect(m.dots).toBeGreaterThan(350);
    expect(m.gl).toBeGreaterThan(70);
  });

  test('Safe and Bold move all three; attempts always go up', () => {
    const f = { max: 200, recentBest: 0 };
    const safe = suggest(f, 'safe', 'kg');
    const bold = suggest(f, 'bold', 'kg');
    expect(safe[2]).toBeLessThan(bold[2]);
    for (const a of [safe, bold]) expect(a[0] <= a[1] && a[1] <= a[2]).toBe(true);
    expect(suggest({ max: 440, recentBest: 0 }, 'normal', 'lb')).toEqual([400, 420, 445]);
  });

  test('the opener is never more than you lifted in the last 3 weeks; the top set is named', () => {
    const c = coachWith({ maxes: MAXES, unit: 'kg' }, { ...sess('2026-11-22', { Squat: [{ w: 170, r: 3, e: 7 }] }), ...sess('2026-10-01', { Squat: [{ w: 200, r: 1, e: 10 }] }) });
    const f = liftFacts(c, 'Squat', 'Squat', TODAY);
    expect(f.recentBest).toBe(170);
    expect(f.top).toMatchObject({ w: 170, r: 3, rpe: 7, date: '2026-11-22' });
    const att = suggest(f, 'normal', 'kg');
    expect(att[0]).toBe(170);
  });

  test('changing one attempt pushes the later ones up; a big 3rd warns', () => {
    expect(useWeight([180, 190, 200], 1, 192.5)).toEqual([180, 192.5, 200]);
    expect(useWeight([180, 182.5, 185], 0, 187.5)).toEqual([187.5, 187.5, 187.5]);
    const c = coachWith({ maxes: MAXES, unit: 'kg' });
    const m = attemptsModel(c, TODAY, { mode: 'normal', edits: { Squat: [180, 195, 215] } });
    expect(m.lifts[0].warnings.join(' ')).toMatch(/3rd 215 is more than 2.5% over your best/);
  });
});

describe('results', () => {
  test('total from the best good attempt per lift, PR against the last meet, tested maxes', () => {
    const pr = { maxes: MAXES, unit: 'kg', bw: 92, sex: 'M', meets: [{ date: '2026-06-01', total: 580 }] };
    const lifts = blankResult({ Squat: [180, 192.5, 202.5], Bench: [125, 135, 142.5], Deadlift: [217.5, 230, 242.5] });
    lifts.Squat[2].good = false;
    const r = resultModel(pr, 'kg', lifts);
    expect(r.total).toBe(192.5 + 142.5 + 242.5);
    expect(r.pr).toBeNull();
    expect(resultModel({ ...pr, meets: [{ total: 560 }] }, "kg", lifts).pr).toBe(17.5);
    expect(r.good).toBe(8);
    lifts.Deadlift.forEach((a) => (a.good = false));
    expect(resultModel(pr, 'kg', lifts)).toMatchObject({ bombed: true, total: 0 });
    lifts.Deadlift[2].good = true;
    const p = resultPatch(pr, 'kg', { date: '2026-12-12' }, lifts);
    expect(p.meets[0]).toMatchObject({ date: '2026-12-12', total: 577.5 });
    expect(p.meets).toHaveLength(2);
    expect(p.maxes).toEqual({ Squat: 200, Bench: 142.5, Deadlift: 242.5 });
    expect(p.maxSrc).toBe('tested');
  });
});

test('meet week: Attempts and Meet day · results from the Meet plan; saved early, the plan goes on to meet day', async () => {
  globalThis.__kinbarTest = false;
  const store = createStore({ storage: memStorage(), now: () => Date.now() });
  await store.load();
  const c = coachWith();
  const start = '2026-09-30'; // meet Sat 12 Dec, this is week 10 of 11
  const a = { ...defaults(c, start), maxes: { Squat: '200', Bench: '140', Deadlift: '240' }, maxSrc: 'tested', bw: '92' };
  await store.putProfile(setupPatch(c, a, start));
  await render(<App store={store} />);
  await screen.findByTestId('screen-Home');
  await fireEvent.press(screen.getByTestId('tab-Workout'));
  await fireEvent.press(screen.getByTestId('wk-p-edit'));
  await fireEvent.press(screen.getByTestId('plan-attempts'));
  expect(screen.getByTestId('att-Squat-2-w').props.children).toBe('202.5');
  await fireEvent.press(screen.getByTestId('att-Squat-2'));
  expect(screen.getByTestId('keypad-label')).toHaveTextContent(/^Squat 3rd · 446.5 lb$/);
  await fireEvent.press(screen.getByTestId('key-plus'));
  expect(screen.getByTestId('keypad-value').props.children).toBe('205');
  await fireEvent.press(screen.getByTestId('key-done'));
  expect(screen.queryByTestId('keypad')).toBeNull();
  expect(screen.getByTestId('att-Squat-2-w').props.children).toBe('205');
  expect(store.get().profile.attempts).toMatchObject({ meet: '2026-12-12', edits: { Squat: [180, 192.5, 205] } });
  expect(screen.getByTestId('att-hint').props.children).toBe('Normal, with your changes.');
  await fireEvent.press(screen.getByTestId('att-mode-bold'));
  expect(store.get().profile.attempts.edits).toEqual({});
  expect(screen.queryByTestId('att-hint')).toBeNull();
  await fireEvent.press(screen.getByTestId('toast-action'));
  expect(store.get().profile.attempts).toMatchObject({ mode: 'normal', edits: { Squat: [180, 192.5, 205] } });
  await fireEvent.press(screen.getByTestId('attempts-page-back'));

  await fireEvent.press(screen.getByTestId('plan-results'));
  await fireEvent.press(screen.getByTestId('res-Squat-2'));
  expect(screen.getByTestId('res-Squat-2').props.accessibilityLabel).toMatch(/no lift/);
  await fireEvent.press(screen.getByTestId('res-scores'));
  expect(screen.getByTestId('res-good').props.children).toBe('8 of 9');
  await fireEvent.press(screen.getByTestId('res-save'));
  expect(store.get().profile.meets[0].date).toBe('2026-12-12');
  expect(screen.queryByTestId('plan-setup')).toBeNull();
  expect(screen.getByTestId('plan-attempts')).toBeTruthy();
  expect(store.get().profile.plan.kind).toBe('meet'); // before meet day the plan goes on
  await fireEvent.press(screen.getByTestId('toast-action'));
  expect(store.get().profile.meets || []).toHaveLength(0);
  // What was marked is still there after Undo.
  await fireEvent.press(screen.getByTestId('plan-results'));
  expect(screen.getByTestId('res-Squat-2').props.accessibilityLabel).toMatch(/no lift/);
});

describe('after the meet', () => {
  const lifts = blankResult({ Squat: [180, 192.5, 202.5], Bench: [125, 135, 142.5], Deadlift: [217.5, 230, 242.5] });
  const pr = { unit: 'kg', bw: 92, sex: 'M', meets: [{ date: '2026-11-28', name: 'Meet', unit: 'kg', lifts }, { date: '2026-06-01', unit: 'kg', total: 560, lifts: {} }] };
  test('Home shows the last meet for 4 weeks, with its PR against the meets before it', () => {
    const { recentMeet } = require('../src/meet/model');
    const m = recentMeet(pr, TODAY);
    expect(m).toMatchObject({ total: 587.5, pr: 27.5, good: 9 });
    expect(recentMeet(pr, '2026-12-27')).toBeNull();
    expect(recentMeet(pr, '2026-11-27')).toBeNull();
  });

  test('Home card and More → Meets', async () => {
    globalThis.__kinbarTest = false;
    const store = createStore({ storage: memStorage(), now: () => Date.now() });
    await store.load();
    const c = coachWith();
    await store.putProfile({ ...setupPatch(c, { ...defaults(c, TODAY), maxes: { Squat: '200', Bench: '140', Deadlift: '240' } }, TODAY), ...pr });
    await render(<App store={store} />);
    await screen.findByTestId('screen-Home');
    expect(screen.getByTestId('home-meet')).toBeTruthy();
    expect(screen.getByTestId('home-meet-pr').props.children).toBe('+27.5 kg meet PR');
    await fireEvent.press(screen.getByTestId('tab-More'));
    expect(screen.getByTestId('more-meets-count').props.children).toBe('2');
    expect(screen.getByTestId('more-meets-detail').props.children).toBe('results');
    await fireEvent.press(screen.getByTestId('more-meets'));
    expect(screen.getByTestId('meets-page')).toBeTruthy();
    expect(screen.getByTestId('meet-0')).toBeTruthy();
    expect(screen.getByTestId('meet-1')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('meets-back'));
    await act(async () => { jest.advanceTimersByTime(600); });
    expect(screen.queryByTestId('meets-page')).toBeNull();
  });
});
