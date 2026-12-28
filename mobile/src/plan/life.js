// When life gets in the way of the plan (wireframes 17-20, 29, 33): what today is on Kinbar's
// plan, and the plan changes that follow. Plain functions; the cards are in LifeCards.js.
//   ask      the meet's date has passed and nothing is logged for it
//   meetday  the meet is today
//   ready    meet week, every session done: rest until the meet
//   rest     nothing planned this week (the days right after a meet)
//   recovery the easy week after a meet
//   missed   7+ days without a session
//   block    an off-season block just ended: pick the next one
//   done     your own program is finished: what next (40)
import { toProgram } from './meet';
import { addDays, dayNum, mondayOf, weeksOut } from './rules';
import { buildSpec, planOf } from './view';
import { pausedPlans, startPlanPatch } from '../program/plans';
import { doneModel, isDone, isOwn, ownWhere } from '../program/own';
import { blockNow, kinbarLine } from './settings';

export const MISSED_DAYS = 7;

const logged = (d) => !!(d && !d.live && !d.src && d.ex && Object.keys(d.ex).length);

// Days with lifting in app week W, in plan order.
export function liftDays(coach, W = coach.curW()) {
  const wk = coach.wkOf(W);
  return coach.prog().days.filter((d) => coach.planFor(d.k, wk).length);
}

// The day this plan first started (its recipe may have been rebuilt since).
function firstStart(spec) {
  let s = spec;
  while (s && s.prev) s = s.prev;
  if (!s || !s.start) return '';
  // "Pick up where you left off" moved the start later: count from the real one.
  const moved = (spec.gaps || []).reduce((a, g) => a + g.n, 0);
  return addDays(s.start, -7 * moved);
}

// The break before today on Kinbar's plan: { last, missed } when 7 or more full days passed
// without a workout, else null. Workouts from another app or an earlier plan don't count.
export function breakBefore(coach, today) {
  const data = coach.__data();
  const pr = data.profile || {};
  if (!pr.plan || !(pr.program && pr.program.kinbar)) return null;
  let last = '';
  for (const d of Object.values(data.sessions || {})) if (logged(d) && d.date < today && d.date > last) last = d.date;
  if (!last || last < firstStart(pr.plan)) return null;
  const missed = dayNum(today) - dayNum(last) - 1;
  return missed >= MISSED_DAYS ? { last, missed } : null;
}

// This week's block name on the running plan ('' when there is none).
export function blockName(coach) {
  const p = coach.prog();
  const wk = coach.wkOf(coach.curW());
  return p && p.kinbar && p.blocks && p.blocks[wk - 1] ? p.blocks[wk - 1].name : '';
}

// The first session back after a break runs a little lighter, except in Peak, Taper and
// Recovery weeks, which stay as planned.
export function easeToday(coach, today, id) {
  if (/^(Peak|Taper|Recovery)/.test(blockName(coach))) return false;
  if (!breakBefore(coach, today)) return false;
  return !Object.entries(coach.__data().sessions || {}).some(([sid, d]) => sid !== id && logged(d) && d.date === today);
}

// Your own program: its meet date has passed, or its last week is over.
function ownLife(coach, pr, today) {
  if (pr.program.meet && today > pr.program.meet) return { kind: 'ask', meet: pr.program.meet, own: true };
  if (!isDone(coach)) return null;
  const kin = pr.plan && pr.plan.kind !== 'own' ? pausedPlans(coach).find((x) => x.program.kinbar) : null;
  return { ...doneModel(coach, today), kin: kin ? { pid: kin.pid, line: kinbarLine(pr.plan, today) } : null };
}
// The meet is logged or off: the program goes on without a date.
export function ownMeetDone(coach) {
  const { meet, ...p } = coach.prog(); // eslint-disable-line no-unused-vars
  return { program: p };
}

