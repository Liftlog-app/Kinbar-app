// One note per lift in the log, the most important one: pain, a chance at a PR, a stalled lift,
// more weight, then your own note. It goes once you act on it or the lift is done.
//   { k: 'pain' | 'good' | '' | 'own', t: words, b: button, a: what the button does, w: a weight }
import { active, loads, spotName } from '../coach/pain';
import { weightFor } from '../coach/rpeChart';
import { planMax } from '../program/builder';
import { isRoutineKey } from '../routines/logic';
import { num } from './logCard';

// The sore spot that changed this lift.
export function soreSpot(coach, x) {
  const n = x.porig || x.n;
  const p = active(coach).find((a) => loads(a.key.split('-')[0], n));
  return p ? { name: spotName(p.key), n: p.n } : null;
}
function painNote(coach, x, first) {
  const s = soreSpot(coach, x);
  if (!s) return { k: 'pain', t: x.pain };
  const main = !!x.base && x.base === x.n;
  const what = x.skip ? 'skipped' : x.porig ? 'swapped' : !main ? '1 set less' : s.n === 1 ? 'go by feel' : s.n === 2 ? 'RPE 8 at most' : 'lighter';
  return { k: 'pain', t: `${s.name}: ${what}`, b: x.skip ? 'Do it anyway' : first && what !== 'go by feel' ? 'Undo' : '', a: 'plan' };
}

// A single worth trying: only on a day where every answer was the best one, on the day's first
// lift, never in an easy week, and only when it beats what the plan already asks for.
export function prSingle(coach, c) {
  const { x } = c;
  if (c.i !== 0 || c.calm || c.fx.pr || x.test || x.own || x.pain || isRoutineKey(coach.__view().k)) return 0;
  if (!(coach.readyScore(coach.readyToday()) >= 5)) return 0;
  const max = planMax(coach, x.n) || (c.sg && c.sg.est) || 0;
  const w = max ? coach.roundW(weightFor(max, 1, 9.5), x.n) : 0;
  return w > Math.max(0, ...c.rows.map((r) => +r.phW || 0)) ? w : 0;
}

export function noteFor(coach, c, own = '') {
  const { x } = c;
  if (c.skipped) return painNote(coach, x, true);
  if (c.rows.every((r) => r.done)) return null;
  const first = !c.rows.some((r) => r.done);
  const u = coach.unit();
  if (x.pain) return painNote(coach, x, first);
  const pr = prSingle(coach, c);
  if (pr) return { k: 'good', t: `PR chance: ${num(pr)} ${u} × 1`, b: 'Add it', a: 'pr', w: pr };
  const t = c.plat && !c.dl && !c.bo && !x.orig && !x.tfrom ? c.plat.t : 0;
  if (t === 2) return { k: '', t: `Stalled for 2 workouts. Next jump: just ${coach.isBarbell(x.n) ? num(coach.barStep()) : u === 'kg' ? 1 : 2.5} ${u}` };
  if (t > 2) {
    const n = { k: '', t: `Stalled for ${t} workouts` };
    if (t === 3) return { ...n, b: 'Back-off set', a: 'back' };
    if (!first) return n;
    return t === 4 ? (c.canSwap ? { ...n, b: 'Swap it', a: 'swap' } : n) : { ...n, b: 'Deload today', a: 'deload' };
  }
  if (c.jump && first && !c.fx.up) return { k: 'good', t: 'Every rep hit last time', b: `+${num(c.jump)} ${u}`, a: 'up', w: c.jump };
  const plan = x.note && x.note !== `${x.pct}% of max` ? x.note : '';
  return own || plan ? { k: 'own', t: own || plan } : null;
}
