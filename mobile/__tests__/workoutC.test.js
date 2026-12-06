import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { createCoach } from '../src/coach';
import { cardModel, raceTotals, swapOptions, swapPatch, warmList } from '../src/workout/logic';
import { PHOTO_FILES } from '../src/workout/photoFiles';
import { resetRestTimer } from '../src/workout/appRest';

const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026, 6 pm local
const ID = '2026-12-02_pushA';
// Last Push A a week ago: bench 185 × 8 for three sets.
const lastWeek = {
  '2026-11-25_pushA': { date: '2026-11-25', s: 'pushA', W: 1, ex: { 'Bench press': [{ w: 185, r: 8 }, { w: 185, r: 8 }, { w: 185, r: 7 }] }, updated: 1 },
};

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
const coachWith = (data) => createCoach({ now: () => T0, data, view: { date: '2026-12-02', k: 'pushA' } });

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
});
afterEach(() => {
  jest.useRealTimers();
});

describe('S7 logic', () => {
  test('warm-ups ramp from the bar to the work weight with plates', () => {
    const c = coachWith({ profile: null, sessions: {} });
    const w = warmList(c, { n: 'Bench press', sets: 3, reps: '8' }, 185, ID);
    expect(w.work).toBe(185);
    expect(w.sets.map((s) => [s.w, s.r, s.bar])).toEqual([[45, 10, true], [75, 5, false], [110, 3, false], [150, 2, false]]);
    expect(w.sets[1].plates).toBe('10 + 5 per side');
    expect(warmList(c, { n: 'DB fly', sets: 3, reps: '12' }, 40, ID)).toBeNull(); // not a barbell lift
    expect(warmList(c, { n: 'Bench press', sets: 3, reps: '8' }, 50, ID)).toBeNull(); // too light
  });

  test('the card shows warm-ups only before the first set, and the ghost from last time', () => {
    const c = coachWith({ profile: null, sessions: lastWeek });
    const x = c.curPlan().find((z) => z.n === 'Bench press');
    const before = cardModel(c, x, 0, ID, null, []);
    expect(before.warm.work).toBe(before.suggestion.w);
    expect(before.ghostLabel).toBeTruthy();
    expect(before.rows[0].ghost).toMatchObject({ cls: '' }); // not logged yet: hidden
    const after = cardModel(c, x, 0, ID, null, [{ w: '190', r: '8' }, { w: '185', r: '8' }, { w: '175', r: '7' }]);
    expect(after.warm).toBeNull();
    expect(after.rows.slice(0, 3).map((r) => r.ghost.cls)).toEqual(['win', 'tie', 'lose']);
    expect(after.rows[3].ghost).toBeNull(); // no 4th set last time
    expect(after.rows[0].ghost.txt).toBe('▲ Beat 185 × 8');
    expect(raceTotals([after])).toEqual({ win: 1, tie: 1, lose: 1 });
    expect(raceTotals([before])).toBeNull();
  });

  test('swaps: the PPL plan keeps them in profile.swaps; Back to removes it', () => {
    const c = coachWith({ profile: null, sessions: {} });
    const x = c.curPlan().find((z) => z.n === 'Bench press');
    const opts = swapOptions(c, x);
    expect(opts.length).toBeGreaterThan(2);
    expect(opts.some((o) => o.n === 'Bench press')).toBe(false);
    expect(opts.find((o) => o.n === 'DB bench press').equip).toBe('Dumbbells');
    expect(swapPatch(c, 'pushA', x, 'DB bench press')).toEqual({ swaps: { 'pushA|Bench press': 'DB bench press' } });
    const c2 = coachWith({ profile: { swaps: { 'pushA|Bench press': 'DB bench press' } }, sessions: {} });
    const x2 = c2.curPlan().find((z) => z.n === 'DB bench press');
    expect(x2.orig).toBe('Bench press');
    expect(swapPatch(c2, 'pushA', x2, 'Bench press')).toEqual({ swaps: {} });
  });

  test('swaps in a custom program edit the program', () => {
    const program = { name: 'Mine', days: [{ k: 'd1', n: 'Day 1', c: '#d8342c', ex: [{ n: 'Bench press', sets: 3, reps: '8' }] }] };
    const c = createCoach({ now: () => T0, data: { profile: { program }, sessions: {} }, view: { date: '2026-12-02', k: 'd1' } });
    const x = c.curPlan()[0];
    const patch = swapPatch(c, 'd1', x, 'Floor press');
    expect(patch.program.days[0].ex[0].n).toBe('Floor press');
    expect(program.days[0].ex[0].n).toBe('Bench press'); // not changed in place
  });

  test('every exercise with a photo id has its start and end photo bundled', () => {
    const c = coachWith({ profile: null, sessions: {} });
    for (const id of new Set(Object.values(c.PHOTOS))) {
      expect(PHOTO_FILES[id]).toHaveLength(2);
    }
    expect(() => execFileSync('node', [path.join(__dirname, '..', 'scripts', 'sync-photos.js'), '--check'])).not.toThrow();
    expect(fs.existsSync(path.join(__dirname, '..', 'assets', 'ex', 'Barbell_Bench_Press_-_Medium_Grip-0.jpg'))).toBe(true);
  });
});

