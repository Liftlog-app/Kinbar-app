// Which Home you see today, and the words on it. Matches the interactive Home design's versions:
//   new     first day on Kinbar          today   a session to do
//   rest    nothing planned until later  live    a workout is running
//   done    today's session is in        record  ... and it was your heaviest ever
//   week    ... and it closed the week   empty   no program yet
import { cardModel, weekDoneModel } from '../workout/logic';
import { topSet } from '../history/logic';
import { addDays, dayNum, weeksOut } from '../plan/rules';
import { planOf } from '../plan/view';
import { liftDays, whereLine } from '../plan/life';
import { active, spotName } from '../coach/pain';
import { LIFTS, bentoModel } from './bento';
import { heroModel } from './logic';
import { DAYS, changeSince, dayText, dow, gainOf, half, liftPoints, logged, progressOf, recordIn } from './lifts';

export const num = (v) => String(Math.round(v * 100) / 100);
export const signed = (d) => `${d > 0 ? '+' : d < 0 ? '−' : ''}${num(Math.abs(d))}`;

// The day's lifts as the Workout tab will show them, without leaving the coach on that day.
function cardsOn(coach, date, k) {
  const v = coach.__view();
  const keep = { date: v.date, k: v.k, W: v.W };
  coach.set({ view: { date, k, W: null } });
  try {
    const id = coach.vid();
    return coach.curPlan().map((x, i) => (x.extra ? null : { x, c: x.skip ? null : cardModel(coach, x, i, id, null) })).filter(Boolean);
  } finally {
    coach.set({ view: keep });
  }
}

// A workout that ran past midnight belongs to the day it was started, but Home still shows its
// result for a few hours after it ended. Then the new day takes over.
const LATE = 3 * 36e5;
const justEnded = (coach, d, today, now) => d.date < today && d.end > 0 && coach.iso(new Date(d.end)) === today && now >= d.end && now - d.end < LATE;

const SHORT = { Squat: /squat/i, 'Bench press': /bench/i, Deadlift: /deadlift/i };
const lower = (n) => n.charAt(0).toLowerCase() + n.slice(1);
// "220 kg × 1 at RPE 8" for a single set, "4 × 5 at 167.5 kg" for more. The lift is named unless
// the day's own name already says it.
const withLift = (title, n, text) => ((SHORT[n] || { test: () => false }).test(title) || title.toLowerCase().includes(n.toLowerCase()) ? text : `${n} ${text}`);

// What a day asks for: its most important sets, and what the pain check changed.
export function dayLine(coach, date, k, title) {
  const list = cardsOn(coach, date, k);
  const on = list.filter((l) => l.c && l.c.rows.length);
  const main = on.find((l) => l.x.base && l.x.base === l.x.n) || on[0];
  const spots = active(coach).filter((p) => list.some((l) => l.x.pain && l.x.pain.includes(spotName(p.key).toLowerCase())));
  const names = spots.map((p) => lower(spotName(p.key)));
  const pain = !names.length ? '' : `Changed for your ${names.length > 2 ? `${names.slice(0, 2).join(', ')} and more` : names.join(' and ')}`;
  if (!main) return { top: '', pain };
  const { x, c } = main;
  const r = c.rows[0];
  const u = coach.unit();
  const kg = +r.phW > 0 ? `${num(+r.phW)} ${u}` : '';
  const same = c.rows.filter((q) => q.phW === r.phW && q.phR === r.phR).length;
  const rpe = r.phE ? `RPE ${r.phE}` : x.rpe ? `RPE ${x.rpe}` : '';
  let text = '';
  if (r.phR && same === 1) text = kg ? `${kg} × ${r.phR}${rpe ? ` at ${rpe}` : ''}` : `1 × ${r.phR}${rpe ? ` at ${rpe}` : ''}`;
  else if (r.phR) text = `${same} × ${x.reps && !String(x.reps).includes(',') ? x.reps : r.phR}${kg ? ` at ${kg}` : rpe ? ` at ${rpe}` : ''}`;
  return { top: text && withLift(title, x.n, text), pain };
}

// The plan week by the calendar: each day's key, date (Kinbar's plan only) and whether it is done.
export function weekOf(coach, today) {
  const W = coach.wOf(today);
  const plan = planOf(coach.__data().profile || {});
  const done = (k) => logged(coach.doneThisWeek(k, W));
  if (plan) {
    const raw = weeksOut(plan.start, today) - 1;
    const w = plan.weeks[plan.kind === 'off' ? Math.max(0, raw) % plan.weeks.length : Math.min(plan.weeks.length - 1, Math.max(0, raw))];
    return w.days.map((d) => ({ k: d.k, date: d.date, short: DAYS[dow(d.date)].slice(0, 3), done: done(d.k) }));
  }
  const days = liftDays(coach, W);
  return days.map((d, i) => ({ k: d.k, date: null, short: days.length > 5 ? String(i + 1) : `Day ${i + 1}`, done: done(d.k) }));
}

