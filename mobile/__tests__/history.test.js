import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { createCoach } from '../src/coach';
import { histRows, monthModel, prEvents, recordsModel, searchModel, startMonth, workoutModel } from '../src/history/logic';
import { resetRestTimer } from '../src/workout/appRest';
import { resetHomeAsks } from '../src/home/HomeScreen';

const T0 = new Date(2026, 11, 7, 18, 0).getTime(); // Mon 7 Dec 2026, 6 pm local
const set = (w, r, e = 8) => ({ w, r, e });
const sess = (date, s, dn, ex, extra = {}) => ({ [`${date}_${s}`]: { date, s, dn, ex, updated: 1, dur: 50, ...extra } });
const DATA = {
  profile: { start: '2026-11-16', unit: 'lb' },
  sessions: {
    ...sess('2026-11-17', 'pushA', 'Push A', { 'Bench press': [set(185, 8), set(185, 8)], 'Overhead press': [set(115, 6)] }),
    ...sess('2026-11-24', 'pushA', 'Push A', { 'Bench press': [set(195, 6), set(195, 5)], 'Overhead press': [set(115, 6)] }),
    ...sess('2026-12-01', 'pushA', 'Push A', { 'Bench press': [set(205, 5), set(205, 5), set(205, 4)], 'Overhead press': [set(110, 6)], 'Pull-up': [set(0, 10)] }),
    ...sess('2026-12-03', 'legsA', 'Legs A', { 'Back squat': [set(225, 6), set(225, 6)] }),
    ...sess('2026-12-07', 'pullA', 'Pull A', { 'Barbell row': [set(155, 8)] }, { live: true, start: T0 - 6e5 }),
  },
};
const ID = '2026-12-01_pushA';

