// Read-only: today's plan with the reason for each weight, and how each max was worked out.
import { cardsNow, nextSession } from './sim';
import { at } from './lifters';
import { coachNow } from './acts';
import { world } from './world';
import { maxCheck, maxSeries, planMax, seedMax } from '../program/builder';
import { counts, jumpOn, liteBest, sessionBest } from '../coach/maxes';

const n1 = (v) => String(Math.round(v * 10) / 10);

export function todayPlan() {
  const c = coachNow();
  const p = world.store().get().profile || {};
  if (!p.program) return { title: 'No plan yet', rows: [] };
  const iso = c.iso(c.today());
  const live = c.liveSess();
  const next = live ? null : nextSession(world.store(), at(iso, 6));
  const k = live ? live[1].s : next && next.k;
  if (!k) return { title: 'Nothing planned in the next 4 weeks', rows: [] };
  const c2 = live || next.date === iso ? c : coachNow(() => at(next.date, 12));
  const { cards } = cardsNow(c2, k);
  const day = c2.prog().days.find((d) => d.k === k);
  const u = c2.unit();
  return {
    title: `${(day && day.n) || 'Workout'}, ${live ? 'running now' : next.date === iso ? 'today' : next.date}`,
    rows: cards.filter((x) => !x.skipped).map((x) => {
      const w = x.rows.map((r) => r.w || r.phW).filter(Boolean);
      const sg = x.suggestion;
      const max = x.x.base || /^(squat|bench press|deadlift)$/i.test(x.x.n) ? planMax(c2, x.x.base || x.x.n) : 0;
      const why = sg && sg.why ? sg.why
        : x.sg && x.sg.why ? x.sg.why
          : x.planned && max ? `${x.x.pct ? `${x.x.pct}% of` : 'From'} your ${n1(max)} ${u} max`
            : sg ? `From your last sets of ${x.x.n}, aimed at RPE ${x.rows[0] ? x.rows[0].phE : ''}`
              : 'No weight yet: Kinbar needs one logged set of this lift first';
      return { name: x.x.n, target: x.target, weight: w.length ? `${[...new Set(w)].join(' / ')} ${u}` : 'no weight', why };
    }),
  };
}

// Why a workout left the max where it was.
const why = (sets, strong, d, n) => {
  if (!sets.length) return '';
  if (!strong.length) return ` (${sets.every((x) => +x.r > 6) ? 'over 6 reps' : sets.every((x) => +x.e < 7) ? 'under RPE 7' : 'under RPE 7 or over 6 reps'}, doesn’t count)`;
  if (d.lite && d.lite.includes(n)) return ' (a lighter day never lowers it)';
  const c = maxCheck(coachNow(), n);
  return c && !c.ok ? ' (waiting for 2 heavy sets)' : ' (matches your max)';
};

export function maxes() {
  const c = coachNow();
  const p = world.store().get().profile || {};
  const u = c.unit();
  return ['Squat', 'Bench press', 'Deadlift'].map((n) => {
    const seed = seedMax(c, n);
    const now = planMax(c, n);
    const series = seed ? maxSeries(c, n) || [] : [];
    const check = maxCheck(c, n);
    let last = seed;
    const steps = series.map((s) => {
      const d = world.store().get().sessions[s.id];
      const sets = d ? ((d.ex || {})[n] || []).filter((x) => +x.e > 0) : [];
      const strong = sets.filter(counts);
      const best = sessionBest(strong.length ? strong : sets);
      const moved = Math.abs(s.v - last) > 0.05;
      const line = `${s.date}: ${best ? `best set says ${n1(liteBest(d, n, best).v || best)}` : 'no set to go by'}, ${moved ? `max ${n1(last)} to ${n1(s.v)}` : `max stays${why(sets, strong, d, n)}`}`;
      last = s.v;
      return line;
    });
    return {
      name: n,
      now: now ? `${n1(now)} ${u}` : 'none yet',
      from: seed ? `Setup gave ${n1(seed)} ${u} (${p.maxSrc === 'est' ? 'a guess' : 'tested'}). It moves at most ${n1((jumpOn(p, c.iso(c.today())) || 0.025) * 100)}% up and 2.5% down a workout. Sets under RPE 7 or over 6 reps don’t count.` : 'No max from setup: worked out from logged sets.',
      check: check && !check.ok ? `Guess not confirmed yet: ${check.n} of ${check.of} heavy sets.` : '',
      steps: steps.slice(-6).reverse(),
      n: series.length,
    };
  });
}
