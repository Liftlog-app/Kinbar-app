import { act, render, screen, fireEvent, within } from '@testing-library/react-native';
import App from '../App';
import { createStore, normalize } from '../src/data';
import { createCoach } from '../src/coach';
import { resetRestTimer } from '../src/workout/appRest';
import { closeFocus } from '../src/workout/nav';
import { defaults, setupPatch, shiftMeet } from '../src/setup/model';
import { buildSpec, planView } from '../src/plan/view';
import { addDays, mondayOf, weeksOut } from '../src/plan/rules';
import { blockRuns } from '../src/plan/meet';
import { programsModel } from '../src/plan/settings';
import { afterMeetPatch, breakBefore, lifeModel, liftDays, pickUpPatch, prepStartsNow, whereLine } from '../src/plan/life';

// Build 18 (Nheil, 2026-12-22): the old Push Pull Legs screens are gone, and the plan copes
// when life happens: meet too close (17), far away (18, 33), a missed week (19), a meet that
// has passed (20), recovery week (29) and a block that ends (14).
const at = (iso) => new Date(iso + 'T18:00').getTime();
const START = '2026-12-02'; // a Wednesday
const MAXES = { Squat: '200', Bench: '140', Deadlift: '240' };
const coachAt = (today, data) => createCoach({ now: () => at(today), data, view: { date: today, k: null, W: null } });
// A profile that set up its plan on START.
function setUp(a = {}, start = START) {
  const c = coachAt(start, { profile: {}, sessions: {} });
  // The store saves the first week's Monday with a new profile.
  return { unit: 'kg', start: mondayOf(start), ...setupPatch(c, { ...defaults(c, start), maxes: MAXES, ...a }, start) };
}
const done = (date, s, extra) => ({ [`${date}_${s}`]: { date, s, dn: s, updated: at(date), ex: { Squat: [{ w: 100, r: 5, e: 7 }] }, ...extra } });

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

describe('the old Push Pull Legs plan is gone', () => {
  const PPL = { name: 'Push Pull Legs', ppl: true, periodize: true, days: [{ k: 'pushA', n: 'Push A', ex: [] }] };
  const sessions = done('2026-11-30', 'pushA');

  test('running: it is dropped, setup shows, and every workout stays', () => {
    const d = normalize({ profile: { unit: 'lb', bw: 90, plan: { kind: 'own' }, program: PPL, swaps: { a: 'b' } }, sessions });
    expect(d.profile).toEqual({ unit: 'lb', bw: 90, swaps: {} });
    expect(d.sessions).toEqual(sessions);
  });

  test('running with a paused Kinbar plan: that plan takes over again', () => {
    const p = setUp();
    const d = normalize({ profile: { ...p, program: PPL, plans: [{ pid: 'x', wk: 2, program: { ...p.program, pid: 'x' } }] }, sessions });
    expect(d.profile.program.kinbar).toBeTruthy();
    expect(d.profile.plans).toEqual([]);
    expect(d.profile.plan).toEqual(p.plan);
  });

  test('paused: only that one leaves the list; other programs and plans are untouched', () => {
    const p = setUp();
    const mine = { pid: 'm', program: { name: 'Mine', days: [] } };
    const d = normalize({ profile: { ...p, plans: [{ pid: 'x', program: PPL }, mine] }, sessions });
    expect(d.profile.plans).toEqual([mine]);
    expect(d.profile.program).toEqual(p.program);
    const clean = { ...p, plans: [mine] };
    expect(normalize({ profile: clean, sessions }).profile).toBe(clean);
  });

  test('in the app: no Program page, no Your programs row, no way to start the old plan', async () => {
    await openApp(START, setUp());
    await press('tab-More');
    expect(has('more-programs')).toBe(false);
    await press('tab-Workout');
    await press('wk-p-edit');
    await press('plan-switch');
    expect(screen.queryByText(/Push Pull Legs/)).toBeNull();
  });

  test('with your own program running, Kinbar’s paused plan is the one to switch to', async () => {
    const p = setUp();
    const own = { ...p, program: { name: 'Mine', days: [{ k: 'a', n: 'Day A', ex: [{ n: 'Squat', sets: 3, reps: '5' }] }] }, plan: { ...p.plan }, plans: [{ pid: 'k', wk: 1, at: START, program: { ...p.program, pid: 'k' } }] };
    const m = programsModel(coachAt(START, { profile: own, sessions: {} }), START);
    expect(m.rows[0]).toMatchObject({ name: 'Mine', st: 'on' });
    expect(m.rows.slice(1).map((x) => x.name)).toEqual(['Kinbar’s plan']);
    await openApp(START, own);
    await press('tab-Workout');
    await press('wk-p-edit');
    expect(has('prog-k')).toBe(true);
  });

  test('closing a workout goes back to the Workout tab and it keeps running', async () => {
    const store = await openApp(START, setUp());
    await press('tab-Workout');
    await press('wk-p-start');
    await press('feel-start');
    await act(async () => jest.advanceTimersByTime(4000));
    expect(has('focus')).toBe(true);
    await press('focus-exit');
    expect(has('wk-home')).toBe(true);
    expect(has('wk-live')).toBe(true);
    expect(Object.values(store.get().sessions).some((s) => s.live)).toBe(true);
    await press('wk-live');
    expect(has('focus')).toBe(true);
  });
});

