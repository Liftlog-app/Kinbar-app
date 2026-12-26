// "Stalled for N workouts": how many workouts in a row could have raised a lift's max but didn't.
// A plan's easy sets (under RPE 7) never move a max (maxes.js), so they can't be a stall either:
// someone following a meet plan was told they were stuck. Not counted:
//  - workouts with only easy sets, like most of a plan's early weeks
//  - workouts made lighter on purpose (pain check, rough day)
//  - imported workouts
import { counts, sessionBest } from './maxes';

const hard = (x) => +x.w > 0 && +x.r > 0 && (+x.e || +x.t || 10) >= 7;

export function stalledFor(sessions, name, before) {
  const all = Object.values(sessions || {})
    .filter((d) => d && !d.src && d.date < before && d.ex && (d.ex[name] || []).length && !(d.lite && d.lite.includes(name)))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.updated || 0) - (b.updated || 0)));
  // High-rep lifts never have a set that counts toward a max: any hard set will do there.
  const strong = all.filter((d) => d.ex[name].some(counts));
  const best = (strong.length ? strong : all.filter((d) => d.ex[name].some(hard))).map((d) => sessionBest(d.ex[name].filter(hard)));
  if (best.length < 4) return 0;
  let at = 0;
  best.forEach((v, i) => {
    if (v >= best[at] * 1.005) at = i;
  });
  return best.length - 1 - at;
}
