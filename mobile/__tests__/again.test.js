import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { resetRestTimer } from '../src/workout/appRest';

// Start workout again (Nheil, 2026-12-09): on the day that finishes the week, ending the
// workout used to jump the day to next week, so starting again gave a clean page while the
// day still showed as done. Now it reopens today's session with its sets.
const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026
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

test('the week\'s last day: End, then Start workout again keeps the sets', async () => {
  const mk = (date, s) => ({ date, s, start: T0 - 864e5, end: T0 - 864e5 + 3e6, dur: 50, ex: { 'Bench press': [{ w: 100, r: 5 }] } });
  const sessions = {
    '2026-11-30_pushA': mk('2026-11-30', 'pushA'),
    '2026-12-01_pullA': mk('2026-12-01', 'pullA'),
    '2026-11-30_legsA': mk('2026-11-30', 'legsA'),
    '2026-12-01_pushB': mk('2026-12-01', 'pushB'),
    '2026-12-01_pullB': mk('2026-12-01', 'pullB'),
  };
  const store = createStore({ storage: memStorage({ [STORAGE_KEY]: JSON.stringify({ profile: null, sessions }) }), now: () => Date.now() });
  await render(<App store={store} />);
  await screen.findByTestId('screen-Home');
  await press('tab-Workout');
  await press('wk-p-open');
  expect(screen.getByTestId('day-title').props.children).toBe('Legs B');
  await press('start');
  await press('feel-skip');
  await advance(2500);
  await fireEvent.press(screen.getByTestId('big-w-0'));
  await fireEvent.changeText(screen.getByTestId('big-w-in-0'), '100');
  await fireEvent(screen.getByTestId('big-w-in-0'), 'endEditing');
  await press('log-set');
  await advance(1300);
  await press('end-top');
  await press('end-top');
  await press('finish-done');
  expect(screen.getByTestId('start-again')).toBeTruthy();
  await press('start-again');
  await advance(2500);
  const today = Object.entries(store.get().sessions).filter(([k]) => k.startsWith('2026-12-02'));
  expect(today.length).toBe(1); // the same session, not a fresh one for next week
  expect(today[0][1].live).toBe(true);
  expect(screen.getByTestId('chip-0-0').props.accessibilityLabel).toMatch(/logged, 100 by/);
});
