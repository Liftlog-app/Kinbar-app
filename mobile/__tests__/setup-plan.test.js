import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { setLifts, typeWeight } from '../test-utils/onboard';
import { createStore } from '../src/data';
import { createCoach } from '../src/coach';
import { resetRestTimer } from '../src/workout/appRest';
import { ruleWeight } from '../src/program/builder';
import { buildBlockPlan, buildMeetPlan, toProgram, blockRuns } from '../src/plan/meet';
import { checkMeetPlan } from '../src/plan/rules';
import { setupPatch, weightClass, defaults } from '../src/setup/model';

// Setup 1-4 (wireframes 01-04) and the plans behind it (src/plan/meet.js).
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

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
});
afterEach(() => {
  globalThis.__kinbarNoSetup = true;
  globalThis.__kinbarTest = true;
  jest.useRealTimers();
});

describe('plans', () => {
  test('an 11-week meet plan: Volume, Strength, Peak, Taper, meet in the last week', () => {
    const p = buildMeetPlan({ start: TODAY, meet: '2027-02-13', daysPerWeek: 4 });
    expect(checkMeetPlan(p)).toEqual([]);
    expect(blockRuns(p)).toEqual([
      { name: 'Volume', weeks: 4 },
      { name: 'Strength', weeks: 3 },
      { name: 'Peak', weeks: 3 },
      { name: 'Taper', weeks: 1 },
    ]);
    const lastPeak = p.weeks[9].days.flatMap((d) => d.lifts).find((l) => l.reps === '1' && l.n === 'Squat');
    expect(lastPeak.pct).toBe(92.5); // last heavy single, 7-10 days out
  });

  test('variations follow comp style; accessories follow session length', () => {
    const sumo = buildMeetPlan({ start: TODAY, meet: '2027-02-13', daysPerWeek: 4, comp: { dl: 'sumo' }, len: 90 });
    const strDay = sumo.weeks[5].days.find((d) => d.k === 'D');
    expect(strDay.lifts.map((l) => l.n)).toContain('Pause deadlift');
    expect(strDay.lifts.filter((l) => l.slot === 'acc')).toHaveLength(3);
  });

  test('off-season: Hypertrophy 5, Strength 4, Peak & test 3, as a Builder program', () => {
    const p = buildBlockPlan({ start: TODAY, daysPerWeek: 3 });
    expect(blockRuns(p).map((b) => `${b.name} ${b.weeks}`)).toEqual(['Hypertrophy 5', 'Strength 4', 'Peak & test 3']);
    const prog = toProgram(p);
    expect(prog.v).toBe(2);
    expect(prog.blocks).toHaveLength(12);
    expect(prog.days.map((d) => d.k)).toEqual(['A', 'B', 'C']);
  });

  test('before any logged sets, % weights come from the setup maxes (variations from their comp lift)', () => {
    const c = coachWith({ unit: 'kg', maxes: { Squat: 200, Bench: 140, Deadlift: 240 } });
    expect(ruleWeight(c, { n: 'Squat', pct: 80, base: 'Squat' }, null).w).toBe(160);
    expect(ruleWeight(c, { n: 'Spoto press', pct: 65, base: 'Bench press' }, null).w).toBe(90);
  });

  test('weight class and the saved setup', () => {
    expect(weightClass('89.4', 'kg', 'M')).toBe('93 kg class');
    expect(weightClass('130', 'kg', 'M')).toBe('120+ kg class');
    expect(weightClass('130', 'lb', 'F')).toBe('63 kg class');
    const c = coachWith();
    const a = { ...defaults(c, TODAY), maxes: { Squat: '235', Bench: '152.5', Deadlift: '247.5' }, bw: '89.4' };
    const patch = setupPatch(c, a, TODAY);
    expect(patch.plan).toMatchObject({ kind: 'meet', start: TODAY, meet: '2027-02-13', daysPerWeek: 4, len: 75 });
    expect(patch.maxes).toEqual({ Squat: 235, Bench: 152.5, Deadlift: 247.5 });
    expect(patch.bw).toBe(89.4);
    expect(patch.program.name).toBe('Meet plan');
    expect(patch.program.blocks).toHaveLength(11);
  });
});

