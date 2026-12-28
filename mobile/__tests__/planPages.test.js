import React from 'react';
import { BackHandler } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import App from '../App';
import { createCoach } from '../src/coach';
import { createStore } from '../src/data/store';
import { convertUnits } from '../src/data/units';
import { defaults, setupPatch } from '../src/setup/model';
import { addDays } from '../src/plan/rules';
import { applyEdits } from '../src/plan/edits';
import { draftDay, push } from '../src/plan/dayDraft';
import { dateModel, editsPatch, startsMonday } from '../src/plan/settings';
import { planPage } from '../src/plan/page';
import { buildSpec } from '../src/plan/view';
import { isOver } from '../test-utils/layers';
import { closeFocus } from '../src/workout/nav';

// The plan, editing a day, plan settings, next block and the meet date (Workout redesign, part 3).
const at = (iso) => new Date(iso + 'T18:00').getTime();
const START = '2026-12-02'; // a Wednesday
const MAXES = { Squat: '200', Bench: '140', Deadlift: '240' };
const coachAt = (today, profile, sessions = {}) => {
  const c = createCoach({ now: () => at(today) });
  c.set({ data: { profile, sessions }, view: { tab: 'home', date: today, k: null, W: null } });
  return c;
};
const setUp = (a = {}, start = START) => {
  const c = coachAt(start, {});
  return { unit: 'kg', start: addDays(start, -2), ...setupPatch(c, { ...defaults(c, start), maxes: MAXES, ...a }, start) };
};
const memStorage = () => {
  const mem = new Map();
  return { getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
};
async function openApp(today, profile, sessions = {}) {
  jest.setSystemTime(at(today));
  const store = createStore({ storage: memStorage(), now: () => Date.now() });
  await store.load();
  await store.putProfile(profile);
  for (const [k, v] of Object.entries(sessions)) await store.putSession(k, v);
  await render(<App store={store} />);
  await act(async () => {});
  await press('tab-Workout');
  return store;
}
const press = async (id) => {
  await fireEvent.press(screen.getByTestId(id));
  await act(async () => jest.advanceTimersByTime(400));
};
const has = (id) => !!screen.queryByTestId(id);
const words = (id) => [].concat(screen.getByTestId(id).props.children).join('');
const off = (id) => (screen.getByTestId(id).props.accessibilityState || {}).disabled === true;
const plan = (store) => store.get().profile.plan;

let backs;
beforeEach(() => {
  globalThis.__kinbarTest = false;
  jest.useFakeTimers({ now: at(START) });
  backs = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, f) => { backs.push(f); return { remove: () => { backs = backs.filter((x) => x !== f); } }; });
});
afterEach(() => {
  closeFocus();
  globalThis.__kinbarTest = true;
  jest.restoreAllMocks();
  jest.useRealTimers();
});
const phoneBack = async () => {
  let took = false;
  await act(async () => { took = [...backs].reverse().some((f) => f()); jest.advanceTimersByTime(400); });
  return took;
};
const openDay = async (k = 'A') => {
  await press('wk-p-edit');
  await press(`plan-day-${k}`);
  await press(`plan-edit-${k}`);
};

describe('your own weight on an accessory', () => {
  const lifts = [{ n: 'Squat', slot: 'main', sets: 3, reps: 5, pct: 70 }, { n: 'Leg curl', slot: 'acc', sets: 3, reps: '8–12' }];
  const on = (...es) => applyEdits({ weeks: [{ n: 1, block: 'Volume', days: [{ k: 'A', lifts }] }] }, es.map((e) => ({ week: 1, k: 'A', scope: 'today', ...e }))).weeks[0].days[0].lifts;

  test('it goes on accessories only, a swap drops it, and nothing at all changes without one', () => {
    const kg = { op: 'kg', lift: 'Leg curl', v: 52.5 };
    expect(on(kg)[1].kg).toBe(52.5);
    expect(on(kg, { ...kg, v: null })[1].kg).toBeUndefined();
    expect(on(kg, { op: 'swap', lift: 'Leg curl', n: 'Nordic curl' })[1]).toMatchObject({ n: 'Nordic curl' });
    expect(on(kg, { op: 'swap', lift: 'Leg curl', n: 'Nordic curl' })[1].kg).toBeUndefined();
    expect(on({ op: 'kg', lift: 'Squat', v: 300 })[0].kg).toBeUndefined();
    expect(on()).toEqual(lifts);
  });

  test('kg to lb and back keeps it on a real plate', () => {
    const p = setUp();
    const c = coachAt(START, p);
    const pr = { ...p, ...editsPatch(c, [{ op: 'kg', lift: 'Leg curl', v: 50, week: 1, k: 'A', scope: 'on' }]) };
    const lb = convertUnits({ profile: pr, sessions: {} }, 'lb');
    expect(lb.profile.plan.edits[0].v).toBeCloseTo(110.23, 1);
    const kg = convertUnits(lb, 'kg');
    expect(kg.profile.plan.edits[0].v).toBeCloseTo(50, 1);
  });

  test('a draft: the same step replaces the last one, and an undone change is no change', () => {
    const c = coachAt(START, setUp());
    const day = { week: 1, k: 'A', W: null, now: true };
    const n = draftDay(c, () => at(START), day, []).lifts[0].sets;
    const e = (sets) => ({ op: 'sets', lift: 'Squat', sets });
    const two = [e(n + 1), e(n + 2)].reduce(push, []);
    expect(two).toHaveLength(1);
    expect(draftDay(c, () => at(START), day, two)).toMatchObject({ dirty: true });
    expect(draftDay(c, () => at(START), day, two).lifts[0].sets).toBe(n + 2);
    expect(draftDay(c, () => at(START), day, push(two, e(n))).dirty).toBe(false);
    expect(c.__data().profile.plan.edits || []).toEqual([]);
  });
});

