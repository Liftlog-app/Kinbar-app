// Setup 1-4 (wireframes 01-04, render bento-home/setup-flow.png): what the answers mean.
// Saved on the profile (new fields only, nothing renamed):
//   unit 'kg' | 'lb'           maxes { Squat, Bench, Deadlift } in that unit
//   maxSrc 'tested' | 'est'    comp { squat: high|low, bench: medium|wide|close, dl: conv|sumo }
//   bw (optional), sex 'M'|'F' plan { kind: meet|off, start, meet?, daysPerWeek, comp, len },
//                             or { kind: 'own', start } when you only run your own program
// and the plan itself as the running program (src/plan/meet.js toProgram).
import { addDays, mondayOf, weeksOut } from '../plan/rules';
import { buildBlockPlan, buildMeetPlan, toProgram } from '../plan/meet';
import { maxesIn } from '../data/units';
import { keepMaxes } from '../program/builder';
import { startPlanPatch } from '../program/plans';
import { toProgram as ownProgram } from '../program/own';
import { maxCheck, planMax } from '../program/builder';

export const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dowOf = (iso) => (new Date(iso + 'T00:00:00Z').getUTCDay() + 6) % 7; // 0 = Monday
export const fmtDay = (iso) => `${DOW[dowOf(iso)]} ${+iso.slice(8, 10)} ${MONTHS[+iso.slice(5, 7) - 1]}`;

export const COMP_CHOICES = {
  squat: [['high', 'High bar'], ['low', 'Low bar']],
  bench: [['medium', 'Medium grip'], ['wide', 'Wide'], ['close', 'Close']],
  dl: [['conv', 'Conventional'], ['sumo', 'Sumo']],
};
export const LENGTHS = [[60, '60 min'], [75, '75 min'], [90, '90+']];

// Your maxes as they stand now, to start setup from: what you've lifted since the last setup counts.
// Today's workouts are left out, because the new plan reads those again itself. A guess that heavy
// sets have confirmed isn't one any more, but only when all of them are: they share one answer.
function maxesNow(coach) {
  const pr = coach.__data().profile || {};
  const name = { Squat: 'Squat', Bench: 'Bench press', Deadlift: 'Deadlift' };
  const given = Object.keys(name).filter((k) => +((pr.maxes || {})[k]) > 0);
  const now = (k) => {
    const was = +pr.maxes[k];
    const v = planMax(coach, name[k]);
    return String(Math.abs(v - was) < 0.01 ? was : Math.round(v * 2) / 2);
  };
  const sure = given.length > 0 && given.every((k) => (maxCheck(coach, name[k]) || { ok: true }).ok);
  return {
    maxes: Object.fromEntries(Object.keys(name).map((k) => [k, given.includes(k) ? now(k) : ''])),
    maxSrc: sure ? 'tested' : pr.maxSrc || 'est',
  };
}

export function defaults(coach, today) {
  const pr = coach.__data().profile || {};
  return {
    kind: 'meet',
    meet: addDays(mondayOf(today), 7 * 10 + 5), // a Saturday, 11 weeks counting this one
    unit: pr.unit || 'kg',
    ...maxesNow(coach),
    comp: { squat: 'high', bench: 'medium', dl: 'conv', ...(pr.comp || {}) },
    days: (pr.plan && pr.plan.daysPerWeek) || 4,
    len: (pr.plan && pr.plan.len) || 75,
    bw: pr.bw ? String(pr.bw) : '',
    sex: pr.sex === 'F' ? 'F' : 'M',
  };
}

export const nextMeet = (meet, today) => (meet > today ? meet : nextMeet(addDays(meet, 7), today));
// Move the meet by whole weeks (min: next week's same day if it would land on or before today).
export function shiftMeet(meet, weeks, today) {
  // From a date already gone, the first week that's ahead of today.
  if (meet <= today) return nextMeet(meet, today);
  const next = addDays(meet, 7 * weeks);
  return next > today ? next : meet;
}
export function setMeetDay(meet, dow, today) {
  const d = addDays(mondayOf(meet), dow);
  return d > today ? d : addDays(d, 7);
}
export const meetWeeks = (today, meet) => weeksOut(today, meet);

const num = (v) => {
  const n = parseFloat(String(v || '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
export const maxesOk = (a) => ['Squat', 'Bench', 'Deadlift'].every((k) => num(a.maxes[k]) > 0);

// IPF weight class for a bodyweight (kg), e.g. "93 kg class" or "120+ kg class".
export const CLASSES = { M: [59, 66, 74, 83, 93, 105, 120], F: [47, 52, 57, 63, 69, 76, 84] };
export function weightClass(bw, unit, sex) {
  const kg = unit === 'lb' ? num(bw) * 0.45359237 : num(bw);
  if (!kg) return null;
  const list = CLASSES[sex === 'F' ? 'F' : 'M'];
  const c = list.find((x) => kg <= x);
  return c ? `${c} kg class` : `${list[list.length - 1]}+ kg class`;
}

export function planFrom(a, today) {
  const o = { start: today, daysPerWeek: a.days, comp: a.comp, len: a.len };
  return a.kind === 'meet' ? buildMeetPlan({ ...o, meet: a.meet }) : buildBlockPlan(o);
}

export function compLine(comp) {
  const pick = (k) => (COMP_CHOICES[k].find((x) => x[0] === comp[k]) || COMP_CHOICES[k][0])[1].toLowerCase();
  return `Comp lifts: ${pick('squat')} · ${pick('bench')} · ${pick('dl')}`;
}

// The profile patch that saves the answers and starts the plan.
export function setupPatch(coach, a, today) {
  // "Use your own" (28): a.own is the program from Build my own. Kinbar's plan, if there is
  // one, stays paused with its recipe.
  const plan = a.own ? null : planFrom(a, today);
  const had = (coach.__data().profile || {}).plan;
  const { program, swaps, plans } = startPlanPatch(coach, a.own ? ownProgram(a.own) : toProgram(plan), {});
  const patch = {
    unit: a.unit,
    maxes: { Squat: num(a.maxes.Squat), Bench: num(a.maxes.Bench), Deadlift: num(a.maxes.Deadlift) },
    maxSrc: a.maxSrc,
    maxAt: today,
    ...keepMaxes(maxesIn(coach.__data().profile || {}, a.unit), today),
    comp: { ...a.comp },
    sex: a.sex,
    plan: !plan ? (had && had.kind !== 'own' ? had : { kind: 'own', start: today }) : { kind: plan.kind, start: today, ...(plan.meet ? { meet: plan.meet, split: true } : {}), daysPerWeek: a.days, comp: { ...a.comp }, len: a.len },
    program,
    swaps,
    plans,
  };
  if (num(a.bw)) patch.bw = num(a.bw);
  return patch;
}

// Save the answers and start the plan. Workouts saved in the other unit (earlier ones, or an
// import during setup) convert first.
export async function saveSetup(coach, store, a, today) {
  if (a.unit !== coach.unit()) await store.setUnit(a.unit);
  await store.putProfile(setupPatch(coach, a, today));
}

// Show setup on its own until a plan is made.
export const needsSetup = (data) => {
  if (globalThis.__kinbarNoSetup) return false;
  const pr = (data && data.profile) || {};
  return !pr.plan;
};
