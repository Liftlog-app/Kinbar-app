import { act, fireEvent, render, screen } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import App from '../App';
import { createStore } from '../src/data';
import { createCoach } from '../src/coach';
import { buzz } from '../src/device/haptics';
import { lineAt } from '../src/home/HeroLine';
import { N, liftPage, recordIn } from '../src/home/lifts';
import { stepAt, timeline } from '../src/home/moment';
import { SEEN_KEY } from '../src/home/seen';
import { homeModel } from '../src/home/today';
import { addDays } from '../src/plan/rules';
import { maxSeries, planMax } from '../src/program/builder';
import { defaults, setupPatch } from '../src/setup/model';
import { resetRestTimer } from '../src/workout/appRest';

jest.mock('../src/device/haptics', () => ({ ...jest.requireActual('../src/device/haptics'), buzz: jest.fn() }));

// The redesigned Home and the lift pages (interactive design 37b09024, built 2026-12-26).
const START = '2026-11-16'; // a Monday; training days are Mon, Tue, Thu, Sat
const TODAY = '2026-12-21';
const MAX = { Squat: 215, 'Bench press': 142.5, Deadlift: 257.5 };
const at = (d, h = 17) => new Date(`${d}T${String(h).padStart(2, '0')}:00:00`).getTime();
const coachAt = (d, data) => createCoach({ now: () => at(d), data, view: { date: d, k: null, W: null } });
const profileOf = (extra = {}) => {
  const c = coachAt(START, { profile: { unit: 'kg' }, sessions: {} });
  return { unit: 'kg', start: START, bw: '93', sex: 'M', ...setupPatch(c, { ...defaults(c, START), kind: 'meet', meet: '2027-03-06', maxSrc: 'tested', maxes: { Squat: '215', Bench: '142.5', Deadlift: '257.5' } }, START), ...extra };
};
const P = profileOf();
const DOW = { 1: 'A', 2: 'B', 4: 'C', 6: 'D' };
const LIFTS = { A: 'Squat', B: 'Deadlift', C: 'Squat', D: 'Bench press' };
const session = (d, k, ex) => ({ [`${d}_${k}`]: { date: d, s: k, dn: P.program.days.find((x) => x.k === k).n, ex, updated: at(d), end: at(d, 18), dur: 60 } });
// Five weeks of heavy singles that creep up, then what is asked for today.
function trained(until, extra = {}) {
  let ss = {};
  let i = 0;
  for (let d = START; d < until; d = addDays(d, 1)) {
    const k = DOW[new Date(`${d}T12:00:00`).getDay()];
    if (!k) continue;
    i++;
    const w = Math.round((MAX[LIFTS[k]] * 0.922 * (1 + i * 0.002)) / 2.5) * 2.5;
    ss = { ...ss, ...session(d, k, { [LIFTS[k]]: [{ w: String(w), r: '1', e: 8 }] }) };
  }
  return { ...ss, ...extra };
}
const model = (d, sessions, p = P) => homeModel(coachAt(d, { profile: p, sessions }), at(d));
const DONE = session(TODAY, 'A', { Squat: [{ w: '212.5', r: '1', e: 7.5 }] });

beforeEach(async () => {
  jest.useFakeTimers({ now: at(TODAY) });
  resetRestTimer(null);
  buzz.mockClear();
  await Storage.removeItem(SEEN_KEY);
});
afterEach(() => {
  delete globalThis.__kinbarMotion;
  jest.useRealTimers();
});

