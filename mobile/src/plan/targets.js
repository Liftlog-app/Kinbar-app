// How a plan's % sets are written (Advanced → Targets, wireframe 27): as % of max (the
// default), the RPE it should feel like, or both. Weights are the same either way.
import { pctOfMax, rpeAt } from '../coach/rpeChart';

export const TARGETS = [['rpe', 'RPE'], ['pct', '% of max'], ['both', 'Both']];
export const targetsOf = (pr) => ((pr && pr.targets) || 'pct');

// "RPE 7". Lighter than any RPE 6 set on the chart: "RPE 6 or less".
export function rpeText(pct, reps) {
  const r = parseInt(String(reps), 10) || 1;
  return pct < pctOfMax(r, 6) * 100 - 1 ? 'RPE 6 or less' : `RPE ${rpeAt(pct, r)}`;
}
export function targetText(pct, reps, mode, pctWord = '%') {
  const p = `${pct}${pctWord}`;
  if (mode === 'rpe') return rpeText(pct, reps);
  return mode === 'both' ? `${p} · ${rpeText(pct, reps)}` : p;
}
