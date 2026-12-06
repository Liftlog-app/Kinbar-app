import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { createCoach } from '../src/coach';
import { resetRestTimer } from '../src/workout/appRest';
import { applyEdits, changesFor, keepPatch, listOf, movedText, opAdd, opMove, opSwap } from '../src/workout/edits';
import { toV2 } from '../src/program/builder';

// Build 2 (Nheil, 2026-12-05): today-only edits in a workout + "Keep these for next …?" at
// End, + in focus, the ☰ list with hold-and-drag, "Your order" before a workout (saved
// right away, with Undo), and the one-time tip.

const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026, 6 pm local
const R = (n, sets = 3) => ({ n, sets, reps: '8–12' });
const ARMS = { id: 'a', name: 'Arms', at: T0, ex: [R('Barbell curl'), R('Triceps pushdown'), R('Hammer curl')] };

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
const move = (id, dir) => fireEvent(screen.getByTestId(id), 'accessibilityAction', { nativeEvent: { actionName: dir } });
const advance = (ms) => act(async () => {
  jest.advanceTimersByTime(ms);
});

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
});
afterEach(() => {
  jest.useRealTimers();
});

describe('today edits (logic)', () => {
  const plan = [R('Bench press', 4), R('Shoulder press'), R('Incline DB press'), R('Lateral raise')].map((x) => ({ ...x, rpe: null }));

  test('swap, add after the current lift and move apply in order; logged extras fold in', () => {
    let list = listOf(plan);
    list = opSwap(list, 2, 'Incline bench press');
    list = opAdd(list, 1, ['Cable fly', 'Bench press']); // Bench press is already there
    list = opMove(list, 4, 1);
    const withExtra = [...plan, { n: 'Cable fly', sets: 4, reps: '', rpe: null, extra: true }];
    const out = applyEdits(withExtra, { list });
    expect(out.map((x) => x.n)).toEqual(['Bench press', 'Lateral raise', 'Shoulder press', 'Cable fly', 'Incline bench press']);
    expect(out[3]).toMatchObject({ added: true, sets: 4 });
    expect(out[4]).toMatchObject({ tfrom: 'Incline DB press', orig: 'Incline DB press' });
    // Swapping back removes the swap.
    expect(opSwap(list, 4, 'Incline DB press')[4]).toEqual({ n: 'Incline DB press' });
    // No edits: the plan as it is.
    expect(applyEdits(plan, null)).toBe(plan);
  });

  test('changes list: swapped, added, order, extra sets', () => {
    let list = opMove(opAdd(opSwap(listOf(plan), 1, 'DB shoulder press'), 3, ['Cable fly']), 3, 1);
    const today = applyEdits(plan, { list });
    const logged = { 'Bench press': 5, 'DB shoulder press': 3, 'Cable fly': 2 };
    const { rows, final } = changesFor(plan, today, (n) => logged[n] || 0);
    expect(rows).toEqual([
      { k: 'Swapped', text: 'Shoulder press → DB shoulder press' },
      { k: 'Added', text: 'Cable fly' },
      { k: 'Order', text: 'Lateral raise moved to 2nd' },
      { k: 'Sets', text: 'Bench press 4 → 5' },
    ]);
    expect(final.map((e) => e.n)).toEqual(['Bench press', 'Lateral raise', 'DB shoulder press', 'Incline DB press', 'Cable fly']);
    expect(movedText(['a', 'b', 'c'], ['c', 'b', 'a'])).toBe('New order');
    // The place counts added lifts too: Lateral raise after a new first lift is 3rd.
    const t2 = applyEdits(plan, { list: opMove(opAdd(listOf(plan), -1, ['Push-up']), 4, 1) });
    expect(changesFor(plan, t2, () => 0).rows.find((r) => r.k === 'Order').text).toBe('Lateral raise moved to 2nd');
    const t3 = applyEdits(plan, { list: opMove(opAdd(listOf(plan), -1, ['Push-up']), 4, 2) });
    expect(changesFor(plan, t3, () => 0).rows.find((r) => r.k === 'Order').text).toBe('Lateral raise moved to 3rd');
    expect(movedText(['a', 'b'], ['a', 'b'])).toBeNull();
  });

  test('keep writes routines, custom days and Builder blocks, keeping each lift’s own fields', () => {
    const final = [{ n: 'Hammer curl' }, { n: 'EZ curl', from: 'Barbell curl' }, { n: 'Cable fly', add: true, sets: 4 }, { n: 'Triceps pushdown', sets: 5 }];
    const data = { profile: { routines: [ARMS] }, sessions: {} };
    const coach = createCoach({ data });
    expect(keepPatch(coach, data, 'r-a', 1, final).routines[0].ex).toEqual([R('Hammer curl'), R('EZ curl'), R('Cable fly', 4), R('Triceps pushdown', 5)]);

    const custom = { name: 'Mine', periodize: false, days: [{ k: 'd1', n: 'Arms', c: '#d8342c', ex: [R('Barbell curl'), { ...R('Triceps pushdown'), note: 'slow' }, R('Hammer curl')] }] };
    const c2 = createCoach({ data: { profile: { program: custom }, sessions: {} } });
    const p2 = keepPatch(c2, c2.__data(), 'd1', 1, final).program;
    expect(p2.days[0].ex.map((e) => e.n)).toEqual(['Hammer curl', 'EZ curl', 'Cable fly', 'Triceps pushdown']);
    expect(p2.days[0].ex[3]).toMatchObject({ sets: 5, note: 'slow' });

    const b = toV2(custom);
    b.blocks[0].days.d1[0].rest = 90;
    const c3 = createCoach({ data: { profile: { program: b }, sessions: {} } });
    const p3 = keepPatch(c3, c3.__data(), 'd1', 1, final).program;
    expect(p3.blocks[0].days.d1.map((e) => e.n)).toEqual(['Hammer curl', 'EZ curl', 'Cable fly', 'Triceps pushdown']);
    expect(p3.blocks[0].days.d1[1]).toMatchObject({ n: 'EZ curl', rest: 90 });
  });

  test('the 15-week PPL plan keeps a swap as a swap (it stays the PPL plan)', () => {
    const data = { profile: {}, sessions: {} };
    const coach = createCoach({ data });
    const patch = keepPatch(coach, data, 'pushA', 1, [{ n: 'Bench press' }, { n: 'Arnold press', from: 'Seated DB shoulder press' }], [{ k: 'Swapped', text: '' }]);
    expect(patch).toEqual({ swaps: { 'pushA|Seated DB shoulder press': 'Arnold press' } });
  });
});

