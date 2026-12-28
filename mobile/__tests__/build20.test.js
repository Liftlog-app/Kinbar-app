import { act, render, screen, fireEvent } from '@testing-library/react-native';
import App from '../App';
import { createStore } from '../src/data';
import { createCoach } from '../src/coach';
import { JUMPS, jumpOn, setJump, steadyMax } from '../src/coach/maxes';
import { trimLift } from '../src/coach/today';
import { bentoModel } from '../src/home/bento';
import { attemptsModel, useWeight } from '../src/meet/model';
import { buildMeetPlan } from '../src/plan/meet';
import { addDays, checkMeetPlan, doneWeeksKept, weeksOut } from '../src/plan/rules';
import { blockNow, changePatch, changedSpec, lengthsChange, lengthsModel, seqLeft } from '../src/plan/settings';
import { targetText } from '../src/plan/targets';
import { buildSpec } from '../src/plan/view';
import { maxCheck, planMax } from '../src/program/builder';
import { defaults, setupPatch } from '../src/setup/model';
import { resetRestTimer } from '../src/workout/appRest';
import { cardModel } from '../src/workout/logic';
import { closeFocus } from '../src/workout/nav';
import { whyChanged } from '../src/workout/focusLog';
import { changesFor } from '../src/workout/edits';