// The date a day is planned on, in the week it is next up. Null when the program has no dates.
function dateOf(coach, today, k) {
  const plan = planOf(coach.__data().profile || {});
  if (!plan) return null;
  const raw = weeksOut(plan.start, today) - 1 + (coach.curW() - coach.wOf(today));
  const w = plan.weeks[plan.kind === 'off' ? Math.max(0, raw) % plan.weeks.length : raw];
  const d = w && w.days.find((x) => x.k === k);
  if (!d) return null;
  // An off-season plan goes round: the same week, one or more rounds later.
  const round = plan.kind === 'off' ? Math.floor(Math.max(0, raw) / plan.weeks.length) * plan.weeks.length * 7 : 0;
  return addDays(d.date, round);
}
const whenText = (today, date) => {
  const n = dayNum(date) - dayNum(today);
  return n === 1 ? 'Tomorrow' : n < 7 ? DAYS[dow(date)] : dayText(date);
};

// The session after today's: the first day not done yet in the week you're on.
function nextUp(coach, today) {
  const W = coach.curW();
  const days = liftDays(coach, W);
  const at = coach.nextDay();
  const i0 = Math.max(0, days.findIndex((d) => d.k === at));
  const order = days.map((_, j) => days[(i0 + j) % days.length]);
  const d = order.find((x) => !coach.doneThisWeek(x.k, W));
  if (!d) return null;
  const date = dateOf(coach, today, d.k);
  return { k: d.k, name: d.n, date, when: date && date > today ? whenText(today, date) : '' };
}

// Years of training days in a graph a phone wide: 60 of them are enough. The first and the last two
// stay, so it still starts, ends and grows where it should.
const MOST = 60;
export function thin(V) {
  if (V.length <= MOST) return V;
  const n = V.length - 2;
  return [...Array.from({ length: MOST - 1 }, (_, i) => V[Math.round((i * n) / (MOST - 2))]), V[V.length - 1]];
}

