import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { createCoach, restFor } from '../src/coach';
import { createCoach as createCore } from '../src/coach/core';
import { build, builderModel, convertPatch, hooks, ruleWeight, toV2, totalWeeks } from '../src/program/builder';
import { cardModel } from '../src/workout/logic';
import { headModel, weekViewModel } from '../src/program/logic';
import { resetRestTimer } from '../src/workout/appRest';

const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026
const LEGACY = {
  name: 'Mine',
  periodize: false,
  days: [
    { k: 'a', n: 'Day A', c: '#d8342c', ex: [{ n: 'Bench press', sets: 3, reps: '8' }, { n: 'Barbell row', sets: 3, reps: '10' }] },
    { k: 'b', n: 'Day B', c: '#2a63d4', ex: [{ n: 'Back squat', sets: 4, reps: '5' }] },
  ],
};
const data = (program, sessions = {}, extra = {}) => ({ profile: { start: '2026-11-30', unit: 'lb', program, ...extra }, sessions });
const coachWith = (d, k = null) => createCoach({ now: () => T0, data: d, view: { date: '2026-12-02', k } });

// Two blocks: 3 weeks of waves and RPE, then 1 week with a different lift.
function twoBlocks() {
  const p = toV2(LEGACY);
  p.blocks[0].weeks = 3;
  p.blocks[0].days.a[0] = { n: 'Bench press', sets: 3, reps: '5', prog: 'wave', wave: [70, 75, 80], rest: 150, note: 'Pause' };
  p.blocks[0].days.a[1] = { n: 'Barbell row', sets: 3, reps: '10', tgt: 'rpe', rpe: 7.5 };
  p.blocks.push({ name: 'Peak', weeks: 1, days: { a: [{ n: 'Bench press', sets: 2, reps: '3', tgt: 'pct', pct: 90 }], b: [] } });
  return p;
}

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
const leave = async (id, text) => {
  await fireEvent.changeText(screen.getByTestId(id), text);
  await fireEvent(screen.getByTestId(id), 'endEditing', { nativeEvent: { text } });
  await act(async () => {});
};
const press = async (id) => {
  await fireEvent.press(screen.getByTestId(id));
  await act(async () => {});
};

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
});
afterEach(() => {
  jest.useRealTimers();
});

