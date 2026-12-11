import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { createCoach } from '../src/coach';
import { resetRestTimer } from '../src/workout/appRest';
import { breakSince, stillToDo, weekGrid } from '../src/workout/day';

// "How do you feel today?" opens at Start once a day (launch look): skip it.
const skipFeel = async () => {
  const s = screen.queryByTestId('feel-skip');
  if (s) await fireEvent.press(s);
};


// One day screen (Nheil, 2026-12-06): the program opens on its up-next day, tap a lift for
// the island, plan weeks (now on the calendar), back after a break, "still to do this week", and
// looking ahead at other weeks.

const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026, 6 pm local
const DAYS = ['pushA', 'pullA', 'legsA', 'pushB', 'pullB', 'legsB'];
const NAMES = { pushA: 'Push A', pullA: 'Pull A', legsA: 'Legs A', pushB: 'Push B', pullB: 'Pull B', legsB: 'Legs B' };
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
// A finished workout on date for day k in app week W.
const S = (date, k, W) => [`${date}_${k}`, { date, W, wk: W, s: k, dn: NAMES[k], ex: { Lift: [{ w: 100, r: 8 }] }, start: 1, end: 2, dur: 50, live: false, updated: 1 }];
const weekOf = (W, mondayDay, only = DAYS) => only.map((k, i) => S(iso(2026, 11, mondayDay + i), k, W));
const data = (sessions) => ({ profile: { start: '2026-11-16', unit: 'lb' }, sessions: Object.fromEntries(sessions) });
const coachFor = (d) => createCoach({ now: () => T0, data: d, view: { date: '2026-12-02', k: null } });

function memStorage(initial = {}) {
  const mem = new Map(Object.entries(initial));
  return { getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}
async function openProgram(initial) {
  const store = createStore({ storage: memStorage(initial ? { [STORAGE_KEY]: JSON.stringify(initial) } : {}), now: () => Date.now() });
  await render(<App store={store} />);
  await fireEvent.press(await screen.findByTestId('tab-Workout'));
  await fireEvent.press(await screen.findByTestId('wk-seg-programs'));
  await fireEvent.press(await screen.findByTestId('wk-p-edit'));
  await screen.findByTestId('day-title');
  return store;
}
const press = (id) => fireEvent.press(screen.getByTestId(id));

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
});
afterEach(() => jest.useRealTimers());

// Plan weeks follow the calendar (PRD scheduling, Nheil 2026-12-11; replaces "the program
// waits for you" of 2026-12-06): a day not done by the week's end is skipped, never stacked.
describe('plan weeks follow the calendar', () => {
  test('a half-done week is left behind: its missed days are skipped, not stacked', () => {
    // Week 1 all done, week 2 only Push A, then nothing until week 3 on the calendar.
    const c = coachFor(data([...weekOf(1, 16), S('2026-11-23', 'pushA', 2)]));
    expect(c.wOf('2026-12-02')).toBe(3); // the calendar says week 3
    expect(c.curW()).toBe(3); // and so does the plan
    expect(c.nextDay()).toBe('pullA'); // Up next is the next day in order after the last one done
    expect(c.prog().days.filter((d) => c.planFor(d.k, c.wkOf(3)).length)).toHaveLength(6); // still 6 days, nothing added
  });

  test('after a gap the plan is on the calendar week, not one after the last done', () => {
    const c = coachFor(data(weekOf(1, 16)));
    expect(c.curW()).toBe(3);
    expect(c.nextDay()).toBe('pushA');
  });

  test('a week finished early still moves on to the next one (as in the HTML app)', () => {
    const early = ['2026-11-30', '2026-11-30', '2026-12-01', '2026-12-01', '2026-12-02', '2026-12-02']; // all 6 by Wednesday
    const c = coachFor(data([...weekOf(1, 16), ...weekOf(2, 23), ...DAYS.map((k, i) => S(early[i], k, 3))]));
    expect(c.weekDone(3)).toBe(true);
    expect(c.curW()).toBe(4);
  });

  test('Kinbar and the HTML app agree on the week now', () => {
    const d = data([...weekOf(1, 16), S('2026-11-23', 'pushA', 2)]);
    const c = createCoach({ now: () => T0, data: d, html: true, view: { date: '2026-12-02', k: null } });
    expect(c.curW()).toBe(coachFor(d).curW());
  });
});

describe('still to do this week', () => {
  test('a day skipped while a later one was done', () => {
    const d = data([...weekOf(1, 16), ...weekOf(2, 23), S('2026-11-30', 'pushA', 3), S('2026-12-01', 'legsA', 3)]);
    const c = coachFor(d);
    expect(c.curW()).toBe(3);
    expect(stillToDo(c, 'pushB')).toBe('Pull A still to do this week');
    expect(stillToDo(c, 'pullA')).toBe(''); // not on Pull A's own page
  });
});