// Build 20 (Nheil, 2026-12-23): rough maxes (21), attempt limits (22), the taper warning (25)
// and Advanced (27).
const at = (iso) => new Date(iso + 'T18:00').getTime();
const START = '2026-12-02'; // a Wednesday
const MAXES = { Squat: '200', Bench: '140', Deadlift: '240' };
const coachAt = (today, profile, sessions = {}, k = null) => createCoach({ now: () => at(today), data: { profile, sessions }, view: { date: today, k, W: null } });
const setUp = (a = {}, start = START) => {
  const c = coachAt(start, {});
  return { unit: 'kg', start: addDays(start, -2), ...setupPatch(c, { ...defaults(c, start), maxes: MAXES, ...a }, start) };
};
const sq = (date, ...sets) => ({ [`${date}_A`]: { date, s: 'A', updated: at(date), ex: { Squat: sets } } });
function memStorage() {
  const mem = new Map();
  return { getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}
async function openApp(today, profile, sessions = {}) {
  jest.setSystemTime(at(today));
  const store = createStore({ storage: memStorage(), now: () => Date.now() });
  await store.load();
  await store.putProfile(profile);
  for (const [k, v] of Object.entries(sessions)) await store.putSession(k, v);
  await render(<App store={store} />);
  await act(async () => {});
  return store;
}
const press = async (id) => {
  await fireEvent.press(screen.getByTestId(id));
  await act(async () => {});
};
const has = (id) => !!screen.queryByTestId(id);
const text = (id) => [].concat(screen.getByTestId(id).props.children).join('');

beforeEach(() => {
  globalThis.__kinbarTest = false;
  globalThis.__kinbarNoSetup = false;
  jest.useFakeTimers({ now: at(START) });
  resetRestTimer(null);
});
afterEach(() => {
  closeFocus();
  globalThis.__kinbarTest = true;
  globalThis.__kinbarNoSetup = true;
  jest.useRealTimers();
});

describe('rough maxes (21)', () => {
  const one = sq('2026-12-07', { w: 190, r: 3, e: 8 });
  const two = { ...one, ...sq('2026-12-09', { w: 190, r: 3, e: 8 }) };
  test('2 heavy sets confirm a guess; easy, high-rep and no-RPE sets do not', () => {
    const p = setUp();
    expect(maxCheck(coachAt('2026-12-10', p), 'Squat')).toEqual({ n: 0, of: 2, ok: false });
    expect(maxCheck(coachAt('2026-12-10', p, sq('2026-12-07', { w: 150, r: 5, e: 6 }, { w: 150, r: 8, e: 9 }, { w: 180, r: 3 })), 'Squat').n).toBe(0);
    expect(maxCheck(coachAt('2026-12-10', p, one), 'Squat').n).toBe(1);
    expect(maxCheck(coachAt('2026-12-10', p, two), 'Squat').ok).toBe(true);
    expect(maxCheck(coachAt('2026-12-10', { ...p, maxSrc: 'tested' }, one), 'Squat')).toBeNull();
  });
  test('a guess never goes up on one heavy set, but can come down', () => {
    const p = setUp();
    expect(planMax(coachAt('2026-12-10', p, one), 'Squat')).toBe(200);
    expect(planMax(coachAt('2026-12-10', p, two), 'Squat')).toBeGreaterThan(204);
    expect(planMax(coachAt('2026-12-10', p, sq('2026-12-07', { w: 150, r: 3, e: 9 })), 'Squat')).toBe(195);
    const why = whyChanged(coachAt('2026-12-07', p), { Squat: [{ w: 190, r: 3, e: 8 }] })[0];
    expect(why.text).toBe('Squat max stays at 200 kg.');
    expect(why.why).toMatch(/1 of 2 heavy sets/);
  });
  test('Home marks the total and each unconfirmed lift', async () => {
    await openApp('2026-12-10', setUp({ bw: '92' }), two);
    expect(screen.getByTestId('total').props.children).toMatch(/^~/);
    await fireEvent.press(screen.getByTestId('total-card')); // DOTS and IPF GL fold out
    expect(screen.getByTestId('dots').props.children).toMatch(/^~/);
    expect(screen.queryByTestId('max-Squat-check')).toBeNull(); // confirmed: it reads like any other max
    expect(screen.getByTestId('max-Squat-v').props.children).not.toMatch(/~/);
    expect(screen.getByTestId('max-Bench-check').props.children).toBe('0 of 2');
    expect(screen.getByTestId('max-Bench-v').props.children).toBe('~140');
    expect(bentoModel(coachAt('2026-12-10', { ...setUp(), maxSrc: 'tested' })).rough).toBe(false);
  });
});

describe('attempts (22)', () => {
  const p = { ...setUp(), maxSrc: 'tested' };
  test('easy plan sets no longer pull the attempts down; a guess stops the 3rd at the max', () => {
    const easy = sq('2026-12-07', { w: 145, r: 5, e: 6 });
    const m = attemptsModel(coachAt('2026-12-10', p, easy), '2026-12-10', { mode: 'normal' });
    expect(m.lifts[0].max).toBe(200);
    expect(m.lifts[0].best).toBe(200);
    expect(m.lifts[0].att).toEqual([145, 192.5, 202.5]);
    expect(m.lifts[0].locked).toBe(true);
    const rough = attemptsModel(coachAt('2026-12-10', setUp()), '2026-12-10', { mode: 'bold' });
    expect(rough.lifts.map((l) => l.att[2])).toEqual([200, 140, 240]);
  });
  test('nothing Kinbar suggests ever gets flagged', () => {
    for (const mode of ['safe', 'normal', 'bold'])
      for (let w = 42.5; w < 320; w += 2.5) {
        const pr = { ...p, maxes: { Squat: w, Bench: w, Deadlift: w } };
        for (const l of attemptsModel(coachAt(START, pr), START, { mode }).lifts) expect(l.flags).toEqual([]);
      }
  });
  test('a 3rd over the best: Use fixes it, Keep quiets it for that weight', async () => {
    const m = attemptsModel(coachAt(START, p), START, { mode: 'normal', edits: { Squat: [180, 207.5, 210] } });
    expect(m.lifts[0].flags[0]).toMatchObject({ i: 2, w: 210, use: 205, text: 'Your 3rd is 5% over your best.' });
    expect(useWeight([180, 207.5, 210], 2, 205)).toEqual([180, 205, 205]);
    // Attempts open in the last 3 weeks.
    const store = await openApp(addDays(p.plan.meet, -5), { ...p, attempts: { meet: p.plan.meet, mode: 'normal', edits: { Squat: [180, 192.5, 210] } } });
    await press('tab-Workout');
    await press('wk-p-edit');
    await press('plan-attempts');
    await press('att-Squat-keep-2');
    expect(has('att-Squat-flag-2')).toBe(false);
    expect(has('att-Squat-2-warn')).toBe(false);
    await press('att-Squat-2');
    await press('key-plus');
    await press('key-done');
    expect(has('att-Squat-2-warn')).toBe(true);
    expect(has('att-Squat-flag-2')).toBe(true);
    await press('att-Squat-use-2');
    expect(store.get().profile.attempts.edits.Squat).toEqual([180, 192.5, 205]);
    expect(has('att-Squat-2-warn')).toBe(false);
  });
});

describe('Advanced (27)', () => {
  test('every way to split the weeks passes the meet plan rules', () => {
    for (const days of [3, 4, 5, 6])
      for (const meet of ['2027-02-19', '2027-02-20', '2027-02-21'])
        for (const taper of [1, 2])
          for (let peak = 1; peak <= 5; peak++)
            for (let vol = 0; vol <= 11 - taper - peak; vol++) {
              const R = weeksOut(START, meet);
              const list = [['vol', vol], ['str', R - vol - peak - taper], ['peak', peak], ['taper', taper]].map(([k, n]) => ({ k, n }));
              const plan = buildMeetPlan({ start: START, meet, daysPerWeek: days, seq: { list, skip: 0 } });
              expect(checkMeetPlan(plan)).toEqual([]);
            }
  });
  test('changed mid-block: done weeks stay, the block carries on, later changes keep the lengths', () => {
    const p = setUp();
    const today = addDays(START, 14); // week 3 of 11, Volume
    const m = lengthsModel(p.plan, today);
    expect(m.total).toBe(9);
    expect(m.rows.map((r) => [r.k, r.n])).toEqual([['vol', 2], ['str', 3], ['peak', 3], ['taper', 1]]);
    const s = changedSpec(p.plan, lengthsChange(p.plan, { vol: 3, str: 2, peak: 2, taper: 2 }, today), today);
    const a = buildSpec(p.plan);
    const b = buildSpec(s);
    expect(doneWeeksKept(a, b, a.weeks.slice(0, 2).map((w) => w.start))).toEqual([]);
    expect(checkMeetPlan(b, { from: 2 })).toEqual([]);
    expect(b.weeks[2].days).toEqual(a.weeks[2].days);
    const later = addDays(START, 28);
    const c = buildSpec(changedSpec(s, { len: 90 }, later));
    expect(c.weeks.map((w) => w.block)).toEqual(b.weeks.map((w) => w.block));
    // A meet a week later keeps the block you're in (Nheil 2026-12-27).
    const moved = buildSpec(changedSpec(s, { meet: addDays(p.plan.meet, 7) }, later));
    expect(moved.weeks).toHaveLength(12);
    expect(moved.weeks.slice(0, 5).map((w) => w.block)).toEqual(b.weeks.slice(0, 5).map((w) => w.block));
    expect(checkMeetPlan(moved, { from: 4 })).toEqual([]);
  });
  test('off-season: this block carries on from where it started, then the new lengths', () => {
    const p = setUp({ kind: 'off' });
    const today = addDays(START, 7 * 5); // week 6: Strength week 1
    expect(blockNow(p.plan, today)).toMatchObject({ k: 'str', week: 1 });
    const s = changedSpec(p.plan, { lens: { hyp: 3, str: 6, test: 3 } }, today);
    const w = buildSpec(s).weeks;
    expect(w.slice(0, 5)).toEqual(buildSpec(p.plan).weeks.slice(0, 5));
    expect(blockNow(s, today)).toMatchObject({ k: 'str', week: 1, of: 6 });
    expect(w.slice(5).map((x) => x.block[0]).join('')).toBe('SSSSSSPPPHHH');
  });
  test('top single: one set of 1 at RPE 8 first, blocks unchanged, off again cleanly', () => {
    const p0 = { ...setUp(), maxSrc: 'tested' };
    const today = addDays(START, 14);
    const c0 = coachAt(today, p0);
    const p = { ...p0, ...changePatch(c0, { top: true }, today) };
    const before = buildSpec(p0.plan);
    const plan = buildSpec(p.plan);
    expect(plan.weeks.map((w) => [w.block, !!w.deload])).toEqual(before.weeks.map((w) => [w.block, !!w.deload]));
    expect(checkMeetPlan(plan, { from: 2 })).toEqual([]);
    const c = coachAt(today, p, {}, 'C'); // heavy squat
    const x = c.curPlan().find((l) => l.n === 'Squat');
    expect(x).toMatchObject({ top: 8, sets: 4, reps: '5' });
    const card = cardModel(c, x, 0, 'id', null);
    expect(card.rows.map((r) => [r.label, r.phR])).toEqual([['Top', '1'], ['1', '5'], ['2', '5'], ['3', '5'], ['4', '5']]);
    expect(card.rows[0]).toMatchObject({ phW: '185', phE: '8' });
    expect(+card.rows[1].phW).toBe(155);
    expect(card.target).toBe('Top single @ RPE 8, then 4 × 5 @ 77.5% of max · RPE 6.5');
    expect(trimLift(x).top).toBeUndefined();
    // All 5 sets logged isn't an extra set to keep.
    const logged = (n) => changesFor([x], [x], () => n).rows.map((r) => r.k);
    expect(logged(5)).toEqual([]);
    expect(logged(6)).toEqual(['Sets']);
    const off = changePatch(coachAt(today, p), { top: false }, today);
    expect(buildSpec(off.plan).weeks.map((w) => w.days)).toEqual(before.weeks.map((w) => w.days));
  });
  test('target wording and weight jumps', () => {
    expect(targetText(87.5, '3', 'rpe')).toBe('RPE 8.5');
    expect(targetText(60, '5', 'rpe')).toBe('RPE 6 or less');
    expect(targetText(87.5, '3', 'both')).toBe('87.5% · RPE 8.5');
    expect(targetText(87.5, '3', 'pct', '% of max')).toBe('87.5% of max');
    const pr = setJump({}, 'big', '2026-12-10');
    expect([jumpOn(pr, '2026-12-09'), jumpOn(pr, '2026-12-10')]).toEqual([JUMPS.normal, JUMPS.big]);
    expect(steadyMax([200, 230], [0, JUMPS.small])).toBeCloseTo(202.5);
    expect(steadyMax([200, 150], [0, JUMPS.small])).toBeCloseTo(195);
  });
  test('the page: lengths save only when they fit', async () => {
    const store = await openApp(START, setUp());
    await press('tab-Workout');
    await press('wk-p-edit');
    await press('plan-settings');
    await press('ps-advanced');
    expect(text('adv-sum')).toBe('11 weeks left');
    expect(has('adv-save')).toBe(false);
    await press('adv-vol-plus');
    expect(text('adv-sum')).toBe('1 week over');
    await press('adv-save');
    expect(store.get().profile.plan.seq).toBeUndefined();
    await press('adv-peak-minus');
    await press('adv-save');
    expect(store.get().profile.plan.seq.list.map((b) => b.n)).toEqual([5, 3, 2, 1]);
    expect(has('adv-save')).toBe(false);
    await press('adv-target-rpe');
    await press('adv-top');
    await press('adv-jump-small');
    const pr = store.get().profile;
    expect([pr.targets, pr.plan.top, pr.jumps]).toEqual(['rpe', true, [{ at: START, v: 'small' }]]);
    expect(pr.program.blocks.length).toBe(11);
  });
});

test('taper week (25): more sets ask first, Keep changes nothing, Add anyway asks once', async () => {
  const p = setUp();
  const store = await openApp(addDays(p.plan.meet, -5), p);
  await press('tab-Workout');
  await press('wk-p-edit');
  if (!screen.queryAllByTestId(/^plan-edit-/).length) await press(screen.getAllByTestId(/^plan-day-[A-Z]$/)[0].props.testID);
  await press(screen.getAllByTestId(/^plan-edit-/)[0].props.testID);
  const plus = screen.getAllByTestId(/^de-.*-plus$/)[0].props.testID;
  await press(plus);
  expect(has('taper-sheet')).toBe(true);
  await press('taper-keep');
  expect(store.get().profile.plan.edits || []).toEqual([]);
  await press(plus);
  await press('taper-add');
  await press(plus);
  expect(has('taper-sheet')).toBe(false);
  await press('day-edit-back'); // the last week: saved for that day, there is no later one
  expect(store.get().profile.plan.edits).toHaveLength(1); // two taps, one change
  expect(store.get().profile.plan.edits[0]).toMatchObject({ op: 'sets', scope: 'today' });
});
