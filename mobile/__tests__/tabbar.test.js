import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { resetRestTimer } from '../src/workout/appRest';

// Floating glass tab bar + swipe between tabs (Nheil, 2026-12-03).
const T0 = new Date(2026, 11, 2, 18, 0).getTime();
function memStorage(initial = {}) {
  const mem = new Map(Object.entries(initial));
  return { getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}
async function openApp() {
  const store = createStore({ storage: memStorage(), now: () => Date.now() });
  await render(<App store={store} />);
  await screen.findByTestId('screen-Home');
  return store;
}
const swipeTo = (x) =>
  act(async () => {
    const pager = screen.getByTestId('tab-pager');
    pager.props.onScroll({ nativeEvent: { contentOffset: { x, y: 0 } } });
    pager.props.onMomentumScrollEnd({ nativeEvent: { contentOffset: { x, y: 0 } } });
  });
const selected = (name) => screen.getByTestId(`tab-${name}`).props.accessibilityState.selected;

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
});
afterEach(() => jest.useRealTimers());

test('the tab bar is one floating pill with a white segment on the active tab', async () => {
  await openApp();
  const bar = StyleSheet.flatten(screen.getByTestId('tab-bar').props.style);
  expect(bar.borderRadius).toBeGreaterThanOrEqual(24);
  expect(screen.getByTestId('tab-bubble')).toBeTruthy();
  expect(selected('Home')).toBe(true);
  expect(screen.getByTestId('tab-Workout').props.accessibilityLabel).toBe('Workout');
  expect(screen.queryByTestId('tab-Program')).toBeNull(); // Program and History open from More
});

test('swiping left and right moves between Home, Workout and More', async () => {
  await openApp();
  const { width } = require('react-native').Dimensions.get('window');
  await swipeTo(width);
  expect(selected('Workout')).toBe(true);
  expect(await screen.findByTestId('screen-Workout')).toBeTruthy();
  await swipeTo(width * 2);
  expect(selected('More')).toBe(true);
  await swipeTo(0);
  expect(selected('Home')).toBe(true);
});

test('tapping a tab still works, and Workout opens Program over the pager', async () => {
  await openApp();
  await fireEvent.press(screen.getByTestId('tab-More'));
  expect(selected('More')).toBe(true);
  expect(screen.queryByTestId('more-Program')).toBeNull(); // Program moved to Workout
  await fireEvent.press(screen.getByTestId('tab-Workout'));
  await fireEvent.press(screen.getByTestId('wk-seg-programs'));
  await fireEvent.press(screen.getByTestId('wk-p-edit'));
  await screen.findByTestId('day-title'); // the program's up-next day
  await fireEvent.press(screen.getByTestId('program-menu'));
  await fireEvent.press(screen.getByTestId('program-plans'));
  expect(await screen.findByTestId('back-Workout')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('back-Workout'));
  expect(selected('Workout')).toBe(true);
});

// Bento pill (Nheil, 2026-12-19): solid, no live blur; text tabs, active = white segment.
test('the pill is solid with text tabs and no blur layer', async () => {
  await openApp();
  expect(screen.queryByTestId('tab-blur')).toBeNull();
  expect(screen.getByText('Workout')).toBeTruthy();
});

// More, "Simplest" + Chalk mist (Nheil, 2026-12-03).
test('More shows where you are next to History, with no lines', async () => {
  await openApp();
  await fireEvent.press(screen.getByTestId('tab-More'));
  expect(screen.queryByTestId('more-mist')).toBeNull(); // no glow in the bento look
  expect(screen.getByTestId('more-programs')).toBeTruthy(); // Your programs (wireframe 39)
  expect(screen.getByTestId('more-History-detail').props.children).toBe('0 workouts');
  const st = StyleSheet.flatten(screen.getByTestId('more-History').props.style);
  expect(st.borderBottomWidth || 0).toBe(0);
});

test('the Units switch saves lb or kg to the profile', async () => {
  const store = await openApp();
  await fireEvent.press(screen.getByTestId('tab-More'));
  await fireEvent.press(screen.getByTestId('more-settings'));
  expect(screen.getByTestId('units-lb').props.accessibilityState.selected).toBe(true);
  await fireEvent.press(screen.getByTestId('units-kg'));
  expect(store.get().profile.unit).toBe('kg');
  expect(screen.getByTestId('units-kg').props.accessibilityState.selected).toBe(true);
  await fireEvent.press(screen.getByTestId('units-lb'));
  expect(store.get().profile.unit).toBe('lb');
});

// lb / kg converts saved weights (Nheil, 2026-12-04).
test('switching units converts logged weights and back again', async () => {
  const { convertUnits } = require('../src/data/units');
  const data = {
    profile: { unit: 'lb', program: { v: 2, blocks: [{ name: 'B', weeks: 1, days: { a: [{ n: 'Bench press', sets: 3, reps: 8, inc: 5 }] } }] } },
    sessions: { s1: { date: '2026-12-01', ex: { 'Bench press': [{ w: 225, r: 5 }, { w: 0, r: 10 }], Plank: [{ w: '', r: 1 }] }, updated: 1 } },
    pAt: 0,
    del: {},
  };
  const kg = convertUnits(data, 'kg', 99);
  expect(kg.profile.unit).toBe('kg');
  expect(kg.sessions.s1.ex['Bench press'][0].w).toBe(102.06);
  expect(kg.sessions.s1.ex['Bench press'][1].w).toBe(0);
  expect(kg.sessions.s1.ex.Plank[0].w).toBe('');
  expect(kg.sessions.s1.updated).toBe(99);
  expect(kg.profile.program.blocks[0].days.a[0].inc).toBe(2.27);
  const back = convertUnits(kg, 'lb', 100);
  expect(back.sessions.s1.ex['Bench press'][0].w).toBe(225);
  expect(back.profile.program.blocks[0].days.a[0].inc).toBe(5);
  expect(data.sessions.s1.ex['Bench press'][0].w).toBe(225); // input untouched
});

test('the More units switch converts what is saved on the phone', async () => {
  const store = await openApp();
  await act(() => store.putSession('2026-12-01_push', { date: '2026-12-01', ex: { 'Bench press': [{ w: 100, r: 5 }] }, updated: 1 }));
  await fireEvent.press(screen.getByTestId('tab-More'));
  await fireEvent.press(screen.getByTestId('more-settings'));
  await fireEvent.press(screen.getByTestId('units-kg'));
  expect(store.get().profile.unit).toBe('kg');
  expect(store.get().sessions['2026-12-01_push'].ex['Bench press'][0].w).toBe(45.36);
  await fireEvent.press(screen.getByTestId('units-lb'));
  expect(store.get().sessions['2026-12-01_push'].ex['Bench press'][0].w).toBe(100);
});