export function lifeModel(coach, today) {
  const data = coach.__data();
  const pr = data.profile || {};
  if (isOwn(pr.program)) return ownLife(coach, pr, today);
  const plan = planOf(pr);
  if (!plan || !pr.program) return null;
  const spec = pr.plan;
  const N = plan.weeks.length;
  const r = weeksOut(spec.start, today) - 1; // plan week index by the calendar, not wrapped
  if (plan.kind === 'meet' && today > plan.meet) return { kind: 'ask', meet: plan.meet };
  const i = plan.kind === 'off' ? r % N : Math.min(r, N - 1);
  const w = plan.weeks[i];
  const allDone = w.days.every((d) => logged(coach.doneThisWeek(d.k, coach.wOf(today))));
  if (plan.kind === 'meet' && i === N - 1) {
    if (today === plan.meet) return { kind: 'meetday', meet: plan.meet };
    return allDone ? { kind: 'ready', meet: plan.meet } : null; // nothing to catch up on now
  }
  // The next block or meet is picked and starts on Monday: the week ahead shows, not this card.
  const chosen = (spec.next && spec.next.at === r + 1) || plan.kind === 'meet';
  if (w.block === 'Recovery' && allDone && chosen) return null;
  if (w.block === 'Recovery') {
    const recs = plan.weeks.filter((x) => x.block === 'Recovery');
    const end = addDays(recs[recs.length - 1].start, 7);
    if (!w.days.length) return { kind: 'rest', from: addDays(w.start, 7), then: end };
    return { kind: 'recovery', then: end, done: allDone };
  }
  if (plan.kind === 'off' && r > 0) {
    const b = blockNow(spec, today);
    const picked = spec.next && spec.next.at === r;
    const trained = Object.values(data.sessions || {}).some((d) => logged(d) && mondayOf(d.date) === mondayOf(today));
    if (b.week === 1 && !picked && !trained) return { kind: 'block', ended: plan.weeks[(i + N - 1) % N].block, next: b.name };
  }
  const br = breakBefore(coach, today);
  if (br && pr.backAt !== br.last && !Object.values(data.sessions || {}).some((d) => d && d.date === today && (logged(d) || d.live))) {
    return {
      kind: 'missed',
      ...br,
      week: i + 1,
      block: w.block,
      light: !/^(Peak|Taper)/.test(w.block),
      meet: plan.meet || null,
      weeksLeft: plan.kind === 'meet' ? N - i : null,
      pickUp: plan.kind === 'off' && r < N ? pickUpAt(coach, spec, today, br.last, r) : null,
    };
  }
  return null;
}

// "Pick up where you left off" (off-season only): the plan week you stopped in, or the one
// after it when you had finished it. null when that is this week anyway.
function pickUpAt(coach, spec, today, last, r) {
  const at = weeksOut(spec.start, last) - 1 + (coach.weekDone(coach.wOf(last)) ? 1 : 0);
  return at >= 0 && at < r ? at + 1 : null;
}

// Move the whole plan later by the weeks missed, so the week you stopped in is this week.
export function pickUpPatch(coach, today, last) {
  const pr = coach.__data().profile || {};
  const spec = pr.plan;
  const r = weeksOut(spec.start, today) - 1;
  const at = pickUpAt(coach, spec, today, last, r);
  if (!at) return null;
  const n = r - (at - 1);
  const shift = (s) => ({ ...s, start: addDays(s.start, 7 * n), ...(s.prev ? { prev: shift(s.prev) } : {}) });
  const p = pr.program;
  return {
    plan: { ...shift(spec), gaps: [...(spec.gaps || []), { at: at - 1, n }] },
    program: { ...p, w0: (p.w0 > 0 ? p.w0 : 1) + n },
    backAt: last,
  };
}

// After a meet, raced or not: recovery in the week after it, then the off-season blocks. Past
// that week it goes straight to the blocks.
export function afterMeetPatch(coach, today) {
  const pr = coach.__data().profile || {};
  const { meet, daysPerWeek, comp, len } = pr.plan;
  const gone = weeksOut(meet, today) - 1;
  const rec = gone === 0 ? 2 : gone === 1 ? 1 : 0; // still in the meet's week: rest it out first
  const plan = { kind: 'off', start: today, daysPerWeek, comp, len, after: meet, ...(rec ? { rec } : {}) };
  const out = startPlanPatch(coach, toProgram(buildSpec(plan)), {});
  // The plan counts calendar weeks from this one, even when this week's days are all done.
  out.program.w0 = coach.wOf(today);
  return { plan, ...out };
}

// Where you are, in a few words: "11 weeks to meet", "Strength · week 3 of 4".
export function whereLine(coach, today) {
  const pr = coach.__data().profile || {};
  if (isOwn(pr.program)) return ownWhere(coach);
  const plan = planOf(pr);
  if (!plan || !pr.program) return '';
  if (plan.kind === 'off') {
    const b = blockNow(pr.plan, today);
    return `${b.name} · week ${b.week} of ${b.of}`;
  }
  if (today > plan.meet) return '';
  if (today === plan.meet) return 'Meet day';
  const n = weeksOut(today, plan.meet); // this week counts, as on the plan page and in setup
  return n < 2 ? 'Meet week' : `${n} weeks to meet`;
}

// The week a far-away meet's plan switches from off-season blocks to meet prep.
export function prepStartsNow(coach, today) {
  const pr = coach.__data().profile || {};
  const plan = planOf(pr);
  if (!plan || plan.kind !== 'meet' || plan.weeks[0].phase !== 'off') return false;
  const w = plan.weeks[weeksOut(pr.plan.start, today) - 1];
  return !!w && w === plan.weeks.find((x) => x.phase !== 'off');
}
