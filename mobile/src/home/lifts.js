// The three comp lifts over time, from saved workouts: what Home's rows, the graph under the big
// number and the lift pages show. Plain functions; no drawing here.
import { counts, liteBest, sessionBest, steadyMax } from '../coach/maxes';
import { attemptsModel } from '../meet/model';
import { addDays, dayNum, weeksOut } from '../plan/rules';
import { planOf } from '../plan/view';
import { isOwn } from '../program/own';
import { maxCheck, maxSeries, maxSince, seedMax } from '../program/builder';
import { LIFTS, PLAN_NAME, liftName } from './bento';

export const half = (v) => Math.round(v * 2) / 2;
// The plan's own name of each comp lift, back to its label.
export const LIFTS_OF = Object.fromEntries(LIFTS.map(([l]) => [PLAN_NAME[l], l]));
const LAST = 6; // sessions a steady max reads (coach/maxes.js)

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const dow = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay();
// "Thu, Dec 17" and, for the long ranges, "Thu, Dec 17, 2026".
export const dayText = (iso, year) => `${DOW[dow(iso)]}, ${MON[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}${year ? `, ${iso.slice(0, 4)}` : ''}`;

// A finished workout with sets in it (a set you missed was still a set).
export const logged = (d) => !!(d && !d.live && d.date && d.ex && (Object.values(d.ex).some((st) => Array.isArray(st) && st.length) || Object.keys(d.miss || {}).length));
const real = (x) => !!x && +x.w > 0 && +x.r > 0;

// The day "this block" is counted from: when the plan running now began. An off-season plan goes
// round, so there it is the start of this round.
export function blockStart(coach, today) {
  const pr = coach.__data().profile || {};
  if (isOwn(pr.program)) return pr.program.s0 || pr.program.t0 || addDays(today, -35);
  const plan = planOf(pr);
  if (!plan) return addDays(today, -35);
  const r = Math.max(0, weeksOut(plan.start, today) - 1);
  const round = plan.kind === 'off' ? Math.floor(r / plan.weeks.length) * plan.weeks.length : 0;
  return round ? addDays(plan.start, 7 * round) : plan.start;
}

// One lift's estimated max after every session: [{ id, date, v }], oldest first. From the day you
// gave Kinbar a max it is the max your plan uses; before that, what your older workouts say.
export function liftPoints(coach, label) {
  const [, loose, exact] = LIFTS.find(([l]) => l === label);
  const data = coach.__data();
  const name = PLAN_NAME[label];
  const seed = seedMax(coach, name);
  const since = seed ? maxSince(data.profile || {}) : '';
  const old = Object.entries(data.sessions || {}).filter(([, d]) => logged(d) && (!seed || d.date < since));
  const n = liftName(Object.fromEntries(old), loose, exact);
  const ss = n ? old.filter(([, d]) => (d.ex[n] || []).length).sort(([, a], [, b]) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.updated || 0) - (b.updated || 0))) : [];
  const bests = ss.map(([, d]) => liteBest(d, n, sessionBest(d.ex[n])));
  const before = ss.map(([id, d], i) => ({ id, date: d.date, v: steadyMax(bests.slice(Math.max(0, i + 1 - LAST), i + 1)) })).filter((p) => p.v > 0);
  if (!seed) return before;
  const here = maxSeries(coach, name);
  return [...before, { date: since || (here.length ? here[0].date : coach.iso(coach.today())), v: seed, seed: true }, ...here];
}

// The day a lift's "this block" change is counted from: the block's start, or the day you typed
// the max when that came later, so typing a new one is never shown as progress.
export const countFrom = (points, start) => points.reduce((a, p) => (p.seed && p.date > a ? p.date : a), start);
const daysOf = (points) => points.map((p) => ({ d: dayNum(p.date), v: p.v, id: p.id }));
// { now, was, delta } in half steps, null without a max.
export function blockChange(points, start) {
  if (!points.length) return null;
  const P = daysOf(points);
  const now = half(P[P.length - 1].v);
  const was = half(lerpAt(P, dayNum(countFrom(points, start))));
  return { now, was, delta: half(now - was) };
}

// What one workout did to a max, in half steps.
export function gainOf(points, id) {
  const i = points.findIndex((p) => p.id === id);
  return i > 0 ? half(half(points[i].v) - half(points[i - 1].v)) : 0;
}

