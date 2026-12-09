import { createCoach as createCore } from './core';
import { DAY_INK } from '../theme/tokens';
import { hooks } from '../program/builder';
import { isRoutineKey, routineFor, routinePlan } from '../routines/logic';

// Kinbar coaching logic (rebuild step S4). core.js is the HTML app's own code, copied
// unchanged by scripts/sync-coach.js, so suggestions, plateaus, ghosts, warm-ups, plates,
// pain swaps, readiness and the weekly report give the same answers in both apps.
//
//   const coach = createCoach({ data: store.get(), view: { date: '2026-12-02', k: 'pushA' } });
//   coach.suggest(x, todaySets, coach.lastFor(x.n, id, date)).w(0)
//   coach.set({ data }) after the saved data changes; coach.set({ view }) when the day changes.
//
// data is the saved { profile, sessions } (see src/data). view holds the HTML app's
// Workout-tab state: date (YYYY-MM-DD), k (day key), W (picked week, optional).
// now (optional) replaces the clock, e.g. in tests.
// Program Builder 2.0 (S11) plugs in through three hooks; they do nothing for other programs.
// Routines (2026-12-04): a day key "r-<id>" is one of your routines (src/routines/logic.js).
// planFor gives its lifts and sessionDoc names its sessions after it; everything else in
// the coach works on routine workouts unchanged.
export function createCoach(ctx = {}) {
  let core = null;
  const planFor = (p, k, wk) => (isRoutineKey(k) ? routinePlan(core.__data(), k) : hooks.planFor(p, k, wk));
  // ctx.html: the HTML app's own answers (coach.test.js compares the two apps).
  const curW = (p) => (ctx.html ? null : waitWeek(core, p));
  // Routines repeat any time (Nheil, 2026-12-09): today's run of a routine is the live one,
  // else its plain key (finished runs move to "<id>_2", "_3" … at End and stay in History).
  const sidFor = (p, date, k) => {
    if (ctx.html || !isRoutineKey(k)) return null;
    const ss = core.__data().sessions || {};
    return Object.keys(ss).find((id) => ss[id] && ss[id].date === date && ss[id].s === k && ss[id].live === true) || `${date}_${k}`;
  };
  core = createCore({ ...ctx, hooks: { ...hooks, planFor, curW, sidFor } });
  // Kinbar gives program days no colour of their own (launch look, 2026-12-09).
  if (!ctx.html) core.dayColor = () => DAY_INK;
  const sessionDoc = core.sessionDoc;
  core.sessionDoc = (ex) => {
    const out = sessionDoc(ex);
    const r = routineFor(core.__data(), out[1].s);
    if (r) out[1].dn = r.name;
    // Today's workout edits (src/workout/edits.js) stay on the session as you log.
    const old = core.__data().sessions[out[0]];
    if (old && old.ed) out[1].ed = old.ed;
    return out;
  };
  return core;
}

// The program waits for you (Nheil, 2026-12-06): its week moves on only when that week's
// days are done (or ended with End week), never because the calendar did. A week or two
// off picks up in the unfinished week: new workouts are saved into it (the session's pw,
// as the HTML app already does for a week finished early). null = the calendar answer,
// i.e. nothing is waiting.
export function waitWeek(core, p) {
  const days = (p && p.days) || [];
  if (!days.length) return null;
  const keys = new Set(days.map((d) => d.k));
  const w0 = p.w0 > 0 ? p.w0 : 0;
  let last = 0;
  for (const d of Object.values(core.__data().sessions || {})) {
    if (!d || !keys.has(d.s) || !core.isLogged(d) || (p.t0 && d.date < p.t0)) continue;
    const W = core.sW(d);
    if (W >= w0 && W > last) last = W;
  }
  const cal = core.wOf(core.iso(core.today()));
  if (!last || cal <= last) return null;
  let c = last;
  for (let i = 0; i < 520 && core.weekDone(c); i++) c++;
  return c < cal ? c : null;
}

// Two rules that are inline in the HTML app's event handlers, as plain functions.
// Rest after a set: main lift (first exercise) uses the main timer, others the normal
// one, scaled by rpeFactor when "adapt" is on. Same as the HTML app's change handler.
// A Builder 2.0 exercise with its own rest (x.rest, seconds) uses that as the base.
export function restFor(coach, exIndex, rpe, x) {
  const t = coach.tm();
  const base = x && x.rest > 0 ? x.rest : exIndex === 0 ? t.main : t.rest;
  const ev = parseFloat(rpe);
  const f = t.adapt && ev > 0 ? coach.rpeFactor(ev) : 1;
  return {
    sec: Math.round(base * f),
    why: f > 1 ? `longer: RPE ${ev} set` : f < 1 ? `shorter: RPE ${ev} set` : '',
  };
}

// A set is a PR when its estimated 1RM beats the previous best by more than 0.5 %,
// the same test the HTML app's history uses.
export function isPR(coach, set, bestBefore) {
  return +set.w > 0 && +set.r > 0 && bestBefore > 0 && coach.estSet(set) > bestBefore * 1.005;
}