function memStorage(initial = {}) {
  const mem = new Map(Object.entries(initial));
  return { mem, getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}
async function openHistory(initial = DATA) {
  const storage = memStorage(initial ? { [STORAGE_KEY]: JSON.stringify(initial) } : {});
  const store = createStore({ storage, now: () => Date.now() });
  await render(<App store={store} />);
  await screen.findByTestId('screen-Home');
  await fireEvent.press(screen.getByTestId('tab-More'));
  await fireEvent.press(await screen.findByTestId('more-History'));
  await screen.findByTestId('screen-History');
  return store;
}
const coachWith = (data) => createCoach({ now: () => T0, data, view: { date: '2026-12-07', k: null } });

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
  resetHomeAsks();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('S13 History logic (HTML app rules)', () => {
  const c = coachWith(DATA);

  test('rows are newest first and PRs beat every earlier workout by more than 0.5 %', () => {
    expect(histRows(DATA).map(([id]) => id)[0]).toBe('2026-12-07_pullA');
    const prs = prEvents(c, DATA);
    expect(Object.keys(prs[ID])).toEqual(['Bench press']); // first logs are not PRs
    expect(prs['2026-11-17_pushA']).toBeUndefined();
  });

  test('month: Monday-first calendar, trained days, summary and change vs last month', () => {
    expect(startMonth(DATA, '2026-12-07')).toBe('2026-12');
    const mm = monthModel(c, DATA, '2026-12', '2026-12-07');
    expect(mm.cells[0]).toBeNull(); // 1 Dec 2026 is a Tuesday
    expect(mm.cells[1].day).toBe(1);
    expect(mm.cells.find((x) => x && x.day === 1).ids).toEqual([ID]);
    expect(mm.cells.find((x) => x && x.day === 7)).toMatchObject({ today: true, live: true });
    expect(mm.count).toBe(2); // the live workout isn't counted yet
    expect(mm.vol).toBe(205 * 14 + 110 * 6 + 225 * 12);
    // November up to the 7th had nothing, so no change is shown
    expect(mm.change).toBeNull();
    expect(mm.rows.find((r) => r.id === ID)).toMatchObject({ day: '01', wd: 'TUE', name: 'Push A', prs: '1 PR' });
    expect(mm.canPrev).toBe(true);
    expect(mm.canNext).toBe(false);
    const nov = monthModel(c, DATA, '2026-11', '2026-12-07');
    expect(nov.canNext).toBe(true);
    expect(nov.canPrev).toBe(false);
  });

  test('workout: sets, PR sets and the change since last time', () => {
    const w = workoutModel(c, DATA, ID);
    expect(w.name).toBe('Push A');
    expect(w.eyebrow).toBe('Tue 1 Dec · Week 3');
    const bench = w.lifts.find((l) => l.n === 'Bench press');
    expect(bench.change).toEqual({ text: 'PR · +10 lb', dir: 'up' });
    expect(bench.sets.map((s) => s.pr)).toEqual([true, true, false]);
    expect(w.lifts.find((l) => l.n === 'Overhead press').change).toEqual({ text: '−5 lb', dir: 'down' });
    expect(w.lifts.find((l) => l.n === 'Pull-up').change.text).toBe('First time');
    expect(w.lifts.find((l) => l.n === 'Pull-up').sets[0].text).toBe('BW × 10');
  });

  test('records: best set per lift, newest record first, 30-day change, three views', () => {
    const r = recordsModel(c, DATA, '2026-12-07', 'best');
    expect(r.hero).toMatchObject({ fresh: true, n: 'Bench press', w: '205', r: '5' });
    const bench = r.lifts.find((l) => l.n === 'Bench press');
    expect(bench).toMatchObject({ value: '205', unit: 'lb', sub: '× 5' });
    expect(bench.change.dir).toBe('up');
    expect(r.lifts.find((l) => l.n === 'Pull-up')).toMatchObject({ value: 'BW', sub: '× 10' });
    expect(recordsModel(c, DATA, '2026-12-07', 'reps').lifts.find((l) => l.n === 'Bench press')).toMatchObject({ value: '185', sub: '× 8' });
    expect(Number(recordsModel(c, DATA, '2026-12-07', 'e1rm').lifts.find((l) => l.n === 'Bench press').value)).toBeGreaterThan(205);
  });

  test('search: lifts then every workout with that lift', () => {
    const s = searchModel(c, DATA, 'bench');
    expect(s.lifts).toEqual([{ n: 'Bench press', meta: '3 workouts · best 205 × 5' }]);
    expect(s.hits.map((h) => h.id)).toEqual([ID, '2026-11-24_pushA', '2026-11-17_pushA']);
    expect(searchModel(c, DATA, '').hits).toEqual([]);
  });
});

describe('S13 History screen', () => {
  test('opens from More with the month, calendar and workouts', async () => {
    await openHistory();
    expect(screen.getByRole('header', { name: 'History' })).toBeTruthy();
    expect(screen.getByTestId('hist-count')).toBeTruthy();
    expect(screen.getByTestId(`hw-${ID}`)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('hist-prev'));
    expect(screen.getByTestId('hw-2026-11-24_pushA')).toBeTruthy();
    expect(screen.queryByTestId(`hw-${ID}`)).toBeNull();
  });

  test('a workout shows its sets; delete has Undo instead of a confirm', async () => {
    const store = await openHistory();
    await fireEvent.press(screen.getByTestId(`hw-${ID}`));
    expect(screen.getByRole('header', { name: 'Push A' })).toBeTruthy();
    expect(screen.getByTestId('hwc-Bench press').props.children).toBe('PR · +10 lb');
    expect(screen.getByTestId('hws-pr-Bench press-0')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('hist-menu'));
    await fireEvent.press(screen.getByTestId('hist-delete'));
    expect(store.getSession(ID)).toBeNull();
    expect(store.get().del[ID]).toBeTruthy();
    expect(screen.queryByTestId(`hw-${ID}`)).toBeNull();
    await fireEvent.press(screen.getByTestId('hist-toast-action'));
    expect(store.getSession(ID)).toBeTruthy();
    expect(store.get().del[ID]).toBeUndefined();
    expect(screen.getByTestId(`hw-${ID}`)).toBeTruthy();
  });

  test('a calendar day opens its workout, and the back row returns to the month', async () => {
    await openHistory();
    await fireEvent.press(screen.getByTestId('hd-2026-12-03'));
    expect(screen.getByRole('header', { name: 'Legs A' })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('back-History'));
    expect(screen.getByRole('header', { name: 'History' })).toBeTruthy();
  });

  test('Records and Search', async () => {
    await openHistory();
    await fireEvent.press(screen.getByTestId('hist-records'));
    expect(screen.getByRole('header', { name: 'Records' })).toBeTruthy();
    expect(screen.getByTestId('rec-hero')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('rec-mode-reps'));
    expect(screen.getByTestId('rec-mode-reps').props.accessibilityState.checked).toBe(true);
    await fireEvent.press(screen.getByTestId('hist-search'));
    await fireEvent.changeText(screen.getByTestId('hist-q'), 'squat');
    expect(screen.getByTestId('hq-lift-Back squat')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('hq-hit-2026-12-03_legsA'));
    expect(screen.getByRole('header', { name: 'Legs A' })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('back-History'));
    expect(screen.getByTestId('hist-q')).toBeTruthy(); // back to the search it came from
  });

  test('empty history says what to do', async () => {
    await openHistory(null);
    expect(screen.getByTestId('hist-empty')).toBeTruthy();
  });
});
