import { DAY_INK } from '../theme/tokens';
// Orb Home (Nheil, 2026-12-07): the logic behind the orb page. Everything here is worked out
// on the phone from the saved workouts with Kinbar's own coach rules: no AI, no network.
//   orbModel   the greeting and one coach line under the orb
//   orbChips   up to 4 questions that fit right now
//   orbAnswer  the answer to one question
//   orbAsk     what the orb asks first, if anything (readiness, sore, weekly goal)
//   liftsModel "Your lifts": the 3 most-trained lifts with a sparkline and the change
import { classify } from '../program/exercises';
import { planOn } from './logic';

const DAY = 864e5;
const logged = (coach) =>
  Object.entries(coach.__data().sessions || {})
    .filter(([, d]) => d && !d.live && d.ex && Object.keys(d.ex).length)
    .map(([id, d]) => ({ id, ...d }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.start || 0) - (b.start || 0)));
const isoMinus = (coach, days) => {
  const d = coach.today();
  d.setDate(d.getDate() - days);
  return coach.iso(d);
};
const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00') - new Date(a + 'T00:00')) / DAY);
// "Overhead press" -> "overhead press" inside a sentence; "DB press" stays as it is.
export const lower = (n) => (/^[A-Z][a-z]/.test(n) ? n[0].toLowerCase() + n.slice(1) : n);
const round5 = (v) => Math.round(v);

export function greeting(now) {
  const h = new Date(now).getHours();
  return h < 5 ? 'Late night' : h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening';
}

// Best estimated 1RM of a lift, per workout, oldest first: [{date, v}].
function series(coach, all, n) {
  return all.filter((d) => d.ex[n] && d.ex[n].length).map((d) => ({ date: d.date, v: coach.bestEst(d.ex[n]) })).filter((p) => p.v > 0);
}
const bestOf = (pts) => pts.reduce((m, p) => Math.max(m, p.v), 0);

// Lifts trained in the last 30 days that beat their best from before: "N of M lifts went up".
export function monthUp(coach) {
  const all = logged(coach);
  const cut = isoMinus(coach, 30);
  const names = [...new Set(all.filter((d) => d.date >= cut).flatMap((d) => Object.keys(d.ex)))];
  let up = 0;
  let of = 0;
  for (const n of names) {
    const pts = series(coach, all, n);
    const before = bestOf(pts.filter((p) => p.date < cut));
    if (!before) continue;
    of++;
    if (bestOf(pts.filter((p) => p.date >= cut)) > before * 1.005) up++;
  }
  return { up, of };
}

// Your lifts: the 3 lifts trained most in the last 3 months. pts are the last 8 workouts'
// best estimated 1RMs; change is the last minus the first of the 3 months (in the unit).
export function liftsModel(coach, max = 3) {
  const all = logged(coach);
  const cut = isoMinus(coach, 91);
  const recent = all.filter((d) => d.date >= cut);
  const count = {};
  for (const d of recent) for (const n of Object.keys(d.ex)) count[n] = (count[n] || 0) + 1;
  const top = Object.entries(count)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, max)
    .map(([n]) => n);
  const lifts = top
    .map((n) => {
      const pts = series(coach, all, n).filter((p) => p.date >= cut);
      if (!pts.length) return null;
      const change = round5(pts[pts.length - 1].v - pts[0].v);
      return { n, best: Math.round(bestOf(pts)), pts: pts.slice(-8).map((p) => p.v), change, dir: change > 0 ? 'up' : change < 0 ? 'down' : '' };
    })
    .filter(Boolean);
  return { lifts, month: monthUp(coach) };
}

