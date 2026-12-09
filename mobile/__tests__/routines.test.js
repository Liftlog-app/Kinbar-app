import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { createCoach } from '../src/coach';
import { addLifts, addRoutine, keepRoutine, listRoutines, routineKey, routinesModel, whenText } from '../src/routines/logic';

// "How do you feel today?" opens at Start once a day (launch look): skip it.
const skipFeel = async () => {
  const s = screen.queryByTestId('feel-skip');
  if (s) await fireEvent.press(s);
};


// Workout tab: Routines | Programs and routine mode (Nheil, 2026-12-04).
const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026, 6 pm local

function memStorage(initial = {}) {
  const mem = new Map(Object.entries(initial));
  return { mem, getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}
async function openApp(initial) {
  const storage = memStorage(initial ? { [STORAGE_KEY]: JSON.stringify(initial) } : {});
  const store = createStore({ storage, now: () => Date.now() });
  await render(<App store={store} />);
  await fireEvent.press(await screen.findByTestId('tab-Workout'));
  await screen.findByTestId('wk-home');
  return store;
}
const press = (id) => fireEvent.press(screen.getByTestId(id));
const advance = (ms) => act(async () => {
  jest.advanceTimersByTime(ms);
});

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
});
afterEach(() => {
  jest.useRealTimers();
});

const ROUTINE = (id, name, ex, extra) => ({ id, name, at: T0, ex: ex.map((n) => ({ n, sets: 3, reps: '8–12' })), ...extra });
const set = (w, r) => ({ w, r, e: 8, t: T0 });

describe('routines logic', () => {
  test('the least recently done routine is suggested; never done counts as oldest', () => {
    const data = {
      profile: { routines: [ROUTINE('a', 'Arms', ['Barbell curl']), ROUTINE('b', 'Back', ['Pull-up']), ROUTINE('c', 'Core', ['Plank'])] },
      sessions: {
        '2026-12-01_r-a': { date: '2026-12-01', s: 'r-a', dn: 'Arms', ex: { 'Barbell curl': [set(60, 10)] } },
        '2026-11-20_r-b': { date: '2026-11-20', s: 'r-b', dn: 'Back', ex: { 'Pull-up': [set(0, 8)] } },
      },
    };
    const m = routinesModel(data, '2026-12-02');
    expect(m.find((r) => r.suggested).id).toBe('c');
    expect(m.find((r) => r.id === 'a').last).toBe('2026-12-01');
    expect(whenText('2026-12-01', '2026-12-02')).toBe('yesterday');
    expect(whenText('2026-11-20', '2026-12-02')).toBe('20 Nov');
  });

  test('an empty workout is temp until kept; adding the same lift twice adds it once', () => {
    let data = { profile: {}, sessions: {} };
    const { patch, routine } = addRoutine(data, { name: 'Quick workout', temp: true });
    data = { ...data, profile: { ...data.profile, ...patch } };
    expect(listRoutines(data)).toEqual([]);
    data = { ...data, profile: { ...data.profile, ...addLifts(data, routine.id, ['Squat', 'Squat', 'Leg press']) } };
    expect(data.profile.routines[0].ex).toEqual([
      { n: 'Squat', sets: 3, reps: '8–12' },
      { n: 'Leg press', sets: 3, reps: '8–12' },
    ]);
    data = { ...data, profile: { ...data.profile, ...keepRoutine(data, routine.id, '  Legs  ') } };
    expect(listRoutines(data).map((r) => r.name)).toEqual(['Legs']);
  });

  test('the coach plans a routine from its lifts, names its sessions, and leaves program weeks alone', () => {
    const data = {
      profile: { routines: [ROUTINE('a', 'Arms', ['Barbell curl', 'Triceps pushdown'])] },
      sessions: { '2026-12-02_r-a': { date: '2026-12-02', s: 'r-a', dn: 'Arms', ex: { 'Barbell curl': [set(60, 10)] } } },
    };
    const coach = createCoach({ data, now: () => T0, view: { date: '2026-12-02', k: routineKey('a'), W: null } });
    expect(coach.curPlan().map((x) => x.n)).toEqual(['Barbell curl', 'Triceps pushdown']);
    expect(coach.vid()).toBe('2026-12-02_r-a');
    expect(coach.sessionDoc({ 'Barbell curl': [set(65, 8)] })[1]).toMatchObject({ s: 'r-a', dn: 'Arms' });
    // A routine session isn't a program day: nextDay still points into the program.
    expect(coach.prog().days.some((d) => d.k === coach.nextDay())).toBe(true);
    expect(coach.weekDone(coach.curW())).toBe(false);
  });
});