describe('the plan page', () => {
  test('meet, meet week, off-season and a meet far away', () => {
    const v = (today, p) => planPage(coachAt(today, p), today, () => at(today));
    const m = setUp();
    expect(v(START, m)).toMatchObject({ title: 'Meet plan', cur: 0, count: [11, 'weeks'], N: 11 });
    expect(v(START, m).attempts.open).toBe(false);
    expect(v(addDays(m.plan.meet, -2), m).attempts.open).toBe(true);
    expect(v(START, setUp({ kind: 'off' })).title).toBe('Off-season plan');
    expect(v(START, setUp({ meet: '2027-05-15' })).prep).toBeTruthy();
  });

  test('the arrows go week by week and stop at both ends; Back closes it', async () => {
    await openApp(START, setUp());
    await press('wk-p-edit');
    expect(off('plan-week-prev')).toBe(true);
    await press('plan-week-next');
    expect(words('plan-week-title')).toBe('Week 2');
    for (let i = 0; i < 12 && !off('plan-week-next'); i++) await press('plan-week-next');
    expect(words('plan-week-sub')).toMatch(/^Taper/);
    expect(await phoneBack()).toBe(true);
    expect(has('plan-screen')).toBe(false);
    expect(has('wk-up-next')).toBe(true);
  });
});

describe('editing a day', () => {
  const sets = (store, week, n = 'Squat') => buildSpec(plan(store)).weeks[week - 1].days.find((d) => d.k === 'A').lifts.find((l) => l.n === n);

  test('Back without a change asks nothing; the phone’s Back asks too when there is one', async () => {
    const store = await openApp(START, setUp());
    await openDay();
    await phoneBack();
    expect(has('day-edit')).toBe(false);
    expect(has('plan-screen')).toBe(true);
    await press('plan-edit-A');
    await press('de-Squat-plus');
    await phoneBack();
    expect(has('keep-sheet')).toBe(true);
    await press('keep-drop');
    expect(has('day-edit')).toBe(false);
    expect(plan(store).edits || []).toEqual([]);
  });

  test('its buttons lie over the pages under it on Android', async () => {
    await openApp(START, setUp());
    await openDay();
    for (const id of ['de-start', 'day-edit-back', 'de-Squat-plus'])
      for (const under of ['plan-edit-A', 'plan-settings', 'wk-p-start']) if (has(under)) expect(isOver(screen.toJSON(), id, under)).toBe(true);
  });

  test('from now on changes the block, Undo takes all of it back', async () => {
    const store = await openApp(START, setUp());
    const was = [1, 2].map((w) => sets(store, w).sets);
    await openDay();
    await press('de-Squat-plus');
    await press('de-Leg curl-open');
    await press('kg-plus');
    await press('day-edit-back');
    await press('keep-on');
    expect([1, 2].map((w) => sets(store, w).sets)).toEqual(was.map((n) => n + 1));
    expect(plan(store).edits.map((e) => [e.op, e.scope])).toEqual([['sets', 'on'], ['kg', 'on']]);
    await press('toast-action');
    expect([1, 2].map((w) => sets(store, w).sets)).toEqual(was);
  });

  test('a weight typed for today is what the session starts with', async () => {
    const store = await openApp(START, setUp());
    await openDay();
    await press('de-Leg curl-open');
    await fireEvent.changeText(screen.getByTestId('kg-input'), '47.5');
    await fireEvent(screen.getByTestId('kg-input'), 'blur');
    expect(words('de-Leg curl-line')).toMatch(/47\.5/);
    await press('day-edit-back');
    await press('keep-today');
    expect(sets(store, 1, 'Leg curl').kg).toBe(47.5);
    await phoneBack();
    await press('wk-p-start');
    if (has('feel-start')) await press('feel-start');
    await act(async () => jest.advanceTimersByTime(4000));
    const s = Object.values(store.get().sessions).find((x) => x.live);
    expect(s).toBeTruthy();
    expect(has('workout-session')).toBe(true);
    expect(JSON.stringify(screen.toJSON())).toMatch(/47\.5/);
  });

  test('comp lifts can’t be opened; removing has Undo; adding ticks several at once', async () => {
    await openApp(START, setUp());
    await openDay();
    expect(has('de-Squat-open')).toBe(false);
    expect(words('de-Squat-line')).toMatch(/^\d.*kg$/); // this week: the weight on the bar, not a %
    await press('de-Leg curl-open');
    await press('de-Leg curl-remove');
    expect(has('de-Leg curl')).toBe(false);
    await press('toast-action');
    expect(has('de-Leg curl')).toBe(true);
    await press('de-add');
    expect(off('lib-add')).toBe(true);
    await press('lib-Leg press');
    await press('lib-Hanging leg raise');
    await press('lib-add');
    expect(has('de-Leg press') && has('de-Hanging leg raise')).toBe(true);
    expect(has('lib-sheet')).toBe(false);
  });

  test('Start session from here asks about changes first, then starts', async () => {
    const store = await openApp(START, setUp());
    const k = screen.getAllByTestId(/^wk-day-[A-Z]$/)[0].props.testID.slice(-1);
    await openDay(k);
    await press('de-Squat-plus');
    await press('de-start');
    expect(has('keep-sheet')).toBe(true);
    await press('keep-today');
    expect(plan(store).edits).toHaveLength(1);
    expect(has('feel-sheet') || has('workout-session')).toBe(true);
  });
});

