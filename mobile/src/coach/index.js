import { createCoach as createCore } from './core';
import { DAY_INK } from '../theme/tokens';
import { hooks } from '../program/builder';
import { isRoutineKey, routineFor, routinePlan } from '../routines/logic';
import { e1 as chartE1, weightFor } from './rpeChart';
import { liftMax } from './maxes';
import { fixNote } from './notes';
import { stalledFor } from './stall';
import { active, painLift } from './pain';
import { BACK, isRough, trimLift } from './today';
import { easeToday } from '../plan/life';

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
  // The 15-week plan's notes follow the RPE chart (src/coach/notes.js); off with html: true.
  const htmlPlan = (p, k, wk) => {
    if (ctx.html) return null;
    const day = p.days.find((d) => d.k === k);
    if (!day) return null;
    const plan = p.ppl && core.B1[k] ? core.pplPlan(wk, k) : p.periodize ? core.periodize(day.ex, wk) : null;
    return plan && plan.map(fixNote);
  };
  const planFor = (p, k, wk) => (isRoutineKey(k) ? routinePlan(core.__data(), k) : hooks.planFor(p, k, wk) || htmlPlan(p, k, wk));
  // ctx.html: the HTML app's own answers (coach.test.js compares the two apps).
  // Plan weeks follow the calendar (PRD scheduling, Nheil 2026-12-11): the curW hook is gone,
  // so the week is the calendar week (or the next one when this week's days are all done
  // early, as in the HTML app). A day not done by the week's end is skipped, never stacked.
  // Estimated maxes come from the RPE chart (src/coach/rpeChart.js), both ways.
  const e1 = (p, w, r, rpe) => (ctx.html ? null : chartE1(w, r, rpe));
  const w1 = (p, est, r, rpe) => (ctx.html ? null : weightFor(est, r, rpe));
  // Next session's weights from a steady max, not one session (src/coach/maxes.js).
  const est = (p, name, last) => (ctx.html ? null : liftMax(core.__data().sessions, name, last && last.date));
  // Routines repeat any time (Nheil, 2026-12-09): today's run of a routine is the live one,
  // else its plain key (finished runs move to "<id>_2", "_3" … at End and stay in History).
  const sidFor = (p, date, k) => {
    if (ctx.html || !isRoutineKey(k)) return null;
    const ss = core.__data().sessions || {};
    return Object.keys(ss).find((id) => ss[id] && ss[id].date === date && ss[id].s === k && ss[id].live === true) || `${date}_${k}`;
  };
  // Kinbar's plans: the pain check and rough days change today's lifts by their own rules
  // (pain.js, today.js). A Free session is left as you made it.
  const own = (p) => !ctx.html && !!(p && p.kinbar);
  // A program you built yourself is never changed by pain or readiness (PRD 2026-12-13).
  const mine = (p) => !ctx.html && !!(p && p.own);
  const pain = (p, x) => (mine(p) ? x : !own(p) ? null : isRoutineKey(core.__view().k) ? x : painLift(active(core), x));
  const readyAdj = (p) => (own(p) || mine(p) ? 0 : null);
  // A workout from before week 1 (an import, an earlier plan) belongs to no week of this one.
  const sW = (p, d) => (!ctx.html && d && !(d.pw > 0) && d.date < core.startISO() ? 0 : null);
  // Which week a date is in, worked out once per date (core's own sum: weeks count from 1).
  let weeks = new Map();
  let from = null;
  const wOf = (p, date) => {
    if (ctx.html) return null;
    const start = core.startISO();
    if (start !== from) {
      from = start;
      weeks = new Map();
    }
    let w = weeks.get(date);
    if (!w) {
      w = Math.max(1, Math.floor((new Date(`${date}T00:00`) - new Date(`${start}T00:00`)) / 6048e5) + 1);
      weeks.set(date, w);
    }
    return w;
  };
  // "Stalled for N workouts" counts only workouts that could have raised the max (stall.js).
  const stall = (p, name, before) => (ctx.html ? null : stalledFor(core.__data().sessions, name, before));
  // Kinbar's plan skips days with nothing planned this week (after a midweek meet, or the
  // recovery days outside recovery week); otherwise the same order as the HTML app.
  const nextDay = (p, todayIso) => {
    if (!own(p) && !mine(p)) return hooks.nextDay(p, todayIso);
    const W = core.curW();
    const days = p.days;
    const all = Object.values(core.__data().sessions || {}).filter((d) => d && days.some((x) => x.k === d.s));
    const tds = all.filter((d) => d.date === todayIso);
    const td = tds.find((d) => d.live === true) || tds[0];
    if (td && (td.live || core.sW(td) >= W)) return td.s;
    const last = all.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.updated || 0) - (a.updated || 0)))[0];
    // A new week begins with its first day: one missed last week is skipped, not carried over
    // (a missed Saturday made Monday look like a rest day).
    const fresh = own(p) && last && core.sW(last) < W;
    const i0 = last && !fresh ? days.findIndex((x) => x.k === last.s) + 1 : 0;
    const order = days.map((_, j) => days[(i0 + j) % days.length].k).filter((k) => core.planFor(k, core.wkOf(W)).length);
    return order.find((k) => !core.doneThisWeek(k, W)) || order[0] || null;
  };
  core = createCore({ ...ctx, hooks: { ...hooks, nextDay, planFor, sidFor, e1, w1, est, pain, readyAdj, sW, wOf, stall } });
  // Which lifts are deloaded now ("<session id>|<lift>"), to mark them on the saved session.
  let deloaded = ctx.deloadNow || {};
  const setCore = core.set;
  core.set = (next = {}) => {
    if (next.deloadNow) deloaded = next.deloadNow;
    setCore(next);
  };
  const curPlan = core.curPlan;
  // Today's plan before a rough day trims it (the readiness sheet says what changes).
  core.fullPlan = curPlan;
  core.roughToday = () => own(core.prog()) && !isRoutineKey(core.__view().k) && isRough(core.readyToday()) && core.vW() === todayW();
  const todayW = () => {
    const s = core.__data().sessions[core.vid()];
    return s ? core.sW(s) : core.curW();
  };
  // Back after a break: lighter once. On a rough day too, only the bigger drop counts.
  core.backToday = () => own(core.prog()) && !isRoutineKey(core.__view().k) && core.vW() === todayW() && easeToday(core, core.iso(core.today()), core.vid());
  core.curPlan = () => {
    const back = core.backToday();
    return back || core.roughToday() ? curPlan().map((x) => trimLift(x, back ? BACK : undefined)) : curPlan();
  };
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
    // Misses and today's changes per lift (src/workout/logCard.js).
    if (old && old.miss) out[1].miss = old.miss;
    if (old && old.fx) out[1].fx = old.fx;
    // Lifts made lighter today (pain check or a rough day): they can't lower your max.
    if (own(core.prog())) {
      const rough = core.roughToday() || core.backToday();
      const lite = core.curPlan().filter((x) => out[1].ex[x.n] && x.base && (rough || x.pain)).map((x) => x.n);
      if (lite.length) out[1].lite = lite;
    }
    // Sets logged in a deload (dl) stay marked if you undo it: they never lower a max and
    // never set the weight of the sets after them.
    if (!ctx.html) {
      const dl = Object.keys(out[1].ex).filter((n) => deloaded[`${out[0]}|${n}`] || (old && old.dl && old.dl.includes(n)));
      if (dl.length) {
        out[1].dl = dl;
        out[1].lite = [...new Set([...(out[1].lite || []), ...dl])];
      }
    }
    return out;
  };
  return core;
}

// Two rules that are inline in the HTML app's event handlers, as plain functions.
// Rest after a set: main lift (first exercise) uses the main timer, others the normal
// one, scaled by rpeFactor when "adapt" is on. Same as the HTML app's change handler.
// A Builder 2.0 exercise with its own rest (x.rest, seconds) uses that as the base.
export const restWhy = (f, e) => (f > 1 ? `Longer rest after an RPE ${e} set.` : f < 1 ? `Shorter rest after an RPE ${e} set.` : '');
export function restFor(coach, exIndex, rpe, x) {
  const t = coach.tm();
  const base = x && x.rest > 0 ? x.rest : exIndex === 0 ? t.main : t.rest;
  const ev = parseFloat(rpe);
  const f = t.adapt && ev > 0 ? coach.rpeFactor(ev) : 1;
  return {
    sec: Math.round(base * f),
    why: restWhy(f, ev),
  };
}

// A set is a PR when its estimated 1RM beats the previous best by more than 0.5 %,
// the same test the HTML app's history uses.
export function isPR(coach, set, bestBefore) {
  return +set.w > 0 && +set.r > 0 && bestBefore > 0 && coach.estSet(set) > bestBefore * 1.005;
}
