import { render, screen, fireEvent, act, within } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { createCoach } from '../src/coach';
import { blockModel, endWeekPatch, heroModel, recentRecords, reopenWeekPatch, reportModel, weekModel } from '../src/home/logic';
import { resetRestTimer } from '../src/workout/appRest';

const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026, 6 pm local
const set = (w, r) => ({ w, r, e: 8 });
const sess = (date, s, ex, extra = {}) => ({ [`${date}_${s}`]: { date, s, dn: s, ex, updated: 1, dur: 50, ...extra } });
// Program started Mon 16 Nov: week 1 and 2 had three workouts each, week 3 (this week) one so far.
const DATA = {
  profile: { start: '2026-11-16', unit: 'lb' },
  sessions: {
    ...sess('2026-11-16', 'pushA', { 'Bench press': [set(185, 8)] }),
    ...sess('2026-11-17', 'pullA', { 'Barbell row': [set(155, 8)] }),
    ...sess('2026-11-18', 'legsA', { 'Back squat': [set(225, 6)] }),
    ...sess('2026-11-23', 'pushA', { 'Bench press': [set(195, 8)] }),
    ...sess('2026-11-24', 'pullA', { 'Barbell row': [set(155, 8)] }),
    ...sess('2026-11-25', 'legsA', { 'Back squat': [set(225, 6)] }),
    ...sess('2026-11-30', 'pushA', { 'Bench press': [set(200, 8), set(200, 8)] }),
  },
};

function memStorage(initial = {}) {
  const mem = new Map(Object.entries(initial));
  return { mem, getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}
async function openHome(initial = DATA) {
  const storage = memStorage(initial ? { [STORAGE_KEY]: JSON.stringify(initial) } : {});
  const store = createStore({ storage, now: () => Date.now() });
  await render(<App store={store} />);
  await screen.findByTestId('screen-Home');
  return store;
}
const coachWith = (data) => createCoach({ now: () => T0, data, view: { date: '2026-12-02', k: null } });

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
});
afterEach(() => {
  jest.useRealTimers();
});

