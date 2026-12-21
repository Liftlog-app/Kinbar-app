// Plan settings (wireframes 26 / 36), Move date (09) and the plan switcher (34), in bento
// (renders bento-home/new-layouts.png: plansettings, rebuild). Every change rebuilds the weeks
// left from this week on; weeks before it stay as they were (rules.doneWeeksKept). The coach's
// week count (program.w0) is kept, so you stay in the same plan week.
import { blockRuns, toProgram } from './meet';
import { addDays, mondayOf, weeksOut } from './rules';
import { buildSpec } from './view';
import { pausedPlans, plansModel } from '../program/plans';

const RECIPE = ['kind', 'start', 'meet', 'daysPerWeek', 'comp', 'len'];
const recipe = (s) => Object.fromEntries(RECIPE.filter((k) => s[k] != null).map((k) => [k, s[k]]));

// The plan week index changes take effect from (this week), or -1 once the plan has run out
// (an off-season plan past its 12 weeks, or a meet that's been): then it starts over today.
export function changeFrom(spec, today) {
  const N = buildSpec(spec).weeks.length;
  const raw = weeksOut(spec.start, today);
  return raw > N ? -1 : Math.max(0, raw - 1);
}

// The new recipe for a change ({ meet }, { daysPerWeek }, { len }, { comp }, { kind:'meet', meet }).
export function changedSpec(spec, change, today) {
  const from = changeFrom(spec, today);
  const base = { ...recipe(spec), ...change };
  if (base.kind !== 'meet') delete base.meet;
  if (from < 0) return { ...base, start: today };
  if (from === 0) return base;
  return { ...base, prev: spec, from };
}

// The profile patch for a change: the new recipe and the rebuilt program, same plan week.
export function changePatch(coach, change, today) {
  const pr = coach.__data().profile || {};
  const spec = changedSpec(pr.plan, change, today);
  const program = toProgram(buildSpec(spec));
  const cur = pr.program || {};
  if (cur.pid) program.pid = cur.pid;
  if (cur.t0) program.t0 = cur.t0;
  if (cur.w0 > 0) program.w0 = cur.w0 + Math.max(0, weeksOut(pr.plan.start, spec.start) - 1);
  const patch = { plan: spec, program };
  if (change.comp) patch.comp = { ...change.comp };
  return patch;
}

// Move date preview: both plans' bars (top squat %) and what changes, in words.
export function movePreview(spec, meet, today) {
  const before = buildSpec(spec);
  const next = changedSpec(spec, { kind: 'meet', meet }, today);
  const after = buildSpec(next);
  const from = Math.max(0, changeFrom(spec, today));
  return { before: barsOf(before, from), after: barsOf(after, from), lines: changeLines(before, after, from), changed: meet !== spec.meet };
}

function barsOf(plan, cur) {
  return plan.weeks.map((w, i) => ({ n: w.n, block: w.block, state: i < cur ? 'done' : i === cur ? 'now' : 'ahead', pct: topSquat(w) }));
}
function topSquat(w) {
  let m = null;
  for (const d of w.days) for (const l of d.lifts) if (l.n === 'Squat' && l.pct) m = Math.max(m || 0, l.pct);
  return m;
}

const wk = (n) => `${n} week${n === 1 ? '' : 's'}`;
export function changeLines(before, after, from) {
  const count = (p) => {
    const m = new Map();
    for (const r of blockRuns(p)) m.set(r.name, (m.get(r.name) || 0) + r.weeks);
    return m;
  };
  const a = count(before);
  const b = count(after);
  const out = [];
  for (const [name, n] of b) {
    const was = a.get(name) || 0;
    if (!was) out.push(`Adds a ${wk(n)} ${name} block.`);
    else if (n > was) out.push(`${name} block grows from ${was} to ${wk(n)}.`);
    else if (n < was) out.push(`${name} block shrinks from ${was} to ${wk(n)}.`);
  }
  for (const [name] of a) if (!b.has(name)) out.push(`Drops the ${name} block.`);
  if (!out.length && before.weeks.length === after.weeks.length) out.push('Same blocks, same weeks.');
  if (from === 1) out.push("Week 1 you've done stays as it is.");
  else if (from > 1) out.push(`Weeks 1–${from} you've done stay as they are.`);
  return out;
}

// Add a meet to an off-season plan: a Saturday about 11 weeks out.
export const defaultMeet = (today) => addDays(mondayOf(today), 7 * 10 + 5);

// The ⌄ switcher (34): Kinbar's plan (running), then your paused programs. Kinbar's own older
// plans aren't listed (blocks never are), nor the old built-in 15-week PPL a new lifter never ran.
export function switchModel(coach, today) {
  const pr = coach.__data().profile || {};
  const plan = buildSpec(pr.plan);
  const N = plan.weeks.length;
  const raw = weeksOut(pr.plan.start, today);
  const cur = plan.kind === 'off' ? ((raw - 1) % N) + 1 : Math.min(N, raw);
  const own = new Set(pausedPlans(coach).filter((x) => !x.program.kinbar && !x.program.ppl).map((x) => x.pid));
  return {
    now: { name: "Kinbar's plan", meta: `${plan.kind === 'meet' ? 'Meet plan' : 'Off-season'} · week ${cur} of ${N}` },
    paused: plansModel(coach).paused.filter((x) => own.has(x.pid)),
  };
}
