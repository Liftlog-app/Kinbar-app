// Plan switching (Nheil, 2026-12-04, mock plan-switch-mock.png): a new plan starts at week 1,
// the plan you leave is paused (its edits, swaps and week kept), and switching back picks up
// where you left off. Paused weeks don't count. Logged workouts and weights are never touched:
// the coach finds your weights by exercise name, whatever the plan.
//
// Saved in the profile (new fields, nothing renamed):
//   program.pid   the plan's id;  program.w0  the app week its week 1 fell on (see hooks.wkOf)
//   program.t0    the date it was started or resumed (the program waits from there)
//   program.ease  an app week that runs lighter ("Ease back in")
//   plans: [{ pid, name, program, swaps, wk, at }]  paused plans, newest first
//                                                    (fin: finished on, for your own programs)
import { blockAt, isBuilder, totalWeeks } from './builder';
import { didNow, freshRun, isDone, isOwn, rawWeek } from './own';
import { weeksOut } from '../plan/rules';
import { appNow } from '../device/clock';

const copy = (x) => JSON.parse(JSON.stringify(x));
const newPid = () => 'p' + appNow().toString(36) + Math.random().toString(36).slice(2, 5);

// The plan's own week number for app week W (for display: "Week 2").
export function planWeek(coach, W = coach.curW()) {
  const p = coach.prog();
  if (isBuilder(p) || p.ppl || p.periodize) return coach.wkOf(W);
  return p.w0 > 0 ? Math.max(1, W - p.w0 + 1) : W;
}

const daysWord = (p) => `${p.days.length} day${p.days.length === 1 ? '' : 's'} a week`;
export const nameOf = (p) => String(p.name || 'Plan').replace(/ · 15-week blocks/, '');

function weeksBetween(coach, fromIso) {
  const a = new Date(fromIso + 'T00:00');
  const b = new Date(coach.iso(coach.today()) + 'T00:00');
  return Math.max(0, Math.floor((b - a) / 6048e5));
}
function agoText(coach, fromIso) {
  const days = Math.max(0, Math.round((new Date(coach.iso(coach.today()) + 'T00:00') - new Date(fromIso + 'T00:00')) / 864e5));
  if (days < 1) return 'today';
  if (days < 7) return days === 1 ? 'yesterday' : `${days} days ago`;
  const w = Math.floor(days / 7);
  if (w < 9) return w === 1 ? 'last week' : `${w} weeks ago`;
  const m = Math.round(days / 30);
  return `${m} months ago`;
}

export const pausedPlans = (coach) => {
  const prof = coach.__data().profile || {};
  return Array.isArray(prof.plans) ? prof.plans.filter((x) => x && x.pid && x.program && Array.isArray(x.program.days)) : [];
};

// The running plan, then the paused ones (Your programs sheet, 34).
export function plansModel(coach) {
  const p = coach.prog();
  const per = (q) => q.ppl || q.periodize;
  return {
    now: { name: nameOf(p), meta: `Week ${planWeek(coach)}${per(p) ? ' of 15' : ''} · ${daysWord(p)}` },
    paused: pausedPlans(coach).map((x) => ({
      pid: x.pid,
      name: nameOf(x.program),
      wk: x.wk,
      away: weeksBetween(coach, x.at),
      meta: `Week ${x.wk}${per(x.program) ? ' of 15' : ''} · ${daysWord(x.program)} · ${agoText(coach, x.at)}`,
      when: `Paused ${agoText(coach, x.at)}`,
      picks: `Picks up at week ${x.wk}${per(x.program) ? `, ${coach.BNAME[coach.blk(x.wk)]} block` : ''}.`,
    })),
  };
}

// The current plan, ready to be put away.
function pauseCurrent(coach) {
  const d = coach.__data();
  const prof = d.profile || {};
  // No saved program: nothing to put away (the old built-in Push Pull Legs is gone).
  const cur = prof.program;
  if (!cur || !Array.isArray(cur.days) || !cur.days.length) return pausedPlans(coach);
  const program = copy(cur);
  if (!program.pid) program.pid = newPid();
  delete program.ease;
  const at = coach.iso(coach.today());
  const entry = { pid: program.pid, name: nameOf(program), program, swaps: copy(prof.swaps || {}), wk: planWeek(coach), at };
  if (isOwn(cur)) {
    delete program.did;
    if (isDone(coach)) Object.assign(entry, { wk: totalWeeks(cur), fin: at });
    else {
      entry.wk = Math.max(1, rawWeek(coach));
      const did = didNow(coach);
      if (did) program.did = did;
    }
  }
  // Your programs are never dropped. Kinbar's plan is one plan: only the latest is kept.
  return [entry, ...pausedPlans(coach).filter((x) => x.pid !== entry.pid && !(program.kinbar && x.program.kinbar))];
}

// The app week a new or resumed plan counts from: this calendar week (or later, when this
// week's workouts are already done). Not an older week the last plan was waiting in.
const startW = (coach) => Math.max(coach.curW(), coach.wOf(coach.iso(coach.today())));

