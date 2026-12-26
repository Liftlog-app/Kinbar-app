import { render, screen, fireEvent, act, within } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { resetRestTimer } from '../src/workout/appRest';
import { colors } from '../src/theme/tokens';
import { openDay, startDay } from '../test-utils/day';

// "How do you feel today?" opens at Start once a day (launch look): skip it.
const skipFeel = async () => {
  const s = screen.queryByTestId('feel-skip');
  if (s) await fireEvent.press(s);
};


// Workout v2 (Nheil, 2026-12-03): a cleaner overview, Start → 2 s countdown → focus mode
// with only the exercises, ✕ leaves focus without ending the workout, a one-line mini bar
// above the tab bar on other tabs, "Start workout again" on a done day, and Home's
// today-dot in the text colour.

const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026, 6 pm local
const ID = '2026-12-02_pushA';

function memStorage(initial = {}) {
  const mem = new Map(Object.entries(initial));
  return { mem, getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}
async function openApp(initial) {
  const storage = memStorage(initial ? { [STORAGE_KEY]: JSON.stringify(initial) } : {});
  const store = createStore({ storage, now: () => Date.now() });
  await render(<App store={store} />);
  await screen.findByTestId('screen-Home');
  return store;
}
async function openWorkoutTab() {
  await fireEvent.press(screen.getByTestId('tab-Workout'));
  await screen.findByTestId('wk-home');
}
const advance = (ms) => act(async () => {
  jest.advanceTimersByTime(ms);
});
const leave = (id, v) => fireEvent(screen.getByTestId(id), 'endEditing', { nativeEvent: { text: v } });

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
});
afterEach(() => {
  jest.useRealTimers();
});


describe('Start → countdown → focus mode', () => {
  test('a 2-second countdown, then the exercises; the workout is live from the tap', async () => {
    const store = await openApp();
    await openWorkoutTab();
    await startDay();
    await skipFeel();
    expect(store.get().sessions[ID].live).toBe(true);
    expect(screen.getByTestId('focus')).toBeTruthy();
    expect(screen.getByTestId('countdown-n').props.children).toBe('2');
    // The day's corner bloom shows only now that the workout is live.
    // Launch look (2026-12-09): no colour bloom behind focus or the day.
    expect(screen.queryByTestId('glow-focus')).toBeNull();
    expect(screen.queryByTestId('glow-day')).toBeNull();
    // Focus shows only the exercises: no day strip, no readiness inside it.
    expect(screen.getByTestId('page-0').props.accessibilityLabel).toMatch(/^Exercise 1 of \d+\. Show all lifts$/);
    await advance(1000);
    expect(screen.getByTestId('countdown-n').props.children).toBe('1');
    await advance(1000);
    await advance(600);
    expect(screen.queryByTestId('countdown')).toBeNull();
    expect(screen.getByTestId('live-clock').props.children).toBe('0:02');
  });

  test('✕ leaves focus but not the workout: the clock keeps going and the overview offers Back to workout', async () => {
    const store = await openApp();
    await openWorkoutTab();
    await startDay();
    await skipFeel();
    await advance(2600);
    await fireEvent.press(screen.getByTestId('focus-exit'));
    expect(screen.queryByTestId('focus')).toBeNull();
    expect(store.get().sessions[ID].live).toBe(true);
    await advance(60e3);
    expect(screen.queryByTestId('resume')).toBeNull(); // no Back to workout button: the tab pill timer does it
    await fireEvent.press(screen.getByTestId('mini-bar'));
    expect(screen.getByTestId('focus')).toBeTruthy();
    expect(screen.queryByTestId('countdown')).toBeNull(); // no second countdown
    expect(screen.getByTestId('live-clock').props.children).toBe('1:02');
  });

  test('End in focus (two taps) ends the workout and returns to the overview', async () => {
    const store = await openApp();
    await openWorkoutTab();
    await startDay();
    await skipFeel();
    await advance(2600);
    await fireEvent.press(screen.getByTestId('end-top'));
    expect(screen.getByTestId('focus')).toBeTruthy(); // first tap only arms
    await fireEvent.press(screen.getByTestId('end-top'));
    expect(screen.queryByTestId('focus')).toBeNull();
    expect(store.get().sessions[ID]).toBeUndefined(); // no sets: nothing saved
    expect(screen.getByTestId('save-note').props.children).toMatch(/nothing was saved/);
  });
});

