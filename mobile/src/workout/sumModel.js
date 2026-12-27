// The workout summary's words and numbers, read back from the saved session, so it says the same
// right after the workout and when it is opened again later. Drawn by Summary.js.
import { counts, jumpOn } from '../coach/maxes';
import { DAYS, LIFTS_OF, dayText, dow, gainOf, half, liftPoints, recordIn } from '../home/lifts';
import { PLAN_NAME } from '../home/bento';
import { maxProof } from '../program/builder';
import { isRoutineKey, routineFor } from '../routines/logic';
import { lastSameDay, setBest } from './focusLog';
import { weekDoneModel } from './logic';
import { missesOf, num } from './logCard';
import { coming } from './tab';

const s_ = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const minsText = (m) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`);
const signed = (d) => `${d > 0 ? '+' : '−'}${num(Math.abs(d))}`;
const real = (st) => (Array.isArray(st) ? st.filter((x) => +x.r > 0) : []);
const heavier = (a, b) => (+b.w > +a.w || (+b.w === +a.w && +b.r > +a.r) ? b : a);

// The sets a lift is compared with: on a plan the last time you did this same day, since its days
// differ on purpose.
export function lastOf(coach, k, n, id, date) {
  const p = coach.prog() || {};
  return (p.kinbar || p.own) && !isRoutineKey(k) ? lastSameDay(coach.__data().sessions, k, n, id, date) : coach.lastFor(n, id, date);
}

// What the workout did to a competition lift's max, and why.
function maxRow(coach, id, d, label) {
  const n = PLAN_NAME[label];
  const pr = coach.__data().profile || {};
  const sets = real(d.ex[n]);
  const points = liftPoints(coach, label);
  const at = points.findIndex((p) => p.id === id);
  const upTo = points.filter((p, i) => (at < 0 ? p.date <= d.date : i <= at));
  if (!upTo.length) return null;
  const now = upTo[upTo.length - 1].v;
  const was = at > 0 ? points[at - 1].v : now;
  const first = at === 0;
  const delta = at > 0 ? gainOf(points, id) : 0;
  const guess = pr.maxSrc === 'est' ? maxProof(coach, n, id) : null;
  const row = { label, v: half(now), was: half(was), d: delta, rough: !!(guess && !guess.ok), sure: !!(guess && guess.ok && !guess.before) };
  if (!(pr.program || {}).kinbar) return { ...row, first, why: first ? 'Your first one, so this is where it starts.' : '' };
  const lite = !!(d.lite && d.lite.includes(n));
  const hard = sets.filter((x) => +x.e > 0 && counts(x));
  const calm = 'Today was made lighter, so your max doesn’t drop.';
  if (!hard.length) return { ...row, why: missesOf(d, n).length ? 'Missed today, so your max stays.' : lite ? calm : !sets.some((x) => +x.e > 0) ? 'No RPE logged today.' : 'Today was light, so it doesn’t count.' };
  const best = hard.reduce((a, b) => (coach.estSet(b) > coach.estSet(a) ? b : a));
  const est = coach.estSet(best);
  const said = `${+best.w ? `${num(best.w)} × ` : ''}${best.r} at RPE ${num(best.e)}`;
  if (lite && delta <= 0) return { ...row, why: calm };
  if (row.sure) return { ...row, why: `${said}. Your guess is now confirmed.` };
  if (row.rough) return { ...row, why: `${said}. Confirms after ${guess.n ? '1 more heavy set' : '2 heavy sets'} of 5 reps or fewer.` };
  const easier = +best.t > 0 && +best.e < +best.t;
  const raw = est - was;
  // With the max standing still, a set that was off plan was too close to it to move anything.
  const how = delta > 0 ? (easier ? 'was stronger than planned' : 'beat your old max') : delta < 0 ? 'was harder than planned' : Math.abs(raw) > was * 0.01 ? (raw > 0 ? 'was a little better than your max, not enough to move it' : 'was a little under your max, not enough to move it') : 'was right on plan';
  const cap = delta < 0 ? 2.5 : (jumpOn(pr, d.date) || 0.025) * 100;
  return { ...row, why: `${said} ${how}.${delta && Math.abs(raw) > (was * cap) / 100 + 0.5 ? ` Your max moves ${num(cap)}% at most in one session.` : ''}` };
}

function bestRow(coach, id, d, n) {
  const u = coach.unit();
  const sets = real(d.ex[n]);
  const miss = missesOf(d, n);
  const say = (x) => (+x.w ? `${num(x.w)} × ${x.r}` : s_(+x.r, 'rep'));
  if (!sets.length) return miss.length ? { n, set: +miss[0].w ? `${num(miss[0].w)} missed` : 'Missed', delta: '', tone: '', miss: true } : null;
  const b = sets.reduce(heavier);
  const last = lastOf(coach, d.s, n, id, d.date);
  const L = last && real(last.sets).length ? real(last.sets).reduce(heavier) : null;
  const dw = L ? +(+b.w - +L.w).toFixed(2) : 0;
  const dr = L ? +b.r - +L.r : 0;
  const ever = L || coach.lastFor(n, id, d.date);
  return {
    n,
    set: say(b),
    last: !!L,
    delta: !ever ? 'First time' : dw ? `${signed(dw)} ${u}` : dr ? `${dr > 0 ? '+' : '−'}${s_(Math.abs(dr), 'rep')}` : '',
    tone: !L ? '' : dw ? (dw > 0 ? 'gain' : 'drop') : dr ? (dr > 0 ? 'gain' : 'drop') : '',
  };
}

// The first lift of a day as one line: "Squat 220 kg × 1 at RPE 8", "Squat 3 × 5 at 117.5 kg".
function firstLine(coach, day) {
  const r = day.rows[0];
  if (!r) return '';
  const top = /^1 × (\S+)(?: @ (\S+))?$/.exec(r.sets);
  if (top && r.w > 0) return `${r.n} ${r.kg} × ${top[1]}${top[2] ? ` at RPE ${top[2]}` : ''}`;
  const sets = r.sets.replace(/ @ .*/, '');
  return `${r.n} ${sets}${r.kg ? ` at ${r.kg}` : ''}`;
}

// Null when the workout isn't there (or is still running).
export function sumModel(coach, id, now) {
  const data = coach.__data();
  const d = data.sessions[id];
  if (!d || d.live || !d.ex) return null;
  const pr = data.profile || {};
  const u = coach.unit();
  const today = coach.iso(coach.today());
  const free = isRoutineKey(d.s);
  const day = free ? null : (coach.prog().days || []).find((x) => x.k === d.s);
  const routine = free ? routineFor(data, d.s) : null;
  const names = [...new Set([...Object.keys(d.ex), ...Object.keys(d.miss || {})])];
  const sets = names.reduce((a, n) => a + real(d.ex[n]).length, 0) + missesOf(d).length;
  const kg = names.reduce((a, n) => a + real(d.ex[n]).reduce((q, x) => q + (+x.w || 0) * +x.r, 0), 0);

  // ---------- the maxes ----------
  const comps = Object.keys(PLAN_NAME).filter((l) => names.includes(PLAN_NAME[l]));
  let rows = comps.map((l) => maxRow(coach, id, d, l)).filter(Boolean);
  // A free session only lists the lifts it could move.
  const light = free && rows.some((r) => !real(d.ex[PLAN_NAME[r.label]]).some((x) => counts(x)));
  if (free) rows = rows.filter((r) => real(d.ex[PLAN_NAME[r.label]]).some((x) => counts(x)));
  let maxes = null;
  if (rows.length) {
    const all = Object.keys(PLAN_NAME).map((l) => {
      const mine = rows.find((r) => r.label === l);
      if (mine) return mine.v;
      const p = liftPoints(coach, l).filter((x) => x.date <= d.date);
      return p.length ? half(p[p.length - 1].v) : 0;
    });
    const sum = rows.reduce((a, r) => a + r.d, 0);
    const guess = pr.maxSrc === 'est';
    const ok = guess ? Object.values(PLAN_NAME).filter((n) => maxProof(coach, n, id).ok).length : 3;
    maxes = {
      total: all.every((v) => v > 0) ? half(all.reduce((a, v) => a + v, 0)) : null,
      sum,
      rough: ok < 3,
      words: sum ? `${signed(sum)} ${u} today` : ok < 3 ? `${ok} of 3 maxes confirmed` : 'No change today',
      rows,
    };
  }

  // ---------- best sets ----------
  const rec = recordIn(coach, id);
  const best = names.map((n) => {
    const b = bestRow(coach, id, d, n);
    if (!b || b.miss) return b;
    const label = LIFTS_OF[n];
    const st = real(d.ex[n]);
    let top;
    if (label) {
      const r = rows.find((x) => x.label === label);
      top = (rec && rec.label === label) || !!(r && !r.first && !r.rough && !r.sure && st.some((x) => +x.e > 0 && counts(x) && coach.estSet(x) > r.was * 1.005));
    } else top = st.some((x) => setBest(coach, data, id, n, d.date, x, []));
    return { ...b, top };
  }).filter(Boolean);

  // ---------- what's next ----------
  let next = null;
  let week = null;
  let plan = null;
  if (!free && day) {
    const w = weekDoneModel(coach, coach.sW(d));
    if (w) {
      const c = coming(coach, today, now, coach.sW(d) + 1);
      const when = c && c.date && c.date > today ? ` ${DAYS[dow(c.date)]}` : '';
      week = { label: w.label, line: w.line.split(' · ')[0], up: w.line.split(' · ')[1] ? `${w.line.split(' · ')[1]} this week` : '', next: when ? w.next.replace(/ starts with /, ` starts${when} with `) : w.next };
    } else {
      const c = coming(coach, today, now);
      if (c && c.k !== d.s) next = { when: c.when, name: c.name, line: firstLine(coach, c) };
    }
  } else if (free && (pr.program || pr.plan)) {
    const c = coming(coach, today, now);
    plan = { title: c ? `${c.name} is still next` : 'Nothing moved', line: `${c && c.when ? `${c.when}. ` : ''}This session didn’t use up a day.`, light: light ? 'Sets over 6 reps don’t move your maxes.' : '' };
  }
  return {
    id,
    k: d.s,
    free,
    routine,
    name: d.dn || (routine && routine.name) || (day && day.n) || 'Workout',
    date: dayText(d.date),
    mins: d.dur > 0 ? minsText(d.dur) : '',
    sets: d.left > 0 ? `${sets} of ${s_(sets + d.left, 'set')}` : s_(sets, 'set'),
    lifted: `${Math.round(kg).toLocaleString('en-US')} ${u} lifted`,
    unit: u,
    maxes,
    best,
    any: best.some((b) => b.last),
    next,
    week,
    plan,
  };
}
