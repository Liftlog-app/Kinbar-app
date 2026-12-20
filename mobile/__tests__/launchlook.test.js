import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { resetRestTimer } from '../src/workout/appRest';
import { colors, makeTheme } from '../src/theme/tokens';
import { createCoach } from '../src/coach';
import { prefill, stepWeight, vsLast } from '../src/workout/focusLog';

// Workout tab in the launch look (Nheil, 2026-12-09): pure black, Volt lime as the one
// accent, "How do you feel today?" once at Start, one-tap pre-filled sets with an optional
// "How hard?", NEW BEST, and a finish summary.

const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026, 6 pm local
const ID = '2026-12-02_pushA';
const LAST = {
  // Last week's Push A: Bench press 185 × 8 for every set.
  '2026-11-25_pushA': {
    date: '2026-11-25',
    s: 'pushA',
    start: T0 - 7 * 864e5,
    end: T0 - 7 * 864e5 + 50 * 6e4,
    dur: 50,
    ex: { 'Bench press': [{ w: 185, r: 8, e: 8 }, { w: 185, r: 8, e: 8 }, { w: 185, r: 8, e: 8 }, { w: 185, r: 8, e: 8 }] },
  },
};

function memStorage(initial = {}) {
  const mem = new Map(Object.entries(initial));
  return { mem, getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}
async function openApp(sessions = {}) {
  const storage = memStorage({ [STORAGE_KEY]: JSON.stringify({ profile: null, sessions }) });
  const store = createStore({ storage, now: () => Date.now() });
  await render(<App store={store} />);
  await screen.findByTestId('screen-Home');
  return store;
}
const press = (id) => fireEvent.press(screen.getByTestId(id));
const advance = (ms) => act(async () => {
  jest.advanceTimersByTime(ms);
});
async function openDay() {
  await press('tab-Workout');
  await press('wk-p-open');
  await screen.findByTestId('screen-Workout');
  // Push A (with last week's sets, Pull A is up next).
  if (screen.getByTestId('day-title').props.children !== 'Push A') {
    await press('day-pick');
    await press('day-pushA');
  }
}

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
  globalThis.__kinbarDetailsOpen = false; // the launch look folds the set table
});
afterEach(() => {
  jest.useRealTimers();
  globalThis.__kinbarDetailsOpen = true;
});