// The coach line under the orb.
export function orbModel(coach, now) {
  const p = coach.prog();
  const td = coach.iso(coach.today());
  const date = coach.today().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const name = (coach.__data().profile || {}).name;
  const title = `${greeting(now)}${name ? ', ' + name : ''}.`;
  const L = coach.liveSess();
  if (L) {
    const day = p.days.find((d) => d.k === L[1].s);
    return { date, title, live: true, k: L[1].s, color: coach.dayColor(L[1].s), line: `${L[1].dn || (day && day.n) || 'Your workout'} is running. Tap me to ask.` };
  }
  if (!p.days.length) return { date, title, empty: true, line: 'Build a plan and I will coach every set.' };
  const k = coach.nextDay();
  const day = p.days.find((d) => d.k === k) || p.days[0];
  const all = logged(coach);
  const last = [...all].reverse().find((d) => d.s === k);
  const gap = last ? daysBetween(last.date, td) : null;
  const doneToday = all.some((d) => d.date === td);
  const line = doneToday
    ? `Done for today. ${day.n} is up next. Tap me to ask.`
    : gap != null && gap >= 2
      ? `${day.n} is up next, ${gap} days since the last one. Tap me to ask.`
      : `${day.n} is up next. Tap me to ask.`;
  return { date, title, k: day.k, color: DAY_INK, line };
}

// Lifts that have gone 2+ workouts without a new best, most stuck first.
function stuckLifts(coach) {
  const all = logged(coach);
  const cut = isoMinus(coach, 28);
  const names = [...new Set(all.filter((d) => d.date >= cut).flatMap((d) => Object.keys(d.ex)))];
  return names
    .map((n) => ({ n, t: coach.plateau(n, isoMinus(coach, -1)) || 0 }))
    .filter((x) => x.t >= 2)
    .sort((a, b) => b.t - a.t || (a.n < b.n ? -1 : 1));
}

function deloadCase(coach) {
  const p = coach.prog();
  const stuck = stuckLifts(coach);
  const rep = coach.weekReport(coach.curW());
  const prev = coach.curW() > 1 ? coach.weekReport(coach.curW() - 1) : null;
  const rAvg = rep.rAvg != null ? rep.rAvg : prev ? prev.rAvg : null;
  const wk = p.periodize ? coach.wkOf(coach.curW()) : null;
  return { stuck, rAvg, wk, periodize: !!p.periodize, yes: stuck.length >= 3 || (rAvg != null && rAvg < 2.5) };
}

// Up to 4 questions that make sense now, the most useful first.
export function orbChips(coach, max = 4) {
  const p = coach.prog();
  const all = logged(coach);
  const live = !!coach.liveSess();
  const out = [];
  if (p.days.length && !live) out.push({ id: 'today', label: 'What should I train today?' });
  if (all.length) out.push({ id: 'how', label: 'How am I doing?' });
  const stuck = stuckLifts(coach)[0];
  if (stuck) out.push({ id: 'stuck', n: stuck.n, label: `Why is ${lower(stuck.n)} stuck?` });
  if (all.length >= 6) out.push({ id: 'deload', label: 'Should I deload?' });
  if (all.length) out.push({ id: 'enough', label: 'Am I training enough?' });
  const top = liftsModel(coach, 1).lifts[0];
  if (top) out.push({ id: 'lift', n: top.n, label: `How's my ${lower(top.n)}?` });
  if (all.length) out.push({ id: 'records', label: 'My records' });
  return out.slice(0, max);
}

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const fixFor = (t) => (t >= 5 ? 'Take a lighter week on it, then build back up.' : t === 4 ? 'Swap to a close variation for a few weeks.' : t === 3 ? 'Add one lighter back-off set after your top sets.' : 'Use smaller jumps, 2.5 lb or 1 kg at a time.');

