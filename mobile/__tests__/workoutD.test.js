import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { createCoach } from '../src/coach';
import { cardModel, painStatus, platHint, prChance, readyChip, readyPatch, upHint } from '../src/workout/logic';

// Rebuild step S8: readiness check, plateau fixer, pain-aware swaps.

const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026, 6 pm local
const TODAY = '2026-12-02';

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

// n past Push A workouts with the same bench sets: no new best since the first one.
function stalled(n, extraProfile = {}) {
  const sessions = {};
  for (let j = 0; j < n; j++) {
    const d = new Date(2026, 9, 1 + j * 3);
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    sessions[`${date}_pushA`] = { date, W: 1, wk: 1, s: 'pushA', dn: 'Push A', updated: j + 1, ex: { 'Bench press': [{ w: 185, r: 8, e: 8 }, { w: 185, r: 8, e: 8 }] } };
  }
  return { profile: { start: '2026-11-30', unit: 'lb', ...extraProfile }, sessions };
}

const ready = (sl, so, en) => ({ ready: { date: TODAY, sl, so, en } });
const text = (el) => {
  const out = [];
  const walk = (c) => (Array.isArray(c) ? c.forEach(walk) : c && typeof c === 'object' ? walk(c.props && c.props.children) : c != null && out.push(String(c)));
  walk(el.props.children);
  return out.join('');
};

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
});
afterEach(() => {
  jest.useRealTimers();
});