describe('back after a break', () => {
  test('about 10 days off asks once; Ease back in makes this week lighter', async () => {
    const d = data(weekOf(1, 16)); // last workout Sat 21 Nov, 11 days ago
    expect(breakSince(coachFor(d))).toEqual({ last: '2026-11-21', days: 11 });
    const store = await openProgram(d);
    expect(screen.getByTestId('back-island')).toBeTruthy();
    expect(screen.getByTestId('back-text').props.children).toMatch(/^It's been 11 days\. You're on week 3 of 15, Push A up next\./);
    await press('back-ease');
    const p = store.get().profile;
    expect(p.backAt).toBe('2026-11-21');
    expect(p.program.ease).toBe(3);
    expect(screen.queryByTestId('back-island')).toBeNull();
    expect(breakSince(coachFor(store.get()))).toBeNull(); // asked once per break
  });

  test('Full weights just says no', async () => {
    const store = await openProgram(data(weekOf(1, 16)));
    await press('back-full');
    expect(store.get().profile.backAt).toBe('2026-11-21');
    expect(store.get().profile.program).toBeUndefined();
  });
});

describe('look ahead in weeks', () => {
  test('weeks grouped by block, deloads and the test week marked', () => {
    const g = weekGrid(coachFor(data([])));
    expect(g.map((x) => x.name)).toEqual(['Hypertrophy', 'Strength', 'Peak']);
    expect(g[0].weeks.map((w) => w.tag)).toEqual(['', '', 'Now', '', 'Deload']);
    expect(g[2].weeks[4].tag).toBe('Test');
  });

  test('tap the week, pick one: that week, view only, with what changed; Back to this week', async () => {
    await openProgram(data([]));
    expect(screen.getByTestId('week-line').props.children).toBe('Week 3 of 15');
    await press('week-pill');
    expect(screen.getByTestId('week-grid')).toBeTruthy();
    await press('week-6');
    expect(screen.queryByTestId('week-grid')).toBeNull();
    expect(screen.getByTestId('week-line').props.children).toBe('Week 6 of 15');
    expect(screen.getByTestId('day-line').props.children).toBe('Day 01 of 06 · Strength');
    expect(screen.queryByTestId('start')).toBeNull();
    expect(screen.queryByTestId('ex-0')).toBeNull(); // view only
    expect(screen.getByTestId('peek-0').props.accessibilityLabel).toMatch(/^1\. Bench press, .+, was 4 × 8–10$/);
    await press('peek-back');
    expect(screen.getByTestId('week-line').props.children).toBe('Week 3 of 15');
    expect(screen.getByTestId('start')).toBeTruthy();
  });
});

describe('tap a lift in a workout: today only, End asks to keep it', () => {
  test('sets and Remove go on the session; Keep writes them into the plan', async () => {
    const store = await openProgram(data([]));
    await press('start');
    await skipFeel();
    await act(async () => jest.advanceTimersByTime(2600));
    await press('focus-exit');
    await press('ex-0');
    expect(screen.getByTestId('lift-eyebrow').props.children).toBe('Lift 01 · today only');
    await press('lift-sets-up');
    const id = '2026-12-02_pushA';
    expect(store.get().sessions[id].ed.list[0]).toMatchObject({ n: 'Bench press', sets: 5 });
    expect(screen.getByTestId('lift-sets').props.children).toBe('5');
    await press('lift-done');
    await press('ex-1');
    await press('lift-remove');
    expect(store.get().sessions[id].ed.list.find((e) => e.rm)).toMatchObject({ n: 'Seated DB shoulder press', rm: true });
    expect(screen.getByTestId('ex-1').props.accessibilityLabel).toMatch(/^2\. Incline DB press/);
    expect(store.get().profile.program).toBeUndefined(); // the plan hasn't changed yet
    await press('mini-bar'); // the tab pill timer is the way back
    await press('end-top');
    await press('end-top');
    expect(screen.getByTestId('keep-island')).toBeTruthy();
    const rows = [0, 1].map((i) => screen.getByTestId(`keep-row-${i}`));
    expect(rows.length).toBe(2);
    await press('keep-keep');
    const ex = store.get().profile.program.days.find((x) => x.k === 'pushA').ex;
    expect(ex.map((e) => e.n)).not.toContain('Seated DB shoulder press');
    expect(ex.find((e) => e.n === 'Bench press').sets).toBe(5);
  });
});