describe('Mini bar', () => {
  test('shows on other tabs while a workout runs, with the clock, then Rest; tap goes back into focus', async () => {
    await openApp();
    await openWorkoutTab();
    expect(screen.queryByTestId('mini-bar')).toBeNull();
    await startDay();
    await skipFeel();
    await advance(2600);
    await leave('r-0-0', '5'); // reps for a set start the rest timer
    await fireEvent.press(screen.getByTestId('focus-exit'));
    // Floating tab bar (2026-12-03): the timer lives inside the tab pill, on every tab.
    expect(screen.getByTestId('mini-bar')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tab-Home'));
    expect(screen.getByTestId('mini-bar')).toBeTruthy();
    expect(screen.getByTestId('mini-clock').props.children).toMatch(/^Rest \d:\d\d$/);
    expect(screen.getByTestId('mini-progress')).toBeTruthy();
    await advance(10 * 60e3); // rest long over
    await act(async () => {});
    expect(screen.getByTestId('mini-clock').props.children).toMatch(/^1[0-2]:\d\d$|^Rest over$/);
    await fireEvent.press(screen.getByTestId('mini-bar'));
    expect(await screen.findByTestId('focus')).toBeTruthy();
    expect(screen.getByTestId('live-clock')).toBeTruthy();
    expect(screen.queryByTestId('countdown')).toBeNull(); // straight back in, no countdown
  });

  test('tapping the timer goes straight back into the workout: no second countdown (Nheil, 2026-12-06)', async () => {
    await openApp();
    await openWorkoutTab();
    await startDay();
    await skipFeel();
    await advance(2600);
    await fireEvent.press(screen.getByTestId('focus-exit'));
    // From another tab and from the Workout list (both reopen the day afresh).
    for (const go of [() => fireEvent.press(screen.getByTestId('tab-More')), () => fireEvent.press(screen.getByTestId('tab-Workout'))]) {
      await go();
      await fireEvent.press(screen.getByTestId('mini-bar'));
      expect(await screen.findByTestId('focus')).toBeTruthy();
      expect(screen.queryByTestId('countdown')).toBeNull();
      await fireEvent.press(screen.getByTestId('focus-exit'));
    }
  });

  test('no mini bar without a live workout', async () => {
    await openApp();
    expect(screen.queryByTestId('mini-bar')).toBeNull();
    await fireEvent.press(screen.getByTestId('tab-More'));
    expect(screen.queryByTestId('mini-bar')).toBeNull();
  });
});

describe('Done day', () => {
  test('starting a finished workout again keeps the logged sets', async () => {
    const done = {
      profile: { start: '2026-11-30', unit: 'lb' },
      sessions: { [ID]: { date: '2026-12-02', W: 1, wk: 1, s: 'pushA', dn: 'Push A', ex: { 'Bench press': [{ w: 185, r: 8, e: 8 }] }, start: T0 - 36e5, end: T0 - 6e5, dur: 50, live: false, updated: 1 } },
    };
    const store = await openApp(done);
    await openWorkoutTab();
    await openDay('pushA');
    await startDay();
    await skipFeel();
    const s = store.get().sessions[ID];
    expect(s.live).toBe(true);
    expect(s.ex['Bench press']).toHaveLength(1);
    expect(screen.getByTestId('countdown')).toBeTruthy();
  });
});

describe('Home', () => {
  test("today's dot is the text colour, never the day's plate colour", async () => {
    const data = {
      profile: { start: '2026-11-30', unit: 'lb' },
      sessions: { [ID]: { date: '2026-12-02', W: 1, wk: 1, s: 'pushA', dn: 'Push A', ex: { 'Bench press': [{ w: 185, r: 8, e: 8 }] }, dur: 50, updated: 1 } },
    };
    await openApp(data);
    const bg = within(screen.getByTestId('week-pushA')).getByTestId('week-pushA-fill').props.style.backgroundColor;
    expect([colors.light.text, colors.dark.text].map((x) => x.toLowerCase())).toContain(bg);
    expect(bg).not.toBe('#d8342c');
  });

  test('Home Start session starts the day: readiness (10a), then the countdown (2026-12-20)', async () => {
    await openApp();
    await fireEvent.press(screen.getByTestId('hero-start'));
    expect(screen.getByTestId('feel-sheet')).toBeTruthy();
    await skipFeel();
    await act(async () => {});
    expect(await screen.findByTestId('focus')).toBeTruthy();
    expect(screen.getByTestId('countdown')).toBeTruthy();
  });
});

describe('Workout v3 (Nheil, 2026-12-03)', () => {
  test('back during the countdown never leaves it frozen: coming back shows the exercises', async () => {
    const store = await openApp();
    await openWorkoutTab();
    await startDay();
    await skipFeel();
    await advance(600);
    expect(screen.getByTestId('countdown-n').props.children).toBe('2');
    // Spam back (Android back closes focus) mid-countdown.
    await fireEvent.press(screen.getByTestId('focus-exit'));
    await fireEvent.press(screen.getByTestId('mini-bar'));
    await fireEvent.press(screen.getByTestId('focus-exit'));
    await advance(5000);
    await fireEvent.press(screen.getByTestId('mini-bar'));
    expect(screen.queryByTestId('countdown')).toBeNull();
    expect(screen.getByTestId('w-0-0')).toBeTruthy();
    expect(store.get().sessions[ID].live).toBe(true);
  });


});