// The comp lift's own sets under every name it was logged as, with the day of each.
function compSets(coach, label) {
  const [, loose, exact] = LIFTS.find(([l]) => l === label);
  const ss = coach.__data().sessions || {};
  const main = liftName(ss, loose, exact);
  const out = [];
  for (const [id, d] of Object.entries(ss)) {
    if (!logged(d)) continue;
    for (const [n, st] of Object.entries(d.ex)) if (Array.isArray(st) && (exact.test(n) || n === main)) for (const x of st) if (real(x)) out.push({ id, date: d.date, at: d.updated || 0, w: +x.w, r: +x.r, e: +x.e || null, x });
  }
  return out;
}

// The heaviest you have ever lifted: { w, r, date }. Null when nothing is logged.
export function heaviest(coach, label, skip) {
  let b = null;
  for (const s of compSets(coach, label)) {
    if (s.id === skip) continue;
    if (!b || s.w > b.w || (s.w === b.w && s.r > b.r)) b = s;
  }
  return b;
}

// A lift in this workout that beats everything you've lifted before: { label, from, to }. The max
// you typed in setup counts as an old best too, so a new lifter's first weeks aren't all records.
export function recordIn(coach, id) {
  const pr = coach.__data().profile || {};
  let out = null;
  for (const [label] of LIFTS) {
    const to = Math.max(0, ...compSets(coach, label).filter((s) => s.id === id).map((s) => s.w));
    if (!to) continue;
    const seed = +((pr.maxes || {})[label]) || 0;
    const old = Math.max((heaviest(coach, label, id) || { w: 0 }).w, seed);
    if (old > 0 && to > old && (!out || to - old > out.to - out.from)) out = { label, from: old, to };
  }
  return out;
}

// ---------- the lift page ----------
export const N = 72; // points along the graph, as in the design
const RANGE = [['Block', 0, 'this block'], ['3M', 91, 'in 3 months'], ['6M', 182, 'in 6 months'], ['1Y', 365, 'in a year'], ['All', 1e6, 'since you started']];

const lerpAt = (P, day) => {
  if (day <= P[0].d) return P[0].v;
  for (let i = 1; i < P.length; i++) if (day <= P[i].d) return P[i].d === P[i - 1].d ? P[i].v : P[i - 1].v + ((P[i].v - P[i - 1].v) * (day - P[i - 1].d)) / (P[i].d - P[i - 1].d);
  return P[P.length - 1].v;
};

// The max once that day is over. lerpAt gives a day's first value, what it began with, so two on one
// day (the max you typed and a workout, or two workouts) would hide the last one.
const endOf = (P, day) => {
  let i = -1;
  while (i + 1 < P.length && P[i + 1].d <= day) i++;
  if (i < 0) return P[0].v;
  const a = P[i];
  const b = P[i + 1];
  return b ? a.v + ((b.v - a.v) * (day - a.d)) / (b.d - a.d) : a.v;
};

function ticksOf(first, last, block) {
  const D = last - first;
  const isoAt = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
  const out = [];
  if (block && D >= 7) {
    const weeks = Math.floor(D / 7) + 1;
    const step = weeks > 12 ? 3 : weeks > 7 ? 2 : 1;
    for (let i = 0; i < weeks; i += step) out.push([(i * 7) / D, i ? String(i + 1) : 'Wk 1']);
    return out;
  }
  const every = D > 400 ? 12 : D > 200 ? 3 : 1;
  const a = isoAt(first);
  let y = +a.slice(0, 4);
  let m = +a.slice(5, 7) - 1;
  for (let i = 0; i < 400; i++) {
    m++;
    if (m > 11) { m = 0; y++; }
    const n = dayNum(`${y}-${String(m + 1).padStart(2, '0')}-01`);
    if (n > last) break;
    if (m % every === 0) out.push([(n - first) / D, every === 12 ? String(y) : MON[m]]);
  }
  // Too short for a month to begin in it: the day it starts.
  if (!out.length) out.push([0, `${MON[+a.slice(5, 7) - 1]} ${+a.slice(8, 10)}`]);
  const few = Math.ceil(out.length / 7);
  return out.filter((_, i) => i % few === 0);
}

