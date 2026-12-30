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
    const n = draftDay(c, () => at(START), day, []).lifts[0].sets.length;
    const e = (sets) => ({ op: 'sets', lift: 'Squat', sets });
    const two = [e(n + 1), e(n + 2)].reduce(push, []);
    expect(two).toHaveLength(1);
    expect(draftDay(c, () => at(START), day, two)).toMatchObject({ dirty: true });
    expect(draftDay(c, () => at(START), day, two).lifts[0].sets).toHaveLength(n + 2);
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
    expect(v(START, setUp({ meet: '2027-05-15' })).blocks.length).toBeGreaterThan(5);
  });

  test('this week shows the workout that is up; All days unfolds the rest, in every week', async () => {
    await openApp(START, setUp());
    await press('wk-p-edit');
    const ids = () => screen.queryAllByTestId(/^plan-day-[A-Z]$/).map((e) => e.props.testID);
    expect(ids()).toEqual(['plan-day-A']);
    expect(has('plan-tops')).toBe(false);
    expect(has('plan-week-back')).toBe(false);
    await press('plan-all');
    expect(ids()).toEqual(['plan-day-A', 'plan-day-B', 'plan-day-C', 'plan-day-D']);
    expect(has('plan-tops')).toBe(true);
    await press('plan-all');
    await act(async () => jest.advanceTimersByTime(800));
    expect(ids()).toEqual(['plan-day-A']);
    await press('plan-week-next');
    expect(ids()).toEqual(['plan-day-A']); // the same size as this week
    expect(has('plan-all')).toBe(true);
    await press('plan-all');
    expect(ids()).toHaveLength(4);
    await press('plan-all');
    await act(async () => jest.advanceTimersByTime(800));
    await press('plan-week-back');
    expect(ids()).toEqual(['plan-day-A']);
  });

  test('the edges go week by week and stop at both ends; Back closes it', async () => {
    await openApp(START, setUp());
    await press('wk-p-edit');
    expect(has('plan-week-prev')).toBe(false);
    await press('plan-week-next');
    expect(words('plan-week-title')).toBe('Week 2');
    for (let i = 0; i < 12 && has('plan-week-next'); i++) await press('plan-week-next');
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
    expect(off('edit-update')).toBe(true);
    await press('ed-Squat-more');
    await phoneBack();
    expect(has('discard-sheet')).toBe(true);
    await press('discard-stay');
    expect(has('day-edit')).toBe(true);
    await press('edit-cancel');
    await press('discard-go');
    expect(has('day-edit')).toBe(false);
    expect(plan(store).edits || []).toEqual([]);
  });

  test('its buttons lie over the pages under it on Android', async () => {
    await openApp(START, setUp());
    await openDay();
    for (const id of ['edit-cancel', 'edit-update', 'ed-Squat-more', 'ed-Leg curl-w-0'])
      for (const under of ['plan-edit-A', 'plan-settings', 'wk-p-start']) if (has(under)) expect(isOver(screen.toJSON(), id, under)).toBe(true);
  });

  test('from now on changes the block, Undo takes all of it back', async () => {
    const store = await openApp(START, setUp());
    const was = [1, 2].map((w) => sets(store, w).sets);
    await openDay();
    await press('ed-Squat-more');
    await press('ed-Leg curl-w-0');
    await press('key-plus');
    await press('edit-update');
    await press('keep-on');
    expect([1, 2].map((w) => sets(store, w).sets)).toEqual(was.map((n) => n + 1));
    expect(plan(store).edits.map((e) => [e.op, e.scope])).toEqual([['sets', 'on'], ['kg', 'on']]);
    await press('toast-action');
    expect([1, 2].map((w) => sets(store, w).sets)).toEqual(was);
  });

  test('a weight typed for today is what the session starts with', async () => {
    const store = await openApp(START, setUp());
    await openDay();
    await press('ed-Leg curl-w-0');
    for (const k of ['4', '7', 'dot', '5']) await press(`key-${k}`);
    expect(words('ed-Leg curl-w-1-v')).toBe('47.5'); // the sets under it follow
    await press('edit-update');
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

  test('your plan’s lifts can’t be typed in; removing has Undo; adding ticks several at once', async () => {
    await openApp(START, setUp());
    await openDay();
    expect(has('ed-Squat-w-0')).toBe(false);
    expect(words('ed-Squat-w-0-v')).toMatch(/^\d+(\.5)?$/); // this week: the weight on the bar, not a %
    await press('ed-Squat-menu');
    expect(has('edit-swap') || has('edit-remove')).toBe(false);
    await press('sheet-close');
    await press('ed-Leg curl-menu');
    await press('edit-remove');
    await act(async () => jest.advanceTimersByTime(300));
    expect(has('ed-Leg curl')).toBe(false);
    await press('toast-action');
    expect(has('ed-Leg curl')).toBe(true);
    await press('edit-add');
    expect(off('lib-add')).toBe(true);
    await press('lib-Leg press');
    await press('lib-Hanging leg raise');
    await press('lib-add');
    expect(has('ed-Leg press') && has('ed-Hanging leg raise')).toBe(true);
    expect(has('lib-sheet')).toBe(false);
  });

  test('sets with their own numbers are kept one by one', async () => {
    const store = await openApp(START, setUp());
    await openDay();
    await press('ed-Leg curl-r-2');
    for (const k of ['6', 'to', '8']) await press(`key-${k}`);
    await press('edit-update');
    await press('keep-today');
    const l = sets(store, 1, 'Leg curl');
    expect(l.each.map((x) => x.r)).toEqual(['8–12', '8–12', '6–8']);
    expect(sets(store, 2, 'Leg curl').each).toBe(undefined);
  });

  test('another day of this week can be trained today, from the plan page', async () => {
    const store = await openApp(START, setUp());
    await press('wk-p-edit');
    await press('plan-all');
    const ids = screen.getAllByTestId(/^plan-day-[A-Z]$/).map((e) => e.props.testID);
    if (!has('plan-train-B')) await press(ids[1]);
    expect(has('plan-train-A')).toBe(false); // the day that is up starts from the tab
    await press('plan-train-B');
    if (has('feel-start')) await press('feel-start');
    await act(async () => jest.advanceTimersByTime(4000));
    expect(Object.values(store.get().sessions).find((x) => x.live).s).toBe('B');
  });
});