describe('Your order before a workout', () => {
  test('routine page: hold to move saves right away, Undo puts it back', async () => {
    const store = await openApp({ profile: { routines: [ARMS] }, sessions: {} });
    await press('wk-seg-routines');
    await press('wk-r-a');
    expect(screen.getByTestId('wk-r-order')).toBeTruthy();
    await move('wk-r-lift-0', 'moveDown');
    expect(store.get().profile.routines[0].ex.map((e) => e.n)).toEqual(['Triceps pushdown', 'Barbell curl', 'Hammer curl']);
    expect(screen.getByTestId('toast-island')).toBeTruthy();
    await press('toast-island-action');
    expect(store.get().profile.routines[0].ex.map((e) => e.n)).toEqual(['Barbell curl', 'Triceps pushdown', 'Hammer curl']);
  });

  test('program day overview: moving a lift changes the plan, Undo restores it', async () => {
    const store = await openApp();
    await press('wk-p-open');
    await screen.findByTestId('screen-Workout');
    expect(screen.getByTestId('order')).toBeTruthy();
    await move('ex-0', 'moveDown');
    const p = store.get().profile.program;
    expect(p.days.find((d) => d.k === 'pushA').ex.slice(0, 2).map((e) => e.n)).toEqual(['Seated DB shoulder press', 'Bench press']);
    expect(screen.getByTestId('ex-0').props.accessibilityLabel).toMatch(/^1\. Seated DB shoulder press/);
    await press('toast-island-action');
    const back = store.get().profile.program;
    expect(!back || back.ppl).toBeTruthy(); // the built-in PPL plan again
    expect(screen.getByTestId('ex-0').props.accessibilityLabel).toMatch(/^1\. Bench press/);
  });
});

