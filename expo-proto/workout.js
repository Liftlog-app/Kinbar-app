// Workout logic for the prototype: sample Push day, logging sets, PRs and the summary.
// Pure functions (no React, no native modules) so Jest can test them directly.
import {
  setContext, lastFor, suggest, repsFor, rpeFor, bestEst, estSet, isPR, restFor,
  isBarbell, plateText, unit,
} from './coach';

// Push A, week 3 of the current app's 15-week plan (B1.pushA, RPE[3] = 8): bench press + 2 accessories.
export const PLAN = [
  { n: 'Bench press', sets: 4, reps: '8–10', rpe: 8 },
  { n: 'Seated DB shoulder press', sets: 3, reps: '10–12', rpe: 8 },
  { n: 'Triceps pushdown', sets: 3, reps: '12–15', rpe: 8 },
];

// Sample previous sessions, in memory only (same shape as the app's `sessions`).
export const SAMPLE_SESSIONS = {
  s1: {
    date: '2026-11-17', s: 'pushA', updated: 1,
    ex: {
      'Bench press': [{ w: 175, r: 10, e: 8 }, { w: 175, r: 10, e: 8.5 }, { w: 175, r: 9, e: 9 }, { w: 175, r: 8, e: 9 }],
      'Seated DB shoulder press': [{ w: 50, r: 12, e: 8 }, { w: 50, r: 11, e: 9 }, { w: 50, r: 10, e: 9 }],
      'Triceps pushdown': [{ w: 50, r: 15, e: 8 }, { w: 50, r: 14, e: 9 }, { w: 50, r: 12, e: 9 }],
    },
  },
  s2: {
    date: '2026-11-24', s: 'pushA', updated: 2,
    ex: {
      'Bench press': [{ w: 185, r: 10, e: 8 }, { w: 185, r: 9, e: 8.5 }, { w: 185, r: 8, e: 9 }, { w: 185, r: 8, e: 9.5 }],
      'Seated DB shoulder press': [{ w: 55, r: 10, e: 8 }, { w: 55, r: 10, e: 8.5 }, { w: 55, r: 9, e: 9 }],
      'Triceps pushdown': [{ w: 55, r: 13, e: 8 }, { w: 55, r: 12, e: 8.5 }, { w: 55, r: 12, e: 9 }],
    },
  },
};

export const SAMPLE_PROFILE = { unit: 'lb' };

export const iso = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

export function startWorkout(now = Date.now()) {
  setContext({ profile: SAMPLE_PROFILE, sessions: SAMPLE_SESSIONS, date: iso(now) });
  return { start: now, date: iso(now), sets: {} };
}

const setsOf = (wo, name) => wo.sets[name] || [];

// What the next set of exercise i should be: suggested weight, target reps and RPE, plates.
export function nextSet(wo, i) {
  const x = PLAN[i];
  const done = setsOf(wo, x.n);
  const k = done.length;
  const last = lastFor(x.n, null, wo.date);
  const sg = suggest(x, done, last);
  const w = sg ? sg.w(k) : '';
  return {
    k,
    reps: repsFor(x, k),
    rpe: rpeFor(x),
    w,
    src: sg ? sg.src : null,
    plates: w !== '' && isBarbell(x.n) ? plateText(w) : '',
    last,
    unit: unit(),
  };
}

// Best estimated 1RM before this set: sample sessions plus sets already logged today.
export function bestBefore(wo, name) {
  let b = 0;
  for (const d of Object.values(SAMPLE_SESSIONS)) b = Math.max(b, bestEst(d.ex[name]));
  return Math.max(b, bestEst(setsOf(wo, name)));
}

// Log one set. Blank weight uses the suggestion, blank reps the target (like the app's placeholders).
export function logSet(wo, i, input = {}) {
  const x = PLAN[i];
  const nx = nextSet(wo, i);
  const w = input.w !== undefined && String(input.w).trim() !== '' ? +input.w : +nx.w;
  const r = input.r !== undefined && String(input.r).trim() !== '' ? +input.r : nx.reps;
  if (!(w > 0)) return { wo, error: 'Enter a weight' };
  if (!(r > 0) || !Number.isInteger(r)) return { wo, error: 'Enter whole reps' };
  const set = { w, r, t: rpeFor(x) };
  const e = parseFloat(input.e);
  if (e >= 1 && e <= 10) set.e = Math.round(e * 2) / 2;
  const prev = bestBefore(wo, x.n);
  const pr = isPR(set, prev);
  if (pr) set.pr = true;
  const next = { ...wo, sets: { ...wo.sets, [x.n]: [...setsOf(wo, x.n), set] } };
  return { wo: next, set, pr, e1rm: estSet(set), prev, rest: restFor(i, set.e) };
}

export function summary(wo, end = Date.now()) {
  let sets = 0, volume = 0;
  const prs = [];
  for (const x of PLAN) {
    const ss = setsOf(wo, x.n);
    sets += ss.length;
    for (const s of ss) volume += s.w * s.r;
    const top = ss.filter((s) => s.pr).sort((a, b) => estSet(b) - estSet(a))[0];
    if (top) prs.push({ n: x.n, w: top.w, r: top.r, e1rm: Math.round(estSet(top)) });
  }
  return { mins: Math.max(0, Math.round((end - wo.start) / 60000)), sets, volume: Math.round(volume), prs };
}
