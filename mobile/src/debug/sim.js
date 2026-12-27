// Auto-train: does what a lifter does, through the app's own code. It starts the day with
// startWorkout, reads each set's suggested weight and target from the log's own cards (so later
// sets follow the ones before them), logs or misses the set and ends it, exactly like the log.
// Nothing here writes a max, a gain or a record: those only ever come from the coaching code.
import { createCoach } from '../coach';
import { pctOfMax } from '../coach/rpeChart';
import { planMax, seedMax } from '../program/builder';
import { endWorkout } from '../workout/end';
import { logCard, readRows, writeRows } from '../workout/logCard';
import { logModel, saveLog } from '../workout/logModel';
import { startWorkout, todayWeek } from '../workout/logic';
import { heaviest } from '../home/lifts';
import { weekOf } from '../home/today';
import { feelPatch } from '../workout/FeelSheet';
import { addDays } from '../plan/rules';

const MIN = 6e4;

// How it goes. off: how much stronger (+) or weaker (-) the lifter is than Kinbar thinks.
export const HOW = {
  plan: { label: 'As planned', off: 0.012 },
  easy: { label: 'Too easy', off: 0.06 },
  hard: { label: 'Too hard', off: -0.05 },
  missed: { label: 'Missed reps', off: -0.03, miss: true },
  stalled: { label: 'Stalled', off: 0 },
  strong: { label: 'Stronger than planned', off: 0.03, push: true, once: true },
  record: { label: 'New record', off: 0.02, record: true, once: true },
};

// The same numbers every time for the same seed, so a lifter always looks the same.
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// First weights for lifts Kinbar has no number for yet, as a share of the squat max.
const START = [[/leg press/i, 0.9], [/barbell row|pendlay/i, 0.38], [/pulldown|pull-up/i, 0.33], [/leg curl|leg extension/i, 0.25], [/back extension|raise|plank|crunch/i, 0], [/pushdown|face pull|curl/i, 0.14], [/hip thrust/i, 0.6], [/press|bench/i, 0.4], [/deadlift/i, 0.65], [/squat/i, 0.6]];
const firstWeight = (coach, name) => {
  const m = (coach.__data().profile || {}).maxes || {};
  const sq = +m.Squat || (coach.unit() === 'lb' ? 315 : 140);
  const hit = START.find(([re]) => re.test(name));
  return coach.roundW(sq * (hit ? hit[1] : 0.15), name) || 0;
};

const LIFT = /^(squat|bench press|deadlift)$/i;

// The set as it was lifted: { w, r, e } as text, the way it is typed.
export function liftSet(coach, x, row, { how = 'plan', rnd = Math.random, lastSet = false, record = false } = {}) {
  const h = HOW[how] || HOW.plan;
  const reps = parseInt(row.phR, 10) || 10;
  let w = row.phW !== '' ? +row.phW : firstWeight(coach, x.n);
  if (record) {
    const label = /squat/i.test(x.n) ? 'Squat' : /bench/i.test(x.n) ? 'Bench' : 'Deadlift';
    const best = Math.max((heaviest(coach, label) || { w: 0 }).w, seedMax(coach, x.n), planMax(coach, x.n) || 0);
    const st = coach.unit() === 'lb' ? 5 : 2.5;
    return { w: String(Math.floor(best / st) * st + st), r: '1', e: '9.5' };
  }
  const max = x.base || LIFT.test(x.n) ? planMax(coach, x.base || x.n) : 0;
  let e = +row.phE || 8;
  if (h.push && max > 0 && lastSet) {
    // The last set goes up in weight: a set that shows more than the max Kinbar has.
    const r = Math.min(reps, 5);
    return { w: String(coach.roundW(max * (1 + h.off) * pctOfMax(r, 8), x.n)), r: String(r), e: '8' };
  }
  if (max > 0 && w > 0) {
    // The RPE this weight really is for someone a little stronger or weaker than planned.
    const share = w / (max * (1 + h.off));
    let best = 1;
    e = 10;
    for (let q = 10; q >= 5; q -= 0.1) {
      const d = Math.abs(pctOfMax(reps, q) - share);
      if (d < best) { best = d; e = q; }
    }
  } else e += h.off > 0.03 ? -1 : h.off < -0.02 ? 1 : 0;
  if (h.miss && lastSet) {
    // One rep short, or a missed single.
    return reps > 1 ? { w: String(w), r: String(reps - 1), e: '10' } : { w: String(w), r: '0', e: '' };
  }
  // RPE is felt in half points: in between, sometimes one and sometimes the other.
  const lo = Math.floor(e * 2) / 2;
  const said = how === 'stalled' ? Math.round(e * 2) / 2 : rnd() < (e - lo) * 2 ? lo + 0.5 : lo;
  return { w: String(w), r: String(reps), e: String(Math.min(10, Math.max(5, said))) };
}