describe('S7 Workout screen', () => {
  test('warm-up list opens, ticks off, and disappears after the first work set', async () => {
    await openWorkout({ profile: null, sessions: lastWeek });
    await fireEvent.press(screen.getByTestId('day-pick')); // the day picker opens from the title
    await fireEvent.press(screen.getByTestId('day-pushA')); // Push A is done this week, so pick it
    await fireEvent.press(screen.getByTestId('warm-0-toggle'));
    const first = screen.getByTestId('warm-0-0');
    expect(first.props.accessibilityState.checked).toBe(false);
    await fireEvent.press(first);
    expect(screen.getByTestId('warm-0-0').props.accessibilityState.checked).toBe(true);
    expect(screen.getByText(/Load: /)).toBeTruthy();
    await type('w-0-0', '170');
    await type('r-0-0', '8');
    expect(screen.queryByTestId('warm-0')).toBeNull();
  });

  test('ghost race against last week', async () => {
    await openWorkout({ profile: null, sessions: lastWeek });
    await fireEvent.press(screen.getByTestId('day-pick')); // the day picker opens from the title
    await fireEvent.press(screen.getByTestId('day-pushA'));
    expect(screen.queryByTestId('ghost-race')).toBeNull();
    await type('w-0-0', '195');
    await type('r-0-0', '8');
    expect(screen.getByTestId('ghost-0-0').props.children).toBe('▲ Beat 185 × 8');
    await type('w-0-1', '185');
    await type('r-0-1', '6');
    expect(screen.getByTestId('ghost-0-1').props.children).toBe('▼ Behind 185 × 8');
    expect(screen.getByTestId('ghost-race').props.children.join('')).toBe('Ghost race: 1 won · 0 tied · 1 behind');
  });

  test('swap bench press for DB bench press, typed sets follow, then swap back', async () => {
    const store = await openWorkout();
    expect(screen.queryByTestId('photo-0')).toBeNull(); // no photos in the workout (Nheil, 2026-12-03)
    await type('r-0-0', '8');
    await fireEvent.press(screen.getByTestId('swap-0'));
    expect(screen.getByTestId('swap-sheet').props.visible).toBe(true);
    await fireEvent.press(screen.getByTestId('swap-opt-DB bench press'));
    expect(screen.getByTestId('swap-new').props.children.join('')).toBe('New: DB bench press');
    await fireEvent.press(screen.getByTestId('swap-go'));
    await act(async () => {});
    expect(store.get().profile.swaps).toEqual({ 'pushA|Bench press': 'DB bench press' });
    expect(screen.getAllByText('DB bench press').length).toBeGreaterThan(0);
    expect(screen.getByTestId('r-0-0').props.value).toBe('8');
    expect(screen.getByText(/swapped from Bench press/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('swap-0'));
    await fireEvent.press(screen.getByTestId('swap-reset'));
    await act(async () => {});
    expect(store.get().profile.swaps).toEqual({});
  });

  test('a custom name works too', async () => {
    const store = await openWorkout();
    await fireEvent.press(screen.getByTestId('swap-1'));
    await fireEvent.changeText(screen.getByTestId('swap-custom'), '  Spoto press  ');
    await fireEvent.press(screen.getByTestId('swap-go'));
    await act(async () => {});
    const sw = store.get().profile.swaps;
    expect(Object.values(sw)).toEqual(['Spoto press']);
  });
});
