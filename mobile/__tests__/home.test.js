import { render, screen, fireEvent, act, within } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { createCoach } from '../src/coach';
import { blockModel, endWeekPatch, heroModel, recentRecords, reopenWeekPatch, reportModel, weekModel } from '../src/home/logic';
import { resetRestTimer } from '../src/workout/appRest';
import { resetHomeAsks } from '../src/home/HomeScreen';
import { liftsModel, orbAnswer, orbAsk, orbChips, orbModel, sorePatch } from '../src/home/orb';

// "How do you feel today?" opens at Start once a day (launch look): skip it.
const skipFeel = async () => {
  const s = screen.queryByTestId('feel-skip');
  if (s) await fireEvent.press(s);
};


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
  resetHomeAsks();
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


const READY = { ready: { date: '2026-12-02', sl: 4, so: 4, en: 4 } };
const withProfile = (extra, sessions = {}) => ({ ...DATA, profile: { ...DATA.profile, ...extra }, sessions: { ...DATA.sessions, ...sessions } });
const text = (id) => [].concat(screen.getByTestId(id).props.children).join('');

describe('Orb Home logic (Nheil, 2026-12-07)', () => {
  test('coach line: greeting, the day up next and how long since it', () => {
    const c = coachWith(DATA);
    const o = orbModel(c, T0);
    expect(o.title).toBe('Evening.');
    expect(o.line).toMatch(/is up next/);
    expect(o.k).toBe(c.nextDay());
  });

  test('chips: at most 4, today first; stuck only when a lift has stalled', () => {
    const c = coachWith(DATA);
    const chips = orbChips(c);
    expect(chips.length).toBeLessThanOrEqual(4);
    expect(chips[0].id).toBe('today');
    expect(chips.some((x) => x.id === 'stuck')).toBe(false);
    const stall = coachWith(
      withProfile({}, {
        ...sess('2026-11-26', 'legsA', { 'Back squat': [set(225, 6)] }),
        ...sess('2026-11-27', 'legsA', { 'Back squat': [set(225, 6)] }),
        ...sess('2026-12-01', 'legsA', { 'Back squat': [set(225, 6)] }),
      }),
    );
    const st = orbChips(stall).find((x) => x.id === 'stuck');
    expect(st).toMatchObject({ n: 'Back squat', label: 'Why is back squat stuck?' });
    expect(orbAnswer(stall, st).title).toMatch(/^Back squat has gone \d+ workouts without a new best\.$/);
  });

  test('answers come from the saved workouts', () => {
    const c = coachWith(DATA);
    const today = orbAnswer(c, { id: 'today' });
    expect(today.action.k).toBe(c.nextDay());
    expect(today.body).toMatch(/^\d+ lifts · \d+ sets$/);
    const rec = orbAnswer(c, { id: 'records' });
    expect(rec.rows[0].k).toBe('Back squat');
    const enough = orbAnswer(c, { id: 'enough' });
    expect(enough.rows).toEqual([{ k: 'Chest', v: '2 sets', low: true }]);
    expect(orbAnswer(c, { id: 'how' }).title).toMatch(/7 workouts in the last 4 weeks\.$/);
    expect(orbAnswer(c, { id: 'deload' }).title).toBe('Not yet. Keep going.');
  });

  test('your lifts: 3 most trained, with the change over 3 months', () => {
    const l = liftsModel(coachWith(DATA));
    expect(l.lifts.map((x) => x.n)).toEqual(['Bench press', 'Back squat', 'Barbell row']);
    const bench = l.lifts.find((x) => x.n === 'Bench press');
    expect(bench.dir).toBe('up');
    expect(bench.change).toBeGreaterThan(0);
    expect(bench.pts).toHaveLength(3);
  });

  test('the orb asks: sore after a hard workout, then readiness, then the weekly goal once', () => {
    const hard = withProfile({}, sess('2026-12-01', 'legsA', { 'Back squat': [{ w: 235, r: 5, e: 9 }, { w: 235, r: 5, e: 9.5 }] }));
    const c = coachWith(hard);
    expect(orbAsk(c)).toMatchObject({ kind: 'sore', id: '2026-12-01_legsA' });
    const p = sorePatch(c, '2026-12-01_legsA', ['knee-L'], 5);
    expect(p).toMatchObject({ soreAsk: '2026-12-01_legsA', pain: { 'knee-L': { lvl: 5, date: '2026-12-02' } }, painLog: [{ d: '2026-12-02', k: 'knee-L', l: 5 }] });
    expect(orbAsk(coachWith({ ...hard, profile: { ...hard.profile, soreAsk: '2026-12-01_legsA' } }))).toEqual({ kind: 'ready' });
    expect(orbAsk(coachWith(withProfile(READY)))).toMatchObject({ kind: 'goal' });
    expect(orbAsk(coachWith(withProfile({ ...READY, weekGoal: 4 })))).toBeNull();
    expect(orbAsk(coachWith(withProfile({ ...READY, goalAsked: true })))).toBeNull();
  });
});

