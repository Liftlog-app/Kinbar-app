import { render, screen, fireEvent } from '@testing-library/react-native';
import App from '../App';
import { createStore } from '../src/data';
import { createCoach } from '../src/coach';
import { resetRestTimer } from '../src/workout/appRest';
import { checkMeetPlan, doneWeeksKept } from '../src/plan/rules';
import { buildSpec } from '../src/plan/view';
import { changePatch, changedSpec, movePreview } from '../src/plan/settings';
import { defaults, setupPatch } from '../src/setup/model';

// Plan settings (26 / 36), Move date (09) and the ⌄ switcher (34).
const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026
const TODAY = '2026-12-02';
const WEEK6 = '2027-01-06'; // five weeks done
function memStorage() {
  const mem = new Map();
  return { getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}
const coachAt = (profile, ms = T0) => {
  const c = createCoach({ now: () => ms });
  c.set({ data: { profile, sessions: {} }, view: { tab: 'home', date: TODAY, k: null, W: null } });
  return c;
};
const MAXES = { Squat: '200', Bench: '140', Deadlift: '240' };
const started = (kind = 'meet') => {
  const c = coachAt({});
  return setupPatch(c, { ...defaults(c, TODAY), kind, maxes: MAXES }, TODAY);
};

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
});
afterEach(() => {
  globalThis.__kinbarTest = true;
  jest.useRealTimers();
});

describe('changing a plan', () => {
  test('moving the meet 2 weeks later in week 6 keeps weeks 1-5 and rebuilds the rest', () => {
    const p = started();
    const before = buildSpec(p.plan);
    expect(before.weeks).toHaveLength(11);
    const spec = changedSpec(p.plan, { kind: 'meet', meet: '2027-02-27' }, WEEK6);
    const after = buildSpec(spec);
    expect(after.weeks).toHaveLength(13);
    expect(after.weeks.slice(0, 5)).toEqual(before.weeks.slice(0, 5));
    expect(doneWeeksKept(before, after, before.weeks.slice(0, 5).map((w) => w.start))).toEqual([]);
    expect(checkMeetPlan(after, { from: 5 })).toEqual([]);
    const v = movePreview(p.plan, '2027-02-27', WEEK6);
    expect(v.changed).toBe(true);
    expect(v.before.map((b) => b.state).slice(4, 7)).toEqual(['done', 'now', 'ahead']);
    expect(v.lines[v.lines.length - 1]).toBe("Weeks 1–5 you've done stay as they are.");
  });

  test('a change keeps the plan week: same pid, w0 and t0; a second change keeps the first', () => {
    const p = started();
    const c = coachAt(p, new Date(2027, 0, 6, 18).getTime());
    const patch = changePatch(c, { daysPerWeek: 3 }, WEEK6);
    expect(patch.program.pid).toBe(p.program.pid);
    expect(patch.program.w0).toBe(p.program.w0);
    expect(patch.program.t0).toBe(p.program.t0);
    const plan = buildSpec(patch.plan);
    expect(plan.weeks[4].days).toHaveLength(4);
    expect(plan.weeks[5].days).toHaveLength(3);
    // a week later, move the meet: the 3-day week 6 and the 4-day weeks stay as done
    const c2 = coachAt({ ...p, ...patch }, new Date(2027, 0, 13, 18).getTime());
    const p2 = changePatch(c2, { kind: 'meet', meet: '2027-02-20' }, '2027-01-13');
    const plan2 = buildSpec(p2.plan);
    expect(plan2.weeks.slice(0, 6)).toEqual(plan.weeks.slice(0, 6));
    expect(plan2.weeks).toHaveLength(12);
    // the done 4-day weeks are kept as they were (the checker only flags those)
    expect(checkMeetPlan(plan2, { from: 6 }).filter((m) => !/^week [1-5] stacks 4 days/.test(m))).toEqual([]);
  });

  test('comp style changes the variations from this week on and saves profile.comp', () => {
    const p = started();
    const c = coachAt(p, new Date(2027, 0, 6, 18).getTime());
    const patch = changePatch(c, { comp: { squat: 'high', bench: 'medium', dl: 'sumo' } }, WEEK6);
    expect(patch.comp.dl).toBe('sumo');
    const names = (w) => w.days.flatMap((d) => d.lifts.map((l) => l.n));
    const plan = buildSpec(patch.plan);
    expect(names(plan.weeks[1])).toContain('Romanian deadlift');
    expect(plan.weeks.slice(5).some((w) => names(w).includes('Pause deadlift'))).toBe(true);
  });

  test('off-season: adding a meet keeps the done blocks and peaks for the date', () => {
    const p = started('off');
    const spec = changedSpec(p.plan, { kind: 'meet', meet: '2027-03-27' }, WEEK6);
    const plan = buildSpec(spec);
    expect(plan.kind).toBe('meet');
    expect(plan.weeks.slice(0, 5).map((w) => w.block)).toEqual(Array(5).fill('Hypertrophy'));
    expect(plan.weeks[plan.weeks.length - 1].block).toBe('Taper');
    expect(checkMeetPlan(plan, { from: 5 })).toEqual([]);
  });

  test('off-season past its 12 weeks: the change starts the plan over today, same plan week count', () => {
    const p = started('off');
    const later = '2027-03-03'; // week 14
    const c = coachAt(p, new Date(2027, 2, 3, 18).getTime());
    const patch = changePatch(c, { daysPerWeek: 5 }, later);
    expect(patch.plan.start).toBe(later);
    expect(patch.plan.prev).toBeUndefined();
    expect(patch.program.w0).toBe(p.program.w0 + 13);
  });
});

