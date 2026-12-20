import { render, screen, fireEvent, act, within } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { createCoach } from '../src/coach';
import { cardModel, collectEx, endDoc, liveText, startDoc } from '../src/workout/logic';

// "How do you feel today?" opens at Start once a day (launch look): skip it.
const skipFeel = async () => {
  const s = screen.queryByTestId('feel-skip');
  if (s) await fireEvent.press(s);
};


const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026, 6 pm local

function memStorage(initial = {}) {
  const mem = new Map(Object.entries(initial));
  return { mem, getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}

async function openWorkout(initial) {
  const storage = memStorage(initial ? { [STORAGE_KEY]: JSON.stringify(initial) } : {});
  const store = createStore({ storage, now: () => Date.now() });
  await render(<App store={store} />);
  await fireEvent.press(await screen.findByTestId('tab-Workout'));
  await fireEvent.press(await screen.findByTestId('wk-p-open'));
  await screen.findByTestId('screen-Workout');
  // The exercises live in focus mode: open it on the first one (like tapping it).
  if (screen.queryByTestId('ex-0')) {
    // Tap a lift: the lift island; "Log sets" opens it in focus mode.
    await fireEvent.press(screen.getByTestId('ex-0'));
    if (screen.queryByTestId('lift-open')) await fireEvent.press(screen.getByTestId('lift-open'));
  }
  return store;
}

const type = (id, v) => fireEvent.changeText(screen.getByTestId(id), v);
const advance = (ms) => act(() => jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
});
afterEach(() => {
  jest.useRealTimers();
});

describe('S5 workout logic', () => {
  const coach = createCoach({ now: () => T0, data: { profile: null, sessions: {} }, view: { date: '2026-12-02', k: 'pushA' } });

  test('collect: reps > 0 makes a set, blank weight uses the suggestion, RPE rounds to .5', () => {
    const x = { n: 'Bench press', sets: 3, reps: '8–10', rpe: 8 };
    const card = cardModel(coach, x, 0, '2026-12-02_pushA', null, [{ w: '', r: '8', e: '8.3' }, { w: '135', r: '0' }, { w: '140', r: '6', e: '12' }]);
    card.rows[0].phW = '185';
    expect(collectEx(coach, [card])).toEqual({
      'Bench press': [
        { w: 185, r: 8, e: 8.5, t: 8 },
        { w: 140, r: 6, t: 8 }, // RPE 12 is ignored
      ],
    });
  });

  test('the first logged set gives the other sets a suggested weight', () => {
    const x = { n: 'Bench press', sets: 3, reps: '8', rpe: 8 };
    const empty = cardModel(coach, x, 0, 'id', null, []);
    expect(empty.needsFirstSet).toBe(true);
    expect(empty.rows.map((r) => r.phW)).toEqual(['', '', '']);
    const one = cardModel(coach, x, 0, 'id', null, [{ w: '200', r: '5', e: '8' }]);
    // RPE chart: 200 × 5 @ 8 → max 246.6; 8 @ 8 is 73.9 % = 182.2 → 180.
    expect(one.suggestion).toEqual({ w: 180, reps: 8, multi: false, plates: '45 + 10 + 10 + 2.5 per side' });
    expect(one.rows[1].phW).toBe('180');
    expect(one.rows[1].phR).toBe('8');
    expect(one.rows[1].phE).toBe('8');
  });

  test('end: no sets means delete; a forgotten workout ends 5 min after the last change', () => {
    expect(endDoc({ ex: {}, start: T0 }, T0 + 60e3)).toBeNull();
    const d = { ex: { A: [{ w: 1, r: 1 }] }, start: T0, act: T0 + 20 * 6e4, live: true };
    expect(endDoc(d, T0 + 45 * 6e4)).toMatchObject({ live: false, end: T0 + 45 * 6e4, dur: 45 });
    expect(endDoc(d, T0 + 3 * 36e5)).toMatchObject({ end: T0 + 25 * 6e4, dur: 25 });
  });

  test('start keeps sets already logged today and clears an old end', () => {
    const c = createCoach({
      now: () => T0,
      data: { profile: null, sessions: { '2026-12-02_pushA': { date: '2026-12-02', s: 'pushA', ex: { X: [{ w: 1, r: 1 }] }, end: 5, dur: 3 } } },
      view: { date: '2026-12-02', k: 'pushA' },
    });
    const [id, doc] = startDoc(c, T0);
    expect(id).toBe('2026-12-02_pushA');
    expect(doc).toMatchObject({ live: true, start: T0, updated: T0, ex: { X: [{ w: 1, r: 1 }] }, dn: 'Push A' });
    expect(doc.end).toBeUndefined();
    expect(doc.dur).toBeUndefined();
  });

  test('clock text', () => {
    expect(liveText(coach, T0, T0 + 65e3)).toBe('In progress 1:05');
    expect(liveText(coach, T0, T0 + 5 * 36e5)).toBe('Started 5h ago, still going?');
  });
});

