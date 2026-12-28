import { act, render, screen, fireEvent } from '@testing-library/react-native';
import App from '../App';
import { setLifts } from '../test-utils/onboard';
import { createStore } from '../src/data';
import { createCoach } from '../src/coach';
import { resetRestTimer } from '../src/workout/appRest';
import { closeFocus } from '../src/workout/nav';
import { defaults, setupPatch } from '../src/setup/model';
import { addDays, mondayOf } from '../src/plan/rules';
import { applyEdits } from '../src/workout/edits';
import { lifeModel, whereLine } from '../src/plan/life';
import { programsModel } from '../src/plan/settings';
import { addOwnPatch, againPatch, changeOwnPatch, deletePatch, pausedPlans, renamePatch, resumePlanPatch } from '../src/program/plans';
import { draftGap, draftOf, edit, emptyDraft, isDone, liftBase, ownView, rawWeek, setTarget, toProgram, weekDraft } from '../src/program/own';
import { ruleWeight } from '../src/program/builder';
import { shouldAskFeel } from '../src/workout/FeelSheet';

// Build 21 (Nheil, 2026-12-23): your own programs. Build my own (28), All programs (39),
// Resume or start over (35) and Program finished (40).
const at = (iso) => new Date(iso + 'T18:00').getTime();
const START = '2026-12-07'; // a Monday
const MAXES = { Squat: '200', Bench: '140', Deadlift: '240' };
const coachAt = (today, data) => createCoach({ now: () => at(today), data, view: { date: today, k: null, W: null } });

// Volume 2 wk + Strength 1 wk, two days: Squat @ 70 %, then Bench press + a dumbbell row.
function draft(name = 'My block') {
  let d = emptyDraft(name);
  d = edit.removeDay(d, 0, 2);
  d = edit.addLifts(d, 0, 0, ['Squat']);
  d = edit.addLifts(d, 0, 1, ['Bench press', 'Chest-supported DB row']);
  d = edit.block(d, 0, { weeks: 2 });
  d = edit.copyBlock(d, 0);
  return edit.block(d, 1, { weeks: 1 });
}
const kinbar = (start = START, a = {}) => {
  const c = coachAt(start, { profile: {}, sessions: {} });
  return { unit: 'kg', start: mondayOf(start), ...setupPatch(c, { ...defaults(c, start), maxes: MAXES, ...a }, start) };
};
// Kinbar's plan paused, your own program running from START.
function mine(d = draft(), start = START) {
  let p = kinbar(start);
  const c = coachAt(start, { profile: p, sessions: {} });
  const { pid, patch } = addOwnPatch(c, toProgram(d));
  p = { ...p, ...patch };
  return { ...p, ...resumePlanPatch(coachAt(start, { profile: p, sessions: {} }), pid, { fresh: true }) };
}
const log = (p, today, k, wk) => ({ [`${today}_${k}`]: { date: today, s: k, dn: k, wk, updated: at(today), ex: { Squat: [{ w: 140, r: 5, e: 7 }] } } });