describe('S8 logic (same rules as the HTML app)', () => {
  const bench = { n: 'Bench press', sets: 4, reps: '8–10', rpe: 7 };
  const mk = (profile, sessions = {}) => createCoach({ now: () => T0, data: { profile, sessions }, view: { date: TODAY, k: 'pushA' } });

  test('readiness lowers targets on a bad day and calls a great day a PR day', () => {
    expect(readyChip(mk({}))).toBeNull();
    const low = mk(ready(1, 2, 1));
    expect(readyChip(low)).toMatchObject({ tone: 'warn', text: 'Readiness 1.3/5 · targets −1 RPE' });
    expect(low.rpeFor(bench)).toBe(6);
    expect(readyChip(mk(ready(3, 3, 3)))).toMatchObject({ tone: 'warn', text: 'Readiness 3.0/5 · targets −0.5 RPE' });
    expect(readyChip(mk(ready(4, 4, 4)))).toMatchObject({ tone: 'normal', text: 'Readiness 4.0/5 · normal targets' });
    expect(readyChip(mk(ready(5, 5, 4)))).toMatchObject({ tone: 'good', text: 'Readiness 4.7/5 · PR day' });
    // yesterday's answers don't count today
    expect(readyChip(mk({ ready: { date: '2026-12-01', sl: 1, so: 1, en: 1 } }))).toBeNull();
    expect(readyPatch(TODAY, { sl: 2, so: 3 })).toBeNull();
    expect(readyPatch(TODAY, { sl: 2, so: 3, en: 4 })).toEqual({ ready: { date: TODAY, sl: 2, so: 3, en: 4 } });
  });

  test('PR chance only on the first lift on a 4.5+ day', () => {
    const c = mk({ unit: 'lb', ...ready(5, 5, 5) });
    const sg = c.suggest(bench, [{ w: 200, r: 8, e: 8, t: 7 }], null);
    const pr = prChance(c, bench, sg, 0);
    expect(pr).not.toBeNull();
    expect(pr.w).toBeGreaterThan(sg.w(0));
    expect(pr.text).toBe(`PR chance: after your work sets, try one top set of ${pr.w} lb × 8 at RPE 9.5.`);
    expect(prChance(c, bench, sg, 1)).toBeNull();
    const meh = mk({ unit: 'lb', ...ready(4, 4, 4) });
    expect(prChance(meh, bench, meh.suggest(bench, [{ w: 200, r: 8, e: 8, t: 7 }], null), 0)).toBeNull();
  });

  test('plateau fixes step up from small jumps to a deload', () => {
    const c = mk({ unit: 'lb' });
    expect(platHint(c, 1, bench)).toBeNull();
    expect(platHint(c, 2, bench)).toMatchObject({ action: null, fix: 'Next time add just 5 lb (2.5 per side) instead of a full jump. Small plates count.' });
    expect(platHint(c, 2, { ...bench, n: 'Cable fly' }).fix).toMatch(/add just 2.5 lb/);
    expect(platHint(c, 3, bench)).toMatchObject({ action: 'backoff', actionLabel: 'Add back-off set' });
    expect(platHint(c, 3, bench, { bo: true })).toMatchObject({ action: null });
    expect(platHint(c, 4, bench)).toMatchObject({ action: 'swap', actionLabel: 'Swap it' });
    expect(platHint(c, 6, bench)).toMatchObject({ action: 'deload', actionLabel: 'Deload it today', title: 'Stalled for 6 workouts.' });
    expect(platHint(c, 6, bench, { dl: true }).actionLabel).toBe('Undo deload');
    expect(platHint(mk({ unit: 'lb', ...ready(2, 2, 2) }), 2, bench).fix).toMatch(/Low readiness today too: check sleep and food first\.$/);
    expect(platHint(c, 5, { ...bench, test: true })).toBeNull();
  });

  test('plateau count, deload and back-off set on the card', () => {
    const d = stalled(6);
    const c = mk(d.profile, d.sessions);
    expect(c.plateau('Bench press', TODAY)).toBe(5);
    const id = '2026-12-02_pushA';
    const plain = cardModel(c, bench, 0, id, null, [], 0);
    expect(plain.plat.action).toBe('deload');
    expect(plain.rows).toHaveLength(4);
    expect(plain.warm).not.toBeNull();

    c.set({ deloadNow: { [id + '|Bench press']: true } });
    const dl = cardModel(c, bench, 0, id, null, [], 0, { dl: true });
    expect(dl.rows).toHaveLength(2); // half the sets
    expect(dl.x.note).toBe('Plateau deload: ~60% weight');
    expect(dl.warm).toBeNull();
    expect(+dl.rows[0].phW).toBeLessThan(+plain.rows[0].phW * 0.7);
    c.set({ deloadNow: {} });

    c.set({ backoff: { [id + '|Bench press']: true } });
    const bo = cardModel(c, bench, 0, id, null, [], 0, { bo: true });
    expect(bo.rows).toHaveLength(5);
    expect(bo.rows[4]).toMatchObject({ label: 'B', phR: 'max' });
    expect(+bo.rows[4].phW).toBe(c.roundW(+bo.rows[0].phW * 0.82, 'Bench press'));
  });

  test('"add weight" hint when every set hit the top of the range', () => {
    const c = mk({ unit: 'lb' });
    const top = { date: '2026-11-30', sets: [10, 10, 10, 10].map((r) => ({ w: 185, r })) };
    expect(upHint(c, bench, top)).toBe('You hit the top of the rep range last time: add 5 lb.');
    expect(upHint(c, { ...bench, n: 'Back squat' }, top)).toBe('You hit the top of the rep range last time: add 10 lb.');
    expect(upHint(c, bench, { ...top, sets: top.sets.slice(0, 3) })).toBe('');
    expect(upHint(mk({ unit: 'kg' }), bench, top)).toMatch(/add 2.5 kg/);
  });

  test('pain status lists active pains, worst first', () => {
    expect(painStatus(mk({}))).toBe('');
    expect(painStatus(mk({ pain: { 'knee-L': { lvl: 3 }, lowback: { lvl: 6 }, 'wrist-R': { lvl: 0 } } }))).toBe('Lower back 6/10, Left knee 3/10');
  });
});

