import { createCoach } from '../src/coach';
import { homeModel } from '../src/home/today';
import { lifeModel } from '../src/plan/life';
import { LIFTERS, MORE_LIFTERS, makeLifter } from '../src/debug/lifters';

// Every ready-made lifter really is what its name says, by the app's own reading of the data.
const TODAY = '2026-12-26'; // a Saturday
const WANT = {
  new: { state: 'new' },
  rough: { state: 'today', rough: true },
  train: { state: 'today', life: null },
  rest: { state: 'rest', life: null },
  last: { state: 'today', count: 3, of: 4 },
  off: { state: 'today', where: 'Hypertrophy · week 3 of 5' },
  deload: { state: 'today', where: 'Hypertrophy · week 5 of 5' },
  meet5: { state: 'today', where: '5 wk to meet' },
  meet20: { state: 'today', where: '20 wk to meet' },
  taper: { state: 'today', where: 'Meet week' },
  meetday: { life: 'meetday' },
  after: { life: 'ask' },
  missed: { life: 'missed' },
  own: { state: 'today', own: true },
  year: { state: 'today', min: 170 },
};
const MORE = {
  block: { life: 'block' },
  raced: { life: 'rest', meets: 1 },
  recovery: { life: 'recovery', meets: 1 },
  recdone: { life: 'recovery', meets: 1 },
  missedmeet: { life: 'missed' },
  ready: { life: 'ready' },
  owndone: { life: 'done', own: true },
  paused: { state: 'today', own: true, paused: 1 },
  light: { state: 'today' },
  heavy: { state: 'today' },
  long: { state: 'today', own: true },
};
test('the list covers every lifter', () => {
  expect(LIFTERS.map((l) => l.id)).toEqual([...Object.keys(WANT), 'years5']);
  expect(MORE_LIFTERS.map((l) => l.id)).toEqual(Object.keys(MORE));
});
test.each([...Object.keys(WANT), ...Object.keys(MORE)])('%s', async (id) => {
  const { data, at } = await makeLifter(id, { today: TODAY, unit: id === 'off' ? 'lb' : 'kg' });
  const coach = createCoach({ now: () => at });
  const today = coach.iso(coach.today());
  coach.set({ data, view: { tab: 'home', date: today, k: null, W: null } });
  const m = homeModel(coach, at);
  const life = lifeModel(coach, today);
  const w = WANT[id] || MORE[id];
  if (w.state) expect(m.state).toBe(w.state);
  if (w.where) expect(m.where).toBe(w.where);
  if ('life' in w) expect(life ? life.kind : null).toBe(w.life);
  if (w.rough) expect(m.rough).toBe(true);
  if (w.count) expect([m.week.count, m.week.days.length]).toEqual([w.count, w.of]);
  if (w.own) expect(data.profile.program.own).toBe(true);
  if (w.meets) expect(data.profile.meets).toHaveLength(w.meets);
  if (w.paused) expect(data.profile.plans).toHaveLength(w.paused);
  if (w.min) {
    expect(Object.keys(data.sessions).length).toBeGreaterThan(w.min);
    expect(data.profile.meets.length).toBeGreaterThan(0);
  }
  // Nothing is dated after today, and nothing is left running.
  for (const d of Object.values(data.sessions)) {
    expect(d.live).not.toBe(true);
    expect(d.date <= today && d.updated <= at).toBe(true);
  }
});
