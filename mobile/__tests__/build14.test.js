import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore } from '../src/data';
import { convertUnits } from '../src/data/units';
import { createCoach } from '../src/coach';
import { resetRestTimer } from '../src/workout/appRest';
import { planMax } from '../src/program/builder';
import { afterToday, whyChanged } from '../src/workout/focusLog';
import { cuesFor } from '../src/workout/cues';
import { applyEdits, keepEdits, planKeep, secondOptions } from '../src/plan/edits';
import { changedSpec, editsPatch } from '../src/plan/settings';
import { buildSpec } from '../src/plan/view';
import { platesFrom } from '../src/more/logic';
import { defaults, setupPatch } from '../src/setup/model';

// Build 14: Edit a day (23) + swap (24), How-to cues (10d), Settings (42), Why it changed (12).
const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026
const TODAY = '2026-12-02';
const MAXES = { Squat: '200', Bench: '140', Deadlift: '240' };
const memStorage = () => {
  const mem = new Map();
  return { getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
};
const coachAt = (profile, sessions = {}, ms = T0) => {
  const c = createCoach({ now: () => ms });
  c.set({ data: { profile, sessions }, view: { tab: 'home', date: c.iso(new Date(ms)), k: null, W: null } });
  return c;
};
const started = (kind = 'meet') => {
  const c = coachAt({});
  return setupPatch(c, { ...defaults(c, TODAY), kind, unit: 'kg', days: 4, maxes: MAXES }, TODAY);
};
const day = (plan, w, k) => plan.weeks[w - 1].days.find((d) => d.k === k);
const names = (plan, w, k) => day(plan, w, k).lifts.map((l) => l.n);

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
});
afterEach(() => {
  globalThis.__kinbarTest = true;
  globalThis.__kinbarPagedFocus = true;
  jest.useRealTimers();
});
async function open(profile) {
  globalThis.__kinbarTest = false;
  globalThis.__kinbarPagedFocus = false;
  const store = createStore({ storage: memStorage(), now: () => Date.now() });
  await store.load();
  await store.putProfile(profile);
  await render(<App store={store} />);
  await screen.findByTestId('screen-Home');
  return store;
}

