import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { liftText, pickMeet, setLift } from '../test-utils/onboard';
import { createStore } from '../src/data';
import { convertUnits } from '../src/data/units';
import { createCoach } from '../src/coach';
import { resetRestTimer } from '../src/workout/appRest';
import { planMax } from '../src/program/builder';
import { whyChanged } from '../src/workout/focusLog';
import { SPOTS, changeLines, loads, lvlOf, painLift, ratingOf, spare } from '../src/coach/pain';
import { isRough, roughLines, trimLift } from '../src/coach/today';
import { ANCHORS, SHEET, frameAt, project, spotAt } from '../src/body/anchors';
import { parseCsv, toCsv } from '../src/transfer/csv';
import { importedMaxes, maxDetails, meetsCsv, planImport, readDate, readFile, readMins, setLine, withImport, withoutImport, workoutsCsv } from '../src/transfer/model';
import { buildSpec } from '../src/plan/view';
import { defaults, setupPatch } from '../src/setup/model';
import * as files from '../src/transfer/files';

jest.mock('../src/transfer/files', () => ({ pickText: jest.fn(), shareText: jest.fn(async () => ({})) }));

// Build 15: pain check (10e) on the 3D body, a rough day trims the workout (10a), Strong /
// Hevy import and CSV export (38).
const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026
const TODAY = '2026-12-02';
const memStorage = () => {
  const mem = new Map();
  return { getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
};
const coachAt = (profile, sessions = {}, k = null) => {
  const c = createCoach({ now: () => T0 });
  c.set({ data: { profile, sessions }, view: { tab: 'today', date: TODAY, k, W: null } });
  return c;
};
const started = (kind = 'off') => {
  const c = coachAt({});
  return setupPatch(c, { ...defaults(c, TODAY), kind, unit: 'kg', days: 4, maxes: { Squat: '200', Bench: '140', Deadlift: '240' } }, TODAY);
};
const pain = (o) => ({ pain: Object.fromEntries(Object.entries(o).map(([k, n]) => [k, { n, lvl: lvlOf(n), date: TODAY }])) });
const P = (o) => Object.entries(o).map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n);

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
  files.pickText.mockReset();
  files.shareText.mockClear();
});
afterEach(() => {
  globalThis.__kinbarTest = true;
  globalThis.__kinbarPagedFocus = true;
  globalThis.__kinbarNoSetup = true;
  jest.useRealTimers();
});
async function open(profile, sessions = {}) {
  globalThis.__kinbarTest = false;
  globalThis.__kinbarPagedFocus = false;
  const store = createStore({ storage: memStorage(), now: () => Date.now() });
  await store.load();
  if (profile) await store.putProfile(profile);
  for (const [id, d] of Object.entries(sessions)) await store.putSession(id, d);
  await render(<App store={store} />);
  await screen.findByTestId('screen-Home');
  return store;
}

