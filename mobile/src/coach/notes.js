// Plan notes that match the weights Kinbar loads (Nheil 2026-12-19). The 15-week plan's
// notes were rounded for the HTML app's Epley maths ("4 × 4 @ RPE 8, ~85% of 1RM"); on the
// RPE chart those sets load about 84 %, so the % now comes from the chart itself. The block
// deload halves the sets at RPE 6 (about 90 % of the last week's weights), not "~60 %".
import { pctOfMax } from './rpeChart';

const pct = (r, rpe) => Math.round(pctOfMax(r, rpe) * 100);
export const DELOAD_NOTE = 'Deload: half the sets, lighter (RPE 6)';

export function fixNote(x) {
  if (!x || !x.note) return x;
  const reps = (String(x.reps).match(/\d+/g) || []).map(Number);
  let note = x.note;
  if (/^Deload: ~60% of last week$/.test(note)) note = DELOAD_NOTE;
  else if (reps.length && x.rpe && /^~\d+% of 1RM$/.test(note)) note = `~${pct(reps[0], x.rpe)}% of max`;
  else if (reps.length > 1 && x.rpe && /^~\d+%, then a ~\d+% single$/.test(note)) note = `~${pct(reps[0], x.rpe)}%, then a ~${pct(reps[reps.length - 1], x.rpe)}% single`;
  return note === x.note ? x : { ...x, note };
}
