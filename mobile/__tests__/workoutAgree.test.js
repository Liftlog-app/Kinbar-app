import { createCoach } from '../src/coach';
import { homeModel } from '../src/home/today';
import { historyOf, monthModel, recordsModel, workoutModel } from '../src/history/logic';
import { liftPoints } from '../src/home/lifts';
import { addDays, dayNum } from '../src/plan/rules';
import { planMax } from '../src/program/builder';
import { defaults, setupPatch } from '../src/setup/model';
import { changePatch, nextBlockModel } from '../src/plan/settings';
import { afterMeetPatch, lifeModel } from '../src/plan/life';
import { sumModel } from '../src/workout/sumModel';
import { readyModel, tabModel } from '../src/workout/tab';
import { at, bench } from '../src/debug/lifters';
import { nextSession, rng, trainDay } from '../src/debug/sim';

// Whole blocks and a meet, trained day by day by the app's own code. Every morning Home and the
// Workout tab must say the same; every session must ask for what the tab showed.
jest.setTimeout(120000);
const half = (v) => Math.round(v * 2) / 2;
const kg = (r) => (r.kg && /\d/.test(r.kg) ? parseFloat(r.kg) : null);

async function run({ start, days, answers }) {
  const { c, store, ready } = await bench(null, at(start, 8));
  await store.putProfile({ unit: 'kg', start });
  await store.putProfile(setupPatch(ready(), { ...defaults(ready(), start), unit: 'kg', maxes: { Squat: '215', Bench: '142.5', Deadlift: '257.5' }, maxSrc: 'tested', bw: '93', sex: 'M', days: 4, ...answers }, start));
  const seen = { days: 0, sessions: 0, life: new Set() };
  const rnd = rng(11);
  let bar = -1;
  for (let i = 0; i < days; i++) {
    const day = addDays(start, i);
    c.t = at(day, 9);
    const look = () => { const k = ready(); k.set({ view: { tab: 'home', date: day, k: null, W: null } }); return k; };
    let coach = look();
    // The block is over: pick the suggested one, as the card's button does.
    if ((lifeModel(coach, day) || {}).kind === 'block') {
      seen.life.add('block');
      const m = nextBlockModel(coach.__data().profile.plan, day, 0, 'done');
      await store.putProfile(changePatch(coach, { next: m.suggested }, day));
      coach = look();
      bar = -1;
    }
    const home = homeModel(coach, c.t);
    const tab = tabModel(coach, c.t);
    const life = tab.life ? tab.life.kind : null;
    if (life) seen.life.add(life);
    if (life === 'ask') {
      await store.putProfile(afterMeetPatch(coach, day));
      bar = -1;
      continue;
    }
    if (tab.plan && tab.plan.last == null) {
      if (tab.plan.at < bar - 0.6) expect(answers.kind).toBe('off'); // an off-season goes round
      bar = tab.plan.at;
    }
    const w = tab.week;
    if (w) {
      const b = w.body(Math.max(0, w.up));
      if (home.state === 'today') expect([day, b.act, b.k]).toEqual([day, 'start', home.hero.k]);
      if (b.act === 'start' && !life) expect([day, home.state === 'new' ? 'today' : home.state]).toEqual([day, 'today']);
      if (home.week && w.W === coach.wOf(day)) expect([day, w.days.filter((d) => d.done).length]).toEqual([day, home.week.count]);
      // Readiness, before an answer, lists the very same sets.
      if (b.act === 'start') {
        const r = readyModel(coach, b.k, day, coach.curW());
        expect([day, r.rows.map((x) => [x.n, x.sets, x.kg])]).toEqual([day, b.rows.map((x) => [x.n, x.sets, x.kg])]);
        expect(b.meta).toContain(`${r.sets} set`);
        const next = nextSession(store, at(day, 6));
        if (next && next.date === day) {
          expect([day, next.k]).toEqual([day, b.k]);
          const end = await trainDay(store, at(day, 17), { k: b.k, how: 'plan', rnd, all: true });
          const s = store.get().sessions[end.id];
          expect(s.date).toBe(day);
          expect(s.live).toBeFalsy();
          // The first weight on the tab is the first weight lifted.
          const first = b.rows.find((x) => x.n && kg(x));
          const done = Object.values(s.ex[first.n] || {}).filter(Boolean);
          expect([day, +done[0].w]).toEqual([day, kg(first)]);
          c.t = at(day, 20);
          coach = look();
          const t2 = tabModel(coach, c.t);
          const all = t2.week ? t2.week.days : [];
          if (t2.week && t2.week.W === w.W) expect([day, all.find((d) => d.k === b.k).done]).toEqual([day, true]);
          // Home's maxes and the lift pages end on the max the plan uses from here on.
          const h2 = homeModel(coach, c.t);
          // The summary says the same as Home.
          const sum = sumModel(coach, end.id, c.t);
          if (sum.maxes) expect([day, sum.maxes.total]).toEqual([day, h2.lifts.reduce((a, l) => a + half(l.max), 0)]);
          for (const r of sum.maxes ? sum.maxes.rows : []) expect([day, r.label, r.d]).toEqual([day, r.label, (h2.done && h2.done.gains[r.label]) || 0]);
          for (const [label, n] of [['Squat', 'Squat'], ['Bench', 'Bench press'], ['Deadlift', 'Deadlift']]) {
            const p = liftPoints(coach, label);
            const next2 = createCoach({ now: () => at(addDays(day, 1)), data: store.get(), view: { date: addDays(day, 1), k: null } });
            const max = half(planMax(next2, n));
            expect([day, label, half(h2.lifts.find((l) => l.label === label).max)]).toEqual([day, label, max]);
            if (p.length) expect([day, label, half(p[p.length - 1].v)]).toEqual([day, label, max]);
          }
          // History: today's workout is there, a record is a max nobody had seen before, and the
          // best est. max in Records is the top of the lift page's line.
          const hd = store.get();
          const x = historyOf(coach, hd).by[end.id];
          expect([day, monthModel(coach, hd, day.slice(0, 7), day).cells.find((z) => z && z.date === day).ids]).toEqual([day, [end.id]]);
          expect(workoutModel(coach, hd, end.id, day).lifts.map((l) => l.n)).toEqual(Object.keys(hd.sessions[end.id].ex));
          const top = recordsModel(coach, hd, day, 'max').big;
          for (const [label, n] of [['Squat', 'Squat'], ['Bench', 'Bench press'], ['Deadlift', 'Deadlift']]) {
            const p = liftPoints(coach, label);
            const mine = p.filter((q) => q.id && hd.sessions[q.id]);
            const r = top.find((q) => q.k === n);
            if (r && mine.length && !(hd.profile.meets || []).length) expect([day, label, r.v]).toEqual([day, label, half(Math.max(...mine.map((q) => q.v)))]);
            if (x.pr[n] === 'max') expect([day, label, x.max[n] >= Math.max(...p.filter((q) => q.id !== end.id).map((q) => q.v))]).toEqual([day, label, true]);
          }
          seen.sessions++;
        }
      }
    }
    seen.days++;
  }
  return seen;
}

test('a whole meet prep, the meet, recovery and into the next block', async () => {
  const s = await run({ start: '2026-11-16', days: dayNum('2027-03-28') - dayNum('2026-11-16'), answers: { kind: 'meet', meet: '2027-03-06' } });
  expect(s.sessions).toBeGreaterThan(58);
  expect([...s.life]).toEqual(expect.arrayContaining(['ready', 'meetday', 'ask', 'recovery']));
});
test('a whole off-season round and into the next', async () => {
  const s = await run({ start: '2026-11-16', days: 7 * 13, answers: { kind: 'off' } });
  expect(s.sessions).toBeGreaterThan(40);
  expect([...s.life]).toContain('block');
});
