import { bench, makeLifter } from '../src/debug/lifters';
import { nextSession, rng, trainDay } from '../src/debug/sim';
import { homeModel } from '../src/home/today';
import { liftPoints } from '../src/home/lifts';
import { canGoOn, endWorkout, goOn } from '../src/workout/end';
import { histRows, workoutModel } from '../src/history/logic';
import { sumModel } from '../src/workout/sumModel';
import { painPatch } from '../src/coach/pain';
import { feelPatch } from '../src/workout/FeelSheet';

jest.setTimeout(120000);
// The summary's words and numbers, from real workouts of the ready-made lifters.
const TODAY = '2026-12-21';
const made = {};
async function lifter(id, unit = 'kg') {
  const k = `${id}|${unit}`;
  made[k] = made[k] || (await makeLifter(id, { today: TODAY, unit, onStep() {} }));
  const b = await bench(JSON.parse(JSON.stringify(made[k].data)), made[k].at);
  const n = nextSession(b.store, made[k].at);
  b.c.t = new Date(`${n.date}T17:00:00`).getTime();
  return { ...b, k: n.k, date: n.date };
}
async function train(id, how, { unit, before, ...opts } = {}) {
  const b = await lifter(id, unit);
  if (before) await before(b);
  const r = await trainDay(b.store, b.c.t, { k: b.k, how, rnd: rng(5), ...opts });
  b.c.t = r.t + 6e4;
  const coach = b.ready();
  return { ...b, id: r.id, coach, m: sumModel(coach, r.id, b.c.t), d: b.store.get().sessions[r.id] };
}
const row = (m, l) => m.maxes.rows.find((r) => r.label === l);

test('a day as planned: facts, maxes with a reason each, best sets, what is next', async () => {
  const { m, d } = await train('train', 'plan');
  const n = Object.values(d.ex).flat().length;
  expect(m.sets).toBe(`${n} sets`);
  expect(m.lifted).toMatch(/^[\d,]+ kg lifted$/);
  expect(m.date).toMatch(/Dec/);
  expect(m.maxes.total).toBeGreaterThan(500);
  expect(m.maxes.rows.map((r) => r.label)).toEqual(['Deadlift']);
  expect(row(m, 'Deadlift').why).toMatch(/\.$/);
  expect(m.best.map((b) => b.n)).toEqual(Object.keys(d.ex));
  expect(m.next).toMatchObject({ name: expect.any(String), line: expect.stringMatching(/^Squat .*kg/) });
  expect(m.week).toBeNull();
  expect(m.free).toBe(false);
});

test('Home, the summary and the lift page say the same change and the same total', async () => {
  for (const how of ['strong', 'hard', 'plan', 'record', 'missed']) {
    const { m, coach, c, id } = await train('train', how);
    const h = homeModel(coach, c.t);
    const total = h.lifts.reduce((a, l) => a + Math.round(l.max * 2) / 2, 0);
    expect([how, m.maxes.total]).toEqual([how, total]);
    for (const r of m.maxes.rows) {
      const p = liftPoints(coach, r.label);
      expect([how, r.v]).toEqual([how, Math.round(p[p.length - 1].v * 2) / 2]);
      if (h.done && h.done.gains) expect([how, r.d]).toEqual([how, h.done.gains[r.label] || 0]);
    }
    expect(h.done.id).toBe(id);
  }
});

test('stronger, harder, missed and record days say why', async () => {
  const up = (await train('train', 'strong')).m;
  expect(up.maxes.sum).toBeGreaterThan(0);
  expect(up.maxes.words).toMatch(/^\+[\d.]+ kg today$/);
  expect(row(up, 'Deadlift').why).toMatch(/× \d+ at RPE [\d.]+ (beat your old max|was stronger than planned)/);
  const rec = (await train('train', 'record')).m;
  expect(rec.best[0]).toMatchObject({ n: 'Deadlift', top: true });
  const down = (await train('train', 'hard')).m;
  expect(down.maxes.sum).toBeLessThanOrEqual(0);
  if (down.maxes.sum < 0) {
    expect(down.maxes.words).toMatch(/^−[\d.]+ kg today$/);
    expect(row(down, 'Deadlift').why).toMatch(/was harder than planned/);
  }
});

test('a lift with only misses: no rep, no max, and the workout still counts', async () => {
  const { m, d, coach, id } = await train('train', 'plan', {
    before: async (b) => {
      await trainDay(b.store, b.c.t, { k: b.k, stop: 0 });
      const [sid, s] = Object.entries(b.store.get().sessions).find(([, x]) => x.live);
      await b.store.putSession(sid, { ...s, ex: { Deadlift: [] }, miss: { Deadlift: [0, 1, 2, 3].map((k) => ({ k, w: 200 })) } });
    },
  });
  expect(d.ex.Deadlift).toEqual([]);
  expect(row(m, 'Deadlift')).toMatchObject({ d: 0, why: 'Missed today, so your max stays.' });
  expect(m.best[0]).toMatchObject({ n: 'Deadlift', set: '200 missed', miss: true });
  expect(liftPoints(coach, 'Deadlift').some((p) => p.id === id)).toBe(false);
});

