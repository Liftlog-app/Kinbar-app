import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { createCoach } from '../src/coach';
import { changeChips, edits, editProgram, headModel, programSwapPatch, switchPatch, timelineModel, weekViewModel } from '../src/program/logic';
import { resetRestTimer } from '../src/workout/appRest';

const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026
const PPL = { profile: { start: '2026-11-16', unit: 'lb' }, sessions: {} }; // week 3 of 15
const MINE = {
  profile: {
    start: '2026-11-30',
    unit: 'lb',
    program: { name: 'Mine', periodize: false, days: [{ k: 'a', n: 'Day A', c: '#d8342c', ex: [{ n: 'Bench press', sets: 3, reps: '8' }, { n: 'Barbell row', sets: 3, reps: '10' }] }] },
  },
  sessions: {},
};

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
const coachWith = (data) => createCoach({ now: () => T0, data, view: { date: '2026-12-02', k: null } });
const leave = async (id, text) => {
  await fireEvent.changeText(screen.getByTestId(id), text);
  await fireEvent(screen.getByTestId(id), 'endEditing', { nativeEvent: { text } });
};

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
});
afterEach(() => {
  jest.useRealTimers();
});

describe('S10 Program logic (same rules as the HTML app)', () => {
  test('15-week plan: header, timeline and a week with what changes next week', () => {
    const c = coachWith(PPL);
    const h = headModel(c);
    expect(h).toMatchObject({ per: true, now: 3, eyebrow: 'Hypertrophy block', meta: '0 of 6 workouts done this week', next: 'Deload in 2 weeks' });
    const tl = timelineModel(c, 4);
    expect(tl.map((g) => g.weeks.map((w) => w.w))).toEqual([[1, 2, 3, 4, 5], [6, 7, 8, 9, 10], [11, 12, 13, 14, 15]]);
    expect(tl[0].weeks[2]).toMatchObject({ now: true, sub: 'Now' });
    expect(tl[0].weeks[4].sub).toBe('Deload');
    expect(tl[0].weeks[3].sel).toBe(true);
    const w4 = weekViewModel(c, 4);
    expect(w4.title).toBe('Week 4 · Hypertrophy');
    expect(w4.tag).toBe('Next week');
    expect(w4.banner.text).toBe('Next week: Deload');
    expect(w4.days).toHaveLength(6);
    expect(w4.days[0].rows.some((r) => r.chips.length)).toBe(true); // deload changes sets
  });

  test('change chips', () => {
    expect(changeChips({ n: 'A', sets: 3, reps: '8', rpe: 8 }, [{ n: 'A', sets: 4, reps: '6', rpe: 9 }])).toEqual([
      { dir: 'up', text: 'Sets 3 → 4' },
      { dir: '', text: 'Reps 8 → 6' },
      { dir: 'up', text: 'RPE 8 → 9' },
    ]);
    expect(changeChips({ n: 'A', sets: 3, reps: '8' }, [])).toEqual([{ dir: 'out', text: 'Not in next week' }]);
  });

  test('swaps on the PPL plan go to profile.swaps; editing turns it into a custom copy that keeps them', () => {
    const c = coachWith(PPL);
    const row = weekViewModel(c, 3).days[0].rows[0];
    expect(programSwapPatch(c, 0, row.x, 0, 'DB bench press')).toEqual({ swaps: { 'pushA|Bench press': 'DB bench press' } });
    const c2 = coachWith({ ...PPL, profile: { ...PPL.profile, swaps: { 'pushA|Bench press': 'DB bench press' } } });
    const patch = editProgram(c2, (p) => { p.days[0].ex[0].sets = 5; });
    expect(patch.swaps).toEqual({});
    expect(patch.program.ppl).toBe(false);
    expect(patch.program.name).toBe('Push Pull Legs (custom) · 15-week blocks');
    expect(patch.program.days[0].ex[0]).toMatchObject({ n: 'DB bench press', sets: 5 });
  });

  test('editor rules: names, sets 1–10, reps need a number; add, move, remove', () => {
    const c = coachWith(MINE);
    expect(edits.field(c, 0, 0, 'sets', '0')).toBeNull();
    expect(edits.field(c, 0, 0, 'sets', '12').program.days[0].ex[0].sets).toBe(10);
    expect(edits.field(c, 0, 0, 'reps', 'lots')).toBeNull();
    expect(edits.field(c, 0, 0, 'reps', '6–8').program.days[0].ex[0].reps).toBe('6–8');
    expect(edits.field(c, 0, 0, 'n', '   ')).toBeNull();
    expect(edits.move(c, 0, 1, -1).program.days[0].ex.map((e) => e.n)).toEqual(['Barbell row', 'Bench press']);
    expect(edits.removeEx(c, 0, 0).program.days[0].ex.map((e) => e.n)).toEqual(['Barbell row']);
    expect(edits.addEx(c, 0).program.days[0].ex[2]).toEqual({ n: 'New exercise', sets: 3, reps: '8–12' });
    const add = edits.addDay(c).program.days[1];
    expect(add).toMatchObject({ n: 'Day 2', c: '#2a63d4', ex: [] });
    expect(add.k).toMatch(/^d/);
    expect(edits.removeDay(c, 0).program.days).toEqual([]);
    expect(edits.dayName(c, 0, 'Push').program.days[0].n).toBe('Push');
    expect(c.prog().days[0].ex[0].n).toBe('Bench press'); // never changed in place
  });

  test('switching to a preset', () => {
    const p = switchPatch(coachWith(MINE), 'ul');
    expect(p.swaps).toEqual({});
    expect(p.program).toMatchObject({ name: 'Upper / Lower', preset: 'ul' });
  });
});

