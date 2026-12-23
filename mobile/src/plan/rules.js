// Meet plan rules as code (testing plan "layer 2", 2026-12-11). The meet plan itself is not
// built yet (app builds are paused); these pure checkers ARE the spec. Each takes a plan and
// returns a list of problems in plain words ([] = the rule holds), so the same checks run on
// hand-made plans today and on the real plan builder once it exists (src/plan/meet.js).
//
// Rules come from the Kinbar PRD, section 5 (meet plan, guardrails, scheduling, edit scope)
// and the edge-case wireframes v2/17-22 that Nheil OK'd on 2026-12-10/11.
//
// Plan shape the checks expect (the real builder should produce this, or a thin adapter):
//   { start: 'YYYY-MM-DD'          day the plan was made (its week is plan week 1)
//     meet:  'YYYY-MM-DD'
//     daysPerWeek: 3..6
//     weeks: [{ n: 1.., start: 'YYYY-MM-DD' (Monday), phase: 'off'|'build'|'peak'|'taper',
//               block: 'Hypertrophy' | 'Strength' | 'Peak' | 'Taper' | …, deload?: true,
//               days: [{ k: day key, date: 'YYYY-MM-DD' (suggested weekday),
//                        lifts: [{ n, slot: 'main'|'second'|'acc', sets, reps, pct?, rpe? }] }] }] }

// ---------- dates (UTC day numbers, so no time zone or daylight-saving surprises) ----------

const DAY = 864e5;
export const dayNum = (iso) => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY);
export const isoOf = (n) => new Date(n * DAY).toISOString().slice(0, 10);
export const addDays = (iso, d) => isoOf(dayNum(iso) + d);
export const mondayOf = (iso) => addDays(iso, -((new Date(dayNum(iso) * DAY).getUTCDay() + 6) % 7));
// Plan weeks from today's week through the meet's week, both counted: meet this week = 1.
export const weeksOut = (todayIso, meetIso) => Math.floor((dayNum(mondayOf(meetIso)) - dayNum(mondayOf(todayIso))) / 7) + 1;

// ---------- the numbers behind the rules (PRD section 5, "Plan and attempt guardrails") ----------

export const RULES = {
  shortMeet: 6, //   meet under 6 weeks away: Peak + Taper only
  prepWeeks: 16, //  over 16 weeks: off-season blocks first, meet prep for the last 16
  taperMax: 2, //    the taper is the last week or two, never earlier
  heavyGapH: 48, //  two heavy lower-body days at least ~48 h apart
  attemptWeeks: 3, // opener capped at a weight lifted in the last 3 weeks
  thirdOver: 0.025, // warn when a 3rd attempt is more than ~2.5 % over the best
};
const PHASES = ['off', 'build', 'peak', 'taper'];
const LOWER = /squat|deadlift|\bpull\b/i;

// A heavy lower-body lift: a squat or deadlift (or variation) in the Main or Second slot at
// 80 % or more, RPE 8 or more, or 3 reps or fewer.
export function isHeavyLower(l) {
  if (!l || l.slot === 'acc' || !LOWER.test(l.n)) return false;
  const top = Math.max(...String(l.reps).match(/\d+/g).map(Number));
  return (l.pct || 0) >= 80 || (l.rpe || 0) >= 8 || top <= 3;
}
const mainSets = (w) => w.days.reduce((a, d) => a + d.lifts.filter((l) => l.slot === 'main').reduce((b, l) => b + l.sets, 0), 0);
const allDays = (plan) => plan.weeks.flatMap((w) => w.days.map((d) => ({ ...d, wn: w.n })));

// ---------- 1. the plan itself ----------