describe('Workout tab home', () => {
  test('a new user lands on Programs with the active plan, its week and Up next', async () => {
    await openApp();
    expect(screen.getByTestId('wk-seg-programs').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('wk-p-name')).toBeTruthy();
    expect(screen.getByTestId('wk-p-next').props.children).toBe('Push A');
    expect(screen.queryByTestId('day-title')).toBeNull(); // the list, not a workout
  });

  test('Start on the program begins that day straight away; back keeps it running', async () => {
    const store = await openApp();
    await press('wk-p-start');
    await skipFeel();
    expect(store.get().sessions['2026-12-02_pushA']).toMatchObject({ live: true, s: 'pushA' });
    expect(screen.getByTestId('focus')).toBeTruthy();
    await advance(2500);
    await press('focus-exit');
    expect(screen.getByTestId('day-title').props.children).toBe('Push A');
    await press('wk-back');
    expect(screen.getByTestId('wk-live')).toBeTruthy(); // "Back to Push A"
    await press('wk-live');
    expect(screen.getByTestId('focus')).toBeTruthy();
    expect(store.get().sessions['2026-12-02_pushA'].live).toBe(true);
  });

  test('Program no longer lives in More; it opens from Programs on its up-next day', async () => {
    await openApp();
    await press('wk-p-edit');
    expect((await screen.findByTestId('day-title')).props.children).toBe('Push A');
    await press('program-menu');
    await press('program-plans');
    expect(await screen.findByTestId('screen-Program')).toBeTruthy();
    expect(screen.getByTestId('back-Workout')).toBeTruthy();
  });
});