function memStorage() {
  const mem = new Map();
  return { getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}
async function openApp(today, profile, sessions = {}) {
  jest.setSystemTime(at(today));
  const store = createStore({ storage: memStorage(), now: () => Date.now() });
  await store.load();
  if (profile) await store.putProfile(profile);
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
const text = (id) => {
  const flat = (n) => (typeof n === 'string' ? n : n ? [].concat(n.children || []).map(flat).join('') : '');
  return flat(screen.getByTestId(id));
};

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

describe('the builder', () => {
  test('targets: % only for barbell squat, bench and deadlift lifts; the same effort when switched', () => {
    expect(liftBase('Paused squat')).toBe('Squat');
    expect(liftBase('Bench press')).toBe('Bench press');
    for (const n of ['Bulgarian split squat', 'DB bench press', 'Leg press', 'Barbell row']) expect(liftBase(n)).toBeNull();
    const e = draft().blocks[0].days[0].ex[0];
    expect(e).toMatchObject({ sets: 4, reps: '5', tgt: 'pct', pct: 70 });
    const r = setTarget(e, 'rpe');
    expect(r.rpe).toBeGreaterThanOrEqual(6);
    expect(setTarget(r, 'rpe')).toBe(r);
    expect(setTarget({ ...r, reps: '1', rpe: 10 }, 'pct').pct).toBe(100);
    expect(setTarget({ ...e, pct: 40 }, 'rpe').rpe).toBe(6);
  });

  test('draft → program → draft keeps everything; it says what is missing', () => {
    expect(draftGap(emptyDraft('x'))).toBe(0);
    const d = { ...draft(), meet: '2027-02-06' };
    expect(draftGap(d)).toBe(-1);
    const p = toProgram(d);
    expect(p).toMatchObject({ v: 2, own: true, meet: '2027-02-06', name: 'My block' });
    const back = draftOf(p);
    expect(back.blocks.map((b) => [b.name, b.weeks, b.days.map((x) => x.ex.map((e) => e.n))])).toEqual(d.blocks.map((b) => [b.name, b.weeks, b.days.map((x) => x.ex.map((e) => e.n))]));
    expect(toProgram(back, p).days.map((x) => x.k)).toEqual(p.days.map((x) => x.k));
  });
});

describe('Kinbar fills in the weights and changes nothing else', () => {
  test('70 % of a 200 max is 140; an RPE 8 comp lift gets a weight from the max', () => {
    const p = mine();
    const c = coachAt(START, { profile: p, sessions: {} });
    const x = c.planFor(p.program.days[0].k, 1)[0];
    expect(x.own).toBe(true);
    expect(ruleWeight(c, x, null).w).toBe(140);
    const d = edit.lift(draft(), 0, 0, 0, (e) => ({ ...setTarget(e, 'rpe'), rpe: 8 }));
    const q = mine(d);
    const c2 = coachAt(START, { profile: q, sessions: {} });
    const w = ruleWeight(c2, c2.planFor(q.program.days[0].k, 1)[0], null).w;
    expect(w).toBeGreaterThan(140);
    expect(w).toBeLessThan(180);
  });

  test('pain and a rough day leave it alone; readiness is not asked', () => {
    const p = mine();
    const k = p.program.days[0].k;
    const plain = coachAt(START, { profile: p, sessions: {} });
    const hurt = coachAt(START, { profile: { ...p, pain: [{ id: 'a', part: 'knee', side: 'left', n: 5, lvl: 9, date: START, status: 'active' }] }, sessions: {} });
    expect(hurt.planFor(k, 1)).toEqual(plain.planFor(k, 1));
    expect(shouldAskFeel(plain, null)).toBe(false);
  });

  test('swapping a % lift for another kind gives it an RPE target', () => {
    const p = mine();
    const list = coachAt(START, { profile: p, sessions: {} }).planFor(p.program.days[0].k, 1);
    const [y] = applyEdits(list, { list: [{ n: 'Leg press', from: 'Squat' }] });
    expect(y.n).toBe('Leg press');
    expect(y.pct).toBeUndefined();
    expect(y.rpe).toBeGreaterThanOrEqual(6);
  });
});

describe('weeks, pausing and the end', () => {
  test('starts at week 1 today and follows the calendar to the end', () => {
    const p = mine();
    const view = (today, sessions = {}) => coachAt(today, { profile: p, sessions });
    expect(rawWeek(view(START))).toBe(1);
    expect(whereLine(view(START), START)).toBe('Volume · week 1 of 2');
    expect(whereLine(view(addDays(START, 14)), addDays(START, 14))).toBe('Strength · week 1 of 1');
    expect(isDone(view(addDays(START, 20)))).toBe(false);
    expect(isDone(view(addDays(START, 21)))).toBe(true);
    const life = lifeModel(view(addDays(START, 21), log(p, START, p.program.days[0].k, 1)), addDays(START, 21));
    expect(life).toMatchObject({ kind: 'done', name: 'My block', weeks: 3, sessions: 1 });
    expect(life.kin.pid).toBeTruthy();
  });

  test('pause in week 2 with a day done, resume a month later: same week, that day stays done', () => {
    const p = mine();
    const wed = addDays(START, 9);
    const [a, b] = p.program.days.map((d) => d.k);
    const sessions = log(p, wed, a, 2);
    let c = coachAt(wed, { profile: p, sessions });
    const kin = pausedPlans(c).find((x) => x.program.kinbar);
    const q = { ...p, ...resumePlanPatch(c, kin.pid) };
    expect(q.program.kinbar).toBeTruthy();
    const x = q.plans.find((y) => y.program.own);
    expect(x.wk).toBe(2);
    expect(x.program.did).toEqual({ wk: 2, ks: [a] });
    const later = addDays(wed, 35);
    c = coachAt(later, { profile: q, sessions });
    const m = programsModel(c, later).rows;
    expect(m.map((y) => y.st)).toEqual(['on', 'pause']);
    expect(m[1]).toMatchObject({ pid: x.pid, wk: 2, sub: 'Paused · week 2 of 3' });
    const r = { ...q, ...resumePlanPatch(c, x.pid) };
    c = coachAt(later, { profile: r, sessions });
    expect(rawWeek(c)).toBe(2);
    expect(c.nextDay()).toBe(b);
    expect(ownView(c).weekDays(1).done).toBe(1);
    // Start over: week 1, new day keys, nothing ticked off.
    const f = { ...q, ...resumePlanPatch(coachAt(later, { profile: q, sessions }), x.pid, { fresh: true }) };
    c = coachAt(later, { profile: f, sessions });
    expect(rawWeek(c)).toBe(1);
    expect(f.program.days.map((d) => d.k)).not.toContain(a);
    expect(f.program.did).toBeUndefined();
  });

  test('a finished program can only be run again; it never ends up twice in the list', () => {
    const p = mine();
    const end = addDays(START, 22);
    const c = coachAt(end, { profile: p, sessions: {} });
    const again = { ...p, ...againPatch(c) };
    expect(rawWeek(coachAt(end, { profile: again, sessions: {} }))).toBe(1);
    const q = { ...p, ...resumePlanPatch(c, p.plans.find((x) => x.program.kinbar).pid) };
    const own = q.plans.filter((x) => x.program.own);
    expect(own).toHaveLength(1);
    expect(own[0].fin).toBe(end);
    expect(programsModel(coachAt(end, { profile: q, sessions: {} }), end).rows[1]).toMatchObject({ st: 'fin', sub: 'Finished Dec 29' });
  });

  test('rename, change and delete; Kinbar’s plan and the running program cannot be deleted', () => {
    const p = mine();
    const c = coachAt(START, { profile: p, sessions: {} });
    expect(renamePatch(c, p.program.pid, 'New name').program.name).toBe('New name');
    expect(renamePatch(c, p.program.pid, '  ')).toBeNull();
    expect(deletePatch(c, p.program.pid)).toBeNull();
    expect(deletePatch(c, p.plans.find((x) => x.program.kinbar).pid)).toBeNull();
    const two = { ...p, ...addOwnPatch(c, toProgram(draft('Other'))).patch };
    const c2 = coachAt(START, { profile: two, sessions: {} });
    const other = two.plans.find((x) => x.name === 'Other');
    expect(changeOwnPatch(c2, other.pid, toProgram(draft('Third'), other.program)).plans.find((x) => x.pid === other.pid).name).toBe('Third');
    expect(deletePatch(c2, other.pid).plans).toHaveLength(two.plans.length - 1);
  });
});

describe('in the app', () => {
  test('setup: Use your own → builder → units → lifts → bodyweight → Workout', async () => {
    const store = await openApp(START, null);
    await press('setup-own');
    await press('setup-next'); // the starter program, as it is
    await press('setup-next');
    await setLifts(MAXES);
    await press('setup-next');
    expect(has('setup-days-4')).toBe(false);
    await press('setup-next');
    const pr = store.get().profile;
    expect(pr.program).toMatchObject({ own: true, name: 'My program' });
    expect(pr.plan.kind).toBe('own');
    expect(has('ready-card')).toBe(false);
    expect(has('pain-row')).toBe(true);
    expect(has('plan-setup')).toBe(false);
    await press('tab-Workout');
    await press('wk-p-edit');
    expect(text('plan-title')).toBe('My program');
  });

  test('Your programs: create → saved → start it; rename, switch back, delete and Undo', async () => {
    const store = await openApp(START, kinbar());
    await press('tab-Workout');
    await press('wk-p-edit');
    await press('plan-switch');
    await press('programs-create');
    await press('own-empty');
    await press('own-day-0');
    await press('edit-add');
    await fireEvent.changeText(screen.getByTestId('lib-search'), 'Squat');
    await press('lib-Squat');
    await press('lib-add');
    await press('edit-update');
    await press('own-save');
    expect(store.get().profile.program.kinbar).toBeTruthy(); // saved, not started
    const { pid } = store.get().profile.plans[0];
    expect(text(`prog-${pid}-sub`)).toBe('New · 4 weeks');
    expect(text('prog-go')).toBe('Start program'); // it is the one picked
    await press('prog-go');
    expect(store.get().profile.program).toMatchObject({ own: true, pid });
    expect(store.get().profile.program.days).toHaveLength(1);
    await press('wk-p-edit');
    await press('plan-switch');
    expect(text(`prog-${pid}-sub`)).toBe('Running · week 1 of 4');
    expect(has('prog-go')).toBe(false);
    await press(`prog-${pid}-more`);
    expect(has('prog-delete')).toBe(false);
    await press('prog-rename');
    await fireEvent.changeText(screen.getByTestId('prog-name'), 'Winter block');
    await press('prog-name-save');
    expect(store.get().profile.program.name).toBe('Winter block');
    // Back to Kinbar's plan, then delete it.
    const kin = store.get().profile.plans.find((x) => x.program.kinbar).pid;
    await press(`prog-${kin}`);
    expect(text('prog-go')).toBe('Switch to Kinbar’s plan');
    await press('prog-go');
    expect(store.get().profile.program.kinbar).toBeTruthy();
    await press('wk-p-edit');
    await press('plan-switch');
    await press(`prog-${pid}-more`);
    await press('prog-delete');
    expect(store.get().profile.plans.some((x) => x.pid === pid)).toBe(false);
    await press('toast-action');
    expect(store.get().profile.plans.some((x) => x.pid === pid)).toBe(true);
  });

  test('leaving the editor with changes asks first; saving keeps the week', async () => {
    const p = mine();
    const store = await openApp(addDays(START, 7), p);
    await press('tab-Workout');
    await press('wk-p-edit');
    await press('plan-settings');
    await press('own-week-more');
    await press('own-build-back');
    expect(has('own-leave')).toBe(true);
    await press('sheet-close');
    expect(has('own-leave')).toBe(false);
    await press('own-save');
    expect(store.get().profile.program.blocks[0].weeks).toBe(3);
    expect(text('plan-week-sub')).toMatch(/^Volume/);
    await press(`plan-day-${p.program.days[0].k}`);
    await press(`plan-edit-${p.program.days[0].k}`);
    // Opened from the plan page, Update saves it.
    const first = store.get().profile.program.blocks[0].days[p.program.days[0].k][0];
    await press(`ed-${first.n}-more`);
    await press('edit-update');
    expect(store.get().profile.program.blocks[0].days[p.program.days[0].k][0].sets).toBe(+first.sets + 1);
  });

  test('finished: the card, then Run it again', async () => {
    const p = mine();
    const store = await openApp(addDays(START, 21), p);
    expect(text('life-done-title')).toBe('Program finished');
    await press('life-done-again');
    await press('life-done-go');
    expect(rawWeek(coachAt(addDays(START, 21), store.get()))).toBe(1);
    expect(has('life-done-title')).toBe(false);
  });

  test('Continue goes back to Kinbar’s plan', async () => {
    const store = await openApp(addDays(START, 21), mine());
    await press('tab-Workout');
    expect(screen.getAllByTestId('life-done-kin').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getAllByTestId('life-done-go')[0]);
    await act(async () => {});
    expect(store.get().profile.program.kinbar).toBeTruthy();
  });
});