describe('meet too close (17)', () => {
  test('under 6 weeks: Next explains Peak + Taper first; Change date goes back', async () => {
    await openApp(START, null);
    await press('setup-kind-meet');
    await press('setup-next');
    await press('setup-month-0');
    await press(`setup-day-${addDays(mondayOf(START), 26)}`);
    await press('setup-next');
    expect(has('short-sheet')).toBe(true);
    expect(within(screen.getByTestId('short-sheet')).getByText('Peak')).toBeTruthy();
    expect(within(screen.getByTestId('short-sheet')).getByText('3 weeks')).toBeTruthy();
    await press('short-change');
    expect(has('setup-month-0')).toBe(true);
    await press('setup-next');
    await press('short-ok');
    expect(has('setup-unit-kg')).toBe(true); // on to the units
  });
});

describe('meet far away (18, 33)', () => {
  const far = setUp({ meet: '2027-05-15' }); // 24 weeks
  test('off-season blocks alternate, then prep is the last 16 weeks', () => {
    const plan = buildSpec(far.plan);
    expect(plan.weeks).toHaveLength(24);
    const off = plan.weeks.filter((w) => w.phase === 'off');
    expect(off).toHaveLength(8);
    expect(blockRuns(plan).slice(0, 2)).toMatchObject([{ name: 'Hypertrophy', weeks: 4 }, { name: 'Strength', weeks: 4 }]);
    // Plans saved before this build keep the weeks they had.
    const { split, ...old } = far.plan;
    expect(split).toBe(true);
    expect(blockRuns(buildSpec(old))[0]).toMatchObject({ name: 'Hypertrophy', weeks: 8 });
  });

  test('every length from 17 to 40 weeks still adds up', () => {
    for (let n = 17; n <= 40; n++) {
      const p = buildSpec({ ...far.plan, meet: addDays('2026-12-05', 7 * (n - 1)) });
      expect(p.weeks).toHaveLength(n);
      expect(p.weeks.filter((w) => w.phase !== 'off')).toHaveLength(16);
      for (const r of blockRuns(p)) expect(r.weeks).toBeGreaterThan(0);
    }
  });

  test('the switch to prep happens by itself and says so', () => {
    const plan = buildSpec(far.plan);
    const start = plan.weeks.find((w) => w.phase !== 'off').start;
    expect(prepStartsNow(coachAt(start, { profile: far, sessions: {} }), start)).toBe(true);
    const before = addDays(start, -1);
    expect(prepStartsNow(coachAt(before, { profile: far, sessions: {} }), before)).toBe(false);
    expect(planView(coachAt(before, { profile: far, sessions: {} }), before).prep).toBe(8);
  });

  test('Meet plan names the block you’re in; the others unfold around it, in order', async () => {
    await openApp(START, far);
    await press('tab-Workout');
    await press('wk-p-edit');
    expect(screen.getByTestId('plan-road-name').props.children).toBe('Hypertrophy');
    expect(screen.queryAllByTestId(/^plan-block-/)).toHaveLength(0);
    await press('plan-road');
    expect(screen.queryAllByTestId(/^plan-block-/).length).toBeGreaterThan(4);
    await press('plan-block-5'); // the week card goes to that block, and the road closes
    expect(screen.getByTestId('plan-road').props.accessibilityState).toMatchObject({ expanded: false });
    expect(screen.getByTestId('plan-week-title').props.children).toBe('Week 5');
    expect(has('plan-attempts')).toBe(false); // not open yet
    screen.unmount();
    await openApp('2027-02-02', far);
    await press('tab-Workout');
    await press('wk-p-edit');
    expect(screen.getByTestId('plan-road-name').props.children).toBe('Volume');
    await press('plan-road');
    expect(screen.getByTestId('plan-block-1').props.accessibilityLabel).toMatch(/done$/);
    expect(screen.getByTestId('plan-week-sub').props.children).toMatch(/^Volume/);
  });
});

