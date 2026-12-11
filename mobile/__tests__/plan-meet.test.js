import { addDays, checkEdit, checkMeetPlan, checkNoStacking, doneWeeksKept, mondayOf, weeksOut } from '../src/plan/rules';
import * as app from '../src/plan/meet';
import * as ref from '../test-support/refMeetPlan';

// Meet plan sweeps (testing plan layer 2, 2026-12-11): thousands of plans checked in seconds.
// They run on two plan makers:
//   reference: test-support/refMeetPlan.js, a tiny plan that follows the rules (runs now)
//   app:       src/plan/meet.js, Kinbar's real meet plan (skipped until it is built)
// A seeded random generator keeps every run the same, so a failure always reproduces.
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
const TODAY = '2026-12-16'; // a Wednesday
const meetFor = (weeks, dow) => addDays(mondayOf(TODAY), 7 * (weeks - 1) + dow); // dow 0 = Monday
const fail = (what, problems) => (problems.length ? `${what}:\n  ${problems.join('\n  ')}` : '');

const makers = [
  ['reference', ref],
  ['app', app],
];

describe.each(makers)('%s meet plan', (name, M) => {
  const ready = typeof M.buildMeetPlan === 'function';
  const t = ready ? test : test.skip;

  t('every distance 1–30 weeks out, every meet weekday, 3–6 days a week: all rules hold', () => {
    const bad = [];
    let n = 0;
    for (let weeks = 1; weeks <= 30; weeks++) {
      for (let dow = 0; dow < 7; dow++) {
        const meet = meetFor(weeks, dow);
        if (meet <= TODAY) continue; // the meet is in the future
        for (let days = 3; days <= 6; days++) {
          const p = M.buildMeetPlan({ start: TODAY, meet, daysPerWeek: days });
          bad.push(fail(`${weeks} wk, meet ${meet}, ${days} days`, checkMeetPlan(p)));
          n++;
        }
      }
    }
    expect(n).toBeGreaterThan(800);
    expect(bad.filter(Boolean)).toEqual([]);
  });

  t('the taper lands in meet week and the meet is the last day', () => {
    for (let weeks = 1; weeks <= 30; weeks++) {
      const p = M.buildMeetPlan({ start: TODAY, meet: meetFor(weeks, 5), daysPerWeek: 4 });
      const last = p.weeks[p.weeks.length - 1];
      expect(last.phase).toBe('taper');
      expect(p.weeks).toHaveLength(weeksOut(TODAY, p.meet));
      expect(p.weeks.flatMap((w) => w.days).every((d) => d.date < p.meet)).toBe(true);
    }
  });

  t('moving the meet date: done weeks never change, the rest still follows every rule', () => {
    const r = rng(11);
    const bad = [];
    for (let i = 0; i < 400; i++) {
      const weeks = 2 + Math.floor(r() * 29);
      const days = 3 + Math.floor(r() * 4);
      const plan = M.buildMeetPlan({ start: TODAY, meet: meetFor(weeks, Math.floor(r() * 7)), daysPerWeek: days });
      const doneN = Math.floor(r() * Math.min(weeks - 1, 8)); // weeks already trained
      const today = addDays(mondayOf(TODAY), 7 * doneN + 2);
      const newWeeks = doneN + 1 + Math.floor(r() * 30); // moved earlier or later, still ahead
      const meet = addDays(mondayOf(TODAY), 7 * (newWeeks - 1) + 5);
      if (meet <= today) continue;
      const moved = M.moveMeet(plan, { today, meet });
      const done = plan.weeks.slice(0, doneN).map((w) => w.start);
      const what = `plan ${weeks} wk, ${doneN} done, moved to ${newWeeks} wk`;
      bad.push(fail(what, checkMeetPlan(moved, { from: doneN })));
      bad.push(fail(what, doneWeeksKept(plan, moved, done)));
    }
    expect(bad.filter(Boolean)).toEqual([]);
  });

  t('edits with each scope change exactly what the scope says, and the plan stays valid', () => {
    const r = rng(7);
    const bad = [];
    const scopes = ['today', 'forward', 'everywhere'];
    for (let i = 0; i < 600; i++) {
      const weeks = 2 + Math.floor(r() * 29);
      const plan = M.buildMeetPlan({ start: TODAY, meet: meetFor(weeks, 5), daysPerWeek: 3 + Math.floor(r() * 4) });
      const doneN = Math.floor(r() * (weeks - 1));
      const w = plan.weeks[doneN];
      if (!w.days.length) continue;
      const d = w.days[Math.floor(r() * w.days.length)];
      const l = d.lifts[Math.floor(r() * d.lifts.length)];
      const kind = r() < 0.7 ? 'sets' : 'swap';
      const edit = { week: w.n, k: d.k, lift: l.n, slot: l.slot, kind, scope: scopes[Math.floor(r() * 3)] };
      const change = kind === 'sets' ? { sets: 10 } : { n: `${l.n} (swapped)` };
      const after = M.editPlan(plan, edit, change);
      const done = plan.weeks.slice(0, doneN).map((x) => x.start);
      const what = `${weeks} wk plan, ${JSON.stringify(edit)}`;
      bad.push(fail(what, checkEdit(plan, after, edit, done)));
      // A set edit can add a set to a taper week; a swap can turn a light lower day heavy.
      // Those are "warn, never block" in the PRD, so only the plan's shape must hold here.
      bad.push(fail(what, checkMeetPlan(after).filter((x) => !/cut main-lift sets|heavy lower/.test(x))));
    }
    expect(bad.filter(Boolean)).toEqual([]);
  });

  t('7+ days missed, "Stay on schedule": missed days are skipped, never stacked', () => {
    for (let weeks = 3; weeks <= 30; weeks++) {
      const plan = M.buildMeetPlan({ start: TODAY, meet: meetFor(weeks, 5), daysPerWeek: 4 });
      const today = addDays(mondayOf(TODAY), 7 * Math.min(2, weeks - 1) + 3); // 2 weeks missed
      const after = M.stayOnSchedule(plan, { today });
      expect(checkNoStacking(plan, after, 1)).toEqual([]);
      expect(after.meet).toBe(plan.meet);
      expect(checkMeetPlan(after)).toEqual([]);
    }
  });
});

// Rules in the PRD with nothing to run them on yet. Each becomes a real test once the code
// it needs exists (attempt picker, results prompt, rough maxes, "pick up where you left off").
describe('meet plan rules still to wire up', () => {
  test.todo('attempt picker never suggests attempts with checkAttempts errors (opener from the last 3 weeks)');
  test.todo('attempt picker shows kg and lb, rounded to 2.5 kg / 5 lb loadable plates');
  test.todo('7+ days missed, "Pick up where you left off": resumes the missed week and keeps the meet date');
  test.todo('the day after the meet asks for results, "didn\'t compete" or "meet moved"');
  test.todo('gym-estimate maxes show as rough (~) until 2 heavy sets confirm them');
  test.todo('Home: estimated total, DOTS and IPF GL from the best estimated maxes and bodyweight');
});
