import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { createCoach } from '../src/coach';
import { CATS, allExercises, catalog, classify } from '../src/program/exercises';
import { renameDayPatch, renamePlanPatch } from '../src/program/logic';
import { resetRestTimer } from '../src/workout/appRest';

const T0 = new Date(2026, 11, 2, 18, 0).getTime();
const MINE = {
  profile: {
    start: '2026-11-30',
    unit: 'lb',
    program: { name: 'Mine', periodize: false, days: [{ k: 'a', n: 'Day A', c: '#d8342c', ex: [{ n: 'Bench press', sets: 3, reps: '8' }] }] },
  },
  sessions: {},
};
const PPL = { profile: { start: '2026-11-30', unit: 'lb' }, sessions: {} };

function memStorage(initial = {}) {
  const mem = new Map(Object.entries(initial));
  return { mem, getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}
async function openProgram(initial) {
  const storage = memStorage({ [STORAGE_KEY]: JSON.stringify(initial) });
  const store = createStore({ storage, now: () => Date.now() });
  await render(<App store={store} />);
  await fireEvent.press(await screen.findByTestId('tab-Workout'));
  await fireEvent.press(await screen.findByTestId('wk-seg-programs'));
  await fireEvent.press(await screen.findByTestId('wk-p-edit'));
  await screen.findByTestId('day-title'); // the program opens on its up-next day
  // The page opens simple (2026-12-04); these tests cover the full view under Advanced.
  await fireEvent.press(screen.getByTestId('program-menu'));
  await fireEvent.press(screen.getByTestId('program-advanced'));
  await screen.findByTestId('program-head');
  return store;
}
const press = async (id) => {
  await fireEvent.press(screen.getByTestId(id));
  await act(async () => {});
};
const leave = async (id, text) => {
  await fireEvent.changeText(screen.getByTestId(id), text);
  await fireEvent(screen.getByTestId(id), 'endEditing', { nativeEvent: { text } });
  await act(async () => {});
};

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
});
afterEach(() => {
  jest.useRealTimers();
});

describe('Exercise catalog', () => {
  const coach = createCoach({ now: () => T0, data: { profile: null, sessions: {} }, view: { date: '2026-12-02', k: null } });

  test('every known exercise lands in Upper body, Lower body or Core, in a listed group', () => {
    const all = allExercises(coach);
    expect(all.length).toBeGreaterThan(70);
    for (const n of all) {
      const c = classify(n);
      expect(CATS.find((x) => x.id === c.cat).groups).toContain(c.group);
    }
  });

  test('sorting is sensible', () => {
    const at = (n) => classify(n);
    expect(at('Bench press')).toEqual({ cat: 'upper', group: 'Chest' });
    expect(at('Lat pulldown')).toEqual({ cat: 'upper', group: 'Back' });
    expect(at('Overhead press')).toEqual({ cat: 'upper', group: 'Shoulders' });
    expect(at('Reverse pec deck')).toEqual({ cat: 'upper', group: 'Shoulders' });
    expect(at('Hammer curl')).toEqual({ cat: 'upper', group: 'Arms' });
    expect(at('Back squat')).toEqual({ cat: 'lower', group: 'Quads' });
    expect(at('Bulgarian split squat (each leg)')).toEqual({ cat: 'lower', group: 'Quads' });
    expect(at('Leg curl')).toEqual({ cat: 'lower', group: 'Hamstrings & glutes' });
    expect(at('Nordic curl')).toEqual({ cat: 'lower', group: 'Hamstrings & glutes' });
    expect(at('Romanian deadlift')).toEqual({ cat: 'lower', group: 'Hamstrings & glutes' });
    expect(at('Seated calf raise')).toEqual({ cat: 'lower', group: 'Calves' });
    expect(at('Hanging leg raise')).toEqual({ cat: 'core', group: 'Core' });
    expect(at('Plank')).toEqual({ cat: 'core', group: 'Core' });
  });

  test('categories count their exercises; search finds across all; a lift already in the plan is listed', () => {
    const cg = catalog(coach, ['Zercher squat']);
    expect(cg.cats.map((c) => c.label)).toEqual(['Upper body', 'Lower body', 'Core']);
    expect(cg.cats.reduce((a, c) => a + c.count, 0)).toBe(cg.all.length);
    expect(cg.groups('lower').map((g) => g.name)).toEqual(['Quads', 'Hamstrings & glutes', 'Calves']);
    expect(cg.groups('lower')[0].items.map((x) => x.n)).toContain('Zercher squat');
    expect(cg.search('curl').map((x) => x.n)).toEqual(expect.arrayContaining(['Barbell curl', 'Leg curl']));
    expect(cg.search('')).toEqual([]);
  });

  test('renaming changes only the name: the PPL plan stays the PPL plan', () => {
    const c = createCoach({ now: () => T0, data: PPL, view: { date: '2026-12-02', k: null } });
    const p = renamePlanPatch(c, '  My PPL  ').program;
    expect(p).toMatchObject({ name: 'My PPL', ppl: true, periodize: true });
    expect(renameDayPatch(c, 0, 'Chest day').program.days[0]).toMatchObject({ k: 'pushA', n: 'Chest day' });
    expect(renameDayPatch(c, 0, '   ')).toBeNull();
    expect(renamePlanPatch(c, '')).toBeNull();
  });
});