test('History keeps a workout with only misses, and shows each miss in its place', async () => {
  const { store, coach, id, d } = await train('train', 'plan');
  const look = async (doc) => { await store.putSession(id, doc); coach.set({ data: store.get() }); return workoutModel(coach, store.get(), id, coach.iso(coach.today())); };
  const only = await look({ ...d, ex: { Deadlift: [] }, miss: { Deadlift: [{ k: 0, w: 200 }] } });
  expect(histRows(store.get()).some(([i]) => i === id)).toBe(true);
  expect(only.head.rest).toBe('1 set'); // a miss is a set, but no weight lifted
  expect(only.lifts.map((l) => [l.n, l.record, l.sets.map((x) => x.text)])).toEqual([['Deadlift', false, ['200 missed']]]);
  const mid = await look({ ...d, ex: { Deadlift: [{ w: 180, r: 3, e: 7 }, { w: 180, r: 3, e: 8 }] }, miss: { Deadlift: [{ k: 1, w: 200 }] } });
  expect(mid.lifts[0].sets.map((x) => x.text)).toEqual(['180 × 3', '200 missed', '180 × 3']);
  expect(mid.head.rest).toMatch(/^3 sets · 1,080 kg lifted$/);
});

test('a lighter day never lowers a max, and says so', async () => {
  const rough = { sl: 2, so: 2, en: 2 };
  const { m, d } = await train('train', 'hard', { before: async (b) => { const c = b.ready(); await b.store.putProfile(feelPatch(c.iso(c.today()), rough)); } });
  expect(d.lite).toContain('Deadlift');
  expect(m.maxes.sum).toBe(0);
  expect(row(m, 'Deadlift').why).toBe('Today was made lighter, so your max doesn’t drop.');
});

test('pain takes the lift out: no max row for it', async () => {
  const { m } = await train('train', 'plan', { before: async (b) => { await b.store.putProfile(painPatch(b.ready(), { lowback: 5 })); } });
  expect(m.best.some((b) => b.n === 'Deadlift')).toBe(false);
  expect(m.maxes).toBeNull();
});

test('the last session of the week closes it and says what starts next', async () => {
  const { m } = await train('last', 'plan');
  expect(m.next).toBeNull();
  expect(m.week).toMatchObject({ label: expect.stringMatching(/week/i), line: expect.any(String), next: expect.stringMatching(/starts/) });
});

test('first workout with guessed maxes: rough numbers and how many are confirmed', async () => {
  const { m } = await train('rough', 'plan');
  if (m.maxes) {
    expect(m.maxes.rough).toBe(true);
    expect(m.maxes.words).toMatch(/of 3 maxes confirmed|today/);
  }
  const first = (await train('new', 'plan')).m;
  expect(first.any).toBe(false);
  expect(first.best.every((b) => b.delta === 'First time')).toBe(true);
});

test('your own program: maxes without Kinbar’s reasons, next day without a date', async () => {
  const { m } = await train('own', 'plan');
  for (const r of (m.maxes || { rows: [] }).rows) if (!r.first) expect(r.why).toBe('');
  expect(m.next.name).toBeTruthy();
});

test('pounds', async () => {
  const { m } = await train('train', 'strong', { unit: 'lb' });
  expect(m.unit).toBe('lb');
  expect(m.lifted).toMatch(/lb lifted$/);
  expect(m.maxes.words).toMatch(/ lb today$/);
});

describe('going on after the end', () => {
  const early = () => train('train', 'plan', { stop: 5, early: true });
  test('only when sets were left, the same day, and nothing started since', async () => {
    const { m, d, id, coach, c, store } = await early();
    expect(m.sets).toMatch(/^5 of 13 sets$/);
    expect(canGoOn(coach, id, c.t)).toBe(true);
    const at = (iso) => { c.t = new Date(iso).getTime(); return canGoOn(coach, id, c.t); };
    expect(at(`${d.date}T23:00:00`)).toBe(true);
    c.t = d.end;
    // Another workout since then.
    const saved = store.get().sessions;
    await store.putSession('x', { ...d, start: d.end + 1000, end: d.end + 2000, left: undefined });
    coach.set({ data: store.get() });
    expect(canGoOn(coach, id, c.t)).toBe(false);
    await store.delSession('x');
    coach.set({ data: { ...store.get(), sessions: saved } });
    expect(at('2026-12-23T12:00:00')).toBe(false);
    const whole = await train('train', 'plan');
    expect(canGoOn(whole.coach, whole.id, whole.c.t)).toBe(false);
  });
  test('the end result is the same as when it had never been ended', async () => {
    const { store, id, c, ready } = await early();
    const t0 = store.get().sessions[id];
    await goOn(store, id, c.t + 20 * 6e4);
    expect(store.get().sessions[id].start).toBe(c.t + 20 * 6e4 - (t0.end - t0.start));
    await trainDay(store, c.t + 20 * 6e4, { how: 'plan', rnd: rng(9) });
    const a = sumModel(ready(), id, c.t + 9e6);
    expect(a.sets).toBe('13 sets');
    expect(store.get().sessions[id].left).toBeUndefined();
  });
  test('ending with nothing logged leaves no workout behind', async () => {
    const b = await lifter('train');
    await trainDay(b.store, b.c.t, { k: b.k, stop: 0 });
    const id = Object.entries(b.store.get().sessions).find(([, x]) => x.live)[0];
    expect(await endWorkout(b.store, b.ready(), id, b.c.t)).toBeNull();
    expect(b.store.get().sessions[id]).toBeUndefined();
  });
});

test('workouts from before this build open too', async () => {
  const { store, id, ready, c } = await train('train', 'plan');
  const { left, fx, miss, start, end, dur, live, lite, rd, act, ...old } = store.get().sessions[id];
  await store.putSession(id, old);
  const m = sumModel(ready(), id, c.t);
  expect(m.mins).toBe('');
  expect(m.best.length).toBeGreaterThan(2);
});
