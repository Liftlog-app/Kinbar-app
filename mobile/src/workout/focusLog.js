// One-tap logging in focus mode (launch look, Nheil 2026-12-09). Pure helpers for the set
// logger: which set is up, its pre-filled weight and reps, how it compares with last time,
// and the lift's summary once every set is in.

// The set to log next: the first one without reps. -1 when every set is done.
import { counts } from '../coach/maxes';
import { maxCheck, planMax } from '../program/builder';

export function nextSet(card) {
  if (!card || card.skipped) return -1;
  return card.rows.findIndex((r) => !r.done);
}

// Pre-filled weight and reps for a row: what was typed, else the coach's suggestion.
export function prefill(row) {
  if (!row) return { w: '', r: '', e: '' };
  const w = row.w !== '' ? row.w : row.phW || '';
  const r = row.r !== '' ? row.r : /^\d+$/.test(row.phR || '') ? row.phR : '';
  return { w: String(w), r: String(r), e: row.e != null && row.e !== '' ? String(row.e) : '' };
}

// Weight step for −/+: the smallest plate pair on a barbell, else 5 lb / 2.5 kg.
export function weightStep(coach, name) {
  if (coach.isBarbell(name)) return coach.barStep();
  return coach.unit() === 'kg' ? 2.5 : 5;
}

export function stepWeight(w, step, dir) {
  const v = Math.max(0, (+w || 0) + dir * step);
  return String(+v.toFixed(2));
}

// "▲ 5 lb more than last time" for a logged set, against the same set last time (or the
// first set when last time had fewer). tone: 'gain' | 'drop' | 'same' | '' (no last time).
export function vsLast(last, k, w, r, unit) {
  const ls = last && last.sets && (last.sets[k] || last.sets[0]);
  if (!ls || !(+ls.r > 0)) return { text: 'First time logging this lift', tone: '' };
  const dw = +(+w - +ls.w).toFixed(2);
  const dr = +r - +ls.r;
  if (dw > 0) return { text: `▲ ${dw} ${unit} more than last time`, tone: 'gain' };
  if (dw < 0) return { text: `▼ ${-dw} ${unit} less than last time`, tone: 'drop' };
  if (dr > 0) return { text: `▲ ${dr} more rep${dr === 1 ? '' : 's'} than last time`, tone: 'gain' };
  if (dr < 0) return { text: `▼ ${-dr} fewer rep${dr === -1 ? '' : 's'} than last time`, tone: 'drop' };
  return { text: 'Same as last time', tone: 'same' };
}

// A plan set (its weight is a % of max) against what the plan asked for: "On target",
// "▲ 1 rep over target", "▼ 2.5 kg under target". Under target is the only red.
export function vsTarget(row, w, r, unit) {
  const tw = +row.phW;
  const tr = +row.phR;
  if (!(tw > 0) || !(tr > 0)) return null;
  const dw = +(+w - tw).toFixed(2);
  const dr = +r - tr;
  const reps = (n) => `${n} rep${n === 1 ? '' : 's'}`;
  const under = [dw < 0 ? `${-dw} ${unit}` : null, dr < 0 ? reps(-dr) : null].filter(Boolean);
  if (under.length) return { text: `▼ ${under.join(', ')} under target`, tone: 'drop' };
  const over = [dw > 0 ? `${dw} ${unit}` : null, dr > 0 ? reps(dr) : null].filter(Boolean);
  if (over.length) return { text: `▲ ${over.join(', ')} over target`, tone: 'gain' };
  return { text: 'On target', tone: 'same' };
}

// Last time for a plan day: the last time you did this same day (Day C against last Day C),
// since a plan's days differ on purpose (a light squat day after a heavy one isn't a drop).
export function lastSameDay(sessions, dayK, name, exceptId, beforeDate) {
  let best = null;
  for (const [sid, d] of Object.entries(sessions || {})) {
    if (sid === exceptId || !d || d.live || d.s !== dayK || !d.ex || !(d.ex[name] || []).length) continue;
    if (beforeDate && d.date > beforeDate) continue;
    if (!best || d.date > best.date || (d.date === best.date && (d.updated || 0) > (best.updated || 0))) best = d;
  }
  return best ? { date: best.date, sets: best.ex[name] } : null;
}

// The best est. 1RM for a lift in every other workout up to today.
function oldBest(coach, data, name, id, todayIso) {
  let b = 0;
  for (const [sid, d] of Object.entries((data && data.sessions) || {})) {
    if (sid === id || !d || !d.ex || !d.date || d.date > todayIso) continue;
    const st = d.ex[name];
    if (st) b = Math.max(b, coach.bestEst(st));
  }
  return b;
}

// Once every set is logged: volume, the best set, and NEW BEST when it beats every earlier
// workout by more than 0.5 % (the History / Home record rule). The first log is not a best.
// Sets are compared the same way on both sides: RPE when logged, else as an all-out set, so
// a target RPE never makes today look stronger than an old set with no RPE (Nheil,
// 2026-12-09: NEW BEST did not show; it is now also checked on every logged set).
export function liftSummary(coach, data, id, card, todayIso) {
  const sets = card.rows
    .filter((r) => r.done)
    .map((r) => ({ w: +(r.w !== '' ? r.w : r.phW) || 0, r: +r.r || 0, e: +r.e || 0 }));
  const vol = sets.reduce((a, s) => a + s.w * s.r, 0);
  let best = null;
  let bestV = 0;
  for (const s of sets) {
    const v = coach.bestEst([s]);
    if (v > bestV) {
      bestV = v;
      best = s;
    }
  }
  const prev = oldBest(coach, data, card.x.n, id, todayIso);
  const isBest = !!(best && prev > 0 && bestV > prev * 1.005);
  return { vol: Math.round(vol), best, est: Math.round(bestV), prev: Math.round(prev), isBest, n: sets.length };
}