describe('Build my own routine', () => {
  test('New routine → pick several lifts at once → name it → start it like any workout', async () => {
    const store = await openApp();
    await press('wk-seg-routines');
    await press('wk-r-new');
    // The picker opens straight away, in multi-select mode.
    expect(screen.getByTestId('pick-add').props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.changeText(screen.getByTestId('pick-search'), 'barbell curl');
    await press('pick-ex-Barbell curl');
    await fireEvent.changeText(screen.getByTestId('pick-search'), 'pushdown');
    await press('pick-ex-Triceps pushdown');
    await press('pick-add');
    const r = store.get().profile.routines[0];
    expect(r.ex.map((e) => e.n)).toEqual(['Barbell curl', 'Triceps pushdown']);
    expect(r.ex[0]).toMatchObject({ sets: 3, reps: '8–12' });

    await fireEvent.changeText(screen.getByTestId('wk-r-name'), 'Arms');
    await fireEvent(screen.getByTestId('wk-r-name'), 'blur');
    expect(store.get().profile.routines[0].name).toBe('Arms');

    // Sets for one lift, from its sheet.
    await press('wk-r-lift-0');
    await press('wk-r-sets-up');
    expect(store.get().profile.routines[0].ex[0].sets).toBe(4);

    await press('wk-r-start');

    await skipFeel();
    const id = `2026-12-02_r-${r.id}`;
    expect(store.get().sessions[id]).toMatchObject({ live: true, s: `r-${r.id}`, dn: 'Arms' });
    await advance(2500);
    await fireEvent.changeText(screen.getByTestId('w-0-0'), '60');
    await fireEvent.changeText(screen.getByTestId('r-0-0'), '10');
    await press('end-top');
    await press('end-top');
    expect(store.get().sessions[id + '_2']).toMatchObject({ live: false, ex: { 'Barbell curl': [expect.objectContaining({ w: 60, r: 10 })] } });
    // A routine has no weeks and no day picker.
    expect(screen.getByTestId('week-line').props.children).toBe('Routine · last done today');
    expect(screen.queryByTestId('wk-save-sheet')).toBeNull(); // a saved routine isn't asked again
    // Repeat it any time (Nheil, 2026-12-09): ready again at once, nothing logged.
    await press('finish-done');
    expect(screen.getByTestId('start')).toBeTruthy();
    expect(screen.queryByTestId('start-again')).toBeNull();
    await press('start');
    await skipFeel();
    await advance(2500);
    expect(screen.getByTestId('w-0-0').props.value).toBe('');
    expect(store.get().sessions[id]).toMatchObject({ live: true, ex: {} });
    expect(store.get().sessions[id + '_2'].ex['Barbell curl'][0]).toMatchObject({ w: 60, r: 10 }); // first run kept
    await press('end-top');
    await press('end-top');
    expect(store.get().sessions[id]).toBeUndefined(); // nothing logged, nothing saved
    await press('wk-back');
    expect(screen.getByTestId(`wk-r-${r.id}`)).toBeTruthy();
  });

  test('Empty workout → pick lifts → finish → Save as a routine', async () => {
    const store = await openApp();
    await press('wk-seg-routines');
    await press('wk-r-empty');
    await fireEvent.changeText(screen.getByTestId('pick-search'), 'back squat');
    await press('pick-ex-Back squat');
    await press('pick-add');
    expect(listRoutines(store.get())).toEqual([]); // not in the list until kept
    await press('wk-r-start');
    await skipFeel();
    await advance(2500);
    await fireEvent.changeText(screen.getByTestId('w-0-0'), '225');
    await fireEvent.changeText(screen.getByTestId('r-0-0'), '5');
    await press('end-top');
    await press('end-top');
    expect(screen.getByTestId('finish-view')).toBeTruthy(); // the summary first
    await press('finish-done');
    expect(screen.getByTestId('wk-save-sheet')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('wk-save-name'), 'Leg day');
    await press('wk-save-routine');
    expect(listRoutines(store.get()).map((r) => r.name)).toEqual(['Leg day']);
  });

  test('Empty workout with Not now: the workout stays in history, no routine is kept', async () => {
    const store = await openApp();
    await press('wk-seg-routines');
    await press('wk-r-empty');
    await fireEvent.changeText(screen.getByTestId('pick-search'), 'back squat');
    await press('pick-ex-Back squat');
    await press('pick-add');
    await press('wk-r-start');
    await skipFeel();
    await advance(2500);
    await fireEvent.changeText(screen.getByTestId('w-0-0'), '225');
    await fireEvent.changeText(screen.getByTestId('r-0-0'), '5');
    await press('end-top');
    await press('end-top');
    await press('finish-done');
    await press('wk-discard-routine');
    const d = store.get();
    expect(d.profile.routines).toEqual([]);
    expect(Object.values(d.sessions).some((s) => s.dn === 'Quick workout' && s.ex['Back squat'])).toBe(true);
    expect(screen.getByTestId('wk-home')).toBeTruthy();
  });

  test('a routine suggests weights from the same lift done anywhere (here, in the program)', async () => {
    const store = await openApp({
      profile: { routines: [ROUTINE('a', 'Chest', ['Bench press'])] },
      sessions: { '2026-11-30_pushA': { date: '2026-11-30', s: 'pushA', dn: 'Push A', W: 1, wk: 1, ex: { 'Bench press': [set(200, 5)] } } },
    });
    expect(screen.getByTestId('wk-seg-routines').props.accessibilityState).toMatchObject({ selected: true });
    await press('wk-r-play-a');
    await skipFeel();
    await advance(2500);
    expect(store.get().sessions['2026-12-02_r-a'].live).toBe(true);
    expect(+screen.getByTestId('w-0-0').props.placeholder).toBeGreaterThan(0);
  });
});