async function openPlan(profile) {
  globalThis.__kinbarTest = false;
  const store = createStore({ storage: memStorage(), now: () => Date.now() });
  await store.load();
  await store.putProfile(profile);
  await render(<App store={store} />);
  await screen.findByTestId('screen-Home');
  await fireEvent.press(screen.getByTestId('tab-Workout'));
  await fireEvent.press(screen.getByTestId('wk-p-edit'));
  return store;
}

test('⚙ Plan settings → Meet date → Move date: +2 weeks, Rebuild plan, the plan has 13 weeks', async () => {
  const store = await openPlan(started());
  await fireEvent.press(screen.getByTestId('plan-settings'));
  expect(screen.getByTestId('plan-settings-page')).toBeTruthy();
  expect(screen.getByTestId('ps-meet-value').props.children).toBe('Sat 13 Feb · Move ›');
  await fireEvent.press(screen.getByTestId('ps-meet'));
  expect(screen.getByTestId('move-rebuild').props.accessibilityState).toMatchObject({ disabled: true });
  await fireEvent.press(screen.getByTestId('move-plus'));
  await fireEvent.press(screen.getByTestId('move-plus'));
  expect(screen.getByTestId('move-dates').props.children).toBe('Sat 13 Feb → Sat 27 Feb');
  await fireEvent.press(screen.getByTestId('move-rebuild'));
  expect(screen.getByTestId('plan-sub').props.children).toBe('Sat 27 Feb · 13 wk');
  expect(screen.getByTestId('plan-bar-13')).toBeTruthy();
  expect(store.get().profile.plan.meet).toBe('2027-02-27');
  // days a week from settings: applies at once
  await fireEvent.press(screen.getByTestId('plan-settings'));
  await fireEvent.press(screen.getByTestId('ps-days-3'));
  expect(store.get().profile.plan.daysPerWeek).toBe(3);
  await fireEvent.press(screen.getByTestId('plan-settings-page-back'));
  expect(screen.getByTestId('plan-day-C')).toBeTruthy();
  expect(screen.queryByTestId('plan-day-D')).toBeNull();
});

test('⌄ opens Your programs: Kinbar\'s plan running, create or rebuild', async () => {
  await openPlan(started());
  await fireEvent.press(screen.getByTestId('plan-switch'));
  expect(screen.getByTestId('switch-sheet')).toBeTruthy();
  expect(screen.getByText('Meet plan · week 1 of 11')).toBeTruthy();
  expect(screen.getByText('Running')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('switch-rebuild'));
  expect(screen.getByTestId('plan-setup')).toBeTruthy();
});

describe('End block early → Next block (36 → 14)', () => {
  const { nextBlockModel } = require('../src/plan/settings');
  const WEEK8 = '2027-01-20'; // Strength week 3 of 4

  test('in Strength week 3: Peak & test is suggested; starting it keeps weeks 1-7 and runs Peak & test from week 8', () => {
    const p = started('off');
    const m = nextBlockModel(p.plan, WEEK8, null);
    expect(m.now).toMatchObject({ name: 'Strength', k: 'str', week: 3, of: 4 });
    expect(m.line).toBe('Ends at week 3 of 4.');
    expect(m.suggested).toBe('test');
    const spec = changedSpec(p.plan, { next: 'test' }, WEEK8);
    expect(spec.next).toEqual({ k: 'test', at: 7 });
    const before = buildSpec(p.plan);
    const after = buildSpec(spec);
    expect(after.weeks.slice(0, 7)).toEqual(before.weeks.slice(0, 7));
    expect(after.weeks.slice(7).map((w) => w.block)).toEqual([...Array(3).fill('Peak & test'), ...Array(5).fill('Hypertrophy'), ...Array(4).fill('Strength')]);
    expect(after.weeks.map((w) => w.n)).toEqual(after.weeks.map((_, i) => i + 1));
  });

  test('a later change keeps the new block order', () => {
    const p = started('off');
    const spec = changedSpec(p.plan, { next: 'hyp' }, WEEK8);
    const later = changedSpec(spec, { daysPerWeek: 3 }, '2027-02-03'); // week 10
    const a = buildSpec(spec);
    const b = buildSpec(later);
    expect(b.weeks.slice(0, 9)).toEqual(a.weeks.slice(0, 9));
    expect(b.weeks.map((w) => w.block)).toEqual(a.weeks.map((w) => w.block));
    expect(b.weeks[9].days).toHaveLength(3);
    // adding a meet drops the off-season block order
    expect(changedSpec(spec, { kind: 'meet', meet: '2027-05-01' }, WEEK8).next).toBeUndefined();
  });
});

test('off-season ⚙ → End block early → pick Hypertrophy → Start: the plan runs it from this week', async () => {
  jest.setSystemTime(new Date(2027, 0, 20, 18).getTime());
  const store = await openPlan(started('off'));
  await fireEvent.press(screen.getByTestId('plan-settings'));
  expect(screen.getByTestId('ps-end-value').props.children).toBe('Strength · week 3 of 4 ›');
  await fireEvent.press(screen.getByTestId('ps-end'));
  expect(screen.getByTestId('nb-start')).toBeTruthy();
  expect(screen.getByText('Start Peak & test block')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('nb-opt-hyp'));
  await fireEvent.press(screen.getByTestId('nb-start'));
  expect(store.get().profile.plan.next).toEqual({ k: 'hyp', at: 7 });
  expect(buildSpec(store.get().profile.plan).weeks[7].block).toBe('Hypertrophy');
  expect(screen.queryByTestId('next-page')).toBeNull();
});