describe('plan edits', () => {
  const p = started('off');
  const base = buildSpec(p.plan);
  test('just today changes one week; from now on changes that day in the weeks left', () => {
    const acc = names(base, 2, 'B').slice(-1)[0];
    const one = applyEdits(base, [{ week: 2, k: 'B', scope: 'today', op: 'remove', lift: acc }]);
    expect(names(one, 2, 'B')).not.toContain(acc);
    expect(names(one, 3, 'B')).toContain(acc);
    const on = applyEdits(base, [{ week: 2, k: 'B', scope: 'on', op: 'swap', lift: acc, n: 'Shrug' }]);
    expect(names(on, 1, 'B')).toContain(acc);
    for (const w of [2, 3, 11]) expect(names(on, w, 'B')).toContain('Shrug');
    expect(names(on, 2, 'A')).toEqual(names(base, 2, 'A'));
  });
  test('comp lifts stay; main sets stop at the end of the block; swaps keep the % and base', () => {
    const e = { week: 2, k: 'C', scope: 'on' };
    const out = applyEdits(base, [{ ...e, op: 'remove', lift: 'Squat' }, { ...e, op: 'swap', lift: 'Squat', n: 'Leg press' }, { ...e, op: 'sets', lift: 'Squat', sets: 6 }]);
    const sets = (pl, w) => day(pl, w, 'C').lifts.find((l) => l.n === 'Squat').sets;
    expect(sets(out, 2)).toBe(6);
    expect(sets(out, 6)).toBe(sets(base, 6)); // Strength starts in week 6
    const v = day(base, 2, 'B').lifts.find((l) => l.slot === 'second');
    const sw = applyEdits(base, [{ week: 2, k: 'B', scope: 'on', op: 'swap', lift: v.n, n: 'Spoto press' }]);
    expect(day(sw, 2, 'B').lifts.find((l) => l.slot === 'second')).toMatchObject({ n: 'Spoto press', pct: v.pct, base: 'Bench press' });
    expect(secondOptions(v).map((o) => o.n)).not.toContain(v.n);
  });
  test('edits survive a later plan change without doubling, and clear with new training days', () => {
    const c = coachAt(p);
    const patch = editsPatch(c, [{ week: 1, k: 'A', scope: 'on', op: 'add', n: 'Shrug' }]);
    expect(patch.program.blocks[0].days.A.map((x) => x.n)).toContain('Shrug');
    expect(patch.program.w0).toBe(p.program.w0);
    const later = buildSpec(changedSpec(patch.plan, { len: 90 }, '2026-12-16'));
    for (const w of [1, 2, 3, 8]) expect(names(later, w, 'A').filter((n) => n === 'Shrug')).toHaveLength(1);
    const days = changedSpec(patch.plan, { daysPerWeek: 3 }, '2026-12-16');
    expect(days.edits).toBeUndefined();
    expect(names(buildSpec(days), 1, 'A')).toContain('Shrug'); // done weeks stay
  });
  test('changes kept after a workout become plan edits, order included', () => {
    const now = names(base, 1, 'A');
    const final = [{ n: 'Shrug', add: true }, ...now.map((n, i) => (i === now.length - 1 ? { n: 'Dips', from: n } : { n }))];
    const out = applyEdits(base, keepEdits(final, 1, 'A'));
    expect(names(out, 1, 'A')).toEqual(final.map((x) => x.n));
  });
  test('a second lift swapped outside its family goes by RPE, not the comp lift %', () => {
    const v = day(base, 2, 'B').lifts.find((l) => l.slot === 'second');
    const l = day(applyEdits(base, [{ week: 2, k: 'B', scope: 'on', op: 'swap', lift: v.n, n: 'DB bench press' }]), 2, 'B').lifts.find((x) => x.slot === 'second');
    expect(l).toMatchObject({ n: 'DB bench press', rpe: 7 });
    expect(l.pct).toBeUndefined();
  });
  test('a comp lift swapped or removed for today is not offered to keep; kept reps are saved', () => {
    const now = names(base, 1, 'C');
    expect(now[0]).toBe('Squat');
    const acc = now.slice(-1)[0];
    const kept = planKeep({
      rows: [{ k: 'Swapped', text: 'Squat → Leg press' }, { k: 'Removed', text: 'Deadlift' }, { k: 'Reps', text: `${acc} 8–12 → 15` }],
      final: [{ n: 'Leg press', from: 'Squat' }, ...now.slice(1).map((n) => (n === acc ? { n, reps: '15' } : { n })), { n: 'Deadlift', rm: true }],
    });
    expect(kept.rows).toEqual([{ k: 'Reps', text: `${acc} 8–12 → 15` }]);
    const out = applyEdits(base, keepEdits(kept.final, 1, 'C'));
    expect(names(out, 1, 'C')).toEqual(now);
    expect(day(out, 1, 'C').lifts.slice(-1)[0].reps).toBe('15');
  });
  test('every lift the plans use has cues', () => {
    const all = new Set();
    for (const kind of ['meet', 'off']) for (const d of [3, 6]) for (const dl of ['sumo', 'conv']) {
      const pl = buildSpec({ ...started(kind).plan, daysPerWeek: d, len: 90, comp: { squat: 'high', bench: 'medium', dl } });
      for (const w of pl.weeks) for (const x of w.days) for (const l of x.lifts) {
        all.add(l.n);
        for (const o of l.slot === 'second' ? secondOptions(l) : []) all.add(o.n);
      }
    }
    expect([...all].filter((n) => !cuesFor(n))).toEqual([]);
  });
});

describe('plan max and why it changed', () => {
  const at = new Date(2026, 11, 30, 18).getTime();
  const sess = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`s${i}`, { date: `2026-12-${String(3 + i * 2).padStart(2, '0')}`, s: 'C', ex: { Squat: [{ w: 230, r: 1, e: 10 }] } }]));
  test('progress from more than 6 sessions ago is kept; sessions before the max was given are not read', () => {
    const p = started();
    const ten = planMax(coachAt(p, sess(10), at), 'Squat');
    const six = planMax(coachAt(p, sess(6), at), 'Squat');
    expect(ten).toBeGreaterThan(six);
    expect(ten).toBeLessThanOrEqual(230);
    expect(planMax(coachAt({ ...p, maxAt: '2026-12-29' }, sess(10), at), 'Squat')).toBe(200);
  });
  test('stronger, on plan, light', () => {
    const c = coachAt({ ...started(), maxSrc: 'tested' });
    expect(whyChanged(c, { Squat: [{ w: 185, r: 3, e: 7 }] })[0]).toMatchObject({ label: 'Squat', tone: 'gain', text: 'Squat max 200 → 205 kg.' });
    expect(whyChanged(c, { Squat: [{ w: 200, r: 1, e: 10 }] })[0]).toMatchObject({ tone: 'same', text: 'Squat max stays at 200 kg.' });
    expect(whyChanged(c, { Squat: [{ w: 130, r: 6, e: 6 }] })[0].why).toMatch(/light/);
    expect(whyChanged(c, { 'Leg curl': [{ w: 50, r: 10, e: 7 }] })).toEqual([]);
  });
});

test('Finish names the day after the one just done', () => {
  const p = started('off');
  const done = { a: { date: TODAY, s: 'A', ex: { Squat: [{ w: 130, r: 6 }] } } };
  const c = coachAt(p, done);
  expect(c.nextDay()).toBe('A');
  expect(afterToday(c, 'A', 'x')).toBe(p.program.days[1].n);
});