describe('a missed week (19)', () => {
  const meet = setUp(); // 11 weeks
  const off = setUp({ kind: 'off' });
  const last = done('2026-12-04', 'A');

  test('7 full days off asks; 6 do not; an import does not count', () => {
    expect(lifeModel(coachAt('2026-12-11', { profile: meet, sessions: last }), '2026-12-11')).toBeNull();
    expect(lifeModel(coachAt('2026-12-12', { profile: meet, sessions: last }), '2026-12-12')).toMatchObject({ kind: 'missed', missed: 7, pickUp: null, week: 2 });
    const imp = done('2026-12-04', 'A', { src: 'hevy' });
    expect(breakBefore(coachAt('2026-12-20', { profile: meet, sessions: imp }), '2026-12-20')).toBeNull();
    // A workout from before this plan isn't a break in it.
    expect(breakBefore(coachAt('2026-12-20', { profile: meet, sessions: done('2026-11-10', 'A') }), '2026-12-20')).toBeNull();
  });

  test('the first session back is about 5 % lighter, only the first, and never in Peak or Taper', () => {
    const d = (sessions) => ({ profile: meet, sessions });
    const top = (c, k) => {
      c.set({ view: { ...c.__view(), k } });
      return c.curPlan().find((x) => x.pct).pct;
    };
    const k = coachAt('2026-12-14', d(last)).nextDay();
    const normal = coachAt('2026-12-14', d({ ...last, ...done('2026-12-12', 'B') }));
    const back = coachAt('2026-12-14', d(last));
    const a = top(back, k);
    const b = top(normal, k);
    expect(a).toBeLessThan(b);
    expect(a).toBeGreaterThan(b * 0.93);
    // Second session the same day or later: back to the plan.
    expect(top(coachAt('2026-12-15', d({ ...last, ...done('2026-12-14', k) })), k)).toBe(b);
    const plan = buildSpec(meet.plan);
    const peak = plan.weeks.find((w) => w.block === 'Peak').start;
    const c = coachAt(peak, d(last));
    c.set({ view: { ...c.__view(), k: c.nextDay() } });
    expect(c.backToday()).toBe(false);
  });

  test('meet prep only stays on schedule; the card goes once answered', async () => {
    const store = await openApp('2026-12-14', meet, last);
    await press('tab-Workout');
    expect(has('life-missed')).toBe(true);
    expect(has('life-stay')).toBe(false); // nothing to choose: the meet date is fixed
    expect(has('life-up')).toBe(false);
    await press('life-back');
    expect(store.get().profile.backAt).toBe('2026-12-04');
    expect(has('life-missed')).toBe(false);
    expect(has('wk-p-start')).toBe(true);
  });

  test('off-season can pick up where you left off: the plan moves, done weeks stay done', () => {
    const sessions = { ...last };
    const today = '2026-12-21'; // week 4 by the calendar, stopped in week 1
    const c = coachAt(today, { profile: off, sessions });
    const m = lifeModel(c, today);
    expect(m).toMatchObject({ kind: 'missed', week: 4, pickUp: 1 });
    const patch = pickUpPatch(c, today, m.last);
    const c2 = coachAt(today, { profile: { ...off, ...patch }, sessions });
    expect(c2.wkOf(c2.curW())).toBe(1);
    expect(weeksOut(patch.plan.start, today)).toBe(1);
    expect(planView(c2, today).cur).toBe(0);
    expect(lifeModel(c2, today)).toBeNull();
  });
});