describe('S10 Program screen', () => {
  test('PPL: header, pick a week on the timeline, swap from a day', async () => {
    const store = await openProgram(PPL);
    expect(screen.getByTestId('program-week').props.children.join('')).toBe('Week 3 of 15');
    expect(screen.getByTestId('program-week-title').props.children).toBe('Week 3 · Hypertrophy');
    await fireEvent.press(screen.getByTestId('week-5'));
    expect(screen.getByTestId('program-week-title').props.children).toBe('Week 5 · Hypertrophy deload');
    await fireEvent.press(screen.getByTestId('pswap-0-0'));
    await fireEvent.press(screen.getByTestId('swap-opt-DB bench press'));
    await fireEvent.press(screen.getByTestId('swap-go'));
    await act(async () => {});
    expect(store.get().profile.swaps).toEqual({ 'pushA|Bench press': 'DB bench press' });
  });

  test('End week from the Program tab moves the plan on', async () => {
    const store = await openProgram(PPL);
    await fireEvent.press(screen.getByTestId('program-end-week'));
    await fireEvent.press(screen.getByTestId('program-end-week'));
    await act(async () => {});
    expect(store.get().profile.endW).toEqual([3]);
    expect(screen.getByTestId('program-week').props.children.join('')).toBe('Week 4 of 15');
    await fireEvent.press(screen.getByTestId('program-undo-week'));
    await act(async () => {});
    expect(store.get().profile.endW).toEqual([]);
  });

  test('custom program opens in the Builder: edit sets, add an exercise, move it up, remove a day (tap twice)', async () => {
    const store = await openProgram(MINE);
    expect(screen.getByTestId('program-meta').props.children).toBe('1 day a week · same sets and reps every week');
    await leave('bex-sets-0-0', '5');
    await act(async () => {});
    const p = () => store.get().profile.program;
    expect(p().days[0].ex[0].sets).toBe(5); // the old shape stays valid
    expect(p().v).toBe(2); // first edit migrated it
    expect(p().blocks[0].days.a[0]).toEqual({ n: 'Bench press', sets: 5, reps: '8' });
    await fireEvent.press(screen.getByTestId('bex-add-0'));
    await fireEvent.press(screen.getByTestId('pick-cat-upper'));
    await fireEvent.press(screen.getByTestId('pick-ex-Face pull'));
    await act(async () => {});
    expect(p().days[0].ex).toHaveLength(3);
    expect(p().days[0].ex[2].n).toBe('Face pull');
    await fireEvent.press(screen.getByTestId('bex-up-0-2'));
    await act(async () => {});
    expect(p().days[0].ex[1].n).toBe('Face pull');
    await fireEvent.press(screen.getByTestId('bday-del-0'));
    expect(p().days).toHaveLength(1);
    await fireEvent.press(screen.getByTestId('bday-del-0'));
    await act(async () => {});
    expect(p().days).toHaveLength(0);
    expect(p().blocks[0].days).toEqual({});
  });

  test('switch to a preset (tap twice)', async () => {
    const store = await openProgram(MINE);
    await fireEvent.press(screen.getByTestId('preset-fb'));
    await fireEvent.press(screen.getByTestId('preset-switch'));
    expect(store.get().profile.program.name).toBe('Mine');
    await fireEvent.press(screen.getByTestId('preset-switch'));
    await act(async () => {});
    expect(store.get().profile.program.name).toBe('Full Body');
    expect(screen.getByTestId('program-flash').props.children).toBe('Program switched.');
  });
});
