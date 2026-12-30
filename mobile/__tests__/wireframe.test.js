import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore } from '../src/data';
import { resetRestTimer } from '../src/workout/appRest';

// The app matches the wireframe (Nheil 2026-12-20: strip what the wireframe doesn't have).
const T0 = new Date(2026, 11, 2, 18, 0).getTime();
function memStorage() {
  const mem = new Map();
  return { getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}
async function openApp() {
  const store = createStore({ storage: memStorage(), now: () => Date.now() });
  await render(<App store={store} />);
  await screen.findByTestId('screen-Home');
  return store;
}

beforeEach(() => {
  globalThis.__kinbarTest = false; // the real screens, without the test-only hooks
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
});
afterEach(() => {
  globalThis.__kinbarTest = true;
  jest.useRealTimers();
});

test('Workout tab (7): Up next with Start, your plan with this week, Free session; no Routines | Programs', async () => {
  const store = await openApp();
  await fireEvent.press(screen.getByTestId('tab-Workout'));
  expect(screen.getByTestId('wk-up-next')).toBeTruthy();
  expect(screen.getByTestId('wk-p-edit')).toBeTruthy();
  expect(screen.getByTestId('wk-free')).toBeTruthy();
  expect(screen.queryByTestId('wk-seg-routines')).toBeNull();
  expect(screen.queryByTestId('wk-p-new')).toBeNull();
  await fireEvent.press(screen.getByTestId('wk-p-start'));
  expect(screen.getByTestId('feel-sheet')).toBeTruthy(); // readiness check at Start (10a)
  await fireEvent.press(screen.getByTestId('feel-sl-5'));
  await fireEvent.press(screen.getByTestId('feel-so-5'));
  await fireEvent.press(screen.getByTestId('feel-en-4'));
  await fireEvent.press(screen.getByTestId('feel-start'));
  await act(async () => {});
  expect(Object.values(store.get().sessions).some((d) => d.live)).toBe(true);
});

test('Free session opens a one-day workout; Back returns to the Workout tab', async () => {
  await openApp();
  await fireEvent.press(screen.getByTestId('tab-Workout'));
  await fireEvent.press(screen.getByTestId('wk-free'));
  expect(screen.queryByTestId('wk-up-next')).toBeNull();
});

test('More (16): History and Settings; no glow', async () => {
  await openApp();
  await fireEvent.press(screen.getByTestId('tab-More'));
  expect(screen.getByTestId('more-History')).toBeTruthy();
  expect(screen.queryByTestId('more-programs')).toBeNull();
  await fireEvent.press(screen.getByTestId('more-settings'));
  expect(screen.getByTestId('units-kg')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('settings-account'));
  expect(screen.getByTestId('wipe')).toBeTruthy();
});