test('a new lifter goes through setup and lands on Home with the plan running', async () => {
  globalThis.__kinbarNoSetup = false;
  globalThis.__kinbarTest = false;
  const store = createStore({ storage: memStorage(), now: () => Date.now() });
  await render(<App store={store} />);
  await screen.findByTestId('plan-setup');
  // Nothing is picked for you; Next says what's missing.
  await fireEvent.press(screen.getByTestId('setup-next'));
  expect(screen.getByTestId('setup-toast').props.children).toBe('Pick a meet or off-season first');
  await fireEvent.press(screen.getByTestId('setup-kind-meet'));
  await fireEvent.press(screen.getByTestId('setup-next'));
  // No date is picked for you either.
  expect(screen.queryByTestId('setup-meet-date')).toBeNull();
  expect(screen.getByTestId('setup-next').props.accessibilityState).toMatchObject({ disabled: true });
  await fireEvent.press(screen.getByTestId('setup-next'));
  expect(screen.getByTestId('setup-toast').props.children).toBe('Pick your meet date first');
  expect(screen.getByTestId('setup-question').props.children).toBe('When’s the meet?');
  await fireEvent.press(screen.getByTestId('setup-day-2027-02-13'));
  expect(screen.getByTestId('setup-meet-date').props.children).toBe('Sat, Feb 13');
  expect(screen.getByTestId('setup-weeks').props.children).toBe('11 weeks');
  await fireEvent.press(screen.getByTestId('setup-day-2027-02-20'));
  expect(screen.getByTestId('setup-meet-date').props.children).toBe('Sat, Feb 20');
  await fireEvent.press(screen.getByTestId('setup-next'));
  // units, then maxes: each is needed before Next
  await fireEvent.press(screen.getByTestId('setup-next'));
  expect(screen.getByTestId('setup-next').props.accessibilityState).toMatchObject({ disabled: true });
  await fireEvent.press(screen.getByTestId('setup-next'));
  expect(screen.getByTestId('setup-question').props.children).toBe('Your best squat');
  await setLifts({ Squat: 235, Bench: 152.5, Deadlift: 247.5 });
  await fireEvent.press(screen.getByTestId('setup-next'));
  await fireEvent.press(screen.getByTestId('setup-comp-dl-sumo'));
  await fireEvent.press(screen.getByTestId('setup-next'));
  await fireEvent.press(screen.getByTestId('setup-days-4'));
  await fireEvent.press(screen.getByTestId('setup-next'));
  await typeWeight(89.4);
  expect(screen.getByTestId('setup-class').props.children).toBe('93 kg class');
  await fireEvent.press(screen.getByTestId('setup-next'));
  // what's ahead
  expect(screen.getByTestId('made-gain').props.children).toMatch(/^\+\d+(\.5)? kg in 12 weeks$/);
  await fireEvent.press(screen.getByTestId('setup-next'));
  // the plan
  expect(screen.getByTestId('setup-plan-name').props.children).toBe('12 weeks to meet day');
  expect(screen.getByTestId('setup-plan-meta').props.children).toBe('Sat, Feb 20');
  await fireEvent.press(screen.getByTestId('setup-start'));
  await act(async () => {});
  const pr = store.get().profile;
  expect(pr.plan).toMatchObject({ kind: 'meet', meet: '2027-02-20', daysPerWeek: 4 });
  expect(pr.comp.dl).toBe('sumo');
  expect(pr.program.name).toBe('Meet plan');
  expect(screen.queryByTestId('plan-setup')).toBeNull();
  expect(screen.getByTestId('max-Squat')).toBeTruthy();
});

