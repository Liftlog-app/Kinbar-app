// The RPE chart for estimated maxes (Nheil, 2026-12-11). Replaces the HTML app's Epley
// formula in Kinbar only, through the coach's e1 / w1 hooks (scripts/sync-coach.js).
// Epley counts a true max single (1 rep at RPE 10) as 3.3 % over the weight lifted; on the
// chart it is exactly 100 %. The same table runs both ways: a set → estimated max (e1), and
// estimated max → the weight for "3 reps at RPE 8" (weightFor), so one undoes the other.
//
// Tuchscherer / RTS chart, % of max for 1–10 reps at RPE 10 down to 6.5:
//   https://fitnessvolt.com/rpe-training/guides/tuchscherer-chart-explained
// Every cell sits on one sequence: each extra rep, or each RPE point lower, is one step
// down, and half an RPE point is half a step. Index i = 2 × (reps − 1) + 2 × (10 − RPE).
// So 3 @ 10 and 1 @ 8 are the same cell (92.2 %).
export const CHART = [
  100, 97.8, 95.5, 93.9, 92.2, 90.7, 89.2, 87.8, 86.3, 85.0, 83.7, 82.4, 81.1, 79.9, 78.6, 77.4,
  76.2, 75.1, 73.9, 72.3, 70.7, 69.4, 68.0, 66.7, 65.3, 64.0,
];
const LAST = CHART.length - 1; // 10 reps at RPE 6.5, the chart's edge

const epley = (t) => 1 / (1 + t / 30); // t = reps to failure; % of max as a fraction

// % of max (0–1) for `reps` at `rpe`. Between half steps it interpolates; past the chart's
// edge (more than 10 reps, or very easy sets) it follows Epley, scaled to meet the chart's
// last cell, so a set of 10 vs 11 never jumps.
export function pctOfMax(reps, rpe = 10) {
  const r = +reps;
  const e = Math.min(10, Math.max(1, +rpe || 10));
  const i = Math.max(0, 2 * (r - 1) + 2 * (10 - e));
  if (i <= LAST) {
    const a = Math.floor(i);
    const b = Math.min(LAST, a + 1);
    return (CHART[a] + (CHART[b] - CHART[a]) * (i - a)) / 100;
  }
  return (CHART[LAST] / 100) * (epley(1 + i / 2) / epley(1 + LAST / 2));
}

// Estimated max from one set; null for a set with no reps (the coach keeps its answer).
export function e1(w, reps, rpe) {
  if (!(+reps >= 1)) return null;
  return (+w || 0) / pctOfMax(reps, rpe);
}

// The weight for `reps` at `rpe` from an estimated max (before rounding to plates).
export const weightFor = (est, reps, rpe) => (+reps >= 1 ? est * pctOfMax(reps, rpe) : null);

// The other way round: the RPE a set of `reps` at `pct` % of max should feel like, to the
// nearest half point (6–10). The grey RPE hint for a plan's %-based sets.
export function rpeAt(pct, reps) {
  if (!(+pct > 0) || !(+reps >= 1)) return null;
  let best = 10;
  let gap = Infinity;
  for (let e = 10; e >= 6; e -= 0.5) {
    const d = Math.abs(pctOfMax(reps, e) * 100 - +pct);
    if (d < gap) {
      gap = d;
      best = e;
    }
  }
  return best;
}