// The day's cards as the log shows them, for the live workout or for day k.
export function cardsNow(coach, k) {
  const live = coach.liveSess();
  const key = k || (live && live[1].s) || coach.nextDay();
  // As in the app, a running workout stays on the day it was started, also after midnight.
  const today = live && live[1].s === key ? live[1].date : coach.iso(coach.today());
  coach.set({ view: { tab: 'today', date: today, k: null, W: null } });
  coach.set({ view: { k: key, W: todayWeek(coach, today, key) } });
  const m = logModel(coach, coach.vid());
  return { id: m.id, k: key, saved: m.doc, m, cards: m.cards.map((c) => (c.skipped ? { ...c, rows: [] } : c)) };
}

const open = (c) => c.rows.filter((r) => !r.done);
const LAST = (c) => open(c).length === 1;
// The set as the log saves it: 0 reps is a miss.
const asSet = (coach, x, row, v) => (+v.r === 0
  ? { w: +v.w, r: 0, miss: true }
  : { w: +v.w, r: +v.r, ...(+v.e ? { e: +v.e } : {}), ...(coach.repsFor(x, 0) ? { t: +row.phE || coach.rpeFor(x) } : {}) });
function add(coach, doc, c, row, v) {
  const rows = readRows(doc, c.x.n);
  rows[row.k] = asSet(coach, c.x, row, v);
  return writeRows(doc, c.x.n, rows);
}
// Log one set and save, as the log does. Returns the card and set, or null when nothing is left.
export async function logNext(store, coach, { how, rnd, only, now, miss } = {}) {
  coach.set({ data: store.get() });
  const { id, cards, saved } = cardsNow(coach);
  const c = cards.find((x) => !x.skipped && open(x).length && (only == null || x.i === only));
  if (!c) return null;
  const row = open(c)[0];
  const h = HOW[how] || {};
  const first = cards.find((x) => !x.skipped && LIFT.test(x.x.n));
  const v = liftSet(coach, c.x, row, { how, rnd, lastSet: LAST(c) && (LIFT.test(c.x.n) || c.i === 0), record: !!h.record && LAST(c) && first === c });
  if (miss) Object.assign(v, { r: '0', e: '' });
  await saveLog(store, coach, id, add(coach, saved, c, row, v), true, now);
  return { id, i: c.i, k: row.k, x: c.x, set: v };
}

// The rest of a workout in one save, for weeks and years of training: the same calls as logNext,
// but only the lift being done is worked out again after each set.
async function logAll(store, coach, key, { how, rnd, t, minutes }) {
  coach.set({ data: store.get() });
  const { id, m, saved } = cardsNow(coach, key);
  const h = HOW[how] || {};
  const first = m.on.find((c) => LIFT.test(c.x.n));
  let doc = saved;
  for (const c0 of m.on) {
    let c = c0;
    for (let row = open(c)[0]; row; row = open(c)[0]) {
      const v = liftSet(coach, c.x, row, { how, rnd, lastSet: LAST(c) && (LIFT.test(c.x.n) || c.i === 0), record: !!h.record && c0 === first && LAST(c) });
      t += minutes * MIN;
      doc = add(coach, doc, c, row, v);
      c = logCard(coach, m.plan[c.i], c.i, id, doc, { ease: m.ease, light: m.light });
    }
  }
  await saveLog(store, coach, id, doc, true, t);
  return t;
}

