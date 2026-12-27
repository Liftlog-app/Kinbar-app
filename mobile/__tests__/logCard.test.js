import { adapt, readRows, tagline, verdict, withFx, writeRows } from '../src/workout/logCard';
import { logModel, saveLog } from '../src/workout/logModel';
import { convertUnits } from '../src/data/units';
import { endDoc, startWorkout } from '../src/workout/logic';
import { addDays } from '../src/plan/rules';
import { planMax } from '../src/program/builder';
import { logged } from '../src/home/lifts';
import { defaults, setupPatch } from '../src/setup/model';
import { at, bench } from '../src/debug/lifters';
import { createCoach } from '../src/coach';

const START = '2026-12-07'; // a Monday
export async function meetDay({ week = 0, dow = 0, ...answers } = {}) {
  const { c, store, ready } = await bench(null, at(START, 8));
  await store.putProfile({ unit: 'kg', start: START });
  await store.putProfile(setupPatch(ready(), { ...defaults(ready(), START), unit: 'kg', kind: 'meet', meet: addDays(START, 7 * 12 + 5), maxes: { Squat: '236', Bench: '152', Deadlift: '249.5' }, maxSrc: 'tested', bw: '93', sex: 'M', days: 4, ...answers }, START));
  c.t = at(addDays(START, week * 7 + dow), 9);
  const coach = ready();
  coach.set({ view: { tab: 'today', date: addDays(START, week * 7 + dow), k: coach.nextDay(), W: null } });
  await startWorkout(store, coach, c.t);
  coach.set({ data: store.get() });
  const id = coach.vid();
  const put = (n, k, s) => {
    const doc = store.get().sessions[id];
    const rows = readRows(doc, n);
    rows[k] = s;
    saveLog(store, coach, id, writeRows(doc, n, rows), true, c.t);
    return logModel(coach, id);
  };
  return { c, store, coach, id, put, model: () => logModel(coach, id) };
}

// Plan: a single at 220 (RPE 8), then sets of 3 at 195 (RPE 7), as in the design.
const coach = createCoach({ now: () => at(START, 9) });
coach.set({ data: { profile: { unit: 'kg' }, sessions: {} }, view: { tab: 'today', date: START, k: null, W: null } });
const set = (tag, tw, tr, te, o = {}) => ({ tag, tw: String(tw), phW: String(tw), phR: String(tr), phE: String(te), w: '', r: '', e: '', done: false, ...o });
const did = (w, r, e) => ({ w: String(w), r: String(r), e: String(e), done: true, miss: r === 0 });
const day = (top = {}, a = {}, b = {}) => [set('Top', 220, 1, 8, top), set('', 195, 3, 7, a), set('', 195, 3, 7, b), set('', 195, 3, 7)];
const left = (rows, how = { effort: true }) => adapt(coach, 'Squat', rows, how).filter((r) => !r.done).map((r) => +r.phW);

test('later sets follow the set before: harder or missed is lighter, easier a little heavier', () => {
  expect(left(day(did(220, 1, 8)))).toEqual([195, 195, 195]);
  expect(left(day(did(220, 1, 10)))).toEqual([180, 180, 180]);
  expect(left(day(did(220, 1, 9)))).toEqual([187.5, 187.5, 187.5]);
  expect(left(day(did(220, 1, 7)))).toEqual([200, 200, 200]);
  expect(left(day(did(220, 0, '')))).toEqual([175, 175, 175]);
  // A lighter single carries over; a heavier one adds 2.5% at most.
  expect(left(day(did(210, 1, 8)))).toEqual([185, 185, 185]);
  expect(left(day(did(240, 1, 8)))).toEqual([200, 200, 200]);
  // A weight typed for set 1 moves the sets after it, before it is even logged.
  expect(adapt(coach, 'Squat', day(did(220, 1, 8), { w: '187.5' }), { effort: true }).map((r) => r.phW).slice(2)).toEqual(['187.5', '187.5']);
  // Nothing goes up on a lighter day; own programs follow only the weight and misses.
  expect(left(day(did(220, 1, 7)), { effort: true, calm: true })).toEqual([195, 195, 195]);
  expect(left(day(did(220, 1, 10)), { effort: false })).toEqual([195, 195, 195]);
  expect(left(day(did(220, 0, '')), { effort: false })).toEqual([175, 175, 175]);
  // A heavy single typed into a set of 5 is a set of its own: the next sets of 5 stay as planned,
  // or get lighter when it shows less than the plan expects. They never go up from it.
  const fives = (one) => [set('', 150, 5, 6, one), set('', 150, 5, 6), set('', 150, 5, 6)];
  expect(left(fives(did(220, 1, 9)))).toEqual([150, 150]);
  expect(left(fives(did(220, 1, 9)), { effort: false })).toEqual([150, 150]);
  expect(left(fives(did(155, 1, 10)))[0]).toBeLessThan(150);
  // The same reps with more weight still carry over.
  expect(left(fives(did(160, 5, 6)))).toEqual([160, 160]);
  // Reps short with the RPE left alone count as an all-out set.
  expect(left(day(did(220, 1, 8), did(195, 2, 7)))[0]).toBeLessThan(195);
});

