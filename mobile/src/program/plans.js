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
import { isBuilder } from './builder';
import { weeksOut } from '../plan/rules';

const MAX_PAUSED = 12;
const copy = (x) => JSON.parse(JSON.stringify(x));
const newPid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

// The plan's own week number for app week W (for display: "Week 2").
export function planWeek(coach, W = coach.curW()) {
  const p = coach.prog();
  if (isBuilder(p) || p.ppl || p.periodize) return coach.wkOf(W);
  return p.w0 > 0 ? Math.max(1, W - p.w0 + 1) : W;
}

const daysWord = (p) => `${p.days.length} day${p.days.length === 1 ? '' : 's'} a week`;
const nameOf = (p) => String(p.name || 'Plan').replace(/ · 15-week blocks/, '');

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

// Your plans page: the current plan, then the paused ones.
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
  // No saved program means the built-in 15-week PPL (as in the HTML app): it is paused too.
  const cur = prof.program && Array.isArray(prof.program.days) ? prof.program : coach.prog();
  if (!cur || !Array.isArray(cur.days) || !cur.days.length) return pausedPlans(coach);
  const program = copy(cur);
  if (!program.pid) program.pid = newPid();
  delete program.ease;
  const entry = { pid: program.pid, name: nameOf(program), program, swaps: copy(prof.swaps || {}), wk: planWeek(coach), at: coach.iso(coach.today()) };
  return [entry, ...pausedPlans(coach).filter((x) => x.pid !== entry.pid)].slice(0, MAX_PAUSED);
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
  return { program: q, swaps: copy(swaps), plans: pauseCurrent(coach) };
}

// Switch back to a paused plan: where it left off, or from week 1 (fresh). ease: this week
// runs lighter.
export function resumePlanPatch(coach, pid, { fresh = false, ease = false } = {}) {
  const x = pausedPlans(coach).find((y) => y.pid === pid);
  if (!x) return null;
  const W = startW(coach);
  const q = copy(x.program);
  q.w0 = W - (fresh ? 0 : Math.max(1, +x.wk || 1) - 1);
  // Kinbar's plan follows the calendar (weeks to the meet), not where you left it.
  const spec = (coach.__data().profile || {}).plan;
  if (q.kinbar && spec && spec.start) q.w0 = W - Math.max(0, weeksOut(spec.start, coach.iso(coach.today())) - 1);
  q.t0 = coach.iso(coach.today());
  if (ease) q.ease = W;
  else delete q.ease;
  const plans = pauseCurrent(coach).filter((y) => y.pid !== pid);
  return { program: q, swaps: copy(x.swaps || {}), plans };
}

// Is this app week an ease-back-in week?
export const easeWeek = (coach, W) => coach.prog().ease > 0 && coach.prog().ease === W;
