// Steadier estimated maxes (Kinbar PRD, Nheil 2026-12-19). One session no longer sets the
// next session's weights on its own: a wrong RPE on one set would move everything.
//  - Only sets of 1–6 reps at RPE 7 or more count, because RPE is least accurate on easy,
//    high-rep sets. A session with no such set (an accessory, a deload) uses all its sets.
//  - The max blends the last few sessions: each new session moves it half way to that
//    session's best, so the last 2–3 sessions carry almost all the weight.
//  - It moves at most STEP (2.5 %) per session, up or down.
// Within a workout the coach still reads today's own sets (RPE autoregulation, as in RTS).
import { e1 } from './rpeChart';

export const STEP = 0.025;
const BLEND = 0.5;
const KEEP = 6; // sessions read; older ones barely count after the blend
const rpeOf = (x) => +x.e || +x.t || 10;
const real = (x) => x && +x.w > 0 && +x.r > 0;
export const counts = (x) => real(x) && +x.r <= 6 && rpeOf(x) >= 7;

// One session's best estimated max, from the sets that count.
export function sessionBest(sets) {
  const ok = (sets || []).filter(real);
  const strong = ok.filter(counts);
  return (strong.length ? strong : ok).reduce((b, x) => Math.max(b, e1(+x.w, +x.r, rpeOf(x)) || 0), 0);
}

export const liteBest = (d, name, v) => (d.lite && d.lite.includes(name) ? { v, lite: true } : v);

// Session bests, oldest first, to one steady max (null when there are none).
// { v, lite: true } is a session made lighter on purpose (pain check, rough day): it can
// raise the max but never lower it.
export function steadyMax(bests) {
  let m = 0;
  for (const x of bests) {
    const b = x && x.lite ? x.v : x;
    if (!(b > 0)) continue;
    if (!m) m = b;
    else if (x.lite && b < m) continue;
    else m = Math.min(m * (1 + STEP), Math.max(m * (1 - STEP), m + BLEND * (b - m)));
  }
  return m || null;
}

// The steady max for a lift from saved sessions on or before upTo (YYYY-MM-DD).
export function liftMax(sessions, name, upTo) {
  const ss = Object.values(sessions || {})
    .filter((d) => d && d.ex && d.ex[name] && d.ex[name].length && (!upTo || d.date <= upTo))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.updated || 0) - (b.updated || 0)));
  return steadyMax(ss.slice(-KEEP).map((d) => liteBest(d, name, sessionBest(d.ex[name]))));
}