// The scale beside the graph: [from, to, step].
export function scaleOf(vals, more = []) {
  const lo = Math.min(...vals);
  const hi = Math.max(...vals, ...more);
  const step = [1, 2, 2.5, 5, 10, 20].find((s) => (hi - lo) / s <= 4.2) || 25;
  return [Math.floor(lo / step) * step - step * 0.15, Math.max(hi, Math.floor(hi / step) * step) + step * 0.1, step];
}

// Everything on one lift's page. Null when there is no max to show yet.
export function liftPage(coach, label, today) {
  const pts = liftPoints(coach, label);
  if (!pts.length) return null;
  const now = dayNum(today);
  const P = daysOf(pts);
  const pr = coach.__data().profile || {};
  const unit = coach.unit();
  const sets = compSets(coach, label);
  const byDay = {};
  for (const s of sets) {
    const est = coach.bestEst([s.x]);
    const b = byDay[s.id];
    if (est && (!b || est > b.est)) byDay[s.id] = { ...s, est };
  }
  const top = Object.values(byDay).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.at - a.at)).slice(0, 3).map((s) => ({ id: s.id, w: s.w, r: s.r, e: s.e, date: s.date, day: dayNum(s.date), est: half(s.est) }));
  const start = dayNum(countFrom(pts, blockStart(coach, today)));
  const born = P[0].d;
  // Why the line stands still: a guess waiting for its heavy sets, or no set yet that can move it.
  const check = maxCheck(coach, PLAN_NAME[label]);
  const seed = pts.find((p) => p.seed);
  const strong = new Set(sets.filter((s) => s.e && counts(s.x)).map((s) => s.id));
  const still = (from) => {
    const here = seed ? pts.filter((p) => p.id && dayNum(p.date) >= from && p.date >= seed.date) : [];
    if (!here.length) return '';
    if (check && !check.ok) return `Your max is a guess until ${check.of} heavy sets confirm it: 5 reps or fewer at RPE 7 or harder.`;
    return here.some((p) => strong.has(p.id)) ? '' : 'No heavy sets in this time. Only sets of 1 to 6 reps at RPE 7 or harder move your max.';
  };
  const ranges = RANGE.map(([name, days, words], i) => {
    const want = i ? now - days : start;
    const from = Math.min(now - 1, Math.max(born, want));
    // It starts where the first day began and ends on the last max.
    const vals = Array.from({ length: N }, (_, j) => (j === 0 ? lerpAt(P, from) : endOf(P, j === N - 1 ? now : from + ((now - from) * j) / (N - 1))));
    const d = half(half(vals[N - 1]) - half(vals[0]));
    // Reading the graph ticks at each session it passes, and marks the days that were a new best.
    let best = 0;
    const marks = [];
    for (const p of P) {
      const rec = p.v > best;
      best = Math.max(best, p.v);
      if (p.d >= from && p.id) marks.push({ at: Math.round(((p.d - from) / (now - from)) * (N - 1)), rec });
    }
    return { name, from, days: now - from, vals, delta: d, still: d ? '' : still(from), words: i && want < born ? 'since you started' : words, ticks: ticksOf(from, now, i === 0 && start >= born), scale: scaleOf(vals, top.filter((s) => s.day >= from).map((s) => s.est)), marks };
  });
  const big = heaviest(coach, label);
  const plan = planOf(pr);
  const meet = (plan && plan.meet) || (isOwn(pr.program) && pr.program.meet) || null;
  let third = null;
  if (meet && meet >= today) {
    const a = attemptsModel(coach, today, pr.attempts && pr.attempts.meet === meet ? pr.attempts : {}).lifts.find((l) => l.label === label);
    const wk = weeksOut(today, meet) - 1;
    if (a && a.att[2] > 0) third = { w: a.att[2], when: meet === today ? 'Today' : wk < 1 ? 'This week' : `In ${wk} week${wk === 1 ? '' : 's'}` };
  }
  return {
    label,
    unit,
    now,
    ranges,
    heavy: big ? { w: big.w, sub: `${big.r} rep${big.r === 1 ? '' : 's'} · ${MONTH[+big.date.slice(5, 7) - 1]} ${+big.date.slice(8, 10)}` } : null,
    third,
    top,
  };
}