describe('Orb Home screen', () => {
  test('the orb is drawn by the Skia shader on phones', async () => {
    await openHome(withProfile(READY));
    expect(screen.getByTestId('orb-gl')).toBeTruthy();
    const { hexRgb } = require('../src/home/SkiaOrb');
    expect(hexRgb('#2a63d4').map((v) => Math.round(v * 255))).toEqual([42, 99, 212]);
    expect(hexRgb('nope')).toEqual([1, 1, 1]);
  });

  test('a new user answers readiness one question at a time, then sees the coach line', async () => {
    const store = await openHome(null);
    expect(screen.queryByTestId('hero-start')).toBeNull(); // Start lives in Workout now
    expect(screen.getByTestId('orb')).toBeTruthy();
    expect(text('ask-step')).toBe('Before you train · 1 of 3');
    await fireEvent.press(screen.getByTestId('ready-sl-2'));
    expect(text('ask-step')).toBe('Before you train · 2 of 3');
    await fireEvent.press(screen.getByTestId('ready-so-4'));
    await fireEvent.press(screen.getByTestId('ready-en-5'));
    await act(async () => {});
    expect(store.get().profile.ready).toEqual({ date: '2026-12-02', sl: 2, so: 4, en: 5 });
    expect(text('orb-line')).toBe('Push A is up next. Tap me to ask.');
  });

  test('Skip readiness for today', async () => {
    const store = await openHome(null);
    await fireEvent.press(screen.getByTestId('ready-skip'));
    expect(screen.getByTestId('orb-title')).toBeTruthy();
    expect(store.get().profile && store.get().profile.ready).toBeFalsy();
  });

  test('tap the orb, ask what to train, and open that day in Workout without starting it', async () => {
    const store = await openHome(withProfile(READY));
    await fireEvent.press(screen.getByTestId('goal-later'));
    const k = coachWith(DATA).nextDay();
    await fireEvent.press(screen.getByTestId('orb'));
    expect(screen.getByTestId('orb-chips')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('chip-today'));
    await skipFeel();
    expect(text('orb-q')).toBe('What should I train today?');
    await fireEvent.press(screen.getByTestId('orb-open'));
    await skipFeel();
    await fireEvent.press(screen.getByTestId('day-pick'));
    expect(screen.getByTestId(`day-${k}`).props.accessibilityState).toMatchObject({ checked: true });
    expect(Object.values(store.get().sessions).some((d) => d.live)).toBe(false);
  });

  test('anything sore: spot, side and level go to the pain log', async () => {
    const store = await openHome(withProfile({}, sess('2026-12-01', 'legsA', { 'Back squat': [{ w: 235, r: 5, e: 9 }] })));
    expect(screen.getByTestId('ask-sore')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('sore-yes'));
    await fireEvent.press(screen.getByTestId('sore-knee'));
    await fireEvent.press(screen.getByTestId('sore-L'));
    await fireEvent.press(screen.getByTestId('sore-lvl-5'));
    await act(async () => {});
    expect(store.get().profile.pain['knee-L'].lvl).toBe(5);
    expect(store.get().profile.soreAsk).toBe('2026-12-01_legsA');
    expect(screen.getByTestId('ask-ready')).toBeTruthy(); // next question
  });

  test('weekly goal is asked once and shows in This week', async () => {
    const store = await openHome(withProfile(READY));
    await fireEvent.press(screen.getByTestId('goal-4'));
    await act(async () => {});
    expect(store.get().profile.weekGoal).toBe(4);
    expect(screen.queryByTestId('ask-goal')).toBeNull();
    expect(text('week-count')).toBe('1 of 4 workouts');
  });

  test('a workout in progress shows the clock and Continue', async () => {
    await openHome({ ...DATA, sessions: { ...DATA.sessions, ...sess('2026-12-02', 'pullA', { 'Barbell row': [set(155, 8)] }, { live: true, start: T0 - 125e3, dur: undefined }) } });
    expect(text('hero-live')).toBe('2:05 · 1 sets logged');
    expect(screen.getByTestId('hero-glow')).toBeTruthy(); // glow only while live
    expect(screen.queryByTestId('end-week')).toBeNull(); // finish the workout first
    await fireEvent.press(screen.getByTestId('hero-continue'));
    await skipFeel();
    await fireEvent.press(screen.getByTestId('day-pick'));
    expect(screen.getByTestId('day-pullA').props.accessibilityState).toMatchObject({ checked: true });
  });

  test('This week: count, streak, End week (tap twice) and Undo', async () => {
    const store = await openHome(withProfile({ ...READY, goalAsked: true }));
    expect(text('week-count')).toBe('1 of 6 workouts');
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

  test('Your lifts, records card and the coach report sheet', async () => {
    await openHome();
    expect(screen.getByTestId('lift-Bench press')).toBeTruthy();
    expect(text('lift-change-Bench press')).toMatch(/^\+\d+$/);
    expect(screen.getByTestId('pr-Bench press')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tile-report'));
    expect(screen.getByTestId('report-sheet').props.visible).toBe(true);
    expect(screen.getByTestId('report-Workouts').props.children).toBe('3/6');
    await fireEvent.press(screen.getByTestId('report-next'));
    expect(screen.getByTestId('report-Workouts').props.children).toBe('1/6');
  });

  test('the latest record opens History, and Home scrolls with native-driver animation', async () => {
    await openHome();
    const home = screen.getByTestId('screen-Home');
    expect(home.props.scrollEventThrottle).toBe(16);
    expect(screen.queryByTestId('hero-glow')).toBeNull(); // no glow unless a workout is live (Nheil, 2026-12-06)
    await fireEvent.press(screen.getByTestId('pr-Bench press'));
    expect(await screen.findByRole('header', { name: 'History' })).toBeTruthy();
  });

  test('a broken saved program does not crash the app', async () => {
    await openHome({ profile: { start: '2026-11-16', program: { days: [{ k: 'x', n: 'X', c: '#d8342c' }] } }, sessions: {} });
    expect(screen.getByTestId('home-broken')).toBeTruthy();
  });
});