export const fmtNum = (n) => Math.round(n).toLocaleString('en-US');

// The finish summary (launch look): time, sets, total lifted, and each lift's best set
// today against its best set last time, with NEW BEST marks. ended: the saved session doc.
// The day after the one just finished. The coach's nextDay stays on a day done today, so on
// Finish it would name the same workout again.
export function afterToday(coach, k, name) {
  const days = coach.prog().days;
  const i = days.findIndex((d) => d.k === k);
  if (coach.nextDay() !== k || i < 0) return name;
  return days[(i + 1) % days.length].n;
}

// "Why it changed" on Finish: each comp lift's max on Kinbar's plan before and after today.
export function whyChanged(coach, ex, lite = []) {
  const u = coach.unit();
  const half = (v) => Math.round(v * 2) / 2;
  const out = [];
  for (const [label, n] of [['Squat', 'Squat'], ['Bench', 'Bench press'], ['Deadlift', 'Deadlift']]) {
    const sets = ((ex || {})[n] || []).filter((x) => +x.r > 0);
    if (!sets.length) continue;
    const a = planMax(coach, n);
    const easy = lite.includes(n);
    const b = planMax(coach, n, sets, easy);
    if (!a || !b) continue;
    const hard = sets.filter((x) => +x.e > 0 && counts(x));
    if (!hard.length) {
      const blank = sets.every((x) => !(+x.e > 0));
      out.push({ label, tone: 'same', text: `${label} max stays at ${half(a)} ${u}.`, why: easy ? 'Today was made lighter, so your max doesn’t drop.' : blank ? 'No RPE logged today.' : 'Today was light, so it doesn’t count toward your max.' });
      continue;
    }
    const top = bestSet(coach, hard);
    const d = half(b) - half(a);
    const was = maxCheck(coach, n);
    const now = maxCheck(coach, n, easy ? null : sets);
    // A guessed max (21): say how close it is to confirmed.
    const proof = was && !was.ok ? (now.ok ? ' Your guess is now confirmed.' : d <= 0 ? ` ${now.n} of ${now.of} heavy sets logged to confirm your guess.` : '') : '';
    out.push({
      label,
      tone: d > 0 ? 'gain' : d < 0 ? 'drop' : 'same',
      text: d ? `${label} max ${half(a)} → ${half(b)} ${u}.` : `${label} max stays at ${half(a)} ${u}.`,
      why: easy && d === 0 ? 'Today was made lighter, so your max doesn’t drop.' : `${top.w} × ${top.r} at RPE ${top.e} ${d > 0 ? 'was stronger than planned.' : d < 0 ? 'was harder than planned.' : proof && !now.ok ? 'looks good.' : 'was right on plan.'}${proof}`,
    });
  }
  return out;
}

export function finishModel(coach, data, id, ended, setsTotal) {
  if (!ended || !ended.ex) return null;
  const u = coach.unit();
  const date = ended.date;
  let sets = 0;
  let lifted = 0;
  const lifts = [];
  for (const [n, st] of Object.entries(ended.ex)) {
    const done = (st || []).filter((x) => +x.r > 0);
    if (!done.length) continue;
    sets += done.length;
    for (const x of done) lifted += (+x.w || 0) * (+x.r || 0);
    const best = bestSet(coach, done);
    const last = coach.lastFor(n, id, date);
    const lb = last && last.sets ? bestSet(coach, last.sets.filter((x) => +x.r > 0)) : null;
    const prev = oldBest(coach, data, n, id, date);
    const est = coach.bestEst(done);
    let delta = { text: 'first time', tone: '' };
    if (lb) {
      const dw = +(+best.w - +lb.w).toFixed(2);
      const dr = +best.r - +lb.r;
      delta = dw > 0 ? { text: `▲ ${dw} ${u}`, tone: 'gain' }
        : dw < 0 ? { text: `▼ ${-dw} ${u}`, tone: 'drop' }
        : dr > 0 ? { text: `▲ ${dr} rep${dr === 1 ? '' : 's'}`, tone: 'gain' }
        : dr < 0 ? { text: `▼ ${-dr} rep${dr === -1 ? '' : 's'}`, tone: 'drop' }
        : { text: 'same', tone: '' };
    }
    lifts.push({ n, best, last: lb, delta, isBest: prev > 0 && est > prev * 1.005 });
  }
  const mins = ended.dur || 0;
  return {
    date,
    time: mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`,
    sets: setsTotal ? `${sets} of ${Math.max(sets, setsTotal)}` : String(sets),
    lifted: `${lifted >= 10000 ? (lifted / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : fmtNum(lifted)} ${u}`,
    lifts,
  };
}

function bestSet(coach, sets) {
  let b = null;
  let bv = -1;
  for (const x of sets || []) {
    const v = coach.bestEst([x]);
    if (v > bv) {
      bv = v;
      b = x;
    }
  }
  return b;
}

// NEW BEST on the set just logged: its est. 1RM beats every earlier workout by more than
// 0.5 % (and today's earlier sets of the lift, so it fires once per new high). null if not.
export function setBest(coach, data, id, name, todayIso, set, todaySets) {
  const prev = oldBest(coach, data, name, id, todayIso);
  if (!(prev > 0)) return null;
  const x = { w: +set.w || 0, r: +set.r || 0, e: +set.e || 0 };
  const est = coach.bestEst([x]);
  const before = coach.bestEst((todaySets || []).map((s) => ({ w: +s.w || 0, r: +s.r || 0, e: +s.e || 0 })));
  if (!(est > prev * 1.005) || est <= before) return null;
  return { est: Math.round(est), prev: Math.round(Math.max(prev, before)) };
}