function lum(hex) {
  const n = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe('launch look tokens', () => {
  test('Volt lime is the accent; its labels and the data colours read on black', () => {
    const c = colors.dark;
    expect(c.bg).toBe('#000000');
    expect(c.accent).toBe('#C6F432');
    expect(contrast(c.onAccent, c.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.accentText, c.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.gain, c.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.drop, c.bg)).toBeGreaterThanOrEqual(4.5);
    // Light mode (after launch): lime only as a fill, ink text on it.
    expect(contrast(colors.light.onAccent, colors.light.accent)).toBeGreaterThanOrEqual(4.5);
    expect(makeTheme('dark').colors.accent).toBe('#C6F432');
  });
});

describe('no colours for program days (Nheil, 2026-12-09)', () => {
  test('every day, block and preset gets the one neutral chalk; saved day colours stay in the data', () => {
    const { DAY_INK } = require('../src/theme/tokens');
    const { BLOCK_COLOR, presetList } = require('../src/program/logic');
    const coach = createCoach({ now: () => T0, data: { profile: null, sessions: {} } });
    for (const d of coach.prog().days) {
      expect(d.c).toMatch(/^#/); // still saved for the HTML app
      expect(coach.dayColor(d.k)).toBe(DAY_INK);
    }
    expect(BLOCK_COLOR.filter(Boolean).every((c) => c === DAY_INK)).toBe(true);
    if (presetList) expect(presetList(coach).every((p) => p.color === DAY_INK)).toBe(true);
    // The HTML app's own answers are untouched.
    const html = createCoach({ now: () => T0, html: true, data: { profile: null, sessions: {} } });
    expect(html.dayColor('pushA')).toBe('#d8342c');
  });
});

describe('logging helpers', () => {
  test('pre-fill uses typed values, else the suggestion; −/+ steps; compared with last time', () => {
    expect(prefill({ w: '', r: '', phW: '190', phR: '8' })).toEqual({ w: '190', r: '8', e: '' });
    expect(prefill({ w: '200', r: '6', e: '9', phW: '190', phR: '8' })).toEqual({ w: '200', r: '6', e: '9' });
    expect(prefill({ w: '', r: '', phW: '', phR: 'max' })).toEqual({ w: '', r: '', e: '' });
    expect(stepWeight('190', 5, 1)).toBe('195');
    expect(stepWeight('2.5', 5, -1)).toBe('0');
    const last = { sets: [{ w: 185, r: 8 }] };
    expect(vsLast(last, 0, '190', '8', 'lb')).toEqual({ text: '▲ 5 lb more than last time', tone: 'gain' });
    expect(vsLast(last, 2, '185', '7', 'lb')).toEqual({ text: '▼ 1 fewer rep than last time', tone: 'drop' });
    expect(vsLast(null, 0, '185', '8', 'lb').tone).toBe('');
  });
});

describe('Readiness check at Start (wireframe 10a)', () => {
  test('asked once at Start; the answer is today’s readiness and the workout starts', async () => {
    const store = await openApp();
    await openDay();
    await press('start');
    expect(screen.getByTestId('feel-sheet')).toBeTruthy();
    expect(screen.queryByTestId('countdown')).toBeNull(); // not started yet
    await press('feel-sl-2');
    await press('feel-so-2');
    await press('feel-en-2');
    expect(screen.getByTestId('feel-line').props.children).toMatch(/^Lighter day/);
    await press('feel-start');
    expect(store.get().profile.ready).toEqual({ date: '2026-12-02', sl: 2, so: 2, en: 2 });
    expect(store.get().sessions[ID].live).toBe(true);
    expect(store.get().sessions[ID].rd).toEqual({ sl: 2, so: 2, en: 2 }); // the coach used it
    expect(screen.getByTestId('countdown')).toBeTruthy();
  });

  test('Skip starts too and is remembered for today', async () => {
    const store = await openApp();
    await openDay();
    await press('start');
    await press('feel-skip');
    expect(store.get().profile.feelSkip).toBe('2026-12-02');
    expect(store.get().profile.ready).toBeFalsy();
    expect(screen.getByTestId('countdown')).toBeTruthy();
    const coach = createCoach({ now: () => T0, data: store.get() });
    const { shouldAskFeel } = require('../src/workout/FeelSheet');
    expect(shouldAskFeel(coach, store.get().profile, '2026-12-02')).toBe(false);
    expect(shouldAskFeel(coach, store.get().profile, '2026-12-03')).toBe(true);
  });
});

describe('one-tap logging in focus', () => {
  test('pre-filled set → −/+ → RPE → Log set → rest pill + logged card → next set', async () => {
    const store = await openApp(LAST);
    await openDay();
    await press('start');
    await press('feel-skip');
    await advance(2500); // countdown
    // Set 1 is pre-filled with the coach's suggestion; reps from the plan.
    const w0 = screen.getByTestId('big-w-0').props.accessibilityLabel;
    expect(w0).toMatch(/^\d+(\.\d+)? lb\. Tap to type a weight$/);
    const w = parseFloat(w0);
    expect(w).toBeGreaterThan(0);
    // No weight −/+ (the dial does it, Nheil 2026-12-10); screen readers step the dial.
    expect(screen.queryByTestId('w-up-0')).toBeNull();
    expect(screen.queryByTestId('w-down-0')).toBeNull();
    const step = async (a) => fireEvent(screen.getByTestId('dial-0'), 'accessibilityAction', { nativeEvent: { actionName: a } });
    await step('increment');
    expect(screen.getByTestId('big-w-0').props.accessibilityLabel).toBe(`${w + 5} lb. Tap to type a weight`);
    await step('increment');
    await step('increment');
    await step('decrement');
    expect(screen.getByTestId('big-w-0').props.accessibilityLabel).toBe(`${w + 10} lb. Tap to type a weight`);
    await step('increment'); // just over last week's 185 (the suggestion is 175)
    await press('r-down-0');
    const reps = screen.getByTestId('big-r-0').props.children;
    // RPE is back on the logging screen (optional); the set table stays folded.
    expect(screen.queryByTestId('e-0-0')).toBeNull();
    await press('rpe-0-8');
    expect(screen.getByTestId('rpe-0-8').props.accessibilityState.selected).toBe(true);
    // Nothing saved until Log set.
    expect(screen.getByTestId('chip-0-0').props.accessibilityLabel).not.toMatch(/logged/);
    await press('log-set');
    expect(screen.getByTestId('chip-0-0').props.accessibilityLabel).toMatch(/logged/);
    expect(screen.getByTestId('rest-bar')).toBeTruthy();
    expect(screen.queryByTestId('log-set')).toBeNull(); // the rest pill takes its place
    expect(screen.getByTestId('logged-0')).toBeTruthy();
    expect(screen.getByTestId('vs-last-0').props.children).toBe(`▲ ${w + 15 - 185} lb more than last time`);
    expect(screen.getByTestId('sub-0').props.children[0]).toMatch(/^Set 2 of 4 · rest first$/);
    expect(screen.getByTestId('logged-0')).toHaveTextContent(/@ 8/);
    // Under the logger: only warm-ups and plates, folded; no set table.
    await press('edit-sets-0');
    expect(screen.getByTestId('plates-0')).toBeTruthy();
    expect(screen.queryByTestId('e-0-0')).toBeNull();
    await advance(1300); // autosave
    const set = store.get().sessions[ID].ex['Bench press'][0];
    expect(set).toMatchObject({ w: w + 15, r: +reps, e: 8 });
    await press('rest-skip');
    expect(screen.getByTestId('log-set')).toBeTruthy();
    expect(screen.getByTestId('log-set').props.accessibilityLabel).toMatch(/^Log set 2, /);
  });

  test('every set in → best set (NEW BEST over last week) → Next lift → Finish summary', async () => {
    const store = await openApp(LAST);
    await openDay();
    await press('start');
    await press('feel-skip');
    await advance(2500);
    // Log four sets of 200 × 8, well over last week's 185 × 8.
    for (let k = 0; k < 4; k++) {
      await fireEvent.press(screen.getByTestId('big-w-0'));
      await fireEvent.changeText(screen.getByTestId('big-w-in-0'), '200');
      await fireEvent(screen.getByTestId('big-w-in-0'), 'endEditing');
      await press('log-set');
      // NEW BEST pops on the first set that beats every earlier workout, not on repeats.
      if (k === 0) expect(screen.getByTestId('set-best-0')).toBeTruthy();
      else expect(screen.queryByTestId('set-best-0')).toBeNull();
      if (screen.queryByTestId('rest-skip')) await press('rest-skip');
    }
    expect(screen.getByTestId('lift-done-0')).toBeTruthy();
    expect(screen.getByTestId('new-best-0')).toBeTruthy();
    expect(screen.getByTestId('next-lift').props.accessibilityLabel).toBe('Next: Seated DB shoulder press');
    await advance(1300);
    await press('end-top');
    await press('end-top');
    expect(screen.getByTestId('finish-view')).toBeTruthy();
    expect(screen.getByTestId('finish-sets').props.children).toMatch(/^4 of \d+$/);
    expect(screen.getByTestId('finish-best-0')).toBeTruthy();
    expect(screen.getByTestId('finish-next')).toBeTruthy();
    await press('finish-done');
    expect(screen.queryByTestId('finish-view')).toBeNull();
    expect(store.get().sessions[ID].end).toBeTruthy();
  });

  test('rest: only inside focus, −15 / +15, and it stops when the workout ends', async () => {
    await openApp(LAST);
    await openDay();
    await press('start');
    await press('feel-skip');
    await advance(2500);
    await press('log-set');
    const left = () => screen.getByTestId('rest-left').props.children;
    const sec = (s) => +s.split(':')[0] * 60 + +s.split(':')[1];
    const a = sec(left());
    await press('rest-plus');
    expect(sec(left())).toBe(a + 15);
    await press('rest-minus');
    await press('rest-minus');
    expect(sec(left())).toBe(a - 15);
    // Leave focus: the tab pill carries the rest; no second rest island on the day screen.
    await press('focus-exit');
    expect(screen.queryByTestId('rest-bar')).toBeNull();
    expect(screen.getByTestId('mini-clock').props.children).toMatch(/^Rest /);
    // Back in and End: the timer goes with the workout.
    await press('mini-bar');
    await press('end-top');
    await press('end-top');
    await press('finish-done');
    expect(screen.queryByTestId('rest-bar')).toBeNull();
    expect(screen.queryByTestId('mini-bar')).toBeNull();
    const { getRestTimer } = require('../src/workout/appRest');
    expect(getRestTimer().get().end || 0).toBe(0);
  });
});