// The answer to one chip: { title, body, rows?, action? }. action.k opens that day in Workout.
export function orbAnswer(coach, chip) {
  const u = coach.unit();
  const all = logged(coach);
  const td = coach.iso(coach.today());
  if (chip.id === 'today') {
    const p = coach.prog();
    const k = coach.nextDay();
    const day = p.days.find((d) => d.k === k) || p.days[0];
    const P = planOn(coach, td, day.k);
    const sets = P.reduce((a, x) => a + (+x.sets || 0), 0);
    const last = [...all].reverse().find((d) => d.s === day.k);
    const gap = last ? daysBetween(last.date, td) : null;
    const moving = P.map((x) => x.n).find((n) => (liftsModel(coach, 99).lifts.find((l) => l.n === n) || {}).dir === 'up');
    const rd = coach.readyToday();
    const rv = rd ? coach.readyScore(rd) : null;
    const why = [
      gap == null ? 'It is next in your plan' : gap >= 2 ? `It has been ${gap} days since you did it` : 'It is next in your plan',
      moving ? `and ${lower(moving)} is moving` : '',
    ]
      .filter(Boolean)
      .join(' ');
    const easy = rv != null && rv <= 2 ? ' You said you feel rough, so I will keep the weights lighter today.' : '';
    return {
      title: `${day.n}. ${why}.${easy}`,
      body: `${plural(P.length, 'lift')} · ${sets} sets`,
      action: { label: `Open ${day.n}`, k: day.k },
    };
  }
  if (chip.id === 'how') {
    const cut = isoMinus(coach, 27);
    const n4 = all.filter((d) => d.date >= cut).length;
    const planned = coach.prog().days.length;
    const goal = (coach.__data().profile || {}).weekGoal || Math.min(planned || 3, 6);
    const m = monthUp(coach);
    const pace = n4 >= goal * 4 * 0.75 ? 'Right on track.' : n4 >= goal * 2 ? 'Good, a little behind your goal.' : 'Slower than your goal, so the next workout matters most.';
    return {
      title: `${pace} ${plural(n4, 'workout')} in the last 4 weeks.`,
      body: m.of ? `${m.up} of ${m.of} lifts went up this month.` : 'Train the same lifts a few more times and I can show how they move.',
    };
  }
  if (chip.id === 'stuck') {
    const t = coach.plateau(chip.n, isoMinus(coach, -1)) || 0;
    return {
      title: `${chip.n} has gone ${plural(t, 'workout')} without a new best.`,
      body: `${fixFor(t)} Kinbar already does this for you in the workout.`,
    };
  }
  if (chip.id === 'deload') {
    const c = deloadCase(coach);
    const reasons = [];
    if (c.stuck.length) reasons.push(`${plural(c.stuck.length, 'lift')} stuck`);
    if (c.rAvg != null) reasons.push(`readiness ${c.rAvg.toFixed(1)} of 5`);
    const plan = c.periodize && c.wk ? (c.wk < 5 ? ' Your plan already goes lighter in week 5.' : c.wk < 10 ? ' Your plan already goes lighter in week 10.' : '') : '';
    return c.yes
      ? { title: 'Yes, take a lighter week.', body: `${reasons.join(', ')}. Half the sets and lighter weights for one week, then you come back stronger.${plan}` }
      : { title: 'Not yet. Keep going.', body: `${reasons.length ? reasons.join(', ') + '. ' : ''}A lighter week helps once 3 or more lifts stall or you feel run down for days.${plan}` };
  }
  if (chip.id === 'enough') {
    const cut = isoMinus(coach, 6);
    const g = {};
    for (const d of all.filter((x) => x.date >= cut)) for (const [n, st] of Object.entries(d.ex)) g[classify(n).group] = (g[classify(n).group] || 0) + st.length;
    const rows = Object.entries(g)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => ({ k, v: `${v} sets`, low: v < 10 }));
    const low = rows.filter((r) => r.low && !/Core|Calves/.test(r.k));
    if (!rows.length) return { title: 'Not yet this week.', body: 'Most people grow best on about 10 to 20 hard sets per muscle each week.' };
    return {
      title: low.length ? `Mostly. ${low.map((r) => r.k).slice(0, 2).join(' and ')} could use more.` : 'Yes. Every muscle you trained got 10 or more sets.',
      body: 'Last 7 days, hard sets per muscle. About 10 to 20 a week is the sweet spot.',
      rows,
    };
  }
  if (chip.id === 'lift') {
    const pts = series(coach, all, chip.n);
    const best = Math.round(bestOf(pts));
    const cut = isoMinus(coach, 91);
    const three = pts.filter((p) => p.date >= cut);
    const ch = three.length > 1 ? Math.round(three[three.length - 1].v - three[0].v) : 0;
    const t = coach.plateau(chip.n, isoMinus(coach, -1)) || 0;
    return {
      title: ch > 0 ? `Up ${ch} ${u} in 3 months. Best est. ${best} ${u}.` : ch < 0 ? `Down ${-ch} ${u} in 3 months. Best est. ${best} ${u}.` : `Holding steady. Best est. ${best} ${u}.`,
      body: t >= 2 ? `No new best for ${plural(t, 'workout')}. ${fixFor(t)}` : `Trained ${plural(pts.length, 'time')}. Keep logging how hard each set felt so the suggestions stay right.`,
    };
  }
  if (chip.id === 'records') {
    const names = [...new Set(all.flatMap((d) => Object.keys(d.ex)))];
    const rows = names
      .map((n) => ({ n, v: Math.round(bestOf(series(coach, all, n))) }))
      .filter((r) => r.v > 0)
      .sort((a, b) => b.v - a.v)
      .slice(0, 4)
      .map((r) => ({ k: r.n, v: `${r.v} ${u}` }));
    return { title: 'Your best lifts, as estimated 1-rep maxes.', body: 'All your records live in History.', rows, history: true };
  }
  return { title: '', body: '' };
}