describe('pain rules', () => {
  const squat = { n: 'Squat', base: 'Squat', sets: 4, reps: '3', pct: 85, note: '85% of max' };
  const pause = { n: 'Pause squat', base: 'Squat', sets: 3, reps: '6', pct: 60, note: '60% of max' };
  test('1-2 keep the lift, 3 makes it technique or swaps it, 4-5 skip it', () => {
    expect(painLift(P({ 'knee-R': 1 }), squat)).toMatchObject({ sets: 4, pct: 85 });
    expect(painLift(P({ 'knee-R': 2 }), squat).pct).toBeLessThan(85.1);
    expect(painLift(P({ 'knee-R': 2 }), pause)).toMatchObject({ n: 'Pause squat', sets: 2 });
    expect(painLift(P({ 'knee-R': 3 }), squat)).toMatchObject({ n: 'Squat', sets: 3, reps: '3', pct: 70, note: '70% of max' });
    const sw = painLift(P({ 'knee-R': 3 }), pause);
    expect(sw.porig).toBe('Pause squat');
    expect(loads('knee', sw.n)).toBe(false);
    expect(sw.pct).toBeUndefined();
    for (const n of [4, 5]) expect(painLift(P({ 'knee-R': n }), squat).skip).toBe(true);
    const bench = { n: 'Bench press', base: 'Bench press', sets: 3, reps: '5', pct: 75 };
    expect(painLift(P({ 'knee-R': 5 }), bench)).toBe(bench);
  });
  test('technique work never makes a light day heavier', () => {
    expect(painLift(P({ lowback: 3 }), { n: 'Deadlift', base: 'Deadlift', sets: 2, reps: '2', pct: 60 })).toMatchObject({ sets: 2, reps: '2', pct: 60 });
  });
  test('a swap never lands on another sore spot', () => {
    const all = new Set();
    for (const kind of ['meet', 'off']) for (const w of buildSpec({ ...started(kind).plan, len: 90 }).weeks) for (const d of w.days) for (const l of d.lifts) all.add(l.n);
    for (const [a] of SPOTS) for (const [b] of SPOTS) for (const n of all) {
      const pains = P({ [a]: 3, [b]: 3 });
      const s = spare(pains, n);
      if (s) expect([a, b, n, s, loads(a, s) || loads(b, s)]).toEqual([a, b, n, s, false]);
    }
  });
  test('the old 0-10 record still reads, and ratings land in the older app’s bands', () => {
    expect([0, 1, 2, 3, 4, 5].map((n) => ratingOf({ lvl: lvlOf(n) }))).toEqual([0, 1, 2, 3, 4, 5]);
    expect(ratingOf({ lvl: 5 })).toBe(3);
    expect(lvlOf(3)).toBeGreaterThanOrEqual(4);
    expect(lvlOf(4)).toBeGreaterThanOrEqual(7);
  });
  test('the coach applies it to Kinbar’s plan, not to a Free session, and says it in words', () => {
    const c = coachAt({ ...started(), ...pain({ lowback: 3 }) }, {}, 'B');
    const plan = c.curPlan();
    expect(plan.find((x) => x.n === 'Deadlift')).toMatchObject({ pct: 70, sets: 3, reps: '3' });
    expect(plan.some((x) => x.porig === 'Barbell row')).toBe(true);
    const free = coachAt({ ...started(), ...pain({ lowback: 5 }), routines: [{ id: 'x', name: 'Free', ex: [{ n: 'Deadlift', sets: 3, reps: '5' }] }] }, {}, 'r-x');
    expect(free.curPlan()[0]).toMatchObject({ n: 'Deadlift', sets: 3 });
    expect(free.curPlan()[0].skip).toBeFalsy();
    const line = changeLines(P({ lowback: 3 }), c.planFor('B', 1))[0];
    expect(line.text).toMatch(/Deadlift is technique only/);
    expect(line.text).toMatch(/Barbell row swapped for/);
  });
});

