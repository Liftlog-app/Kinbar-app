import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { resetRestTimer } from '../src/workout/appRest';

// Week done, End week in ···, and Delete set in focus (Nheil, 2026-12-10).
const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026, week 1 of the default plan
function memStorage(initial = {}) {
  const mem = new Map(Object.entries(initial));
  return { getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}
const press = (id) => fireEvent.press(screen.getByTestId(id));
const advance = (ms) => act(async () => {
  jest.advanceTimersByTime(ms);
});
beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
  globalThis.__kinbarDetailsOpen = false;
});
afterEach(() => {
  jest.useRealTimers();
  globalThis.__kinbarDetailsOpen = true;
});
const mk = (date, s) => ({ date, s, start: T0 - 864e5, end: T0 - 864e5 + 3e6, dur: 50, ex: { 'Bench press': [{ w: 100, r: 5 }] } });
async function openApp(sessions) {
  const store = createStore({ storage: memStorage({ [STORAGE_KEY]: JSON.stringify({ profile: null, sessions }) }), now: () => Date.now() });
  await render(<App store={store} />);
  await screen.findByTestId('screen-Home');
  await press('tab-Workout');
  await press('wk-p-open');
  return store;
}
async function startAndLog(w) {
  await press('start');
  await press('feel-skip');
  await advance(2500);
  await fireEvent.press(screen.getByTestId('big-w-0'));
  await fireEvent.changeText(screen.getByTestId('big-w-in-0'), String(w));
  await fireEvent(screen.getByTestId('big-w-in-0'), 'endEditing');
  await press('log-set');
  await advance(1300);
}

test('the week\'s last workout: a Week done card on finish, and the day screen says what\'s next', async () => {
  const sessions = {
    '2026-11-30_pushA': mk('2026-11-30', 'pushA'),
    '2026-12-01_pullA': mk('2026-12-01', 'pullA'),
    '2026-11-30_legsA': mk('2026-11-30', 'legsA'),
    '2026-12-01_pushB': mk('2026-12-01', 'pushB'),
    '2026-12-01_pullB': mk('2026-12-01', 'pullB'),
  };
  await openApp(sessions);
  expect(screen.getByTestId('day-title').props.children).toBe('Legs B');
  expect(screen.queryByTestId('day-week-done')).toBeNull();
  await startAndLog(100);
  await press('end-top');
  await press('end-top');
  const card = screen.getByTestId('finish-week-done');
  expect(card.props.accessibilityLabel).toMatch(/^Week 1 done\. 6 of 6 workouts.*Week 2 starts with Push A\.$/);
  expect(screen.queryByTestId('finish-next')).toBeNull(); // the card already says what's next
  await press('finish-done');
  expect(screen.getByTestId('day-week-done')).toBeTruthy();
  expect(screen.getByText('Week 2 starts with Push A')).toBeTruthy();
  expect(screen.getByTestId('start-again')).toBeTruthy();
});

test('a normal workout gets no Week done card', async () => {
  await openApp({});
  await startAndLog(100);
  await press('end-top');
  await press('end-top');
  expect(screen.getByTestId('finish-view')).toBeTruthy();
  expect(screen.queryByTestId('finish-week-done')).toBeNull();
});

test('the week strip: progress up top, End week one tap away (tap twice), Undo reopens it', async () => {
  const store = await openApp({ '2026-11-30_pushA': mk('2026-11-30', 'pushA') });
  expect(screen.getByTestId('week-strip')).toBeTruthy();
  expect(screen.getByText('  1 of 6 done')).toBeTruthy();
  expect(screen.getByTestId('strip-pushA').props.accessibilityLabel).toBe('Push A, done');
  expect(screen.queryByText('End Week 1')).toBeNull(); // not in ··· any more
  await press('strip-end-week');
  expect(store.get().profile && store.get().profile.endW).toBeFalsy(); // first tap only arms
  await press('strip-end-week');
  expect(store.get().profile.endW).toEqual([1]);
  expect(screen.getByText(/Week 1 ended/)).toBeTruthy();
  await press('toast-island-action');
  expect(store.get().profile.endW).toEqual([]);
});

test('tap a day on the strip to open it', async () => {
  await openApp({});
  await press('strip-legsA');
  expect(screen.getByTestId('day-title').props.children).toBe('Legs A');
});

test('a new week starts clean even when last week\'s days were done on the same date', async () => {
  // All six of week 1 done today; Legs B (last) closed the week.
  const today = (s, endOff) => ({ date: '2026-12-02', s, start: T0 - 3e6, end: T0 - endOff, updated: T0 - endOff, dur: 20, ex: { 'Bench press': [{ w: 100, r: 5 }] } });
  const sessions = {};
  ['pushA', 'pullA', 'legsA', 'pushB', 'pullB', 'legsB'].forEach((k, i) => (sessions[`2026-12-02_${k}`] = today(k, 6e5 - i * 6e4)));
  const store = createStore({ storage: memStorage({ [STORAGE_KEY]: JSON.stringify({ profile: null, sessions }) }), now: () => Date.now() });
  await render(<App store={store} />);
  await screen.findByTestId('screen-Home');
  await press('tab-Workout');
  await press('wk-p-open');
  expect(screen.getByTestId('day-title').props.children).toBe('Push A'); // week 2 up next
  expect(screen.getByTestId('start')).toBeTruthy();
  expect(screen.queryByTestId('start-again')).toBeNull();
  expect(screen.getByText('  0 of 6 done')).toBeTruthy();
  // The workout that closed week 1 still reopens with its sets.
  await press('strip-legsB');
  expect(screen.queryByTestId('start-again')).toBeTruthy();
});

test('readiness has its own button again (Nheil, 2026-12-10)', async () => {
  await openApp({});
  await press('program-menu');
  expect(screen.queryByText('How do you feel?')).toBeNull(); // not in ··· any more
  await press('ready-open');
  expect(screen.getByText(/How do you feel|How ready/i)).toBeTruthy();
});

test('Delete set removes the whole set (4 → 3), the coach refills; Undo puts it back', async () => {
  const store = await openApp({});
  await startAndLog(123);
  expect(screen.getByTestId('chip-0-3')).toBeTruthy(); // 4 sets of bench
  expect(screen.getByTestId('chip-0-0').props.accessibilityLabel).toMatch(/logged, 123 by/);
  expect(screen.queryByTestId('delete-set-0')).toBeNull(); // only for a picked, logged set
  await press('chip-0-0');
  await press('delete-set-0');
  expect(screen.queryByTestId('chip-0-3')).toBeNull(); // the set is gone, not just emptied
  expect(screen.getByTestId('chip-0-0').props.accessibilityLabel).not.toMatch(/logged/);
  expect(screen.getByTestId('big-w-0').props.accessibilityLabel).not.toMatch(/^123 /);
  const s = Object.values(store.get().sessions).find((d) => d.live);
  expect((s.ex && s.ex['Bench press']) || []).toEqual([]);
  expect(s.ed.list[0].sets).toBe(3); // saved, so it stays gone after a restart
  expect(screen.getByText('Set 1 deleted')).toBeTruthy();
  await press('toast-island-action');
  expect(screen.getByTestId('chip-0-3')).toBeTruthy();
  expect(screen.getByTestId('chip-0-0').props.accessibilityLabel).toMatch(/logged, 123 by/);
});