describe('S5 Workout screen', () => {
  test('a new user gets Push A with the plan and a Start button', async () => {
    await openWorkout();
    expect(screen.getAllByText('Push A', { exact: true }).length).toBeGreaterThan(0);
    expect(screen.getByTestId('week-line').props.children).toMatch(/^Week \d+ of 15$/);
    expect(screen.getByTestId('day-line').props.children).toMatch(/^Day 01 of 06 · Hypertrophy/);
    expect(screen.getAllByText('Bench press').length).toBeGreaterThan(0);
    expect(screen.getByTestId('start')).toBeTruthy();
    expect(screen.getAllByText(/Log one set and the rest get weight suggestions/).length).toBeGreaterThan(0);
  });

  test('start, log sets with autosave, watch the clock, end the workout', async () => {
    const store = await openWorkout();
    await fireEvent.press(screen.getByTestId('start'));
    await skipFeel();
    let s = store.get().sessions['2026-12-02_pushA'];
    expect(s).toMatchObject({ live: true, start: T0, s: 'pushA', dn: 'Push A' });
    expect(screen.getByTestId('live-clock').props.children).toBe('0:00');

    await advance(65e3);
    expect(screen.getByTestId('live-clock').props.children).toBe('1:05');

    await type('w-0-0', '200');
    await type('r-0-0', '5');
    await type('e-0-0', '8');
    // suggestion for the other sets appears straight away
    expect(screen.getByTestId('suggest-0')).toBeTruthy();
    expect(screen.getByTestId('w-0-1').props.placeholder).toBe('175'); // the coach's suggest()/phWeights() answer for 200×5 @ RPE 8 (RPE chart)
    // nothing saved until 1.2 s after the last keystroke
    expect(store.get().sessions['2026-12-02_pushA'].ex).toEqual({});
    await advance(1300);
    s = store.get().sessions['2026-12-02_pushA'];
    expect(s.ex).toEqual({ 'Bench press': [{ w: 200, r: 5, e: 8, t: expect.any(Number) }] });
    expect(s.live).toBe(true);
    expect(screen.getByTestId('save-note').props.children).toMatch(/last saved/);

    await advance(40 * 6e4);
    await fireEvent.press(screen.getByTestId('end-top'));
    expect(store.get().sessions['2026-12-02_pushA'].live).toBe(true); // first tap only arms
    await fireEvent.press(screen.getByTestId('end-top'));
    s = store.get().sessions['2026-12-02_pushA'];
    expect(s.live).toBe(false);
    expect(s.dur).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('save-note').props.children).toBe(`Workout saved · ${s.dur} min`);
    expect(screen.queryByTestId('focus')).toBeNull(); // ending leaves focus mode
    expect(screen.queryByTestId('start')).toBeNull(); // finished today: no plain start…
    expect(screen.getByTestId('start-again')).toBeTruthy(); // …but it can be done again
  });

  test('ending with no sets saves nothing', async () => {
    const store = await openWorkout();
    await fireEvent.press(screen.getByTestId('start'));
    await skipFeel();
    await fireEvent.press(screen.getByTestId('end-top'));
    await fireEvent.press(screen.getByTestId('end-top'));
    expect(store.get().sessions['2026-12-02_pushA']).toBeUndefined();
    expect(screen.getByTestId('save-note').props.children).toBe('Workout ended. No sets were logged, so nothing was saved.');
    expect(screen.getByTestId('start')).toBeTruthy();
  });

  test('Save without starting: asks for reps first, then saves', async () => {
    const store = await openWorkout();
    await fireEvent.press(screen.getByTestId('save'));
    expect(screen.getByTestId('save-note').props.children).toBe('Enter reps for at least one set first.');
    await type('r-1-0', '10'); // blank weight, no suggestion yet → 0
    await fireEvent.press(screen.getByTestId('save'));
    expect(store.get().sessions['2026-12-02_pushA'].ex['Seated DB shoulder press']).toEqual([{ w: 0, r: 10, t: expect.any(Number) }]);
    expect(screen.getByTestId('save-note').props.children).toBe('Saved.');
  });

  test('last time\'s sets give today a suggestion, and + Add set adds a row', async () => {
    const prev = {
      profile: { start: '2026-11-23', unit: 'lb' },
      sessions: {
        '2026-11-23_pushA': { date: '2026-11-23', W: 1, wk: 1, s: 'pushA', dn: 'Push A', updated: 1, ex: { 'Bench press': [{ w: 200, r: 8, e: 8 }] } },
      },
    };
    await openWorkout(prev);
    await fireEvent.press(screen.getByTestId('day-pick')); // the day picker opens from the title
    await fireEvent.press(screen.getByTestId('day-pushA'));
    expect(screen.getByTestId('suggest-0')).toBeTruthy();
    expect(screen.getByTestId('w-0-0').props.placeholder).not.toBe('');
    const rows = () => screen.getAllByLabelText(/^Bench press, set \d+ reps$/).length;
    const before = rows();
    await fireEvent.press(screen.getByTestId('add-0'));
    expect(rows()).toBe(before + 1);
  });

  test('switching day saves what was typed first', async () => {
    const store = await openWorkout();
    await type('r-0-0', '6');
    await fireEvent.press(screen.getByTestId('day-pick')); // the day picker opens from the title
    await fireEvent.press(screen.getByTestId('day-pullA'));
    expect(store.get().sessions['2026-12-02_pushA'].ex['Bench press']).toHaveLength(1);
    expect(screen.getAllByText('Barbell row').length).toBeGreaterThan(0);
  });

  test('every set field is at least 44 px tall and labelled', async () => {
    await openWorkout();
    const f = screen.getByTestId('w-0-0');
    expect(f.props.style.minHeight).toBeGreaterThanOrEqual(44);
    expect(f.props.accessibilityLabel).toBe('Bench press, set 1 weight');
  });

  test('after End week, the same day on the same date starts fresh, not with last week\'s typed sets', async () => {
    const wk1 = {
      date: '2026-12-02', W: 1, wk: 1, s: 'pushA', dn: 'Push A', start: T0 - 36e5, end: T0 - 6e5, dur: 50, updated: T0 - 6e5,
      ex: { 'Bench press': [{ w: 200, r: 5, e: 8, t: 8 }] },
    };
    const store = await openWorkout({ profile: { start: '2026-12-01', unit: 'lb', endW: [1] }, sessions: { '2026-12-02_pushA': wk1 } });
    await fireEvent.press(screen.getByTestId('day-pick')); // the day picker opens from the title
    await fireEvent.press(screen.getByTestId('day-pushA'));
    expect(screen.getByTestId('w-0-0').props.value).toBe(''); // nothing carried over as typed text
    expect(screen.getByTestId('w-0-0').props.placeholder).not.toBe(''); // last weight is the hint
    await fireEvent.press(screen.getByTestId('start'));
    await skipFeel();
    await type('r-0-0', '6');
    await advance(1300);
    const s = store.get().sessions;
    expect(s['2026-12-02_pushA']).toEqual(wk1); // last week's workout is untouched
    expect(s['2026-12-02_pushA_w2']).toMatchObject({ live: true, W: 2, pw: 2 });
    expect(s['2026-12-02_pushA_w2'].ex['Bench press'][0].r).toBe(6);
  });

  test('after ending weeks 1 and 2 today, Push A shows week 3: header, empty fields, fresh session', async () => {
    const wk1 = {
      date: '2026-12-02', W: 1, wk: 1, s: 'pushA', dn: 'Push A', start: T0 - 36e5, end: T0 - 36e5 + 6e4, dur: 1, updated: T0 - 3e6,
      ex: { 'Bench press': [{ w: 200, r: 8, e: 6, t: 7 }, { w: 200, r: 8, e: 6, t: 7 }] },
    };
    const store = await openWorkout({ profile: { start: '2026-11-30', unit: 'lb', endW: [1, 2] }, sessions: { '2026-12-02_pushA': wk1 } });
    await fireEvent.press(screen.getByTestId('day-pick')); // the day picker opens from the title
    await fireEvent.press(screen.getByTestId('day-pushA'));
    expect(screen.getByTestId('week-line').props.children).toBe('Week 3 of 15');
    expect(screen.getByTestId('day-line').props.children).toMatch(/· Hypertrophy$/);
    expect(screen.getByTestId('w-0-0').props.value).toBe('');
    await fireEvent.press(screen.getByTestId('start'));
    await skipFeel();
    expect(store.get().sessions['2026-12-02_pushA_w3']).toMatchObject({ live: true, W: 3 });
    expect(store.get().sessions['2026-12-02_pushA']).toEqual(wk1);
    // with both sessions saved today, it still opens the week-3 one
    await fireEvent.press(screen.getByTestId('day-pick')); // the day picker opens from the title
    await fireEvent.press(screen.getByTestId('day-pullA'));
    await fireEvent.press(screen.getByTestId('day-pick')); // the day picker opens from the title
    await fireEvent.press(screen.getByTestId('day-pushA'));
    expect(screen.getByTestId('week-line').props.children).toMatch(/^Week 3/);
  });

  test('day chips list only the days with lifting in the week shown', async () => {
    // start 15 weeks back: this is week 15, test week (Push A, Legs A, Pull B only)
    await openWorkout({ profile: { start: '2026-08-26', unit: 'lb' }, sessions: {} });
    await fireEvent.press(screen.getByTestId('day-pick'));
    const chips = screen.getAllByRole('radio').map((c) => c.props.testID).filter((id) => /^day-/.test(id));
    expect(chips).toEqual(['day-pushA', 'day-legsA', 'day-pullB']);
  });

  test('last weight lifted is only a hint: starting a workout fills nothing in', async () => {
    const last = {
      date: '2026-11-23', W: 1, wk: 1, s: 'pushA', dn: 'Push A', updated: 1,
      ex: { 'Bench press': [{ w: 200, r: 5, e: 8, t: 8 }, { w: 200, r: 5, e: 8, t: 8 }] },
    };
    const store = await openWorkout({ profile: { start: '2026-11-23', unit: 'lb' }, sessions: { '2026-11-23_pushA': last } });
    await fireEvent.press(screen.getByTestId('day-pick')); // the day picker opens from the title
    await fireEvent.press(screen.getByTestId('day-pushA'));
    await fireEvent.press(screen.getByTestId('start'));
    await skipFeel();
    const f = screen.getByTestId('w-0-0');
    expect(f.props.value).toBe(''); // nothing typed for the lifter
    expect(f.props.placeholder).not.toBe(''); // last weight shows as the hint
    const flat = (st) => Object.assign({}, ...[].concat(st).flat(Infinity).filter(Boolean));
    expect(flat(f.props.style).fontFamily).toBe('PlusJakartaSans_500Medium'); // dim, not bold like typed text
    expect(f.props.placeholderTextColor).not.toBe(flat(f.props.style).color);
    expect(store.get().sessions['2026-12-02_pushA'].ex).toEqual({});
    await type('w-0-0', '205');
    expect(flat(screen.getByTestId('w-0-0').props.style).fontFamily).toBe('PlusJakartaSans_600SemiBold');
  });
});

describe('Open-style Workout (2026-12-02)', () => {
  test('day strip, glow and set counts use the day plate colour', async () => {
    await openWorkout({ profile: { start: '2026-11-16', unit: 'lb' }, sessions: {} });
    // The corner bloom only shows during a live workout (Nheil, 2026-12-06).
    expect(screen.queryByTestId('glow-day')).toBeNull();
    await fireEvent.press(screen.getByTestId('day-pick'));
    const picked = screen.getAllByRole('radio').find((r) => r.props.accessibilityState.checked);
    expect(picked).toBeTruthy();
    expect(screen.getByTestId('meta-line').props.children).toMatch(/^\d+ lifts · \d+ sets( · up next)?$/);
    expect(screen.getByTestId('focus-progress').props.style.width).toBe('0%');
  });
});
