import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { resetRestTimer } from '../src/workout/appRest';
import { keyInto, stepField } from '../src/workout/FocusList';

// Focus as one list of set tables (bento, Nheil 2026-12-19: whole workout visible).
const T0 = new Date(2026, 11, 2, 18, 0).getTime();
const ID = '2026-12-02_pushA';
const skipFeel = async () => {
  const s = screen.queryByTestId('feel-skip');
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
  if (screen.queryByTestId('wk-p-open')) await fireEvent.press(screen.getByTestId('wk-p-open'));
  await fireEvent.press(screen.getByTestId('day-pick'));
  await fireEvent.press(screen.getByTestId('day-pushA'));
  await fireEvent.press(screen.getByTestId('start'));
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
  expect(set).toMatchObject({ w: 100, r: 8, e: 8.5 });
  expect(screen.getByTestId('list-sets').props.children).toMatch(/^1\/\d+$/);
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