test('units convert the maxes and bodyweight too, and back', () => {
  const d = { profile: { unit: 'kg', bw: 90, maxes: { Squat: 200 } }, sessions: {} };
  const lb = convertUnits(d, 'lb', 1);
  expect(lb.profile).toMatchObject({ bw: 198.42, maxes: { Squat: 440.92 } });
  expect(convertUnits(lb, 'kg', 2).profile).toMatchObject({ bw: 90, maxes: { Squat: 200 } });
  expect(platesFrom('kg', 0.5)).toEqual([25, 20, 15, 10, 5, 2.5, 1.25, 0.5]);
});

test('Block plan → a day → add a set, swap, undo; the workout uses it', async () => {
  const store = await open(started('off'));
  await fireEvent.press(screen.getByTestId('tab-Workout'));
  await fireEvent.press(screen.getByTestId('wk-p-edit'));
  await fireEvent.press(screen.getByTestId('plan-day-A'));
  await fireEvent.press(screen.getByTestId('plan-edit-A'));
  expect(screen.getByTestId('day-edit')).toBeTruthy();
  expect(screen.queryByTestId('ed-Squat-w-0')).toBeNull();
  const sets = () => store.get().profile.program.blocks[0].days.A.find((x) => x.n === 'Squat').sets;
  const before = store.get().profile.program.blocks[0].days.A.find((x) => x.n === 'Squat').sets;
  await fireEvent.press(screen.getByTestId('ed-Squat-more'));
  expect(sets()).toBe(before); // nothing is saved until you leave
  await fireEvent.press(screen.getByTestId('ed-Leg curl-menu'));
  await fireEvent.press(screen.getByTestId('edit-swap'));
  await fireEvent.press(screen.getByTestId('lib-Nordic curl'));
  await act(async () => jest.advanceTimersByTime(500));
  expect(screen.getByTestId('ed-Nordic curl')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('edit-update'));
  await fireEvent.press(screen.getByTestId('keep-today'));
  await act(async () => jest.advanceTimersByTime(500));
  expect(sets()).toBe(before + 1);
  const b = () => store.get().profile.program.blocks.map((x) => x.days.A.map((y) => y.n));
  expect(b()[0]).toContain('Nordic curl');
  expect(b()[1]).toContain('Leg curl');
  await fireEvent.press(screen.getByTestId('toast-action')); // Undo
  expect(b()[0]).toContain('Leg curl');
  expect(sets()).toBe(before);
  expect(screen.getByTestId('plan-day-A')).toBeTruthy();
});

test('in a workout: a lift name opens its cues, and the note stays', async () => {
  const store = await open(started('off'));
  await fireEvent.press(screen.getByTestId('hero-start'));
  if (screen.queryByTestId('feel-start')) await fireEvent.press(screen.getByTestId('feel-start'));
  await act(async () => {
    jest.advanceTimersByTime(4000);
  });
  await fireEvent.press(screen.getByTestId('lname-0'));
  expect(screen.getByTestId('cue-2')).toBeTruthy();
  expect(screen.getByTestId('cue-mistake')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('cues-note'), 'Brace first');
  await fireEvent.press(screen.getByTestId('cues-done'));
  expect(Object.values(store.get().profile.liftNotes)).toEqual(['Brace first']);
  await fireEvent.press(screen.getByTestId('lname-0'));
  expect(screen.getByTestId('cues-note').props.value).toBe('Brace first');
});

test('More → Settings: bodyweight, bar, plates and rest save', async () => {
  const store = await open(started());
  await fireEvent.press(screen.getByTestId('tab-More'));
  await fireEvent.press(screen.getByTestId('more-settings'));
  await fireEvent.changeText(screen.getByTestId('set-bw'), '89.4');
  await fireEvent(screen.getByTestId('set-bw'), 'blur');
  await fireEvent.press(screen.getByTestId('set-sex-F'));
  await fireEvent.press(screen.getByTestId('set-bar'));
  await fireEvent.press(screen.getByTestId('set-bar-15'));
  await fireEvent.press(screen.getByTestId('set-plate'));
  await fireEvent.press(screen.getByTestId('set-plate-0.5'));
  await fireEvent.press(screen.getByTestId('set-main'));
  await fireEvent.press(screen.getByTestId('set-main-240'));
  await fireEvent.press(screen.getByTestId('set-rest-sound'));
  const pr = store.get().profile;
  expect(pr).toMatchObject({ bw: 89.4, sex: 'F', gear: { kg: { bar: 15 } }, timer: { main: 240, sound: false, auto: true } });
  expect(Math.min(...pr.gear.kg.plates)).toBe(0.5);
  await fireEvent.press(screen.getByTestId('settings-back'));
  await act(async () => { jest.advanceTimersByTime(600); });
  expect(screen.queryByTestId('settings-page')).toBeNull();
});
