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

test('End week N sits in ··· while days are left: tap twice, Undo reopens it', async () => {
  const store = await openApp({ '2026-11-30_pushA': mk('2026-11-30', 'pushA') });
  await press('program-menu');
  expect(screen.getByTestId('end-week-row')).toBeTruthy();
  expect(screen.getByText('End Week 1')).toBeTruthy();
  expect(screen.getByText(/^5 days left: Pull A, Legs A, Push B, Pull B, Legs B\. They’re skipped and Week 2 starts\.$/)).toBeTruthy();
  await press('menu-end-week');
  expect(store.get().profile && store.get().profile.endW).toBeFalsy(); // first tap only arms
  await press('menu-end-week');
  expect(store.get().profile.endW).toEqual([1]);
  expect(screen.getByText(/Week 1 ended/)).toBeTruthy();
  await press('toast-island-action');
  expect(store.get().profile.endW).toEqual([]);
});

test('readiness lives in ···, not behind its own icon', async () => {
  await openApp({});
  expect(screen.queryByTestId('ready-open')).toBeNull();
  await press('program-menu');
  await press('ready-open');
  expect(screen.getByText(/How do you feel|How ready/i)).toBeTruthy();
});

test('Delete set: tap a logged set, delete it, the coach fills it again; Undo puts it back', async () => {
  const store = await openApp({});
  await startAndLog(123);
  expect(screen.getByTestId('chip-0-0').props.accessibilityLabel).toMatch(/logged, 123 by/);
  expect(screen.queryByTestId('delete-set-0')).toBeNull(); // only for a picked, logged set
  await press('chip-0-0');
  await press('delete-set-0');
  expect(screen.getByTestId('chip-0-0').props.accessibilityLabel).not.toMatch(/logged/);
  // Set 1 is the next one up again, pre-filled from the coach (not the deleted 123).
  expect(screen.getByTestId('big-w-0').props.accessibilityLabel).not.toMatch(/^123 /);
  await advance(1300);
  const s = Object.values(store.get().sessions).find((d) => d.live);
  expect((s.ex && s.ex['Bench press']) || []).toEqual([]);
  expect(screen.getByText('Set 1 deleted')).toBeTruthy();
  await press('toast-island-action');
  expect(screen.getByTestId('chip-0-0').props.accessibilityLabel).toMatch(/logged, 123 by/);
});
