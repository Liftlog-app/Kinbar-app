import { appNow } from '../device/clock';

// Saved data shape, the same as the HTML app's localStorage key `liftlog.v1`:
//   { profile, sessions, pAt, del }
//   profile:  settings and program (null until first use). Fields in the HTML app include
//             start (ISO date of week 1), unit ('lb' | 'kg'), swaps, program, timer, endW,
//             bw (weigh-ins), cut, gear, pain and more. Unknown fields are always kept.
//   sessions: { [id]: session }. id is `${date}_${dayKey}` (or `..._w${W}` when a week is
//             repeated). A session is { date, W, wk, s, dn, ex: { [exercise]: [{ w, r, e?, t? }] },
//             updated, act?, start?, end?, dur?, live?, pw?, rd? }.
//   pAt:      when the profile last changed (ms), used to merge with the cloud backup.
//   del:      { [sessionId]: deletedAt ms }, so a deleted session isn't restored by a merge.
// Rule (CLAUDE.md): add fields, never rename or remove them without a migration.

export const STORAGE_KEY = 'liftlog.v1';

export function emptyData() {
  return { profile: null, sessions: {}, pAt: 0, del: {} };
}

const isObj = (x) => x != null && typeof x === 'object' && !Array.isArray(x);

// Same tolerance as the HTML app's loader: missing or wrong-typed parts fall back to
// empty, and any extra top-level fields are kept untouched.
export function normalize(raw) {
  if (!isObj(raw)) return emptyData();
  return {
    ...raw,
    profile: isObj(raw.profile) ? dropOldPlan(raw.profile) : null,
    sessions: isObj(raw.sessions) ? raw.sessions : {},
    pAt: typeof raw.pAt === 'number' ? raw.pAt : 0,
    del: isObj(raw.del) ? raw.del : {},
  };
}

// The old built-in Push Pull Legs plan was removed with its screens (Nheil, 2026-12-22). A
// profile that still has it, running or paused, loses it here; workouts are never touched.
// Kinbar's own plan takes over again if it was paused, else setup shows to make one.
const isOldPlan = (p) => isObj(p) && (p.ppl === true || /^Push Pull Legs\b/.test(p.name || ''));
export function dropOldPlan(profile) {
  const plans = Array.isArray(profile.plans) ? profile.plans : null;
  const running = isOldPlan(profile.program);
  const own = isObj(profile.plan) && profile.plan.kind === 'own';
  const none = own && !profile.program; // "Use your own" without ever making one ran it too
  if (!running && !none && !(plans && plans.some((x) => x && isOldPlan(x.program)))) return profile;
  const out = { ...profile };
  if (plans) out.plans = plans.filter((x) => !(x && isOldPlan(x.program)));
  if (running || none) {
    delete out.program;
    out.swaps = {};
    const back = !own && (out.plans || []).find((x) => x && x.program && x.program.kinbar);
    if (isObj(out.plan) && back) {
      out.program = back.program;
      out.plans = out.plans.filter((x) => x !== back);
    } else delete out.plan;
  }
  return out;
}

// Parse the stored string. Returns null if it is missing or not valid JSON.
export function parse(text) {
  if (text == null || text === '') return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// Local-date helpers, as in the HTML app (dates are YYYY-MM-DD in the phone's time zone).
export function isoDate(d) {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 6e4);
  return z.toISOString().slice(0, 10);
}

export function mondayOf(now = new Date(appNow())) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return isoDate(d);
}

// Profile defaults the HTML app fills in on first save (putProfile). The program default
// (the PPL preset) is left out until the coaching logic lands in S4; the HTML app treats a
// missing program as the PPL preset, so both apps read this profile the same way.
export function profileDefaults(now = new Date(appNow())) {
  return {
    start: mondayOf(now),
    unit: 'lb',
    swaps: {},
    timer: { rest: 90, main: 180, auto: true, sound: true, adapt: true },
  };
}