describe('S8 Workout screen', () => {
  test('readiness: answer, targets drop, chip shows, tap the chip to answer again', async () => {
    const store = await openWorkout();
    await fireEvent.press(screen.getByTestId('program-menu'));
    await fireEvent.press(screen.getByTestId('ready-open')); // the readiness row is folded until tapped
    expect(screen.getByTestId('ready-card')).toBeTruthy();
    expect(screen.getByTestId('e-0-0').props.placeholder).toBe('7');
    expect(screen.getByTestId('rd-save').props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(screen.getByTestId('rd-sl-1'));
    await fireEvent.press(screen.getByTestId('rd-so-2'));
    await fireEvent.press(screen.getByTestId('rd-en-1'));
    expect(screen.getByTestId('rd-sl-1').props.accessibilityState).toEqual({ checked: true });
    await fireEvent.press(screen.getByTestId('rd-save'));
    expect(store.get().profile.ready).toEqual({ date: TODAY, sl: 1, so: 2, en: 1 });
    expect(screen.queryByTestId('ready-card')).toBeNull();
    expect(screen.getByTestId('ready-chip').props.accessibilityLabel).toBe('Readiness 1.3/5 · targets −1 RPE');
    expect(screen.getByTestId('e-0-0').props.placeholder).toBe('6');

    await fireEvent.press(screen.getByTestId('ready-chip'));
    expect(store.get().profile.ready).toBeNull();
    expect(screen.getByTestId('ready-card')).toBeTruthy();
    expect(screen.getByTestId('rd-so-2').props.accessibilityState).toEqual({ checked: true }); // old answers kept
  });

  test('readiness: Skip hides the card; a great day shows the PR chance', async () => {
    await openWorkout();
    await fireEvent.press(screen.getByTestId('program-menu'));
    await fireEvent.press(screen.getByTestId('ready-open')); // the readiness row is folded until tapped
    await fireEvent.press(screen.getByTestId('rd-skip'));
    expect(screen.queryByTestId('ready-card')).toBeNull();
    expect(screen.queryByTestId('ready-chip')).toBeNull();

    await openWorkout({ ...stalled(1, ready(5, 5, 5)) });
    await fireEvent.press(screen.getByTestId('day-pick')); // the day picker opens from the title
    await fireEvent.press(screen.getByTestId('day-pushA'));
    await fireEvent.press(screen.getByTestId('program-menu'));
    await fireEvent.press(screen.getByTestId('ready-open')); // readiness lives behind the pulse icon
    expect(screen.queryByTestId('ready-card')).toBeNull();
    expect(screen.getByTestId('ready-chip').props.accessibilityLabel).toBe('Readiness 5.0/5 · PR day');
    expect(text(screen.getByTestId('pr-0'))).toMatch(/^PR chance: after your work sets, try one top set of \d+ lb × 8 at RPE 9\.5\.$/);
    expect(screen.queryByTestId('pr-1')).toBeNull();
  });

  test('plateau: deload halves the sets for today, undo brings them back', async () => {
    await openWorkout(stalled(6, ready(4, 4, 4)));
    await fireEvent.press(screen.getByTestId('day-pick')); // the day picker opens from the title
    await fireEvent.press(screen.getByTestId('day-pushA'));
    const sets = () => screen.getAllByLabelText(/^Bench press, set \d+ reps$/).length;
    expect(text(screen.getByTestId('plat-0'))).toMatch(/^Stalled for 5 workouts\. Deload this lift today/);
    expect(sets()).toBe(4);
    await fireEvent.press(screen.getByTestId('plat-0-btn'));
    expect(sets()).toBe(2);
    expect(screen.getByText(/Plateau deload: ~60% weight/)).toBeTruthy();
    expect(screen.queryByTestId('warm-0')).toBeNull();
    await fireEvent.press(screen.getByText('Undo deload'));
    expect(sets()).toBe(4);
  });

  test('plateau: back-off set adds a "B" row; swap opens the swap sheet', async () => {
    await openWorkout(stalled(4, ready(4, 4, 4)));
    await fireEvent.press(screen.getByTestId('day-pick')); // the day picker opens from the title
    await fireEvent.press(screen.getByTestId('day-pushA'));
    expect(text(screen.getByTestId('plat-0'))).toMatch(/^Stalled for 3 workouts\. Add a back-off set/);
    await fireEvent.press(screen.getByTestId('plat-0-btn'));
    expect(screen.getAllByLabelText(/^Bench press, set \d+ reps$/)).toHaveLength(5);
    expect(screen.getByTestId('r-0-4').props.placeholder).toBe('max');
    expect(screen.getByText('B')).toBeTruthy();
    expect(screen.queryByTestId('plat-0-btn')).toBeNull(); // added once

    await openWorkout(stalled(5, ready(4, 4, 4)));
    await fireEvent.press(screen.getByTestId('day-pick')); // the day picker opens from the title
    await fireEvent.press(screen.getByTestId('day-pushA'));
    await fireEvent.press(screen.getByTestId('plat-0-btn'));
    expect(screen.getByTestId('swap-sheet')).toBeTruthy();
  });

  test('pain: a sore shoulder swaps bench to floor press; "Use Bench press anyway" undoes it for today', async () => {
    const store = await openWorkout({ profile: { start: '2026-11-30', unit: 'lb', pain: { 'shoulder-R': { lvl: 5 } }, ...ready(4, 4, 4) }, sessions: {} });
    await fireEvent.press(screen.getByTestId('program-menu'));
    await fireEvent.press(screen.getByTestId('ready-open')); // pain status sits in the readiness sheet
    expect(screen.getByTestId('pain-chip').props.accessibilityLabel).toBe('Right shoulder 5/10 · adjusted');
    expect(screen.getAllByText('Floor press').length).toBeGreaterThan(0);
    expect(text(screen.getByTestId('pain-0'))).toMatch(/^Swapped from Bench press to go easier on your right shoulder \(5\/10\)\./);
    expect(screen.queryByTestId('swap-0')).toBeNull(); // no manual swap on a pain swap
    await fireEvent.press(screen.getByTestId('pain-0-btn'));
    expect(screen.getAllByText('Bench press').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('pain-0')).toBeNull();
    expect(store.get().profile.pain).toEqual({ 'shoulder-R': { lvl: 5 } }); // the pain log itself is untouched
  });

  test('pain: a bad shoulder skips the lift, "Do it anyway" brings it back', async () => {
    await openWorkout({ profile: { start: '2026-11-30', unit: 'lb', pain: { 'shoulder-R': { lvl: 8 } }, ...ready(4, 4, 4) }, sessions: {} });
    expect(text(screen.getByTestId('pain-0'))).toBe('Skipped: your right shoulder is at 8/10.');
    expect(screen.queryByTestId('w-0-0')).toBeNull();
    await fireEvent.press(screen.getByTestId('pain-0-btn'));
    expect(screen.getByTestId('w-0-0')).toBeTruthy();
    expect(screen.getAllByText('Bench press').length).toBeGreaterThan(0);
  });

  test('readiness buttons and note buttons are at least 44 px', async () => {
    await openWorkout({ profile: { start: '2026-11-30', unit: 'lb', pain: { 'shoulder-R': { lvl: 5 } } }, sessions: {} });
    await fireEvent.press(screen.getByTestId('program-menu'));
    await fireEvent.press(screen.getByTestId('ready-open')); // the readiness row is folded until tapped
    const flat = (s) => (Array.isArray(s) ? Object.assign({}, ...s.map(flat)) : typeof s === 'function' ? flat(s({ pressed: false })) : s || {});
    for (const id of ['rd-sl-1', 'rd-en-5', 'rd-save', 'rd-skip', 'pain-0-btn']) {
      expect(flat(screen.getByTestId(id).props.style).minHeight || flat(screen.getByTestId(id).props.style).height).toBeGreaterThanOrEqual(44);
    }
  });
});