describe('what Home says', () => {
  test('a day to train: this week, the block’s change and where the plan is', () => {
    const m = model(TODAY, trained(TODAY));
    expect(m.state).toBe('today');
    expect(m.session.k).toBe('A');
    expect(m.session.top).toMatch(/^\d+ × \d+ at [\d.]+ kg$|^[\d.]+ kg × 1 at RPE/);
    expect(m.weeks).toBe(5);
    expect(m.week.days.map((d) => [d.short, d.done, d.now])).toEqual([['Mon', false, true], ['Tue', false, false], ['Thu', false, false], ['Sat', false, false]]);
    expect(m.top.kind).toBe('total');
    expect(m.top.delta).toBeCloseTo(m.lifts.reduce((a, l) => a + l.delta, 0), 5);
    expect(m.top.to).toBe(m.lifts.reduce((a, l) => a + l.max, 0));
    expect(m.top.line[0]).toBe(615);
    expect(m.top.line[m.top.line.length - 1]).toBe(m.top.to);
    expect(m.where).toMatch(/wk to meet$/);
  });
  test('rest day: the next session is named, and it isn’t called today’s', () => {
    const m = model('2026-12-23', trained('2026-12-23'));
    expect(m.state).toBe('rest');
    expect(m.session).toMatchObject({ k: 'C', when: 'tomorrow' });
    expect(m.week.days.some((d) => d.now)).toBe(false);
  });
  test('done, a new heaviest, and the last session of the week', () => {
    const done = model(TODAY, trained(TODAY, DONE));
    expect(done.state).toBe('done');
    expect(done.top.kind).toBe('gain');
    expect(done.top.to).toBe(done.done.gains.Squat);
    expect(done.top.next - done.top.line[done.top.line.length - 1]).toBeCloseTo(done.top.to, 5);
    expect(done.done.next).toMatchObject({ k: 'B', when: 'Tomorrow' });
    const rec = model(TODAY, trained(TODAY, session(TODAY, 'A', { Squat: [{ w: '225', r: '1', e: 9 }] })));
    expect(rec.top).toMatchObject({ kind: 'record', cap: 'Heaviest squat ever', from: 215, to: 225, sub: '+10 kg on your old best' });
    const week = model('2026-12-26', trained('2026-12-27'));
    expect(week.state).toBe('week');
    expect(week.week).toMatchObject({ count: 4, full: true });
    expect(week.weeks).toBe(6);
    expect(week.done.next).toMatchObject({ k: 'A', when: 'Monday' });
  });
  test('first day: no fake trend, a guess says it is one', () => {
    const m = model(START, {}, profileOf({ maxSrc: 'est' }));
    expect(m.state).toBe('new');
    expect(m.top).toMatchObject({ rough: true, sub: 'From your setup', line: null, delta: 0 });
    expect(m.lifts.map((l) => [l.check.n, l.opens])).toEqual([[0, false], [0, false], [0, false]]);
    expect(m.weeks).toBe(0);
  });
  test('lighter than the max you typed is not a record', () => {
    const c = coachAt(START, { profile: P, sessions: session(START, 'A', { Squat: [{ w: '200', r: '1', e: 8 }] }) });
    expect(recordIn(c, `${START}_A`)).toBeNull();
  });
});

describe('the maxes over time', () => {
  test('the series is the plan’s own max after every session', () => {
    for (const maxSrc of ['tested', 'est']) {
      const c = coachAt(TODAY, { profile: { ...P, maxSrc }, sessions: trained(TODAY, DONE) });
      for (const n of Object.keys(MAX)) {
        const s = maxSeries(c, n);
        expect(s.length).toBeGreaterThan(4);
        for (const p of s) expect(p.v).toBeCloseTo(planMax(c, n, null, false, p.date), 5);
      }
    }
    expect(maxSeries(coachAt(TODAY, { profile: { unit: 'kg' }, sessions: {} }), 'Squat')).toBeNull();
  });
  test('a lift page: every range ends on today’s max and says only what it knows', () => {
    const c = coachAt(TODAY, { profile: P, sessions: trained(TODAY, DONE) });
    const p = liftPage(c, 'Squat', TODAY);
    const now = model(TODAY, trained(TODAY, DONE)).lifts[0].max;
    expect(p.ranges.map((r) => r.name)).toEqual(['Block', '3M', '6M', '1Y', 'All']);
    for (const r of p.ranges) {
      expect(r.vals).toHaveLength(N);
      expect(Math.round(r.vals[N - 1] * 2) / 2).toBe(now);
      expect(r.vals.every((v) => v >= r.scale[0] && v <= r.scale[1])).toBe(true);
      expect(r.marks.every((m) => m.at >= 0 && m.at < N)).toBe(true);
    }
    expect(p.ranges[0].words).toBe('this block');
    expect(p.ranges[3].words).toBe('since you started'); // five weeks are not a year
    expect(p.heavy).toEqual({ w: 212.5, sub: '1 rep · December 21' });
    expect(p.top[0]).toMatchObject({ w: 212.5, r: 1, date: TODAY });
    expect(p.third.w).toBeGreaterThan(200);
    expect(liftPage(coachAt(TODAY, { profile: { unit: 'kg' }, sessions: {} }), 'Squat', TODAY)).toBeNull();
  });
});