describe('S11 Builder 2.0: model, migration, hooks', () => {
  test('migration is lossless: same workouts, old shape kept, nothing renamed', () => {
    const p = toV2(LEGACY);
    expect(p).toMatchObject({ name: 'Mine', v: 2, sched: 'rotation', periodize: false, days: LEGACY.days });
    expect(p.blocks).toEqual([{ name: 'Block 1', weeks: 1, days: { a: LEGACY.days[0].ex, b: LEGACY.days[1].ex } }]);
    const before = coachWith(data(LEGACY));
    const after = coachWith(data(p));
    for (const W of [1, 2, 7, 20]) for (const k of ['a', 'b']) expect(after.planFor(k, after.wkOf(W))).toEqual(before.planFor(k, before.wkOf(W)));
    expect(toV2(p)).toEqual(p); // already v2: unchanged
  });

  test('hooks do nothing for the PPL plan and older programs (HTML app answers)', () => {
    for (const d of [data(undefined), data(LEGACY), data({ ...LEGACY, periodize: true })]) {
      const ours = coachWith(d);
      const html = createCore({ now: () => T0, data: d, view: { date: '2026-12-02', k: null } });
      expect(ours.wkOf(23)).toBe(html.wkOf(23));
      expect(ours.nextDay()).toBe(html.nextDay());
      for (const day of ours.prog().days) expect(ours.planFor(day.k, 4)).toEqual(html.planFor(day.k, 4));
    }
    expect(hooks.planFor(toV2({ ...LEGACY, periodize: true }), 'a', 1)).not.toBeNull(); // converted plans do use the Builder
  });

  test('blocks: the cycle length, which block runs each week, % waves, RPE, rest and notes', () => {
    const p = twoBlocks();
    expect(totalWeeks(p)).toBe(4);
    const c = coachWith(data(p));
    expect([1, 2, 3, 4, 5, 9].map((W) => c.wkOf(W))).toEqual([1, 2, 3, 4, 1, 1]);
    expect(c.planFor('a', 2)).toEqual([
      { n: 'Bench press', sets: 3, reps: '5', rpe: null, pct: 75, note: '75% of max · Pause', rest: 150, prog: 'wave' },
      { n: 'Barbell row', sets: 3, reps: '10', rpe: 7.5 },
    ]);
    expect(c.planFor('a', 4)).toEqual([{ n: 'Bench press', sets: 2, reps: '3', rpe: null, pct: 90, note: '90% of max' }]);
    expect(c.planFor('b', 4)).toEqual([]); // rest day in the Peak block
    expect(c.rpeFor(c.planFor('a', 1)[1])).toBe(7.5);
  });

  test('weekday schedule: today\'s day, else the next weekday\'s; rotation stays as today', () => {
    const p = toV2(LEGACY);
    p.sched = 'weekdays';
    p.days[0].wd = [1]; // Monday
    p.days[1].wd = [4]; // Thursday
    expect(coachWith(data(p)).nextDay()).toBe('b'); // Wed → Thursday's day
    p.days[0].wd = [1, 3];
    expect(coachWith(data(p)).nextDay()).toBe('a'); // Wednesday is set
    p.sched = 'rotation';
    expect(coachWith(data(p)).nextDay()).toBe(coachWith(data(LEGACY)).nextDay());
  });

  test('progression rules set the weight: % of max, weekly add, rep range', () => {
    const sessions = { '2026-11-30_a': { date: '2026-11-30', W: 1, s: 'a', updated: 1, ex: { 'Bench press': [{ w: 200, r: 5 }, { w: 200, r: 5 }] } } };
    const c = coachWith(data(LEGACY, sessions));
    const last = c.lastFor('Bench press', 'x', '2026-12-02');
    const best = c.bestEst([{ w: 200, r: 5 }]);
    expect(ruleWeight(c, { n: 'Bench press', sets: 2, reps: '5', pct: 80 }, last)).toEqual({ w: c.roundW(best * 0.8, 'Bench press'), why: `80% of your best estimated max (${Math.round(best)} lb)` });
    expect(ruleWeight(c, { n: 'Bench press', sets: 2, reps: '5', prog: 'inc' }, last).w).toBe(205);
    expect(ruleWeight(c, { n: 'Bench press', sets: 2, reps: '5', prog: 'inc', inc: 2.5 }, last).w).toBe(c.roundW(202.5, 'Bench press'));
    expect(ruleWeight(c, { n: 'Bench press', sets: 2, reps: '3–5', prog: 'range' }, last).w).toBe(205); // every set hit 5
    expect(ruleWeight(c, { n: 'Bench press', sets: 2, reps: '5–8', prog: 'range' }, last).w).toBe(200); // not yet 8
    expect(ruleWeight(c, { n: 'Bench press', sets: 2, reps: '5' }, last)).toBeNull(); // Kinbar coach
    expect(ruleWeight(c, { n: 'Leg press', sets: 2, reps: '5', pct: 80 }, null)).toBeNull(); // no history yet
  });

  test('edits keep to the input rules', () => {
    const c = coachWith(data(LEGACY));
    expect(build.field(c, 0, 0, 0, 'rpe', '11')).toBeNull();
    expect(build.field(c, 0, 0, 0, 'pct', '20')).toBeNull();
    expect(build.field(c, 0, 0, 0, 'rpe', '7.3').program.blocks[0].days.a[0]).toMatchObject({ rpe: 7.5, tgt: 'rpe' });
    expect(build.field(c, 0, 0, 0, 'wave', '70, 75,x 80, 200').program.blocks[0].days.a[0].wave).toEqual([70, 75, 80]);
    expect(build.field(c, 0, 0, 0, 'rest', '120').program.blocks[0].days.a[0].rest).toBe(120);
    expect(build.field(c, 0, 0, 0, 'prog', 'magic')).toBeNull();
    expect(build.removeBlock(c, 0)).toBeNull(); // the last block stays
    const two = build.addBlock(c).program;
    expect(two.blocks[1]).toEqual({ name: 'Block 2', weeks: 1, days: two.blocks[0].days }); // a copy
    const c2 = coachWith(data(two));
    expect(build.blockWeeks(c2, 1, -1)).toBeNull(); // at least 1 week
    expect(build.blockWeeks(c2, 1, 3).program.blocks[1].weeks).toBe(4);
    // One day per weekday: taking Monday for day B moves it off day A.
    const wd = build.toggleWd(coachWith(data(build.toggleWd(c, 0, 1).program)), 1, 1).program;
    expect(wd.days.map((d) => d.wd)).toEqual([[], [1]]);
    // removing a day removes it from every block
    expect(build.removeDay(c2, 0).program.blocks.map((b) => Object.keys(b.days))).toEqual([['b'], ['b']]);
  });

  test('workout card: a % of max lift gets its weight, target and reason; its own rest', () => {
    const p = twoBlocks();
    // Both days of week 1 done, so the plan moves on to week 2 (it waits for unfinished weeks).
    const sessions = {
      '2026-11-23_a': { date: '2026-11-23', W: 1, s: 'a', updated: 1, ex: { 'Bench press': [{ w: 200, r: 5 }] } },
      '2026-11-25_b': { date: '2026-11-25', W: 1, s: 'b', updated: 2, ex: { Squat: [{ w: 200, r: 5 }] } },
    };
    const c = coachWith(data(p, sessions, { start: '2026-11-23' }), 'a'); // week 2 → 75%
    const x = c.curPlan()[0];
    expect(x.pct).toBe(75);
    const card = cardModel(c, x, 0, c.vid(), null, []);
    const w = c.roundW(c.bestEst([{ w: 200, r: 5 }]) * 0.75, 'Bench press');
    expect(card.rows.map((r) => r.phW)).toEqual([String(w), String(w), String(w)]);
    expect(card.target).toBe('3 × 5 @ 75% of max');
    expect(card.suggestion).toMatchObject({ w, why: expect.stringMatching(/^75% of your best estimated max/) });
    expect(card.needsFirstSet).toBe(false);
    expect(restFor(c, 0, '', x).sec).toBe(150);
    expect(restFor(c, 0, '').sec).toBe(180); // timer setting without one
  });

  test('Program tab header and week view for a Builder program', () => {
    const c = coachWith(data(twoBlocks(), {}, { start: '2026-11-23' })); // week 2 of 4
    expect(headModel(c)).toMatchObject({ b2: true, meta: '2 days · rotation · 4-week cycle', week: 'Week 2 of 4 · Block 1, week 2 of 3' });
    const wv = weekViewModel(c, 1);
    expect(wv.title).toBe('Week 2 of 4');
    expect(wv.days[0].rows[0].text).toBe('3 × 5 · 75% of max');
    expect(wv.days[0].rows[0].chips).toEqual([{ dir: 'up', text: '75% → 80%' }]);
  });
});