describe('rough day', () => {
  const rough = { ready: { date: TODAY, sl: 2, so: 4, en: 2 } };
  test('% lifts drop about 4 %, heavy singles lose one, accessories lose a set; only on rough answers', () => {
    expect(isRough(rough.ready)).toBe(true);
    expect(isRough({ sl: 4, so: 4, en: 4 })).toBe(false);
    expect(trimLift({ n: 'Squat', pct: 90, reps: '1', sets: 2, note: '90% of max' })).toMatchObject({ pct: 86.5, sets: 1, note: '86.5% of max' });
    expect(trimLift({ n: 'Leg curl', sets: 3, reps: '8–12' }).sets).toBe(2);
    const full = coachAt(started(), {}, 'A').curPlan();
    const c = coachAt({ ...started(), ...rough }, {}, 'A');
    expect(c.curPlan().find((x) => x.n === 'Squat').pct).toBeCloseTo(full.find((x) => x.n === 'Squat').pct * 0.96, 0);
    expect(c.readyAdj()).toBe(0);
    expect(coachAt({ ...started(), ready: { ...rough.ready, date: '2026-12-01' } }, {}, 'A').curPlan()).toEqual(full);
    expect(roughLines(full, () => 100, 'kg').join(' ')).toMatch(/One set less: Leg curl/);
  });
  test('it can’t lower a max', () => {
    const p = { ...started(), maxAt: '2026-11-01' };
    const day = (lite) => ({ s: { date: '2026-12-01', s: 'C', ex: { Squat: [{ w: 150, r: 3, e: 8 }] }, ...(lite ? { lite: ['Squat'] } : {}) } });
    expect(planMax(coachAt(p, day(false)), 'Squat')).toBeLessThan(200);
    expect(planMax(coachAt(p, day(true)), 'Squat')).toBe(200);
    expect(whyChanged(coachAt(p), { Squat: [{ w: 150, r: 3, e: 8 }] }, ['Squat'])[0]).toMatchObject({ tone: 'same', why: expect.stringMatching(/made lighter/) });
  });
  test('Start asks, says what changes, and trims the workout', async () => {
    await open(started());
    await fireEvent.press(screen.getByTestId('hero-start'));
    for (const id of ['feel-sl-2', 'feel-so-4', 'feel-en-2']) await fireEvent.press(screen.getByTestId(id));
    expect(screen.getByTestId('feel-lighter')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('feel-start'));
    await act(async () => { jest.advanceTimersByTime(4000); });
    expect(screen.getByTestId('lname-0')).toBeTruthy();
    expect(screen.getByTestId('list-title').props.children).toMatch(/ · lighter$/);
    const kg = +/([0-9.]+)$/.exec(screen.getByTestId('cell-w-0-0').props.accessibilityLabel)[1];
    expect(kg).toBe(120); // 60% of 200; 62.5% on a normal day
  });
});