test('rows keep their places: a miss, a gap and an undo', () => {
  const doc = { ex: {} };
  const rows = [];
  rows[1] = { w: 100, r: 5, e: 8 };
  rows[2] = { w: 100, r: 0, miss: true };
  const a = writeRows(doc, 'Squat', rows);
  expect(a).toEqual({ ex: { Squat: [{ w: 100, r: 5, e: 8 }] }, miss: { Squat: [{ k: 2, w: 100 }] }, fx: { Squat: { at: [1] } } });
  expect(readRows(a, 'Squat')[0]).toBeUndefined();
  expect(readRows(a, 'Squat').slice(1)).toEqual([{ w: 100, r: 5, e: 8 }, { w: 100, r: 0, miss: true }]);
  expect(writeRows(a, 'Squat', [])).toEqual({ ex: {} });
  expect(withFx({ ex: {} }, 'Squat', { x: 0, dl: false })).toEqual({ ex: {}, fx: { Squat: { dl: false } } });
});

test('a missed single: saved as a miss, later sets lighter, no max or rep counted', async () => {
  const d = await meetDay({ dow: 0 });
  const m0 = d.model();
  const c0 = m0.on[0];
  const max = planMax(d.coach, c0.x.n);
  const w = +c0.rows[0].phW;
  const m = d.put(c0.x.n, 0, { w, r: 0, miss: true });
  expect(m.on[0].rows[0]).toMatchObject({ done: true, miss: true, r: '0', w: String(w) });
  expect(+m.on[0].rows[1].phW).toBeCloseTo(+c0.rows[1].phW * 0.9, -1);
  expect(m.done).toBe(1);
  expect(m.volume).toBe(0);
  const doc = d.store.get().sessions[d.id];
  expect(doc.ex[c0.x.n]).toEqual([]);
  expect(planMax(d.coach, c0.x.n)).toBe(max);
  // A workout with nothing but a miss can still be ended and counts as done.
  const end = endDoc(doc, d.c.t + 6e5);
  expect(end).toBeTruthy();
  expect(logged(end)).toBe(true);
  // And it survives the switch to lb and back.
  const lb = convertUnits({ profile: { unit: 'kg' }, sessions: { a: end } }, 'lb', 1);
  expect(lb.sessions.a.miss[c0.x.n][0].w).toBeCloseTo(w * 2.20462, 1);
  expect(convertUnits(lb, 'kg', 2).sessions.a.miss[c0.x.n][0].w).toBe(w);
});

test('an unlogged workout shows the plan and saves nothing by looking', async () => {
  const d = await meetDay();
  const before = JSON.stringify(d.store.get().sessions[d.id]);
  const m = d.model();
  expect(m.done).toBe(0);
  expect(m.on[0].tagline).toMatch(/^\d × \d+ @ [\d.]+$/);
  expect(JSON.stringify(d.store.get().sessions[d.id])).toBe(before);
});

test('what a set says about itself', () => {
  const r = { phW: '195', phR: '3', phE: '7' };
  const v = (w, reps, e) => verdict(r, { w, r: reps, e }, 'kg').text;
  expect([v(195, 3, ''), v(195, 3, 8), v(195, 3, 6), v(192.5, 2, ''), v(200, 4, ''), v(195, 0, '')]).toEqual(['On target', 'Harder than planned', 'Easier than planned', '▼ 2.5 kg, 1 rep under target', '▲ 5 kg, 1 rep over target', 'Missed']);
});