// A whole workout from `at` (ms): { t, id }. The coach reads the time from its own `now`.
//   stop   log only this many sets and leave the workout running; early: end it there
//   all    save after every set, as the Workout tab does
export async function trainDay(store, at, { k, how = 'plan', rnd = Math.random, ready, stop, all, early, minutes = 3 } = {}) {
  let t = at;
  const coach = createCoach({ now: () => t });
  coach.set({ data: store.get() });
  const today = coach.iso(coach.today());
  if (ready) await store.putProfile(feelPatch(today, ready));
  coach.set({ data: store.get() });
  const live = coach.liveSess();
  const key = k || (live && live[1].s) || coach.nextDay();
  if (!key) return null;
  coach.set({ view: { tab: 'today', date: today, k: null, W: null } });
  coach.set({ view: { k: key, W: todayWeek(coach, today, key) } });
  if (!live || live[1].s !== key) await startWorkout(store, coach, t);
  if (stop != null || all) {
    // Set by set, saving after each one.
    for (let n = 0; n < 80; n++) {
      if (stop != null && n >= stop) break;
      t += minutes * MIN;
      if (!(await logNext(store, coach, { how, rnd, now: t }))) break;
    }
    if (stop != null && !early) return { t, live: true };
  } else t = await logAll(store, coach, key, { how, rnd, t, minutes });
  t += MIN;
  coach.set({ data: store.get() });
  const { id } = cardsNow(coach, key);
  const done = await endWorkout(store, coach, id, t);
  return { t, id: done ? done.id : null };
}

// The next day this lifter should train on or after `iso`: { date, k }.
export function nextSession(store, at, skip) {
  let t = at;
  const coach = createCoach({ now: () => t });
  const from = coach.iso(new Date(at));
  for (let i = 0; i < 28; i++) {
    const date = addDays(from, i);
    t = new Date(`${date}T17:00:00`).getTime();
    coach.set({ data: store.get(), view: { tab: 'home', date, k: null, W: null } });
    const pr = store.get().profile || {};
    if (pr.program && pr.program.own) {
      // Your own program has no dates: every other day.
      const last = Object.values(store.get().sessions).reduce((a, d) => (d.date > a ? d.date : a), '');
      if (last && date < addDays(last, 2)) continue;
      return { date, k: coach.nextDay() };
    }
    const due = weekOf(coach, date).filter((d) => !d.done && d.k !== skip && d.date <= date);
    if (due.length && !Object.values(store.get().sessions).some((d) => d.date === date && !d.live)) return { date, k: due[0].k };
  }
  return null;
}

// Is this the last workout before `until`?
function lastOne(store, { date, k }, until) {
  const n = nextSession(store, new Date(`${addDays(date, 1)}T06:00:00`).getTime(), k);
  return !n || n.date >= until;
}

// Train every planned day from `at` until the day `until` (not included). skip(date) leaves a day
// out. Lets the screen breathe between workouts and reports how far it is.
export async function trainUntil(store, at, until, { how = 'plan', rnd = Math.random, hour = 17, skip, onStep, minutes } = {}) {
  let t = at;
  let n = 0;
  const coach = createCoach({ now: () => t });
  for (let guard = 0; guard < 2000; guard++) {
    const next = nextSession(store, t);
    if (!next || next.date >= until) break;
    t = new Date(`${next.date}T${String(hour).padStart(2, '0')}:00:00`).getTime();
    if (!(skip && skip(next.date))) {
      // A great day is one day, not every session: only the last workout gets it.
      const day = (HOW[how] || {}).once ? (lastOne(store, next, until) ? how : 'plan') : how;
      await trainDay(store, Math.max(t, at), { k: next.k, how: day, rnd, minutes });
      n++;
      if (onStep) await onStep(next.date, n);
    }
    // On to the next day.
    t = new Date(`${addDays(next.date, 1)}T06:00:00`).getTime();
  }
  coach.set({ data: store.get() });
  return n;
}