describe('editing during a workout', () => {
  async function startArms() {
    const store = await openApp({ profile: { routines: [ARMS] }, sessions: {} });
    await press('wk-seg-routines');
    await press('wk-r-a');
    await press('wk-r-start');
    await advance(2600);
    return store;
  }
  const ID = '2026-12-02_r-a';

  test('one-time tip, ☰ list reorder is today only, + adds after the current lift, Keep saves it all', async () => {
    const store = await startArms();
    // The tip shows once, in the first workout.
    expect(screen.getByTestId('tip-island')).toBeTruthy();
    await press('tip-done');
    expect(store.get().profile.tipReorder).toBe(true);
    expect(screen.queryByTestId('tip-island')).toBeNull();

    // ☰ 1 of 3 → the list; move Hammer curl up to 2nd. The routine itself doesn't change yet.
    await press('page-0');
    expect(screen.getByTestId('focus-list')).toBeTruthy();
    await move('focus-order-list-row-2', 'moveUp');
    expect(store.get().sessions[ID].ed.list.map((e) => e.n)).toEqual(['Barbell curl', 'Hammer curl', 'Triceps pushdown']);
    expect(store.get().profile.routines[0].ex.map((e) => e.n)).toEqual(['Barbell curl', 'Triceps pushdown', 'Hammer curl']);
    await press('focus-list-close');
    expect(screen.queryByTestId('focus-list')).toBeNull();
    expect(screen.getByTestId('toast-island')).toBeTruthy(); // "Hammer curl is up next"

    // + adds right after the lift you're on.
    await press('focus-add');
    expect(screen.getByTestId('ex-picker')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('pick-search'), 'cable fly');
    await press('pick-ex-Cable fly');
    await press('pick-add');
    expect(store.get().sessions[ID].ed.list.map((e) => e.n)).toEqual(['Barbell curl', 'Cable fly', 'Hammer curl', 'Triceps pushdown']);

    // A swap mid-workout is for today.
    await press('swap-0');
    expect(screen.getByTestId('swap-note').props.children).toMatch(/^Just for today/);

    // Log a set and one extra set, then End: the keep island lists the changes.
    for (let k = 0; k < 4; k++) {
      if (k === 3) await press('add-0');
      await fireEvent.changeText(screen.getByTestId(`w-0-${k}`), '60');
      await fireEvent.changeText(screen.getByTestId(`r-0-${k}`), '10');
    }
    await press('end-top');
    await press('end-top');
    expect(screen.getByTestId('keep-island')).toBeTruthy();
    expect(screen.getByTestId('keep-title').props.children).toBe('Keep these for next Arms?');
    const rows = [0, 1, 2].map((i) => screen.getByTestId(`keep-row-${i}`));
    expect(rows.length).toBe(3);
    await press('keep-keep');
    expect(store.get().profile.routines[0].ex).toEqual([R('Barbell curl', 4), R('Cable fly'), R('Hammer curl'), R('Triceps pushdown')]);
    expect(store.get().sessions[ID].ed).toBeUndefined();
    expect(store.get().sessions[ID].live).toBe(false);
    expect(screen.queryByTestId('keep-island')).toBeNull();
  });

  test('Just today leaves the routine as it was; no changes means no question', async () => {
    const store = await startArms();
    await press('tip-done');
    await press('page-0');
    await move('focus-order-list-row-0', 'moveDown');
    await press('focus-list-close');
    await fireEvent.changeText(screen.getByTestId('w-0-0'), '50');
    await fireEvent.changeText(screen.getByTestId('r-0-0'), '12');
    await press('end-top');
    await press('end-top');
    expect(screen.getByTestId('keep-row-0').props.children[1].props.children).toBe('Triceps pushdown moved to 1st');
    await press('keep-today');
    expect(store.get().profile.routines[0].ex.map((e) => e.n)).toEqual(['Barbell curl', 'Triceps pushdown', 'Hammer curl']);
    // The finished workout still shows today's order.
    expect(screen.getByTestId('ex-0').props.accessibilityLabel).toMatch(/^1\. Triceps pushdown/);
  });

  test('the tip never comes back, and a workout with no edits ends without the question', async () => {
    const store = await openApp({ profile: { routines: [ARMS], tipReorder: true }, sessions: {} });
    await press('wk-seg-routines');
    await press('wk-r-a');
    await press('wk-r-start');
    await advance(2600);
    expect(screen.queryByTestId('tip-island')).toBeNull();
    // Holding the lift's name is a shortcut to the same list.
    await fireEvent(screen.getByTestId('name-0'), 'longPress');
    expect(screen.getByTestId('focus-list')).toBeTruthy();
    await press('focus-list-close');
    await fireEvent.changeText(screen.getByTestId('w-0-0'), '50');
    await fireEvent.changeText(screen.getByTestId('r-0-0'), '12');
    await press('end-top');
    await press('end-top');
    expect(store.get().sessions[ID].live).toBe(false);
    expect(screen.queryByTestId('keep-island')).toBeNull();
  });
});

describe('extra sets on the 15-week PPL plan (Nheil, 2026-12-06)', () => {
  test('+ Add set brings up the keep island, and Keep adds the extra set to the base plan', async () => {
    const store = await openApp({ profile: { tipReorder: true }, sessions: {} });
    await press('wk-p-open');
    await screen.findByTestId('screen-Workout');
    await press('start');
    await advance(2600);
    await press('add-0'); // Bench press: 4 planned, log 5
    for (let k = 0; k < 5; k++) {
      await fireEvent.changeText(screen.getByTestId(`w-0-${k}`), '135');
      await fireEvent.changeText(screen.getByTestId(`r-0-${k}`), '8');
    }
    await press('end-top');
    await press('end-top');
    expect(screen.getByTestId('keep-island')).toBeTruthy();
    expect(screen.getByTestId('keep-row-0').props.children[1].props.children).toBe('Bench press 4 → 5');
    await press('keep-keep');
    const day = store.get().profile.program.days.find((d) => d.k === 'pushA');
    expect(day.ex[0]).toMatchObject({ n: 'Bench press', sets: 5 });
  });
});

test('relative sets: Keep adds the extra to the saved sets', () => {
  const plan = [{ n: 'Bench press', sets: 2, reps: '8–10', rpe: 6 }];
  const { rows, final } = changesFor(plan, plan, () => 3, () => false, { relative: true });
  expect(rows).toEqual([{ k: 'Sets', text: 'Bench press 2 → 3' }]);
  expect(final[0]).toEqual({ n: 'Bench press', addSets: 1 });
  const custom = { name: 'X', periodize: true, days: [{ k: 'd1', n: 'Push', c: '#d8342c', ex: [{ n: 'Bench press', sets: 4, reps: '8–10' }] }] };
  const c = createCoach({ data: { profile: { program: custom }, sessions: {} } });
  expect(keepPatch(c, c.__data(), 'd1', 5, final, rows).program.days[0].ex[0].sets).toBe(5);
});