describe('the clock behind the first look', () => {
  test('the design’s times', () => {
    const g = timeline('gain', 2.5);
    expect(g).toMatchObject({ n: 5, from: 360, to: 360 + 240 + 5 * 130 });
    expect(g.hit - g.to).toBe(270);
    expect(g.tick - g.to).toBe(620);
    expect(timeline('record', 40).n).toBe(14); // never longer than 14 steps
    expect(timeline('week', 0)).toMatchObject({ fill: 420, lock: 620, end: 1620 });
    expect([0, 360, g.to - 1, g.to, 1e9].map((t) => stepAt(g, t))).toEqual([0, 0, 4, 5, 5]);
  });
  test('the line grows one more point and never leaves its box', () => {
    const V = [215, 215, 218, 217];
    expect(lineAt(V, 222, 0, 310, 120)).toHaveLength(4);
    for (const k of [0.3, 1]) {
      const L = lineAt(V, 222, k, 310, 120);
      expect(L).toHaveLength(5);
      for (const [x, y] of L) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(310);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(120);
      }
    }
    expect(lineAt([600, 600], null, 1, 310, 104).every(([, y]) => Number.isFinite(y))).toBe(true);
  });
});

describe('on the screen', () => {
  async function open(d, sessions, p = P) {
    jest.setSystemTime(at(d));
    const mem = new Map();
    const store = createStore({ storage: { getItem: async (k) => mem.get(k) || null, setItem: async (k, v) => void mem.set(k, v) }, now: () => Date.now() });
    await store.load();
    await store.putProfile(p);
    for (const [k, v] of Object.entries(sessions)) await store.putSession(k, v);
    const r = await render(<App store={store} />);
    await act(async () => {});
    await act(async () => { jest.advanceTimersByTime(50); });
    return { store, r };
  }
  const press = async (id) => {
    await fireEvent.press(screen.getByTestId(id));
    await act(async () => { jest.advanceTimersByTime(50); });
  };
  const text = (id) => [].concat(screen.getByTestId(id).props.children).join('');
  test('the first look after a workout plays once', async () => {
    globalThis.__kinbarMotion = true;
    const id = `${TODAY}_A`;
    const { r, store } = await open(TODAY, trained(TODAY, DONE));
    // Ended again after "Keep going" it is a new moment, so the time it ended is part of it.
    expect(await Storage.getItem(SEEN_KEY)).toBe(`${id}@${store.get().sessions[id].end || ''}`);
    expect(buzz).toHaveBeenCalled();
    // The test stand-in for the UI thread only looks at a moved value when the screen draws again.
    for (let i = 0; i < 2; i++) await act(async () => { await store.putProfile({ ...store.get().profile, nudge: i }); });
    expect(text('total')).toMatch(/^\+[1-9]/);
    await r.unmount();
    buzz.mockClear();
    await open(TODAY, trained(TODAY, DONE));
    expect(buzz).not.toHaveBeenCalled();
    // Older builds kept only the workout's own name: seen is seen.
    await screen.unmount();
    await Storage.setItem(SEEN_KEY, id);
    await open(TODAY, trained(TODAY, DONE));
    expect(buzz).not.toHaveBeenCalled();
  });
  test('nothing to celebrate, nothing plays', async () => {
    globalThis.__kinbarMotion = true;
    await open(TODAY, trained(TODAY));
    expect(await Storage.getItem(SEEN_KEY)).toBeFalsy();
    expect(buzz).not.toHaveBeenCalled();
  });
  test('Done today opens that workout, the week card opens History, and back is Home', async () => {
    await open(TODAY, trained(TODAY, DONE));
    expect(screen.queryByTestId('hero-start')).toBeNull();
    await press('hero-see');
    expect(screen.getByTestId('finish-title')).toBeTruthy();
    expect(screen.getAllByText(/212\.5/).length).toBeGreaterThan(0);
    await press('finish-done');
    expect(screen.getByTestId('screen-Home')).toBeTruthy();
    await press('week-card');
    expect(screen.getByTestId('back-More').props.accessibilityLabel).toBe('Back to Home');
    await press('back-More');
    expect(screen.queryByTestId('back-More')).toBeNull();
  });
  test('rest day: Train today instead starts the next session', async () => {
    const { store } = await open('2026-12-23', trained('2026-12-23'));
    expect(text('hero-rest')).toMatch(/ tomorrow$/);
    await press('hero-early');
    if (screen.queryByTestId('feel-start')) await press('feel-start');
    expect(Object.values(store.get().sessions).find((s) => s.live)).toMatchObject({ s: 'C', date: '2026-12-23' });
  });
  test('a lift page: ranges, reading the graph, a top set, and back', async () => {
    const { store } = await open(TODAY, trained(TODAY, DONE));
    // The test stand-in for the UI thread only looks at a moved value when the screen draws again.
    const settle = async () => {
      for (let i = 0; i < 2; i++) await act(async () => { await store.putProfile({ ...store.get().profile, nudge: Math.random() }); });
    };
    await press('max-Squat');
    await settle();
    expect(text('lift-title')).toBe('Squat');
    const max = text('lift-number');
    expect(max).toBe(String(model(TODAY, trained(TODAY, DONE)).lifts[0].max));
    expect(text('lift-delta')).toMatch(/^\+[\d.]+ kg this block$/);
    await press('range-3');
    expect(text('lift-delta')).toMatch(/since you started$/);
    // A finger on the left edge reads the first day; lifting it goes back to today.
    await act(async () => { screen.getByTestId('lift-chart').props.gesture.onBegin({ x: 1 }); });
    await settle();
    expect(text('lift-delta')).toBe('Mon, Nov 16, 2026');
    expect(text('lift-number')).toBe('215');
    await act(async () => { screen.getByTestId('lift-chart').props.gesture.onFinalize(); });
    await settle();
    expect(text('lift-number')).toBe(max);
    // A top set puts the marker on what that set alone says; a second tap takes it back.
    await press('top-set-1');
    await settle();
    expect(text('lift-delta')).toMatch(/^From [\d.]+ kg × 1, Thu, Dec 17$/);
    expect(screen.getByTestId('top-set-1').props.accessibilityState.selected).toBe(true);
    await press('top-set-1');
    await settle();
    expect(text('lift-number')).toBe(max);
    await press('lift-back');
    expect(screen.queryByTestId('lift-page')).toBeNull();
    expect(screen.getByTestId('screen-Home')).toBeTruthy();
  });
});

describe('a new max on a day that already has one', () => {
  // The graph and its number must end on the max in Home's row, whatever else happened that day.
  const agrees = (d, sessions, p, label = 'Bench') => {
    const row = model(d, sessions, p).lifts.find((l) => l.label === label);
    const page = liftPage(coachAt(d, { profile: p, sessions }), label, d);
    for (const r of page.ranges) expect(r.vals[N - 1]).toBeCloseTo(row.points[row.points.length - 1].v, 5);
    expect(page.ranges[0].delta).toBe(row.delta);
    expect(row.delta).toBeGreaterThan(0);
    return page.ranges[0];
  };
  const BIG = { 'Bench press': [{ w: '140', r: '1', e: 7.5 }] };

  test('the day the max was given', () => {
    const r = agrees(START, session(START, 'A', BIG), P);
    expect(r.vals[0]).toBe(142.5);
  });
  test('the first day of the block, looked at weeks later', () => {
    agrees(addDays(START, 9), session(START, 'A', BIG), P);
  });
  test('two workouts with the lift on one day', () => {
    const d = addDays(START, 8);
    agrees(d, { ...session(d, 'B', { 'Bench press': [{ w: '130', r: '1', e: 7 }] }), ...session(d, 'C', BIG) }, P);
  });
});
