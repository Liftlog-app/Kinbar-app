import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { liftText, setLift } from '../test-utils/onboard';
import { createStore } from '../src/data';
import { createCoach } from '../src/coach';
import { resetRestTimer } from '../src/workout/appRest';
import { planMax } from '../src/program/builder';
import { cardModel } from '../src/workout/logic';
import { bentoModel } from '../src/home/bento';
import { weekModel } from '../src/home/logic';
import { defaults, setupPatch } from '../src/setup/model';
import * as files from '../src/transfer/files';

jest.mock('../src/transfer/files', () => ({ pickText: jest.fn(), shareText: jest.fn(async () => ({})) }));

// Build 17: Nheil's phone-test reports (2026-12-22): deload, imports and week counts, units in
// setup, closing the number pad.
const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026
const TODAY = '2026-12-02';
const memStorage = () => {
  const mem = new Map();
  return { getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
};
const coachAt = (profile, sessions = {}, k = null) => {
  const c = createCoach({ now: () => T0 });
  c.set({ data: { profile, sessions }, view: { tab: 'today', date: TODAY, k, W: null } });
  return c;
};
const started = (kind = 'off') => {
  const c = coachAt({});
  return setupPatch(c, { ...defaults(c, TODAY), kind, unit: 'kg', days: 4, maxes: { Squat: '200', Bench: '140', Deadlift: '240' } }, TODAY);
};

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
  files.pickText.mockReset();
  files.shareText.mockClear();
});
afterEach(() => {
  globalThis.__kinbarTest = true;
  globalThis.__kinbarPagedFocus = true;
  globalThis.__kinbarNoSetup = true;
  jest.useRealTimers();
});
async function open(profile, sessions = {}) {
  globalThis.__kinbarTest = false;
  globalThis.__kinbarPagedFocus = false;
  const store = createStore({ storage: memStorage(), now: () => Date.now() });
  await store.load();
  if (profile) await store.putProfile(profile);
  for (const [id, d] of Object.entries(sessions)) await store.putSession(id, d);
  await render(<App store={store} />);
  await screen.findByTestId('screen-Home');
  return store;
}

const imp = (n, sets, from = 1) =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => {
    const date = new Date(Date.UTC(2026, 11, 2 - from - i * 2)).toISOString().slice(0, 10);
    return [`${date}_imp${i}`, { date, W: 1, s: 'import', dn: 'Day', ex: sets, live: false, updated: 1, src: 'hevy' }];
  }));

// The same workouts, logged in Kinbar.
const here = (ss) => Object.fromEntries(Object.entries(ss).map(([k, { src, ...d }]) => [k, d]));

describe('deload', () => {
  const id = `${TODAY}_A`;
  const card = (c, n, dl, saved, draft) => {
    const x = c.curPlan().find((y) => y.n === n);
    c.set({ deloadNow: dl ? { [`${id}|${n}`]: true } : {} });
    return cardModel(c, x, 0, id, saved, draft, 0, { dl });
  };
  const w = (cd) => cd.rows.map((r) => +r.phW);
  test('every lift drops to 60% of its full weight, % lifts included, with or without history', () => {
    const c = coachAt(started(), imp(6, { 'Leg curl': [{ w: 50, r: 10, e: 8 }] }), 'A');
    for (const n of ['Squat', 'Leg curl']) {
      const full = card(c, n, false);
      const dl = card(c, n, true);
      expect([n, w(dl)[0]]).toEqual([n, c.roundW(w(full)[0] * 0.6, n)]);
      expect(dl.rows.length).toBe(Math.ceil(full.rows.length / 2));
      expect(dl.suggestion.w).toBe(w(dl)[0]);
      expect(dl.rows[0].phE).toBe('6');
      // Off and on again: the same numbers every time.
      expect(w(card(c, n, false))).toEqual(w(full));
      expect(w(card(c, n, true))).toEqual(w(dl));
    }
  });
  test('sets logged in a deload never pull the weight or the max down', () => {
    const c = coachAt(started(), imp(6, { 'Leg curl': [{ w: 50, r: 10, e: 8 }] }), 'A');
    const full = w(card(c, 'Leg curl', false));
    const dl = card(c, 'Leg curl', true);
    const ex = { 'Leg curl': [{ w: w(dl)[0], r: 8, e: 6 }] };
    const [, doc] = c.sessionDoc(ex);
    expect(doc).toMatchObject({ dl: ['Leg curl'], lite: ['Leg curl'] });
    expect(w(card(c, 'Leg curl', false, doc))[1]).toBe(full[1]);
    expect(w(card(c, 'Leg curl', true, doc))[1] || w(dl)[0]).toBe(w(dl)[0]);
    // Undone: later saves keep the mark.
    const c2 = coachAt(started(), { [id]: doc }, 'A');
    expect(c2.sessionDoc(ex)[1].dl).toEqual(['Leg curl']);
  });
});

