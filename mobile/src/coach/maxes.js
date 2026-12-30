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

// ---------- rough maxes (wireframe 21) ----------
// A max you guessed in setup (maxSrc 'est') is rough until 2 heavy sets logged here confirm
// it: 5 reps or fewer at RPE 7 or more.
export const CONFIRM_SETS = 2;
export const confirms = (x) => real(x) && +x.r <= 5 && +x.e >= 7;

// ---------- weight jumps (Advanced, wireframe 27) ----------
// How far one session can raise a max. The choice is saved with its day (profile.jumps:
// [{ at, v }]), so changing it never rewrites sessions already done.
export const JUMPS = { small: 0.0125, normal: STEP, big: 0.04 };
export const jumpNow = (pr) => (((pr && pr.jumps) || []).slice(-1)[0] || {}).v || 'normal';
export function jumpOn(pr, date) {
  let v = 'normal';
  for (const j of (pr && pr.jumps) || []) if (j.at <= date) v = j.v;
  return JUMPS[v] || STEP;
}
export const setJump = (pr, v, today) => ({ jumps: [...((pr && pr.jumps) || []).filter((j) => j.at < today), { at: today, v }] });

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
// ups (optional, one per best): how far that session may raise the max (Advanced → Weight
// jumps); drops always use STEP.
export function steadyMax(bests, ups) {
  let m = 0;
  for (let i = 0; i < bests.length; i++) {
    const x = bests[i];
    const up = (ups && ups[i]) || STEP;
    const b = x && x.lite ? x.v : x;
    if (!(b > 0)) continue;
    if (!m) m = b;
    else if (x.lite && b < m) continue;
    else m = Math.min(m * (1 + up), Math.max(m * (1 - STEP), m + BLEND * (b - m)));
  }
  return m || null;
}

// Workouts of one day in the order they were done. Not by when they were saved last: correcting an
// old one in History mustn't move it behind the others.
export const orderOf = (d) => +(d && d.start) || +(d && d.updated) || 0;

// The steady max for a lift from saved sessions on or before upTo (YYYY-MM-DD).
export function liftMax(sessions, name, upTo) {
  const ss = Object.values(sessions || {})
    .filter((d) => d && d.ex && d.ex[name] && d.ex[name].length && (!upTo || d.date <= upTo))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : orderOf(a) - orderOf(b)));
  return steadyMax(ss.slice(-KEEP).map((d) => liteBest(d, name, sessionBest(d.ex[name]))));
}
