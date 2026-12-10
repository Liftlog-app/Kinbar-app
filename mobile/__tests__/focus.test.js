import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { resetRestTimer } from '../src/workout/appRest';
import { colors } from '../src/theme/tokens';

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
  if (screen.queryByTestId('wk-p-open')) await fireEvent.press(screen.getByTestId('wk-p-open'));
  await screen.findByTestId('screen-Workout');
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

describe('Workout overview', () => {
  test('before start: day strip, title, exercise count, folded readiness, Start, a plain list; no set fields', async () => {
    await openApp();
    await openWorkoutTab();
    await fireEvent.press(screen.getByTestId('day-pick'));
    expect(screen.getByTestId('day-pushA').props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByTestId('meta-line').props.children).toMatch(/^\d+ lifts · \d+ sets( · up next)?$/);
    expect(screen.getByTestId('program-menu')).toBeTruthy(); // readiness lives in ···
    expect(screen.queryByTestId('ready-open')).toBeNull();
    expect(screen.queryByTestId('ready-card')).toBeNull();
    expect(screen.getByTestId('start')).toBeTruthy();
    expect(screen.getByTestId('ex-0')).toBeTruthy();
    expect(screen.queryByTestId('w-0-0')).toBeNull(); // set fields live in focus mode only
    expect(screen.queryByTestId('focus')).toBeNull();
  });

  test('tapping an exercise opens its island; Log sets opens focus mode (not timed) and ✕ closes it', async () => {
    await openApp();
    await openWorkoutTab();
    await fireEvent.press(screen.getByTestId('ex-1'));
    expect(screen.getByTestId('lift-island')).toBeTruthy();
    expect(screen.getByTestId('lift-name').props.children).toBe('Seated DB shoulder press');
    await fireEvent.press(screen.getByTestId('lift-open'));
    expect(screen.getByTestId('focus')).toBeTruthy();
    expect(screen.queryByTestId('countdown')).toBeNull(); // no countdown without Start
    expect(screen.queryByTestId('live-clock')).toBeNull();
    expect(screen.getByTestId('save')).toBeTruthy();
    expect(screen.queryByTestId('up-next-0')).toBeNull(); // Next is the button / swipe only
    await fireEvent.press(screen.getByTestId('focus-exit'));
    expect(screen.queryByTestId('focus')).toBeNull();
  });
});

describe('Start → countdown → focus mode', () => {
  test('a 2-second countdown, then the exercises; the workout is live from the tap', async () => {
    const store = await openApp();
    await openWorkoutTab();
    await fireEvent.press(screen.getByTestId('start'));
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
    await fireEvent.press(screen.getByTestId('start'));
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
    await fireEvent.press(screen.getByTestId('start'));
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
    await fireEvent.press(screen.getByTestId('start'));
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
    await fireEvent.press(screen.getByTestId('start'));
    await skipFeel();
    await advance(2600);
    await fireEvent.press(screen.getByTestId('focus-exit'));
    // From another tab and from the Workout list (both reopen the day afresh).
    for (const go of [() => fireEvent.press(screen.getByTestId('tab-More')), () => fireEvent.press(screen.getByTestId('wk-back'))]) {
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
  test('a finished workout offers Start workout again, which keeps the logged sets', async () => {
    const done = {
      profile: { start: '2026-11-30', unit: 'lb' },
      sessions: { [ID]: { date: '2026-12-02', W: 1, wk: 1, s: 'pushA', dn: 'Push A', ex: { 'Bench press': [{ w: 185, r: 8, e: 8 }] }, start: T0 - 36e5, end: T0 - 6e5, dur: 50, live: false, updated: 1 } },
    };
    const store = await openApp(done);
    await openWorkoutTab();
    await fireEvent.press(screen.getByTestId('day-pick')); // the day picker opens from the title
    await fireEvent.press(screen.getByTestId('day-pushA'));
    expect(screen.queryByTestId('start')).toBeNull();
    expect(screen.getByTestId('meta-line').props.children).toMatch(/^1 of \d+ sets · 50 min$/);
    await fireEvent.press(screen.getByTestId('start-again'));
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
    const bg = [].concat(screen.getByTestId('wk-dot-2026-12-02').props.style).find((x) => x && x.backgroundColor).backgroundColor;
    expect([colors.light.text, colors.dark.text]).toContain(bg);
    expect(bg).not.toBe('#d8342c');
  });

  test('Home has no Start (orb Home, 2026-12-07): the orb opens the day, Start there plays the countdown', async () => {
    await openApp();
    expect(screen.queryByTestId('hero-start')).toBeNull();
    await fireEvent.press(screen.getByTestId('orb'));
    await fireEvent.press(screen.getByTestId('chip-today'));
    await skipFeel();
    await fireEvent.press(screen.getByTestId('orb-open'));
    await skipFeel();
    await fireEvent.press(screen.getByTestId('start'));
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
    await fireEvent.press(screen.getByTestId('start'));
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

  test('the day picker opens from the title and switches the day', async () => {
    await openApp();
    await openWorkoutTab();
    expect(screen.getByTestId('day-title').props.children).toBe('Push A');
    await fireEvent.press(screen.getByTestId('day-pick'));
    expect(screen.getByTestId('day-pushA').props.accessibilityLabel).toBe('Push A, Up next');
    await fireEvent.press(screen.getByTestId('day-pullA'));
    expect(screen.getByTestId('day-title').props.children).toBe('Pull A');
  });

  test('readiness sits behind the pulse icon; no exercise photos in the workout', async () => {
    await openApp();
    await openWorkoutTab();
    expect(screen.queryByTestId('ready-card')).toBeNull();
    await fireEvent.press(screen.getByTestId('program-menu'));
    await fireEvent.press(screen.getByTestId('ready-open'));
    expect(screen.getByTestId('ready-card')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ex-0'));
    expect(screen.queryByTestId('photo-0')).toBeNull();
  });
});