export function homeModel(coach, now) {
  const today = coach.iso(coach.today());
  const data = coach.__data();
  const pr = data.profile || {};
  const u = coach.unit();
  const b = bentoModel(coach);
  const hero = heroModel(coach, now);
  const here = Object.entries(data.sessions || {}).filter(([, d]) => logged(d) && !d.src);
  const isNew = !here.length;

  // ---------- the maxes and their line ----------
  const lifts = LIFTS.map(([label]) => {
    const points = liftPoints(coach, label);
    const m = b.maxes.find((x) => x.label === label);
    const ch = changeSince(points);
    return { label, points, max: m.max, delta: ch ? ch.delta : 0, was: ch ? ch.was : null, check: m.check && !m.check.ok ? m.check : null, confirmed: !!(m.check && m.check.ok), opens: points.some((p) => p.id) };
  });
  const from = lifts.every((l) => l.max) ? half(lifts.reduce((a, l) => a + l.was, 0)) : null;
  // The total after each training day since the start.
  let line = null;
  if (b.total) {
    const at = lifts.map((l) => l.was);
    line = [from];
    const days = {};
    lifts.forEach((l, i) => progressOf(l.points).forEach((p) => { if (p.id) (days[p.date] = days[p.date] || []).push([i, half(p.v)]); }));
    for (const d of Object.keys(days).sort()) {
      for (const [i, v] of days[d]) at[i] = v;
      line.push(half(at.reduce((a, v) => a + v, 0)));
    }
    if (line.length === 1) line.push(b.total);
    line[line.length - 1] = b.total;
    line = thin(line);
  }

  // ---------- today's session ----------
  const progDays = coach.prog().days || [];
  const ks = new Set(progDays.map((d) => d.k));
  const next = hero.kind === 'today' ? nextUp(coach, today) : null;
  const late = here.some(([, d]) => d.date === today) ? null : here.find(([, d]) => justEnded(coach, d, today, now)) || null;
  const mine = late ? [late] : here.filter(([, d]) => d.date === today).sort(([, a], [, c]) => (c.end || c.updated || 0) - (a.end || a.updated || 0));
  // A free session only counts as today's when the plan has nothing left for today.
  const due = next && !(next.date && next.date > today) && !mine.some(([, d]) => ks.has(d.s));
  const doneIt = mine.find(([, d]) => ks.has(d.s)) || (due ? null : mine[0]) || null;

  let state = hero.kind;
  let done = null;
  let session = null;
  if (hero.kind === 'today') {
    if (doneIt) {
      const [id, d] = doneIt;
      const names = Object.keys(d.ex).filter((n) => (d.ex[n] || []).some((x) => +x.r > 0));
      const n = names.find((q) => LIFTS.some(([, , exact]) => exact.test(q))) || names[0];
      const s = n && topSet(coach, d.ex[n]);
      const name = d.dn || (progDays.find((x) => x.k === d.s) || {}).n || 'Workout';
      const lost = !s && Object.entries(d.miss || {})[0];
      const text = lost ? `${+lost[1][0].w ? `${num(+lost[1][0].w)} ${u} ` : ''}missed` : s ? `${+s.w ? `${num(+s.w)} ${u}` : 'Bodyweight'} × ${s.r}${+s.e ? ` at RPE ${num(+s.e)}` : ''}` : '';
      const gains = Object.fromEntries(lifts.map((l) => [l.label, gainOf(l.points, id)]));
      const rec = recordIn(coach, id);
      const wk = ks.has(d.s) ? weekDoneModel(coach, coach.sW(d)) : null;
      state = rec ? 'record' : wk ? 'week' : 'done';
      done = { id, end: d.end || 0, name, top: text && withLift(name, lost ? lost[0] : n, text), gains, rec, late: !!late, next: late && next && next.date === today ? { ...next, when: 'Today' } : next };
    } else {
      const k = next ? next.k : hero.k;
      const name = next ? next.name : hero.name;
      const rest = !isNew && next && next.date && next.date > today;
      state = rest ? 'rest' : isNew ? 'new' : 'today';
      session = { k, name, ...dayLine(coach, rest ? next.date : today, k, name), ...(rest ? { when: next.when === 'Tomorrow' ? 'tomorrow' : `on ${next.when}` } : null) };
    }
  }

  // ---------- the card on top ----------
  const totalDelta = b.total ? half(b.total - from) : 0;
  const up = done && LIFTS.map(([l]) => [l, done.gains[l]]).sort((x, y) => y[1] - x[1])[0];
  let top;
  if (state === 'record') top = { kind: 'record', cap: `Heaviest ${done.rec.label.toLowerCase()} ever`, from: done.rec.from, to: done.rec.to, sub: `+${num(done.rec.to - done.rec.from)} ${u} on your old best` };
  else if (state === 'done' && up[1] > 0) {
    const l = lifts.find((x) => x.label === up[0]);
    const vals = thin(l.points.map((p) => half(p.v)));
    top = { kind: 'gain', cap: `${up[0]} max`, from: 0, to: up[1], sub: b.total ? `Your total is now ${num(b.total)} ${u}` : '', line: vals.slice(0, -1), next: vals[vals.length - 1] };
  } else {
    const plain = !b.total ? 'Log squat, bench and deadlift' : isNew || (!totalDelta && b.rough) ? 'From your setup' : `${signed(totalDelta)} ${u} since you started`;
    top = { kind: 'total', cap: 'Est. total', to: b.total, rough: b.rough, sub: plain, delta: isNew ? 0 : totalDelta, line: isNew ? null : line, scores: b.scores };
  }

  // ---------- weeks on plan ----------
  const W = coach.wOf(today);
  const week = weekOf(coach, today);
  const count = week.filter((d) => d.done).length;
  const full = week.length > 0 && count === week.length;
  // Weeks you trained in, not a streak: a week off never sets it back.
  const weeks = new Set(here.map(([, d]) => coach.sW(d)).filter((w) => w > 0 && w < W)).size + (full ? 1 : 0);
  const nowK = state === 'today' || state === 'new' ? session.k : null;

  return {
    today,
    state,
    unit: u,
    hero,
    done,
    session,
    top,
    lifts,
    rough: lifts.some((l) => l.check),
    scores: b.scores,
    weeks,
    week: { days: week.map((d) => ({ ...d, now: !d.done && d.k === nowK })), count, full },
    // Readiness is asked at Start, so it only shows on a day you still have to train.
    ready: state === 'today' && !(pr.program || {}).own && b.ready ? b.ready : null,
    painLine: b.painLine,
    where: whereLine(coach, today).replace(/ weeks? to meet$/, ' wk to meet'),
  };
}