describe('S9 Home logic (same rules as the HTML app)', () => {
  const c = coachWith(DATA);

  test('today card: the next day due, with exercises, sets and time from past workouts', () => {
    const h = heroModel(c, T0);
    expect(h.kind).toBe('today');
    expect(h.k).toBe(c.nextDay());
    expect(h.meta).toMatch(/^\d+ exercises · \d+ sets · about \d+ min$/);
    expect(h.eyebrow).toMatch(/^Today · Week 3 /);
  });

  test('this week: 7 days from Monday, one workout so far, two-week streak, volume and minutes', () => {
    const w = weekModel(c);
    expect(w.W).toBe(3);
    expect(w.days.map((d) => d.date)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(w.days[0].dots).toHaveLength(1);
    expect(w.days[2].today).toBe(true);
    expect(w.days[3].future).toBe(true);
    expect(w).toMatchObject({ count: 1, planned: 6, streak: 2, vol: 3200, mins: 50 });
  });

  test('end week moves to the next week; undo reopens it', () => {
    const e = endWeekPatch(c, 3);
    expect(e.patch).toEqual({ endW: [3] });
    expect(e.msg).toBe("Week 3 ended. You're on Week 4 now.");
    const c2 = coachWith({ ...DATA, profile: { ...DATA.profile, endW: [3] } });
    expect(c2.curW()).toBe(4);
    expect(reopenWeekPatch(c2, 3)).toEqual({ patch: { endW: [] }, msg: "Week 3 reopened. You're back on it." });
  });

  test('recent records: newest best per lift in the last 3 weeks', () => {
    const r = recentRecords(c);
    expect(r.map((x) => [x.n, x.when])).toEqual([['Bench press', c.fmtD('2026-11-30')]]);
    expect(+r[0].pct).toBeGreaterThan(0);
  });

  test('15-week plan bar and the weekly report', () => {
    const b = blockModel(c);
    expect(b.wk).toBe(3);
    expect(b.bars.filter((x) => x.state === 'past')).toHaveLength(2);
    expect(b.next).toBe('Deload in 2 weeks');
    const r = reportModel(c, 2);
    expect(r.title).toBe('Week 2 report');
    expect(r.stats[0]).toMatchObject({ k: 'Workouts', v: '3/6' });
    expect(r.focus.length).toBeGreaterThan(0);
    expect(r.canNext).toBe(true);
  });
});

describe('S9 Home screen', () => {
  test('a new user sees Push A and can start it, which opens the Workout tab live', async () => {
    const store = await openHome(null);
    expect(screen.getByTestId('hero-start')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('hero-start'));
    await act(async () => {});
    const live = Object.entries(store.get().sessions).find(([, d]) => d.live);
    expect(live[0]).toBe('2026-12-02_pushA');
    expect(await screen.findByTestId('live-clock')).toBeTruthy();
  });

  test('Preview opens the Workout tab on that day without starting it', async () => {
    const store = await openHome();
    const k = coachWith(DATA).nextDay();
    await fireEvent.press(screen.getByTestId('hero-preview'));
    await fireEvent.press(screen.getByTestId('day-pick'));
    expect(screen.getByTestId(`day-${k}`).props.accessibilityState).toMatchObject({ checked: true });
    expect(Object.values(store.get().sessions).some((d) => d.live)).toBe(false);
  });

  test('a workout in progress shows the clock and Continue', async () => {
    await openHome({ ...DATA, sessions: { ...DATA.sessions, ...sess('2026-12-02', 'pullA', { 'Barbell row': [set(155, 8)] }, { live: true, start: T0 - 125e3, dur: undefined }) } });
    expect(screen.getByTestId('hero-live').props.children.join('')).toBe('2:05 · 1 sets logged');
    expect(screen.queryByTestId('end-week')).toBeNull(); // finish the workout first
    await fireEvent.press(screen.getByTestId('hero-continue'));
    await fireEvent.press(screen.getByTestId('day-pick'));
    expect(screen.getByTestId('day-pullA').props.accessibilityState).toMatchObject({ checked: true });
  });

  test('week card numbers, End week (tap twice) and Undo', async () => {
    const store = await openHome();
    expect(screen.getByTestId('week-count').props.children.join('')).toBe('Week 3 · 1 of 6 workouts');
    expect(screen.getByTestId('streak').props.children).toBe('2');
    await fireEvent.press(screen.getByTestId('end-week'));
    expect(store.get().profile.endW).toBeUndefined(); // armed only
    await fireEvent.press(screen.getByTestId('end-week'));
    await act(async () => {});
    expect(store.get().profile.endW).toEqual([3]);
    expect(screen.getByTestId('ew-msg').props.children).toBe("Week 3 ended. You're on Week 4 now.");
    await fireEvent.press(screen.getByTestId('undo-week'));
    await act(async () => {});
    expect(store.get().profile.endW).toEqual([]);
  });

  test('records card and the coach report sheet', async () => {
    await openHome();
    expect(screen.getByTestId('pr-Bench press')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tile-report'));
    expect(screen.getByTestId('report-sheet').props.visible).toBe(true);
    expect(screen.getByTestId('report-Workouts').props.children).toBe('3/6');
    await fireEvent.press(screen.getByTestId('report-next'));
    expect(screen.getByTestId('report-Workouts').props.children).toBe('1/6');
  });

  test('Open style: the latest record opens History, and Home scrolls with native-driver animation', async () => {
    await openHome();
    const home = screen.getByTestId('screen-Home');
    expect(home.props.scrollEventThrottle).toBe(16);
    expect(within(screen.getByTestId('hero-glow')).getByTestId('glow').props['data-color']).toMatch(/^#[0-9a-f]{6}$/i); // SVG glow in the plate colour
    expect(within(screen.getByTestId('hero-glow')).getByTestId('glow').props['data-breathe']).toBe(true); // it slowly breathes
    await fireEvent.press(screen.getByTestId('pr-Bench press'));
    expect(await screen.findByRole('header', { name: 'History' })).toBeTruthy();
  });

  test('a broken saved program does not crash the app', async () => {
    await openHome({ profile: { start: '2026-11-16', program: { days: [{ k: 'x', n: 'X', c: '#d8342c' }] } }, sessions: {} });
    expect(screen.getByTestId('home-broken')).toBeTruthy();
  });
});
