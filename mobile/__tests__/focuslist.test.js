import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { getRestTimer, resetRestTimer } from '../src/workout/appRest';
import { fitField, keyInto, rpeOk, stepField } from '../src/workout/pad';
import { startDay } from '../test-utils/day';

// Focus as one list of set tables (bento, Nheil 2026-12-19: whole workout visible).
const T0 = new Date(2026, 11, 2, 18, 0).getTime();
const ID = '2026-12-02_pushA';
const skipFeel = async () => {
  const s = screen.queryByTestId('feel-start');
  if (s) await fireEvent.press(s);
};
function memStorage(initial = {}) {
  const mem = new Map(Object.entries(initial));
  return { getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}
async function startPushA() {
  const store = createStore({ storage: memStorage({}), now: () => Date.now() });
  await render(<App store={store} />);
  await screen.findByTestId('screen-Home');
  await fireEvent.press(screen.getByTestId('tab-Workout'));
  await startDay('pushA');
  await skipFeel();
  await act(async () => {
    jest.advanceTimersByTime(4000);
  });
  return store;
}

beforeEach(() => {
  globalThis.__kinbarPagedFocus = false;
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
});
afterEach(() => {
  globalThis.__kinbarPagedFocus = true;
  jest.useRealTimers();
});

test('keypad helpers: first key replaces, dot once, backspace; steps per field', () => {
  expect(keyInto('185', '2', true)).toBe('2');
  expect(keyInto('2', '0', false)).toBe('20');
  expect(keyInto('20', '.', false)).toBe('20.');
  expect(keyInto('20.', '.', false)).toBe('20.');
  expect(keyInto('20.5', 'del', false)).toBe('20.');
  expect(stepField('w', '100', 2.5, 1)).toBe('102.5');
  expect(stepField('r', '5', 1, -1)).toBe('4');
  expect(stepField('e', '', 0.5, 1)).toBe('8.5');
  expect(stepField('e', '10', 0.5, 1)).toBe('10');
});

test('every lift shows as a card with a set table; type on the keypad and log with ✓', async () => {
  const store = await startPushA();
  expect(screen.getByTestId('focus-list-view')).toBeTruthy();
  expect(screen.getByTestId('lcard-0')).toBeTruthy();
  expect(screen.getByTestId('lcard-1')).toBeTruthy(); // the next lift is visible too
  expect(screen.queryByTestId('focus-pager')).toBeNull();
  await fireEvent.press(screen.getByTestId('cell-w-0-0'));
  expect(screen.getByTestId('keypad')).toBeTruthy();
  for (const k of ['1', '0', '0']) await fireEvent.press(screen.getByTestId(`key-${k}`));
  await fireEvent.press(screen.getByTestId('key-next'));
  await fireEvent.press(screen.getByTestId('key-8'));
  await fireEvent.press(screen.getByTestId('key-next'));
  await fireEvent.press(screen.getByTestId('key-plus'));
  await fireEvent.press(screen.getByTestId('key-done'));
  await act(async () => {
    jest.advanceTimersByTime(1500);
  });
  expect(screen.queryByTestId('keypad')).toBeNull();
  const set = store.get().sessions[ID].ex['Bench press'][0];
  expect(set).toMatchObject({ w: 100, r: 8, e: 7.5 }); // half a point over the RPE it asked for
  expect(screen.getByTestId('list-sets').props.children).toMatch(/^1 of \d+ sets$/);
});

test('the row tick logs the suggested set; End reads Finish', async () => {
  const store = await startPushA();
  await fireEvent.press(screen.getByTestId('cell-w-0-0'));
  for (const k of ['6', '0', 'next', '6', 'done']) await fireEvent.press(screen.getByTestId(`key-${k}`));
  await fireEvent.press(screen.getByTestId('cell-w-0-1'));
  for (const k of ['6', '0', 'next', '5']) await fireEvent.press(screen.getByTestId(`key-${k}`));
  await fireEvent.press(screen.getByTestId('tick-0-1')); // the row's tick logs it too
  await act(async () => {
    jest.advanceTimersByTime(1500);
  });
  expect(store.get().sessions[ID].ex['Bench press'].map((x) => x.r)).toEqual([6, 5]);
  expect(screen.getByText('Finish')).toBeTruthy();
});

// Nheil 2026-12-21: see what you type, cap the digits, keep the RPE, unlog with the ✓.
const txt = (id) => {
  const f = (x) => (typeof x === 'string' || typeof x === 'number' ? String(x) : Array.isArray(x) ? x.map(f).join('') : x && x.props ? f(x.props.children) : '');
  return f(screen.getByTestId(id).props.children);
};

test('fields cap their digits: weight 4 + 2 decimals, reps 2, RPE 6 to 10 in halves', () => {
  expect(fitField('w', '12345', '1234')).toBe('1234');
  expect(fitField('w', '102.55', '102.5')).toBe('102.55');
  expect(fitField('w', '102.555', '102.55')).toBe('102.55');
  expect(fitField('w', '1002.55', '1002.5')).toBe('1002.5'); // 6 characters fit the cell
  expect(fitField('r', '123', '12')).toBe('12');
  expect(fitField('r', '1.', '1')).toBe('1');
  expect(fitField('e', '11', '1')).toBe('1');
  for (const x of ['0', '2', '3', '4', '5']) expect(fitField('e', x, '')).toBe('');
  expect(fitField('e', '89', '8')).toBe('9'); // a new digit starts over
  expect(fitField('e', '10.', '10')).toBe('10');
  expect(['1', '5.5', '', '8.', '10', '10.5'].map(rpeOk)).toEqual(['', '', '', '8', '10', '']);
  expect(fitField('e', '85', '8')).toBe('8');
  expect(fitField('e', '8.5', '8.')).toBe('8.5');
  expect(fitField('e', '8.3', '8.')).toBe('8.');
  expect(fitField('e', '10', '1')).toBe('10');
  expect(fitField('e', '', '8')).toBe('');
});

test('the keypad shows what you type; RPE stays after logging; the green ✓ unlogs', async () => {
  const store = await startPushA();
  await fireEvent.press(screen.getByTestId('cell-w-0-0'));
  for (const k of ['1', '0', '0', '0', '0']) await fireEvent.press(screen.getByTestId(`key-${k}`));
  expect(txt('keypad-value')).toBe('1000'); // the 5th digit is ignored
  await fireEvent.press(screen.getByTestId('cell-e-0-0'));
  await fireEvent.press(screen.getByTestId('key-9'));
  await fireEvent.press(screen.getByTestId('key-9'));
  expect(txt('keypad-value')).toBe('9');
  expect(txt('val-e-0-0')).toBe('9');
  await fireEvent.press(screen.getByTestId('tick-0-0'));
  await act(async () => {
    jest.advanceTimersByTime(5000);
  });
  expect(txt('val-e-0-0')).toBe('9');
  expect(store.get().sessions[ID].ex['Bench press'][0]).toMatchObject({ w: 1000, e: 9 });
  // edit the logged set's RPE: shown while typing, saved by ✓
  await fireEvent.press(screen.getByTestId('cell-e-0-0'));
  await fireEvent.press(screen.getByTestId('key-8'));
  expect(txt('val-e-0-0')).toBe('8');
  await fireEvent.press(screen.getByTestId('key-done'));
  await act(async () => {
    jest.advanceTimersByTime(5000);
  });
  expect(store.get().sessions[ID].ex['Bench press'][0]).toMatchObject({ e: 8 });
  // tap the green ✓: unlogged, numbers kept ready
  expect(getRestTimer().get().end).toBeGreaterThan(0);
  await fireEvent.press(screen.getByTestId('tick-0-0'));
  await act(async () => {
    jest.advanceTimersByTime(5000);
  });
  const sets = (store.get().sessions[ID].ex['Bench press'] || []).filter((x) => +x.r > 0);
  expect(sets).toHaveLength(0);
  expect(getRestTimer().get().end).toBe(0); // its rest stops too
  expect(txt('val-w-0-0')).toBe('1000');
  expect(txt('val-e-0-0')).toBe('8');
  // and log it again
  await fireEvent.press(screen.getByTestId('tick-0-0'));
  await act(async () => {
    jest.advanceTimersByTime(5000);
  });
  expect(store.get().sessions[ID].ex['Bench press'][0]).toMatchObject({ w: 1000, e: 8 });
});

test('a blank RPE logs the recommended one; the dock says what was logged, a note what was unlogged', async () => {
  const store = await startPushA();
  await fireEvent.press(screen.getByTestId('cell-w-0-0'));
  for (const k of ['1', '0', '0']) await fireEvent.press(screen.getByTestId(`key-${k}`));
  await fireEvent.press(screen.getByTestId('cell-e-0-0'));
  await fireEvent.press(screen.getByTestId('key-1')); // not an RPE on its own
  await fireEvent.press(screen.getByTestId('tick-0-0'));
  const hint = txt('val-e-0-0');
  expect(+hint).toBeGreaterThanOrEqual(6);
  expect(txt('log-said')).toMatch(/^Set 1/);
  await fireEvent.press(screen.getByTestId('tick-0-0'));
  expect(screen.queryByTestId('log-said')).toBeNull();
  expect(screen.getByTestId('toast')).toBeTruthy();
  expect(screen.getByText('Set 1 unlogged')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('tick-0-0'));
  expect(screen.queryByTestId('toast')).toBeNull();
  await act(async () => { jest.advanceTimersByTime(5000); });
  expect(screen.queryByText('Set 1 unlogged')).toBeNull();
  expect(store.get().sessions[ID].ex['Bench press'][0]).toMatchObject({ w: 100, e: +hint });
});

// Nheil 2026-12-27: a missed lift must never count as a rep, or move a max.
test('0 reps is a missed set, never a rep, also when you correct a logged set', async () => {
  const store = await startPushA();
  const sets = () => ((store.get().sessions[ID] || {}).ex || {})['Bench press'] || [];
  const missed = () => ((store.get().sessions[ID] || {}).miss || {})['Bench press'] || [];
  const settle = () => act(async () => { jest.advanceTimersByTime(5000); });
  await fireEvent.press(screen.getByTestId('cell-w-0-0'));
  for (const k of ['1', '0', '0', 'next', '0', 'done']) await fireEvent.press(screen.getByTestId(`key-${k}`));
  await settle();
  expect(sets()).toEqual([]);
  expect(missed()).toEqual([{ k: 0, w: 100 }]);
  expect(screen.getByTestId('list-sets').props.children).toMatch(/^1 of \d+ sets$/); // tried is done
  await fireEvent.press(screen.getByTestId('cell-r-0-0'));
  for (const k of ['1', 'done']) await fireEvent.press(screen.getByTestId(`key-${k}`));
  await settle();
  expect(sets()).toHaveLength(1);
  expect(missed()).toEqual([]);
  // The single was a miss after all.
  await fireEvent.press(screen.getByTestId('cell-r-0-0'));
  for (const k of ['0', 'done']) await fireEvent.press(screen.getByTestId(`key-${k}`));
  await settle();
  expect(txt('val-r-0-0')).toBe('0');
  expect(sets()).toEqual([]);
  expect(missed()).toEqual([{ k: 0, w: 100 }]);
});