describe('the meet has passed (20, 29)', () => {
  const p = setUp({ meet: '2026-12-26' }, '2026-10-12');
  test('the day after, it asks once a day until answered; didn’t compete starts recovery', async () => {
    const store = await openApp('2026-12-27', p);
    expect(has('ask-sheet')).toBe(true);
    await press('ask-none');
    await press('ask-go');
    const pr = store.get().profile;
    expect(pr.plan).toMatchObject({ kind: 'off', rec: 2, after: '2026-12-26' });
    expect(pr.maxes).toEqual({ Squat: 200, Bench: 140, Deadlift: 240 });
    expect(screen.getByTestId('life-recovery-title').props.children).toBe('Rest up');
  });

  test('recovery week: 3 easy sessions at about 60 %, then Next block', () => {
    const c = coachAt('2026-12-28', { profile: p, sessions: {} });
    const pr = { ...p, ...afterMeetPatch(c, '2026-12-28') };
    expect(pr.plan.rec).toBe(1);
    const c2 = coachAt('2026-12-28', { profile: pr, sessions: {} });
    expect(lifeModel(c2, '2026-12-28')).toMatchObject({ kind: 'recovery', then: '2027-01-04' });
    const days = liftDays(c2);
    expect(days.map((d) => d.k)).toEqual(['R1', 'R2', 'R3']);
    expect(c2.nextDay()).toBe('R1');
    for (const d of days) for (const x of c2.planFor(d.k, 1)) if (x.pct) expect(x.pct).toBeLessThanOrEqual(60);
    // After recovery: normal days only, and the next block to pick.
    const c3 = coachAt('2027-01-04', { profile: pr, sessions: done('2027-01-01', 'R3') });
    expect(lifeModel(c3, '2027-01-04')).toMatchObject({ kind: 'block', ended: 'Recovery', next: 'Hypertrophy' });
    expect(liftDays(c3).some((d) => d.k[0] === 'R')).toBe(false);
    expect(liftDays(c3).map((d) => d.k)).toContain(c3.nextDay());
  });

  test('answered weeks later: straight to the blocks, no recovery', () => {
    const c = coachAt('2027-01-20', { profile: p, sessions: {} });
    expect(lifeModel(c, '2027-01-20').kind).toBe('ask');
    expect(afterMeetPatch(c, '2027-01-20').plan.rec).toBeUndefined();
  });

  test('the meet moved: the date starts empty, a day ahead is picked, the plan is rebuilt', async () => {
    expect(shiftMeet('2026-12-26', 1, '2026-12-28')).toBe('2027-01-02');
    const store = await openApp('2026-12-28', p);
    await press('ask-move');
    await press('ask-go');
    await press('move-go'); // nothing picked yet
    expect(store.get().profile.plan.meet).toBe('2026-12-26');
    await press(screen.getAllByTestId(/^setup-day-/).find((d) => !(d.props.accessibilityState || {}).disabled && d.props.testID > 'setup-day-2026-12-31').props.testID);
    await press('move-go');
    const pr = store.get().profile;
    expect(pr.plan.kind).toBe('meet');
    expect(pr.plan.meet > '2026-12-28').toBe(true);
    expect(has('ask-sheet')).toBe(false);
  });

  test('Log my results opens Meet results and then recovery', async () => {
    const store = await openApp('2026-12-28', p);
    await press('ask-go');
    await press('res-save');
    const pr = store.get().profile;
    expect(pr.meets[0].date).toBe('2026-12-26');
    expect(pr.plan).toMatchObject({ kind: 'off', rec: 1 });
    expect(has('plan-setup')).toBe(false);
    expect(has('life-after')).toBe(true);
  });
});

describe('where you are, and a block that ends (14)', () => {
  const off = setUp({ kind: 'off' }, '2026-11-30');
  test('Home line: weeks to the meet, or block and week', () => {
    const m = setUp({ meet: '2027-02-13' });
    expect(whereLine(coachAt(START, { profile: m, sessions: {} }), START)).toBe('11 weeks to meet');
    expect(whereLine(coachAt('2027-02-08', { profile: m, sessions: {} }), '2027-02-08')).toBe('Meet week');
    expect(whereLine(coachAt('2027-02-13', { profile: m, sessions: {} }), '2027-02-13')).toBe('Meet day');
    expect(whereLine(coachAt('2026-12-09', { profile: off, sessions: {} }), '2026-12-09')).toBe('Hypertrophy · week 2 of 5');
  });

  test('the first week after a block: pick the next one, the suggested one is ready', async () => {
    const today = '2027-01-04'; // week 6: Hypertrophy (5) is over
    const sessions = done('2027-01-01', 'A');
    const store = await openApp(today, off, sessions);
    expect(screen.getByTestId('life-block-title').props.children).toBe('Hypertrophy block done');
    await press('life-next');
    expect(has('next-page')).toBe(true);
    await press('nb-start');
    expect(store.get().profile.plan.next).toEqual({ k: 'str', at: 5 });
    const c = coachAt(today, store.get());
    expect(lifeModel(c, today)).toBeNull();
    expect(whereLine(c, today)).toMatch(/^Strength · week 1 of/);
  });
});