test('Your plan opens the meet plan: how long to go, its blocks, one week at a time', async () => {
  globalThis.__kinbarTest = false;
  const store = createStore({ storage: memStorage(), now: () => Date.now() });
  await store.load();
  const c = coachWith();
  const a = { ...defaults(c, TODAY), maxes: { Squat: '200', Bench: '140', Deadlift: '240' } };
  await store.putProfile(setupPatch(c, a, TODAY));
  await render(<App store={store} />);
  await screen.findByTestId('screen-Home');
  await fireEvent.press(screen.getByTestId('tab-Workout'));
  await fireEvent.press(screen.getByTestId('wk-p-edit'));
  expect(screen.getByTestId('plan-title').props.children).toBe('Meet plan');
  expect(screen.getByTestId('plan-meet-date').props.children).toBe('Feb 13');
  expect(screen.getByTestId('plan-count').props.children).toBe('11');
  expect(screen.getByTestId('plan-week-title').props.children).toBe('This week');
  expect(screen.getByTestId('plan-week-sub').props.children).toMatch(/^Volume/);
  expect(screen.getByTestId('plan-day-A-status').props.children).toBe('Today');
  expect(screen.queryByTestId('plan-block-8')).toBeNull();
  await fireEvent.press(screen.getByTestId('plan-road'));
  await fireEvent.press(screen.getByTestId('plan-block-8'));
  expect(screen.getByTestId('plan-week-title').props.children).toBe('Week 8');
  expect(screen.getByTestId('plan-week-sub').props.children).toMatch(/^Peak/);
  await fireEvent.press(screen.getByTestId('plan-all'));
  await fireEvent.press(screen.getByTestId('plan-tops'));
  expect(screen.getByTestId('plan-top-Bench')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('plan-back'));
  expect(screen.getByTestId('wk-up-next')).toBeTruthy();
});

test('More → Delete all data asks once, wipes everything and starts setup again', async () => {
  globalThis.__kinbarTest = false;
  const store = createStore({ storage: memStorage(), now: () => Date.now() });
  await store.load();
  const c = coachWith();
  await store.putProfile(setupPatch(c, { ...defaults(c, TODAY), maxes: { Squat: '200', Bench: '140', Deadlift: '240' } }, TODAY));
  await store.putSession('s1', { date: TODAY, s: 'A', ex: { Squat: [{ w: 150, r: 5 }] } });
  await render(<App store={store} />);
  await screen.findByTestId('screen-Home');
  await fireEvent.press(screen.getByTestId('tab-More'));
  await fireEvent.press(screen.getByTestId('more-settings'));
  await fireEvent.press(screen.getByTestId('settings-account'));
  await fireEvent.press(screen.getByTestId('wipe'));
  await fireEvent.press(screen.getByTestId('sheet-close'));
  await act(async () => { jest.advanceTimersByTime(600); });
  expect(screen.queryByTestId('wipe-ask')).toBeNull();
  expect(store.get().profile.plan).toBeTruthy();
  globalThis.__kinbarNoSetup = false;
  await fireEvent.press(screen.getByTestId('wipe'));
  await fireEvent.press(screen.getByTestId('wipe-confirm'));
  await act(async () => { jest.advanceTimersByTime(600); });
  expect(store.get().profile.plan).toBeUndefined();
  expect(Object.keys(store.get().sessions)).toHaveLength(0);
  expect(screen.getByTestId('plan-setup')).toBeTruthy();
});

test('the chart differs per lift: deadlift peaks lower and has no heavy pull in meet week; bench peaks higher', () => {
  const { topPct } = require('../src/plan/view');
  const p = buildMeetPlan({ start: TODAY, meet: '2027-02-13', daysPerWeek: 4 });
  const row = (n) => p.weeks.map((w) => topPct(w, n));
  expect(row('Squat').slice(7)).toEqual([87.5, 90, 92.5, 85]);
  expect(row('Bench press').slice(7)).toEqual([90, 92.5, 92.5, 60]); // heavy bench day is Saturday, the meet day
  expect(row('Deadlift').slice(7)).toEqual([85, 87.5, 90, 60]);
});