// from: index of the first week the builder made fresh (0 for a new plan; the first not-done
// week after the meet moved). Distance rules (under 6, over 16) count from there.
export function checkMeetPlan(plan, { from = 0 } = {}) {
  const out = [];
  const W = plan.weeks || [];
  const N = weeksOut(plan.start, plan.meet);
  if (W.length !== N) out.push(`plan has ${W.length} weeks, meet is ${N} weeks out`);
  const m0 = mondayOf(plan.start);
  W.forEach((w, i) => {
    if (w.n !== i + 1) out.push(`week ${i + 1} is numbered ${w.n}`);
    if (w.start !== addDays(m0, 7 * i)) out.push(`week ${w.n} starts ${w.start}, expected ${addDays(m0, 7 * i)}`);
    if (!PHASES.includes(w.phase)) out.push(`week ${w.n} has unknown phase ${w.phase}`);
    if (w.days.length > plan.daysPerWeek) out.push(`week ${w.n} stacks ${w.days.length} days (plan has ${plan.daysPerWeek})`);
    const keys = new Set();
    for (const d of w.days) {
      if (keys.has(d.k)) out.push(`week ${w.n} has day ${d.k} twice`);
      keys.add(d.k);
      if (d.date < w.start || d.date > addDays(w.start, 6)) out.push(`week ${w.n} day ${d.k} on ${d.date} is outside the week`);
      if (d.date >= plan.meet) out.push(`training on ${d.date}, on or after the meet`);
    }
  });
  if (!W.length) return out;

  const last = W[W.length - 1];
  if (!(last.start <= plan.meet && plan.meet <= addDays(last.start, 6))) out.push(`meet ${plan.meet} is not in the last week`);
  if (last.phase !== 'taper') out.push(`meet week is ${last.phase}, not taper`);
  const tapers = W.filter((w) => w.phase === 'taper');
  if (tapers.length > RULES.taperMax) out.push(`${tapers.length} taper weeks (max ${RULES.taperMax})`);
  if (tapers.some((w) => w.n < W.length - tapers.length + 1)) out.push('a taper week sits before the end');
  if (W.length >= 2 && mainSets(last) >= mainSets(W[W.length - 2])) out.push('meet week does not cut main-lift sets');

  const tail = W.slice(from);
  const R = tail.length;
  for (let i = 1; i < R; i++) {
    if (PHASES.indexOf(tail[i].phase) < PHASES.indexOf(tail[i - 1].phase)) out.push(`week ${tail[i].n} goes back from ${tail[i - 1].phase} to ${tail[i].phase}`);
  }
  // A meet moved to this week just tapers; otherwise a peak comes before the taper.
  if (R >= 2 && !tail.some((w) => w.phase === 'peak')) out.push('no peak week before the taper');
  if (R < RULES.shortMeet && tail.some((w) => w.phase !== 'peak' && w.phase !== 'taper')) out.push(`meet ${R} weeks out should be Peak + Taper only`);
  const off = R > RULES.prepWeeks ? R - RULES.prepWeeks : 0;
  tail.forEach((w, i) => {
    if (i < off && w.phase !== 'off') out.push(`week ${w.n} should be off-season (meet prep starts ${RULES.prepWeeks} weeks out)`);
    if (i >= off && w.phase === 'off') out.push(`week ${w.n} is off-season inside the last ${RULES.prepWeeks} weeks`);
  });

  out.push(...heavyLowerClashes(allDays(plan)));
  return out;
}

// ---------- 2. scheduling ----------