describe('3D body', () => {
  test('every spot can be tapped from some side, and left and right don’t mix', () => {
    const H = 320;
    for (const p of ANCHORS) {
      const ok = [0, 45, 90, 135, 180, 225, 270, 315].some((d) => {
        const q = project(p, d, H);
        return q.show >= 0.5 && spotAt(q.x, q.y, d, H) === p.key;
      });
      expect([p.key, ok]).toEqual([p.key, true]);
      const q = project(p, 0, H);
      expect(q.x >= 0 && q.x <= (SHEET.w * H) / SHEET.h && q.y >= 0 && q.y <= H).toBe(true);
    }
    const knee = (k) => project(ANCHORS.find((p) => p.key === k), 0, H).x;
    expect(knee('knee-L')).toBeGreaterThan(knee('knee-R')); // facing you, their left is on your right
    expect(spotAt(0, 0, 0, H)).toBeNull();
  });
  test('turning past the back mirrors the same pictures', () => {
    expect(frameAt(0)).toEqual({ i: 0, flip: false });
    expect(frameAt(180)).toEqual({ i: 24, flip: false });
    expect(frameAt(270)).toEqual({ i: 12, flip: true });
    expect(frameAt(-90)).toEqual({ i: 12, flip: true });
  });
  test('Home → pain check: tap the knee, rate it, save, then mark it better', async () => {
    const store = await open(started());
    await fireEvent.press(screen.getByTestId('pain-row'));
    expect(screen.getByTestId('pain-save').props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId('pain-list'));
    await fireEvent.press(screen.getByTestId('pain-add-knee-R'));
    await fireEvent.press(screen.getByTestId('pain-knee-R-4'));
    expect(screen.getByTestId('pain-line-knee-R')).toBeTruthy();
    expect(screen.getByText(/worth a doctor or physio/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('pain-save'));
    expect(store.get().profile.pain['knee-R']).toEqual({ n: 4, lvl: 7, date: TODAY });
    await fireEvent.press(screen.getByTestId('pain-row'));
    await fireEvent.press(screen.getByTestId('pain-better-knee-R'));
    await fireEvent.press(screen.getByTestId('pain-save'));
    expect(ratingOf(store.get().profile.pain['knee-R'])).toBe(0);
    expect(screen.getByTestId('pain-row').props.accessibilityLabel).toMatch(/Nothing logged/);
  });
});

const STRONG = `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2026-11-20 18:05:00,"Legs, heavy",1h 05m,Squat (Barbell),W,60,5,0,0,,,
2026-11-20 18:05:00,"Legs, heavy",1h 05m,Squat (Barbell),1,180,3,0,0,"He said ""go""
twice",,8
2026-11-20 18:05:00,"Legs, heavy",1h 05m,Squat (Barbell),Rest Timer,0,0,0,180,,,
2026-11-20 18:05:00,"Legs, heavy",1h 05m,Zercher Thing,1,80,8,0,0,,,
2026-11-22 09:00:00,Push,45m,Bench Press (Barbell),1,120,5,0,0,,,
`;
const STRONG_ANDROID = 'Workout #;Date;Workout Name;Duration (sec);Exercise Name;Set Order;Weight (kg);Reps;RPE\r\n1;2026-11-20 18:05:00;Legs;3900;"Deadlift (Barbell)";1;"200,5";2;9\r\n';
const HEVY = `"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_lbs","reps","distance_miles","duration_seconds","rpe"
"Pull","28 Nov 2026, 17:29","28 Nov 2026, 18:29","","Deadlift (Barbell)",,"",0,"warmup",135,5,,,
"Pull","28 Nov 2026, 17:29","28 Nov 2026, 18:29","","Deadlift (Barbell)",,"",1,"normal",441,2,,,8.5
"Pull","28 Nov 2026, 17:29","28 Nov 2026, 18:29","","Plank",,"",0,"normal",,,,60,
`;

describe('import and export', () => {
  test('reads Strong (both kinds) and Hevy, leaves out warm-ups, timers and timed sets', () => {
    const s = readFile(STRONG);
    expect(s).toMatchObject({ app: 'Strong', unit: null });
    expect(s.workouts).toHaveLength(2);
    expect(s.workouts[0]).toMatchObject({ title: 'Legs, heavy', date: '2026-11-20', mins: 65 });
    expect(s.workouts[0].sets.map((x) => x.w)).toEqual([180, 80]);
    expect(readFile(STRONG_ANDROID)).toMatchObject({ unit: 'kg', workouts: [{ mins: 65, sets: [{ w: 200.5, r: 2, e: 9 }] }] });
    const h = readFile(HEVY);
    expect(h).toMatchObject({ app: 'Hevy', unit: 'lb', workouts: [{ date: '2026-11-28', mins: 60 }] });
    expect(h.workouts[0].sets).toHaveLength(1);
    expect(readFile('a,b\n1,2').error).toMatch(/Strong or Hevy/);
    expect(readFile('').error).toBeTruthy();
    expect(readDate('nonsense')).toBeNull();
    expect(readMins('1h 5m')).toBe(65);
    expect(parseCsv(toCsv([['a"b', 'c,d', 'e\nf']]))).toEqual([['a"b', 'c,d', 'e\nf']]);
  });
  test('matches lifts, converts units, and a second import adds nothing', () => {
    const c = coachAt(started());
    const imp = planImport(c, readFile(HEVY));
    const [d] = Object.values(imp.sessions);
    expect(d).toMatchObject({ dn: 'Pull', src: 'hevy', live: false });
    expect(d.ex.Deadlift[0].w).toBeCloseTo(200, 0);
    const s = planImport(c, readFile(STRONG), { unit: 'kg' });
    expect(s).toMatchObject({ count: 2, matched: 2, check: [{ raw: 'Zercher Thing', sets: 1 }] });
    const data = withImport({ profile: started(), sessions: { mine: { date: '2026-12-01', s: 'A', dn: 'Mine', ex: {} } }, del: {} }, s, TODAY);
    const again = planImport(coachAt(data.profile, data.sessions), readFile(STRONG), { unit: 'kg' });
    expect(again).toMatchObject({ count: 0, skipped: 2 });
    expect(planImport(c, readFile(STRONG), { unit: 'kg', fix: { 'Zercher Thing': 'Front squat' } }).check).toEqual([]);
    expect(importedMaxes(data.sessions, TODAY).Squat).toBeGreaterThan(195);
    // Importing leaves the plan where it was.
    expect(coachAt(data.profile, s.sessions).nextDay()).toBe(coachAt(data.profile).nextDay());
    expect(planMax(coachAt(data.profile, data.sessions), 'Squat')).toBe(200);
    expect(Object.keys(withoutImport(data, 1).sessions)).toEqual(['mine']);
  });
  test('Kinbar’s own export reads back the same', () => {
    const ses = { a: { date: '2026-12-01', s: 'A', dn: 'Heavy, squat', start: T0 - 864e5, dur: 50, ex: { Squat: [{ w: 182.5, r: 3, e: 8 }] } } };
    const back = readFile(workoutsCsv({ sessions: ses }, 'kg'));
    expect(back).toMatchObject({ unit: 'kg', workouts: [{ title: 'Heavy, squat', date: '2026-12-01', mins: 50, sets: [{ raw: 'Squat', w: 182.5, r: 3, e: 8 }] }] });
    expect(planImport(coachAt(started(), ses), back).count).toBe(0);
    const csv = meetsCsv({ meets: [{ date: '2026-10-01', name: 'State', unit: 'kg', bw: 90, total: 580, dots: 370.123, lifts: { Squat: [{ w: 200, good: true }] } }] });
    expect(csv).toMatch(/2026-10-01,State,90,kg,Squat,1,200,Good,580,370\.12/);
  });
  test('Settings → Import · export: pick, match, import, use the maxes, export, remove', async () => {
    const store = await open(started());
    await fireEvent.press(screen.getByTestId('tab-More'));
    await fireEvent.press(screen.getByTestId('more-settings'));
    await fireEvent.press(screen.getByTestId('settings-impx'));
    files.pickText.mockResolvedValue({ name: 'x.csv', text: 'nope\n1' });
    await fireEvent.press(screen.getByTestId('impx-strong'));
    await fireEvent.press(screen.getByTestId('impx-choose'));
    expect(await screen.findByText('This isn’t a workout export from Strong.')).toBeTruthy();
    files.pickText.mockResolvedValue({ name: 'strong.csv', text: STRONG.replace(',180,3,', ',210,3,') });
    await fireEvent.press(screen.getByText('Choose another file'));
    await fireEvent.press(await screen.findByTestId('impx-unit-kg'));
    expect(screen.getByTestId('impx-match-Zercher Thing')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('impx-go'));
    expect(await screen.findByText('2 workouts added to History')).toBeTruthy();
    expect(Object.keys(store.get().sessions)).toHaveLength(2);
    await fireEvent.press(screen.getByTestId('impx-use'));
    expect(store.get().profile.maxes.Squat).toBeGreaterThan(220);
    expect(store.get().profile.maxAt).toBe(TODAY);
    await fireEvent.press(screen.getByTestId('impx-out-workouts'));
    expect(files.shareText).toHaveBeenCalledWith(`kinbar-workouts-${TODAY}.csv`, expect.stringMatching(/Squat,1,210,3,8/));
    await fireEvent.press(screen.getByTestId('impx-last-row'));
    await fireEvent.press(screen.getByTestId('impx-undo'));
    expect(Object.keys(store.get().sessions)).toHaveLength(2); // it asks first
    await fireEvent.press(screen.getByTestId('impx-remove'));
    await act(async () => { jest.advanceTimersByTime(600); });
    expect(store.get().sessions).toEqual({});
  });
  test('setup: an import fills the maxes in the picked unit and keeps the weights right', async () => {
    globalThis.__kinbarNoSetup = false;
    const store = await open(null);
    const next = () => fireEvent.press(screen.getByTestId('setup-next'));
    await fireEvent.press(screen.getByTestId('setup-kind-meet'));
    await next();
    await pickMeet();
    for (let i = 0; i < 2; i++) await next(); // date, units
    await fireEvent.press(screen.getByTestId('setup-import'));
    files.pickText.mockResolvedValue({ name: 'strong.csv', text: STRONG });
    await fireEvent.press(screen.getByTestId('impx-strong'));
    await fireEvent.press(await screen.findByTestId('impx-go'));
    const sq = +liftText('Squat');
    expect(sq).toBeGreaterThan(195);
    expect(sq).toBeLessThan(215);
    for (const k of ['Bench', 'Deadlift']) if (!liftText(k)) await setLift(k, 120);
    for (let i = 0; i < 5; i++) await next(); // lifts, style, days, bodyweight, what's ahead
    await fireEvent.press(screen.getByTestId('setup-start'));
    await act(async () => {});
    expect(store.get().profile.unit).toBe('kg');
    const w = Object.values(store.get().sessions).find((d) => d.ex.Squat).ex.Squat[0].w;
    expect(Math.abs(w - 180)).toBeLessThan(0.1);
  });
  const HV = (rows) => 'title,start_time,end_time,exercise_title,set_index,set_type,weight_kg,reps,rpe\n' + rows.map(([d, n, w, r, e = '']) => `Day,"${d}, 17:29","${d}, 18:29",${n},0,normal,${w},${r},${e}`).join('\n');
  test('maxes: heavy recent sets first, then higher reps, then older workouts; missing lifts are left out', () => {
    const c = coachAt({ unit: 'kg' });
    const get = (rows) => maxDetails(planImport(c, readFile(HV(rows))).all, TODAY);
    const m = get([['28 Nov 2026', 'Squat (Barbell)', 140, 8], ['28 Nov 2026', 'Bench Press (Barbell)', 100, 5], ['27 Nov 2026', 'Bench Press (Barbell)', 90, 10], ['3 Mar 2025', 'Deadlift (Barbell)', 200, 3]]);
    expect(m.Squat).toMatchObject({ r: 8, w: 140, rough: true });
    expect(m.Bench).toMatchObject({ r: 5, w: 100, rough: false });
    expect(m.Deadlift).toMatchObject({ date: '2025-03-03', rough: true });
    expect(setLine(m.Deadlift, 'kg', 'kg', TODAY)).toBe('3 × 200 kg on 3 Mar 2025');
    expect(get([['28 Nov 2026', 'Romanian Deadlift (Barbell)', 140, 5], ['28 Nov 2026', 'Squat (Barbell)', 60, 20]])).toEqual({});
  });
  test('setup: typed maxes stay, empty ones fill, a missing deadlift says so; importing again still works', async () => {
    globalThis.__kinbarNoSetup = false;
    const store = await open(null);
    const go = async () => {
      await fireEvent.press(screen.getByTestId('setup-import'));
      files.pickText.mockResolvedValue({ name: 'h.csv', text: HV([['28 Nov 2026', 'Squat (Barbell)', 140, 8], ['28 Nov 2026', 'Bench Press (Barbell)', 100, 5]]) });
      await fireEvent.press(screen.getByTestId('impx-hevy'));
    };
    await fireEvent.press(screen.getByTestId('setup-kind-off'));
    await fireEvent.press(screen.getByTestId('setup-next'));
    await fireEvent.press(screen.getByTestId('setup-next'));
    await setLift('Bench', 130);
    await go();
    expect(await screen.findByText('Not in this file.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('impx-go'));
    expect(+liftText('Squat')).toBeGreaterThan(170);
    expect(liftText('Bench')).toBe('130');
    expect(liftText('Deadlift')).toBeUndefined();
    await fireEvent.press(screen.getByTestId('setup-tile-Deadlift'));
    expect(screen.getByTestId('setup-next').props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId('setup-tile-Bench'));
    await fireEvent.press(screen.getByTestId('setup-from-Bench'));
    expect(+liftText('Bench')).toBeLessThan(120);
    await go();
    await fireEvent.press(await screen.findByText('Use these maxes'));
    expect(+liftText('Squat')).toBeGreaterThan(170);
    expect(Object.keys(store.get().sessions)).toHaveLength(1);
  });
});