// Start a new plan at week 1 (presets, the guided setup).
export function startPlanPatch(coach, program, swaps = {}) {
  const q = copy(program);
  q.pid = newPid();
  q.w0 = startW(coach);
  q.t0 = coach.iso(coach.today());
  delete q.ease;
  if (isOwn(q)) {
    // Its days are all still to do, so week 1 is this calendar week.
    q.w0 = coach.wOf(q.t0);
    q.s0 = q.t0;
  }
  // A new Kinbar plan takes the place of the old one.
  const plans = pauseCurrent(coach).filter((x) => !(q.kinbar && x.program.kinbar));
  return { program: q, swaps: copy(swaps), plans };
}

// Switch back to a paused plan: where it left off, or from week 1 (fresh). ease: this week
// runs lighter.
export function resumePlanPatch(coach, pid, { fresh = false, ease = false } = {}) {
  const x = pausedPlans(coach).find((y) => y.pid === pid);
  if (!x) return null;
  const today = coach.iso(coach.today());
  if (isOwn(x.program)) return resumeOwn(coach, x, fresh || !!x.fin, today);
  const W = startW(coach);
  const q = copy(x.program);
  q.w0 = W - (fresh ? 0 : Math.max(1, +x.wk || 1) - 1);
  // Kinbar's plan follows the calendar (weeks to the meet), not where you left it.
  const spec = (coach.__data().profile || {}).plan;
  if (q.kinbar && spec && spec.start) q.w0 = coach.wOf(today) - Math.max(0, weeksOut(spec.start, today) - 1);
  q.t0 = today;
  if (ease) q.ease = W;
  else delete q.ease;
  const plans = pauseCurrent(coach).filter((y) => y.pid !== pid);
  return { program: q, swaps: copy(x.swaps || {}), plans };
}

// "Run it again" for the finished program that is still running: week 1 with today's maxes.
export function againPatch(coach) {
  const today = coach.iso(coach.today());
  const q = freshRun(coach.prog(), today);
  return { program: { ...q, w0: coach.wOf(today), t0: today } };
}

// Your own program: week 1 again, or the week you stopped in, less the days done in it.
function resumeOwn(coach, x, fresh, today) {
  const cal = coach.wOf(today);
  let q = copy(x.program);
  if (fresh) {
    q = freshRun(q, today);
    q.w0 = cal;
  } else {
    const wk = Math.min(totalWeeks(q), Math.max(1, +x.wk || 1));
    // Paused and resumed in a week you had already finished early: the next one stays next.
    const before = wk > 1 ? blockAt(q, wk - 1).b : null;
    const ks = before ? q.days.map((d) => d.k).filter((k) => (before.days[k] || []).length) : [];
    const ahead = ks.length > 0 && ks.every((k) => coach.doneThisWeek(k, cal));
    q.w0 = cal + (ahead ? 1 : 0) - (wk - 1);
    q.s0 = q.s0 || today;
  }
  q.t0 = today;
  return { program: q, swaps: copy(x.swaps || {}), plans: pauseCurrent(coach).filter((y) => y.pid !== x.pid) };
}

// ---------- making and changing your own programs (Build my own, All programs) ----------

// A new program waits in the list until you start it. → { patch, pid }
export function addOwnPatch(coach, program) {
  const q = { ...copy(program), pid: newPid() };
  const entry = { pid: q.pid, name: q.name, program: q, swaps: {}, wk: 1, at: coach.iso(coach.today()), neu: true };
  return { pid: q.pid, patch: { plans: [entry, ...pausedPlans(coach)] } };
}

export const findOwn = (coach, pid) => {
  const cur = coach.prog();
  if (isOwn(cur) && cur.pid === pid) return cur;
  const x = pausedPlans(coach).find((y) => y.pid === pid);
  return x && isOwn(x.program) ? x.program : null;
};

// Save a changed program where it is: running or waiting.
export function changeOwnPatch(coach, pid, program) {
  const cur = coach.prog();
  if (isOwn(cur) && cur.pid === pid) return { program: copy(program) };
  return { plans: pausedPlans(coach).map((x) => (x.pid === pid ? { ...x, name: program.name, program: copy(program), wk: Math.min(x.wk || 1, totalWeeks(program)) } : x)) };
}
export function renamePatch(coach, pid, name) {
  const p = findOwn(coach, pid);
  const v = String(name || '').trim().slice(0, 30);
  return p && v ? changeOwnPatch(coach, pid, { ...copy(p), name: v }) : null;
}
// Deleting never touches workouts. Kinbar's plan and the running program can't be deleted.
export function deletePatch(coach, pid) {
  const x = pausedPlans(coach).find((y) => y.pid === pid);
  return x && !x.program.kinbar ? { plans: pausedPlans(coach).filter((y) => y.pid !== pid) } : null;
}

// The block of a program that is running now (0 when it waits), for toProgram.
export function blockOf(coach, pid) {
  const cur = coach.prog();
  return isOwn(cur) && cur.pid === pid ? blockAt(cur, Math.min(totalWeeks(cur), Math.max(1, rawWeek(coach)))).bi : 0;
}

// Is this app week an ease-back-in week?
export const easeWeek = (coach, W) => coach.prog().ease > 0 && coach.prog().ease === W;