describe('S11 Builder 2.0: screen', () => {
  test('schedule, weekdays, blocks and an exercise\'s details save as you go', async () => {
    const store = await openProgram(data(LEGACY));
    const p = () => store.get().profile.program;
    await press('sched-weekdays');
    expect(p()).toMatchObject({ v: 2, sched: 'weekdays' });
    await press('wd-0-1');
    await press('wd-1-4');
    expect(p().days.map((d) => d.wd)).toEqual([[1], [4]]);
    expect(screen.getByTestId('wd-text-0').props.children).toBe('Monday');

    await press('block-add');
    expect(p().blocks).toHaveLength(2);
    await press('block-weeks-up');
    expect(p().blocks[1].weeks).toBe(2); // the new block is the one shown
    await leave('block-name', 'Strength');
    expect(p().blocks[1].name).toBe('Strength');

    await press('bex-more-0-0');
    await press('bex-tgt-pct-0-0');
    expect(p().blocks[1].days.a[0]).toMatchObject({ tgt: 'pct', pct: 75 });
    await leave('bex-pct-0-0', '82');
    await leave('bex-rest-0-0', '200');
    await leave('bex-note-0-0', 'Pause on chest');
    await press('bex-prog-range-0-0');
    await leave('bex-inc-0-0', '2.5');
    expect(p().blocks[1].days.a[0]).toEqual({ n: 'Bench press', sets: 3, reps: '8', tgt: 'pct', pct: 82, rest: 200, note: 'Pause on chest', prog: 'range', inc: 2.5 });
    expect(p().blocks[0].days.a[0]).toEqual({ n: 'Bench press', sets: 3, reps: '8' }); // block 1 untouched
    expect(p().days[0].ex[0]).toEqual({ n: 'Bench press', sets: 3, reps: '8' }); // old shape = block 1

    await press('block-0');
    await press('block-remove');
    await press('block-remove'); // tap twice
    expect(p().blocks.map((b) => b.name)).toEqual(['Strength']);
    expect(screen.getByTestId('program-b2-week').props.children).toBe('Week 1 of 2 · Strength, week 1 of 2');
  });

  test('the 15-week plan opens in the Builder (tap twice), with swaps written in', async () => {
    const store = await openProgram({ profile: { start: '2026-11-30', unit: 'lb', swaps: { 'pushA|Bench press': 'DB bench press' } }, sessions: {} });
    expect(screen.queryByTestId('builder')).toBeNull();
    await press('builder-convert-btn');
    expect(store.get().profile.program).toBeUndefined();
    await press('builder-convert-btn');
    const p = store.get().profile.program;
    expect(p).toMatchObject({ v: 2, periodize: false });
    expect(p.ppl).toBeUndefined();
    expect(store.get().profile.swaps).toEqual({});
    expect(p.blocks[0].days.pushA[0].n).toBe('DB bench press');
    expect(screen.getByTestId('builder')).toBeTruthy();
    const c = createCoach({ now: () => T0, data: store.get(), view: { date: '2026-12-02', k: null } });
    expect(builderModel(c).days).toHaveLength(6);
    expect(convertPatch(c).program.blocks).toEqual(p.blocks); // already converted: same
  });
});