describe('imported workouts', () => {
  test('205 old workouts are not this week, and don’t move the plan or the Home change', () => {
    const p = { ...started(), start: '2026-11-30', bw: 90, sex: 'M' };
    const heavy = { Squat: [{ w: 100, r: 5, e: 9 }], 'Bench press': [{ w: 60, r: 5, e: 9 }], Deadlift: [{ w: 120, r: 5, e: 9 }] };
    const c = coachAt(p, imp(205, heavy));
    expect(weekModel(c).count).toBe(1); // 1 Dec only: the week started on 30 Nov
    const b = bentoModel(c);
    expect(b.maxes.map((m) => m.max)).toEqual([200, 140, 240]);
    expect(b).toMatchObject({ total: 580, totalDelta: 0, since: TODAY, scores: { dotsDelta: 0, glDelta: 0 } });
    // Hevy workouts after the plan began are left out of its weights too.
    const c2 = coachAt({ ...p, maxAt: '2026-11-01' }, imp(10, heavy));
    expect(planMax(c2, 'Squat')).toBe(200);
  });
  test('a stall counts only workouts logged in Kinbar', () => {
    const old = imp(60, { Squat: [{ w: 150, r: 5, e: 8 }] }, 20);
    expect(coachAt(started(), old).plateau('Squat', TODAY)).toBe(0);
    const mine = here(imp(6, { Squat: [{ w: 100, r: 5, e: 8 }] }));
    expect(coachAt(started(), { ...old, ...mine }).plateau('Squat', TODAY)).toBe(5);
  });
  test('sets logged here do move the Home max and its change', () => {
    const c = coachAt({ ...started(), maxSrc: 'tested', maxAt: '2026-11-20' }, { s: { date: TODAY, s: 'A', ex: { Squat: [{ w: 200, r: 3, e: 8 }] } } });
    const b = bentoModel(c);
    expect(b.maxes[0]).toMatchObject({ max: 205, delta: 5 });
    expect(b.totalDelta).toBe(5);
  });
});

test('setup: imported and typed maxes both follow the kg / lb switch', async () => {
  globalThis.__kinbarNoSetup = false;
  await open(null);
  const press = (id) => fireEvent.press(screen.getByTestId(id));
  const units = async (u) => {
    while (!screen.queryByTestId('setup-unit-kg')) await press('setup-back');
    await press(`setup-unit-${u}`);
    await press('setup-next');
  };
  await press('setup-kind-off');
  await press('setup-next');
  await press('setup-next');
  await setLift('Deadlift', 240);
  await press('setup-import');
  files.pickText.mockResolvedValue({ name: 'h.csv', text: 'title,start_time,end_time,exercise_title,set_index,set_type,weight_kg,reps,rpe\nDay,"28 Nov 2026, 17:29","28 Nov 2026, 18:29",Squat (Barbell),0,normal,200,1,10' });
  await press('impx-hevy');
  await fireEvent.press(await screen.findByTestId('impx-go'));
  expect(liftText('Squat')).toBe('200');
  await units('lb');
  expect(liftText('Squat')).toBe('441');
  expect(liftText('Deadlift')).toBe('529');
  await units('kg');
  expect(liftText('Squat')).toBe('200');
  expect(liftText('Deadlift')).toBe('240');
});

test('deload button on a % lift: a typed weight doesn’t hide it, and off / on gives the same numbers', async () => {
  await open(started(), here(imp(6, { Squat: [{ w: 150, r: 5, e: 8 }] })));
  await fireEvent.press(screen.getByTestId('hero-start'));
  await fireEvent.press(screen.getByTestId('feel-start'));
  await act(async () => { jest.advanceTimersByTime(4000); });
  const w = (k = 0) => +screen.getByTestId(`cell-w-0-${k}`).props.accessibilityLabel.match(/([0-9.]+)$/)[1];
  const full = w();
  await fireEvent.press(screen.getByTestId('cell-w-0-0'));
  await fireEvent.press(screen.getByTestId('key-plus'));
  expect(w()).toBeGreaterThan(full);
  await fireEvent.press(screen.getByTestId('lnote-0-btn')); // Deload today
  const low = w();
  expect(low / full).toBeCloseTo(0.6, 1);
  await fireEvent.press(screen.getByTestId('tick-0-0'));
  await act(async () => { jest.advanceTimersByTime(2000); });
  await fireEvent.press(screen.getByTestId('lname-0')); // off again in the lift's how-to
  await fireEvent.press(screen.getByTestId('undo-deload'));
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(w(1)).toBe(full);
  await fireEvent.press(screen.getByTestId('toast-action')); // Undo
  expect(w(1)).toBe(low);
});

test('number pad: a tap outside closes it, nothing is logged and the number stays', async () => {
  const store = await open(started());
  await fireEvent.press(screen.getByTestId('hero-start'));
  await fireEvent.press(screen.getByTestId('feel-start'));
  await act(async () => { jest.advanceTimersByTime(4000); });
  for (const away of ['focus-away', 'key-close']) {
    await fireEvent.press(screen.getByTestId('cell-w-0-0'));
    await fireEvent.press(screen.getByTestId('key-7'));
    expect(screen.getByTestId('keypad')).toBeTruthy();
    await fireEvent.press(screen.getByTestId(away));
    expect(screen.queryByTestId('keypad')).toBeNull();
  }
  await act(async () => { jest.advanceTimersByTime(2000); });
  expect(Object.values(store.get().sessions).every((d) => !Object.keys(d.ex || {}).length)).toBe(true);
});