// Days are dated; two heavy lower-body days less than 48 h apart (consecutive days) clash.
export function heavyLowerClashes(days) {
  const heavy = days.filter((d) => d.lifts.some(isHeavyLower)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const out = [];
  for (let i = 1; i < heavy.length; i++) {
    const h = (dayNum(heavy[i].date) - dayNum(heavy[i - 1].date)) * 24;
    if (h < RULES.heavyGapH) out.push(`heavy lower days ${heavy[i - 1].date} and ${heavy[i].date} are ${h} h apart`);
  }
  return out;
}

// Missed days are skipped, never stacked: after catching up, no week from `fromWeek` on has
// more days than it had before, or than the plan's days a week.
export function checkNoStacking(before, after, fromWeek) {
  const out = [];
  for (const w of after.weeks) {
    if (w.n < fromWeek) continue;
    const b = before.weeks.find((x) => x.start === w.start);
    if (w.days.length > after.daysPerWeek) out.push(`week ${w.n} has ${w.days.length} days`);
    if (b && w.days.length > b.days.length) out.push(`week ${w.n} gained ${w.days.length - b.days.length} missed day(s)`);
  }
  return out;
}

// ---------- 3. done weeks never change ----------

// doneStarts: the Monday of every week already trained (or past). Matched by date, so it
// holds after the meet moves and week numbers shift.
export function doneWeeksKept(before, after, doneStarts) {
  const out = [];
  for (const s of doneStarts) {
    const a = after.weeks.find((w) => w.start === s);
    const b = before.weeks.find((w) => w.start === s);
    if (!b) continue;
    if (!a) out.push(`done week ${s} disappeared`);
    else if (JSON.stringify(a) !== JSON.stringify({ ...b, n: a.n })) out.push(`done week ${s} changed`);
  }
  return out;
}

// ---------- 4. edit scope (Just today / From now on / Everywhere) ----------

// edit: { week (plan week n), k (day key), lift (name before the edit), slot, kind: 'sets' |
// 'swap', scope: 'today' | 'forward' | 'everywhere' }.
// Reading of the PRD row (flagged for Nheil): From now on = this day in this and later weeks;
// Everywhere = every day that has the lift, this and later weeks. Main and Second set/rep
// edits stop at the end of the current block; accessory edits and swaps carry on. Past and
// done weeks never change.
export function editCells(before, edit, doneStarts = []) {
  const at = before.weeks.find((w) => w.n === edit.week);
  if (!at) return { allowed: new Set(), required: new Set() };
  const capBlock = edit.kind === 'sets' && edit.slot !== 'acc';
  const has = (d) => d.lifts.some((l) => l.n === edit.lift);
  const allowed = new Set();
  const required = new Set();
  for (const w of before.weeks) {
    if (w.n < edit.week || doneStarts.includes(w.start)) continue;
    if (edit.scope === 'today' && w.n !== edit.week) continue;
    if (capBlock && edit.scope !== 'today' && w.block !== at.block) continue;
    for (const d of w.days) {
      if (edit.scope !== 'everywhere' && d.k !== edit.k) continue;
      const key = `${w.n}|${d.k}`;
      allowed.add(key);
      if (has(d)) required.add(key);
    }
  }
  return { allowed, required };
}
export function changedCells(before, after) {
  const out = new Set();
  for (const w of after.weeks) {
    const b = before.weeks.find((x) => x.n === w.n);
    for (const d of w.days) {
      const bd = b && b.days.find((x) => x.k === d.k);
      if (!bd || JSON.stringify(bd.lifts) !== JSON.stringify(d.lifts)) out.add(`${w.n}|${d.k}`);
    }
  }
  return out;
}
export function checkEdit(before, after, edit, doneStarts = []) {
  const { allowed, required } = editCells(before, edit, doneStarts);
  const changed = changedCells(before, after);
  const out = [];
  for (const c of changed) if (!allowed.has(c)) out.push(`${edit.scope} edit changed week ${c.replace('|', ' day ')}, outside its scope`);
  for (const c of required) if (!changed.has(c)) out.push(`${edit.scope} edit missed week ${c.replace('|', ' day ')}`);
  out.push(...doneWeeksKept(before, after, doneStarts));
  return out;
}

// ---------- 5. attempts ----------

// The heaviest 3rd that isn't more than 2.5 % over the best, on a plate step.
export const thirdCap = (best, step) => Math.floor((best * (1 + RULES.thirdOver)) / step + 1e-9) * step;

// recentBest: heaviest weight actually lifted in the last 3 weeks; best: best ever (or best
// estimated max). errors block nothing in the app (Nheil: warn, never block) but the attempt
// picker must never SUGGEST attempts with errors.
export function checkAttempts({ opener, second, third }, { recentBest, best }) {
  const errors = [];
  const warnings = [];
  if (!(opener > 0 && second > 0 && third > 0)) errors.push('every attempt needs a weight');
  if (!(opener <= second && second <= third)) errors.push('attempts must go opener ≤ 2nd ≤ 3rd');
  if (recentBest > 0 && opener > recentBest) errors.push(`opener ${opener} is more than you lifted in the last ${RULES.attemptWeeks} weeks (${recentBest})`);
  if (best > 0 && third > best * (1 + RULES.thirdOver) + 1e-6) warnings.push(`3rd ${third} is more than ${RULES.thirdOver * 100}% over your best (${best})`);
  return { errors, warnings };
}
