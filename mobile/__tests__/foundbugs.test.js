import { Dimensions, StyleSheet } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createCoach } from '../src/coach';
import { stalledFor } from '../src/coach/stall';
import { createStore } from '../src/data';
import { resetRestTimer } from '../src/workout/appRest';
import { workoutDate } from '../src/workout/logic';
import { openDay, skipFeel, startDay } from '../test-utils/day';

// Bugs the debug menu found (2026-12-26): a workout split in two at midnight, "Stalled" shown to
// someone following the plan, and set headings running together on narrow phones.
const LATE = new Date(2026, 11, 2, 23, 40).getTime();
const ID = '2026-12-02_pushA';
const HOUR = 36e5;

function memStorage() {
  const mem = new Map();
  return { getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}
const pass = (ms) => act(async () => jest.advanceTimersByTime(ms));
async function log(i, w, r) {
  await fireEvent.press(screen.getByTestId(`cell-w-0-${i}`));
  for (const k of [...String(w), 'next', String(r), 'done']) await fireEvent.press(screen.getByTestId(`key-${k}`));
  await pass(1500);
}
async function startLate() {
  const store = createStore({ storage: memStorage(), now: () => Date.now() });
  await render(<App store={store} />);
  await screen.findByTestId('screen-Home');
  await fireEvent.press(screen.getByTestId('tab-Workout'));
  await startDay('pushA');
  await skipFeel();
  await pass(4000);
  await log(0, 60, 6);
  await log(1, 60, 6);
  return store;
}
const WINDOW = Dimensions.get('window');
const setsShown = () => screen.getByTestId('list-sets').props.children;

beforeEach(() => {
  globalThis.__kinbarPagedFocus = false;
  jest.useFakeTimers({ now: LATE });
  resetRestTimer(null);
});
afterEach(() => {
  globalThis.__kinbarPagedFocus = true;
  Dimensions.set({ window: WINDOW, screen: WINDOW });
  jest.useRealTimers();
});

describe('a workout that runs past midnight', () => {
  test('stays one workout while it is open', async () => {
    const store = await startLate();
    jest.setSystemTime(LATE + HOUR);
    await log(2, 60, 5);
    expect(setsShown()).toMatch(/^3 of /);
    expect(Object.keys(store.get().sessions)).toEqual([ID]);
    expect(store.get().sessions[ID].ex['Bench press'].map((x) => x.r)).toEqual([6, 6, 5]);
  });

  test('is still there when opened again, and finishes on the day it was started', async () => {
    const store = await startLate();
    jest.setSystemTime(LATE + HOUR);
    await openDay('pushA');
    expect(setsShown()).toMatch(/^2 of /);
    await log(2, 60, 5);
    await fireEvent.press(screen.getByTestId('end-top'));
    await fireEvent.press(screen.getByTestId('end-top')); // Sure?
    await pass(1000);
    expect(Object.keys(store.get().sessions)).toEqual([ID]);
    expect(store.get().sessions[ID]).toMatchObject({ live: false, date: '2026-12-02' });
    expect(store.get().sessions[ID].ex['Bench press']).toHaveLength(3);
  });

  test('a forgotten one does not take over the next time that day comes around', () => {
    const d = (more) => ({ date: '2026-12-02', s: 'pushA', start: LATE, updated: LATE + HOUR, ex: {}, ...more });
    const at = (s, k, ms, id) => workoutDate(createCoach({ now: () => ms, data: { profile: {}, sessions: { [ID]: s } } }), k, '2026-12-03', ms, id);
    expect(at(d({ live: true }), 'pushA', LATE + 2 * HOUR)).toBe('2026-12-02');
    expect(at(d({ live: true }), 'pullA', LATE + 2 * HOUR)).toBe('2026-12-03');
    expect(at(d({ live: true }), 'pushA', LATE + 14 * HOUR)).toBe('2026-12-03');
    // Finished: only the screen it was finished on stays with it.
    expect(at(d({ live: false, end: LATE + HOUR }), 'pushA', LATE + 2 * HOUR)).toBe('2026-12-03');
    expect(at(d({ live: false, end: LATE + HOUR }), 'pushA', LATE + 2 * HOUR, ID)).toBe('2026-12-02');
  });
});

describe('"Stalled for N workouts"', () => {
  const days = (list, more = {}) => Object.fromEntries(list.map((sets, i) => {
    const date = `2026-11-${String(i + 1).padStart(2, '0')}`;
    return [`${date}_a`, { date, s: 'a', ex: { Squat: sets.map(([w, r, e]) => ({ w, r, e })) }, ...more }];
  }));
  const stalled = (list, more) => stalledFor(days(list, more), 'Squat', '2026-12-01');
  const easy = [[140, 6, 5], [140, 6, 5]];

  test('never counts a plan\'s easy workouts', () => {
    expect(stalled(Array(8).fill(easy))).toBe(0);
    expect(stalled([[[180, 5, 8]], ...Array(6).fill(easy)])).toBe(0);
  });
  test('still counts hard workouts that got nowhere', () => {
    expect(stalled(Array(5).fill([[180, 5, 8]]))).toBe(4);
    expect(stalled([[[180, 5, 8]], easy, [[180, 5, 8]], easy, [[180, 5, 8]], [[180, 5, 8.5]]])).toBe(3);
    expect(stalled([[[170, 5, 8]], [[172.5, 5, 8]], [[175, 5, 8]], [[180, 5, 8]]])).toBe(0);
  });
  test('high-rep lifts count too, lighter days on purpose and imports do not', () => {
    expect(stalled(Array(5).fill([[60, 12, 8]]))).toBe(4);
    expect(stalled(Array(5).fill([[180, 5, 8]]), { lite: ['Squat'] })).toBe(0);
    expect(stalled(Array(5).fill([[180, 5, 8]]), { src: 'strong' })).toBe(0);
  });
});

test.each([320, 390])('set headings stay on one line at %i px wide', async (width) => {
  const window = { width, height: 700, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
  await startLate();
  const { style, numberOfLines } = screen.getAllByText('Reps')[0].props;
  expect(numberOfLines).toBe(1);
  expect(StyleSheet.flatten(style).letterSpacing).toBe(0); // spaced capitals used to wrap here
});