describe('Program tab: picker and renaming', () => {
  test('add an exercise: Upper body → Back → Lat pulldown; change one by search', async () => {
    const store = await openProgram(MINE);
    const ex = () => store.get().profile.program.blocks[0].days.a.map((e) => e.n);
    await press('bex-add-0');
    expect(screen.getByTestId('pick-cat-upper')).toBeTruthy();
    expect(screen.getByTestId('pick-cat-lower')).toBeTruthy();
    expect(screen.getByTestId('pick-cat-core')).toBeTruthy();
    await press('pick-cat-upper');
    expect(screen.getByTestId('pick-group-Back')).toBeTruthy();
    await press('pick-ex-Lat pulldown');
    expect(ex()).toEqual(['Bench press', 'Lat pulldown']);

    await press('bex-n-0-0'); // change Bench press
    await fireEvent.changeText(screen.getByTestId('pick-search'), 'incline db');
    await press('pick-ex-Incline DB press');
    expect(ex()).toEqual(['Incline DB press', 'Lat pulldown']);

    await press('bex-add-0'); // core, then back out and pick lower
    await press('pick-cat-core');
    await press('pick-back');
    await press('pick-cat-lower');
    await press('pick-ex-Back squat');
    expect(ex()).toEqual(['Incline DB press', 'Lat pulldown', 'Back squat']);

    await press('bex-add-0'); // your own name
    await fireEvent.changeText(screen.getByTestId('pick-custom'), 'Zercher squat');
    await press('pick-custom-go');
    expect(ex()[3]).toBe('Zercher squat');
  });

  test('rename the plan and a day with the pencil', async () => {
    const store = await openProgram(MINE);
    await press('program-name');
    await leave('program-name-field', 'Summer cut');
    expect(store.get().profile.program.name).toBe('Summer cut');
    expect(screen.getByTestId('program-name')).toBeTruthy(); // back to the name with a pencil
    await press('pday-name-0');
    await leave('pday-name-0-field', 'Chest & back');
    expect(store.get().profile.program.days[0].n).toBe('Chest & back');
    await press('bday-name-0');
    await leave('bday-name-0-field', 'Upper');
    expect(store.get().profile.program.days[0].n).toBe('Upper');
  });

  test('the PPL plan: rename keeps the 15-week plan; the old editor uses the picker too', async () => {
    const store = await openProgram(PPL);
    await press('program-name');
    await leave('program-name-field', 'Nheil PPL');
    expect(store.get().profile.program).toMatchObject({ name: 'Nheil PPL', ppl: true });
    expect(screen.getByTestId('program-week')).toBeTruthy(); // still the 15-week header
    await press('edit-addex-0');
    await press('pick-cat-upper');
    await press('pick-ex-Cable fly');
    expect(store.get().profile.program.days[0].ex.map((e) => e.n)).toContain('Cable fly');
  });
});