// What the orb asks before anything else, or null.
//   sore:  the last workout (in the last 2 days) was hard, and it hasn't asked about it yet
//   ready: before training today (replaces the red dot on Workout)
//   goal:  once, after a few workouts, how many days a week you want to train
export function orbAsk(coach, { readySkipped = false, goalLater = false } = {}) {
  const pr = coach.__data().profile || {};
  const p = coach.prog();
  if (coach.liveSess()) return null;
  const all = logged(coach);
  const last = all[all.length - 1];
  if (last && last.date >= isoMinus(coach, 1) && pr.soreAsk !== last.id) {
    const es = Object.values(last.ex)
      .flat()
      .map((q) => +q.e)
      .filter((e) => e > 0);
    const hard = es.length && es.reduce((a, b) => a + b, 0) / es.length >= 8.5;
    if (hard) return { kind: 'sore', id: last.id, dn: last.dn || 'your last workout' };
  }
  const td = coach.iso(coach.today());
  if (p.days.length && !coach.readyToday() && !readySkipped && !all.some((d) => d.date === td)) return { kind: 'ready' };
  if (!pr.weekGoal && !pr.goalAsked && !goalLater && all.length >= 3) return { kind: 'goal', dflt: Math.min(Math.max(p.days.length || 3, 2), 6) };
  return null;
}

// Readiness, one question at a time, three answers each (mapped onto the coach's 1..5 scale:
// "okay" keeps today's targets as planned, the low answer lightens them).
export const READY_STEPS = [
  { f: 'sl', q: 'How did you sleep?', a: [['Badly', 2], ['Okay', 4], ['Great', 5]] },
  { f: 'so', q: 'How sore are you?', a: [['Very', 2], ['A little', 4], ['Fresh', 5]] },
  { f: 'en', q: 'How is your energy?', a: [['Low', 2], ['Okay', 4], ['Fired up', 5]] },
];

// Body spots for "Anything sore?": [area, label, paired].
export const SORE_SPOTS = [
  ['shoulder', 'Shoulder', true],
  ['elbow', 'Elbow', true],
  ['wrist', 'Wrist', true],
  ['back', 'Upper back', false],
  ['lowback', 'Lower back', false],
  ['hip', 'Hip', true],
  ['knee', 'Knee', true],
  ['ankle', 'Ankle', true],
];
export const SORE_LEVELS = [
  ['A little', 3],
  ['Sore', 5],
  ['It hurts', 7],
];

// Profile patch for a sore answer, like the HTML app's setPain (pain + painLog). keys like
// 'knee-L' or 'lowback'; lvl 0 means all good. soreAsk marks the workout as asked.
export function sorePatch(coach, id, keys, lvl) {
  const pr = coach.__data().profile || {};
  const patch = { soreAsk: id };
  if (!keys.length || !lvl) return patch;
  const d = coach.iso(coach.today());
  const P = { ...(pr.pain || {}) };
  const log = (pr.painLog || []).slice(-150);
  for (const k of keys) {
    P[k] = P[k] && P[k].pt ? { lvl, date: d, pt: P[k].pt } : { lvl, date: d };
    log.push({ d, k, l: lvl });
  }
  return { ...patch, pain: P, painLog: log };
}
