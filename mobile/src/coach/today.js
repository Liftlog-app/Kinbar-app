// A rough day on Kinbar's plans (readiness, wireframe 10a, PRD 2026-12-13): sleep, soreness
// and energy averaging 3 of 5 or less trims today only. Weights set by a % drop about 4 %,
// heavy singles lose one, accessories lose one set. Maxes don't drop for it (planMax and
// liftMax read `lite` on the session) and the next session goes back to plan.
import { withCount } from '../program/each';

export const DROP = 0.96;
export const isRough = (r) => !!r && (r.sl + r.so + r.en) / 3 <= 3;

const half = (v) => Math.round(v * 2) / 2;

// The first session back after a week or more off (src/plan/life.js) is about 5 % lighter.
export const BACK = 0.95;

export function trimLift(x, drop = DROP) {
  if (x.skip || x.extra) return x;
  // PRD: a lighter day drops the top single first.
  if (x.top) {
    const { top, ...rest } = x;
    return trimLift(rest, drop);
  }
  if (!x.pct) return x.sets > 1 ? withCount(x, x.sets - 1) : x;
  const pct = half(x.pct * drop);
  const single = String(x.reps) === '1';
  return { ...x, pct, sets: single && x.sets > 1 ? x.sets - 1 : x.sets, note: x.note ? x.note.replace(`${x.pct}% of max`, `${pct}% of max`) : x.note };
}

// What the trim does to this plan, in words. weightOf(x) gives a lift's planned weight.
export function roughLines(plan, weightOf, unit) {
  const out = [];
  const acc = [];
  for (const x of plan) {
    const y = trimLift(x);
    if (y === x) continue;
    if (!x.pct) {
      acc.push(x.n);
      continue;
    }
    const a = weightOf({ ...x, top: undefined });
    const b = weightOf(y);
    const w = a && b ? (a === b ? `${a} ${unit}, already light` : `${a} → ${b} ${unit}`) : 'about 4% lighter';
    out.push(`${x.n}: ${w}${x.top ? ', no top single' : y.sets < x.sets ? ', one heavy single off' : ''}`);
  }
  if (acc.length) out.push(`One set less: ${acc.join(', ')}`);
  return out;
}