test('the app left open overnight notices the new day when you come back to it', async () => {
  const { AppState } = require('react-native');
  AppState.addEventListener.mockClear();
  await openApp('2027-02-12', setUp({ meet: '2027-02-13' }));
  expect(has('ask-sheet')).toBe(false);
  jest.setSystemTime(at('2027-02-14'));
  await act(async () => AppState.addEventListener.mock.calls.forEach(([, fn]) => fn('active')));
  expect(has('ask-sheet')).toBe(true);
});

// Found by clicking through every date in a preview (2026-12-23).
describe('dates checked end to end', () => {
  const p = setUp({ meet: '2026-12-26' }, '2026-10-12');
  test('saving meet results leaves the page before the plan changes', async () => {
    const store = await openApp('2026-12-27', p);
    await press('ask-go');
    // A slow save draws the screen in between: it used to crash there.
    const put = store.putProfile;
    let free;
    store.putProfile = async (x) => {
      const r = await put(x);
      await new Promise((ok) => (free = ok));
      return r;
    };
    await press('res-save');
    for (let i = 0; i < 4 && free; i++) await act(async () => free());
    expect(has('life-recovery-title')).toBe(true);
    expect(has('res-save')).toBe(false);
  });

  test('meet day and a finished meet week show the attempts, not a workout or Welcome back', async () => {
    const last = done('2026-12-11', 'A');
    expect(lifeModel(coachAt('2026-12-26', { profile: p, sessions: last }), '2026-12-26').kind).toBe('meetday');
    const wk = buildSpec(p.plan).weeks.at(-1);
    expect(wk.days.length).toBeGreaterThan(0);
    const early = wk.days[0].date;
    expect(lifeModel(coachAt(early, { profile: p, sessions: last }), early)).toBeNull();
    const all = Object.assign({}, ...wk.days.map((d) => done(d.date, d.k)));
    expect(lifeModel(coachAt('2026-12-25', { profile: p, sessions: all }), '2026-12-25').kind).toBe('ready');
    await openApp('2026-12-26', p, last);
    expect(screen.getByTestId('life-meet-title').props.children).toBe('Meet day');
    expect(has('hero-start')).toBe(false);
    await press('life-attempts');
    expect(has('att-mode-bold')).toBe(true);
  });

  test('recovery: no Start once the 3 sessions are in', () => {
    const pr = { ...p, ...afterMeetPatch(coachAt('2026-12-28', { profile: p, sessions: {} }), '2026-12-28') };
    const two = { ...done('2026-12-28', 'R1'), ...done('2026-12-30', 'R2') };
    expect(lifeModel(coachAt('2026-12-31', { profile: pr, sessions: two }), '2026-12-31')).toMatchObject({ kind: 'recovery', done: false });
    const three = { ...two, ...done('2027-01-01', 'R3') };
    expect(lifeModel(coachAt('2027-01-01', { profile: pr, sessions: three }), '2027-01-01')).toMatchObject({ kind: 'recovery', done: true });
  });

  test('after picking up where you left off, the first session is lighter and a later break still counts', () => {
    const off = setUp({ kind: 'off' });
    const sessions = done('2026-12-04', 'A');
    const patch = pickUpPatch(coachAt('2026-12-21', { profile: off, sessions }), '2026-12-21', '2026-12-04');
    const profile = { ...off, ...patch };
    const c = coachAt('2026-12-21', { profile, sessions });
    c.set({ view: { ...c.__view(), k: c.nextDay() } });
    expect(c.backToday()).toBe(true);
    const later = { ...sessions, ...done('2026-12-21', 'B') };
    expect(lifeModel(coachAt('2027-01-12', { profile, sessions: later }), '2027-01-12')).toMatchObject({ kind: 'missed', missed: 21 });
  });
});
