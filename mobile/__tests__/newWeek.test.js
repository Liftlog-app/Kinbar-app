import { addDays } from '../src/plan/rules';
import { defaults, setupPatch } from '../src/setup/model';
import { tabModel } from '../src/workout/tab';
import { at, bench } from '../src/debug/lifters';
import { rng, trainUntil } from '../src/debug/sim';

// Saturday was missed: Monday is the new week's first day, not last week's Saturday again.
test.each([['meet', { kind: 'meet', meet: '2027-03-06' }], ['off', { kind: 'off' }]])('a day missed last week is not carried into the new one (%s)', async (_, answers) => {
  const start = '2026-11-16';
  const { c, store, ready } = await bench(null, at(start, 8));
  await store.putProfile({ unit: 'kg', start });
  await store.putProfile(setupPatch(ready(), { ...defaults(ready(), start), unit: 'kg', maxes: { Squat: '215', Bench: '142.5', Deadlift: '257.5' }, maxSrc: 'tested', bw: '93', sex: 'M', days: 4, ...answers }, start));
  await trainUntil(store, at(start, 8), '2026-11-28', { how: 'plan', rnd: rng(5), onStep: async (d) => { c.t = at(d, 19); } });
  const look = (d) => { c.t = at(d, 9); const k = ready(); k.set({ view: { date: d, k: null, W: null } }); return k; };
  // The rest of the same week still waits for you.
  const sun = tabModel(look('2026-11-28'), c.t).week;
  expect(sun.count).toBe('3 of 4 done');
  const mon = look('2026-11-30');
  const week = tabModel(mon, c.t).week;
  expect(mon.nextDay()).toBe('A');
  expect([week.up, week.count, week.body(week.up).act]).toEqual([0, '0 of 4 done', 'start']);
  expect(week.days[0].date).toBe('2026-11-30');
  expect(addDays(week.days[0].date, 5)).toBe(week.days[3].date);
});