describe('plan settings', () => {
  test('days change at once and never the blocks; day edits are cleared, with Undo', async () => {
    const p = setUp();
    const store = await openApp(START, { ...p, ...editsPatch(coachAt(START, p), [{ op: 'sets', lift: 'Squat', sets: 6, week: 1, k: 'A', scope: 'today' }]) });
    const names = () => buildSpec(plan(store)).weeks.map((w) => w.block);
    const was = names();
    await press('wk-p-edit');
    await press('plan-settings');
    await press('ps-days-3');
    expect(plan(store).daysPerWeek).toBe(3);
    expect(names()).toEqual(was);
    expect(plan(store).edits || []).toEqual([]);
    await press('toast-action');
    expect([plan(store).daysPerWeek, plan(store).edits.length]).toEqual([p.plan.daysPerWeek, 1]);
  });

  test('Advanced slides over and Back returns to settings, then the plan, then the tab', async () => {
    await openApp(START, setUp());
    await press('wk-p-edit');
    await press('plan-settings');
    await press('ps-advanced');
    expect(has('advanced-page')).toBe(true);
    await phoneBack();
    expect(has('advanced-page')).toBe(false);
    expect(has('plan-settings-page')).toBe(true);
    await phoneBack();
    expect(has('plan-settings-page')).toBe(false);
    await phoneBack();
    expect(has('plan-screen')).toBe(false);
    expect(has('wk-up-next')).toBe(true);
  });
});

describe('next block and meet date', () => {
  test('starting a block goes to the Workout tab; Undo brings the page and the plan back', async () => {
    const store = await openApp(START, setUp({ kind: 'off' }));
    const was = JSON.stringify(plan(store));
    await press('wk-p-edit');
    await press('plan-settings');
    await press('ps-end');
    await press('nb-opt-str');
    await press('nb-start');
    await act(async () => jest.advanceTimersByTime(800));
    expect(has('next-page') || has('plan-screen')).toBe(false);
    expect(plan(store).next.k).toBe('str');
    await press('toast-action');
    expect(JSON.stringify(plan(store))).toBe(was);
  });

  test('a first meet: nothing picked, the button says so; a day sets it, Undo takes it off', async () => {
    const store = await openApp(START, setUp({ kind: 'off' }));
    await press('wk-p-edit');
    await press('plan-settings');
    await press('ps-meet');
    await press('move-go');
    expect(plan(store).kind).toBe('off');
    expect(has('move-page')).toBe(true);
    await press(screen.getAllByTestId(/^setup-month-/).pop().props.testID);
    const pick = screen.getAllByTestId(/^setup-day-/).map((d) => d.props.testID.slice(10))[9];
    await press(`setup-day-${pick}`);
    await press('move-go');
    await act(async () => jest.advanceTimersByTime(800));
    expect(plan(store)).toMatchObject({ kind: 'meet', meet: pick });
    expect(words('plan-title')).toBe('Meet plan');
    await press('toast-action');
    expect(plan(store).kind).toBe('off');
  });

  test('what the date page says is what the plan becomes', () => {
    const p = setUp();
    const today = addDays(START, 20);
    const c = coachAt(today, p);
    for (const w of [-2, -1, 1, 2, 5]) {
      const meet = addDays(p.plan.meet, 7 * w);
      const m = dateModel(c, meet, today);
      const { changedSpec } = require('../src/plan/settings');
      const after = buildSpec(changedSpec(p.plan, { kind: 'meet', meet }, today, startsMonday(c, { kind: 'meet', meet }, today)));
      expect(m.weeks).toBe(after.weeks.filter((x) => addDays(x.start, 6) >= today).length);
      expect(m.segs.reduce((n, s) => n + s[1], 0)).toBe(m.weeks);
    }
    expect(dateModel(c, p.plan.meet, today).same).toBe(true);
  });
});
