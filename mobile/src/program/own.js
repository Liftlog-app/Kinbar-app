// Your own programs (wireframes 28, 35, 39, 40; build 21): you set the blocks, days, lifts and
// targets, Kinbar fills in the weights. Saved as a Builder 2.0 program (builder.js) with
//   own: true      made in Build my own. Readiness, pain and "Why it changed" never touch it (PRD)
//   meet           optional meet date, for Attempts and Meet results
//   s0             the day this run started (sessions and est. total on the finish card)
//   did            { wk, ks }: days of plan week wk already done before a pause, so resuming
//                  weeks later doesn't ask for them again
// A run's day keys are new each time it starts over, so old workouts never tick off new days.
// A paused program (profile.plans) can also have fin: the date it was finished.
import { pctOfMax, rpeAt } from '../coach/rpeChart';
import { aimSpan, eachOf, setsText } from './each';
import { compile, planMax, totalWeeks, blockAt } from './builder';
import { addDays } from '../plan/rules';
import { targetText, targetsOf } from '../plan/targets';
import { appNow } from '../device/clock';

const copy = (x) => JSON.parse(JSON.stringify(x));
export const dayKey = () => 'o' + appNow().toString(36) + Math.random().toString(36).slice(2, 7);
export const isOwn = (p) => !!(p && p.own && Array.isArray(p.blocks) && p.blocks.length);

export const MAX_BLOCKS = 12;
export const MAX_DAYS = 7;
export const MAX_WEEKS = 16;
const BLOCK_NAMES = ['Volume', 'Strength', 'Peak'];

// The comp lift a % is taken from: barbell squats, benches and deadlifts only. 70 % of your
// bench max on dumbbells would be far too heavy, so other lifts get an RPE target.
export function liftBase(n) {
  if (/\b(db|dumbbells?|kb|machine|smith|hack|split|goblet|belt|pistol|single|cable|band|jump|dips?)\b|leg press|one-arm|bulgarian|sissy|spanish/i.test(n)) return null;
  if (/squat/i.test(n)) return 'Squat';
  if (/bench|larsen|floor press|spoto|board press/i.test(n)) return 'Bench press';
  if (/deadlift|\brdl\b|rack pull/i.test(n)) return 'Deadlift';
  return null;
}

// The exercise list calls the comp squat "Back squat"; in a program it is "Squat", the lift
// your max, totals and attempts are kept under.
export const compName = (n) => (n === 'Back squat' ? 'Squat' : n);
export const listName = (n) => (n === 'Squat' ? 'Back squat' : n);

// A lift as you add it: a comp-style lift starts at 4 × 5 @ 70 % first in the day and 3 × 5 @ 65 %
// after that (at: its place in the day), the rest at 3 × 8–12 @ RPE 8.
export function newLift(n, at = 0) {
  if (!liftBase(n)) return { n, sets: 3, reps: '8–12', tgt: 'rpe', rpe: 8 };
  return at ? { n, sets: 3, reps: '5', tgt: 'pct', pct: 65, rpe: 6 } : { n, sets: 4, reps: '5', tgt: 'pct', pct: 70, rpe: 7 };
}

// Another lift in the same place: a % only stays when it is of the same comp lift.
export function renamed(e, n) {
  const base = liftBase(n);
  if (e.tgt !== 'pct' || (base && base === liftBase(e.n))) return { ...e, n };
  return { ...inRpe(e), n };
}
// The same effort as an RPE, set by set where they differ.
const inRpe = (e) => ({ ...e, tgt: 'rpe', rpe: rpeFrom(e.pct || 70, e.reps), ...(eachOf(e) ? { each: e.each.map(({ pct, ...s }) => ({ ...s, rpe: rpeFrom(pct || 70, s.r) })) } : null) });
const half = (v) => Math.round(v * 2) / 2;
export const rpeFrom = (pct, reps) => Math.min(10, Math.max(6, half(rpeAt(pct, parseInt(reps, 10) || 5) || 7)));

// ---------- the draft the editor works on ----------
// { name, meet, blocks: [{ name, weeks, days: [{ k, ex: [...] }] }] }, days by position. k: the key
// the day has in the program it comes from, so its workouts still belong to it.

export const emptyDraft = (name) => ({ name, meet: null, blocks: [{ name: BLOCK_NAMES[0], weeks: 4, days: [{ ex: [] }, { ex: [] }, { ex: [] }] }] });

// A full week for n training days (2 to 6), the competition lifts first.
const WEEK = [['Squat', 'Bench press', 'Leg curl'], ['Bench press', 'Close-grip bench', 'Barbell row'], ['Pause squat', 'Larsen press', 'Hanging leg raise'], ['Deadlift', 'Bench press', 'Lat pulldown'], ['Close-grip bench', 'Overhead press', 'Triceps pushdown'], ['Romanian deadlift', 'Pull-up (weighted)', 'Back extension']];
const WEEKS = {
  2: [['Squat', 'Bench press', 'Barbell row'], ['Deadlift', 'Close-grip bench', 'Leg curl']],
  3: [['Squat', 'Bench press', 'Leg curl'], ['Bench press', 'Pause squat', 'Barbell row'], ['Deadlift', 'Close-grip bench', 'Lat pulldown']],
};
export const WEEK_DAYS = [2, 3, 4, 5, 6];
export const weekDraft = (n) => ({ name: 'My program', meet: null, blocks: [{ name: BLOCK_NAMES[0], weeks: 4, days: (WEEKS[n] || WEEK.slice(0, n)).map((d) => ({ ex: d.map((x, i) => newLift(x, i)) })) }] });
// The name of the next block: the first of the usual three that is free.
function nextName(d) {
  const has = (x) => d.blocks.some((b) => b.name === x);
  let n = d.blocks.length + 1;
  while (has(`Block ${n}`)) n += 1;
  return BLOCK_NAMES.find((x) => !has(x)) || `Block ${n}`;
}

export function draftOf(p) {
  return {
    name: p.name,
    meet: p.meet || null,
    blocks: p.blocks.map((b) => {
      const days = p.days.map((d) => ({ k: d.k, ex: copy(b.days[d.k] || []) }));
      while (days.length > 1 && !days[days.length - 1].ex.length) days.pop();
      return { name: b.name, weeks: b.weeks || 1, days };
    }),
  };
}

export const edit = {
  addBlock: (d) => ({ ...d, blocks: [...d.blocks, { name: BLOCK_NAMES[d.blocks.length] || `Block ${d.blocks.length + 1}`, weeks: 4, days: d.blocks[d.blocks.length - 1].days.map(() => ({ ex: [] })) }] }),
  copyBlock: (d, bi) => {
    const b = copy(d.blocks[bi]);
    const at = bi + 1;
    // "Volume" copied is the next block, so it gets the next name when that one is free.
    const next = BLOCK_NAMES[BLOCK_NAMES.indexOf(b.name) + 1];
    b.name = next && !d.blocks.some((x) => x.name === next) ? next : `Block ${d.blocks.length + 1}`;
    return { ...d, blocks: [...d.blocks.slice(0, at), b, ...d.blocks.slice(at)] };
  },
  // After block bi: a copy of it, or an empty one with as many days.
  putBlock: (d, bi, copied) => {
    const b = copied ? { ...copy(d.blocks[bi]), name: nextName(d) } : { name: nextName(d), weeks: 4, days: d.blocks[bi].days.map(() => ({ ex: [] })) };
    return { ...d, blocks: [...d.blocks.slice(0, bi + 1), b, ...d.blocks.slice(bi + 1)] };
  },
  removeBlock: (d, bi) => (d.blocks.length > 1 ? { ...d, blocks: d.blocks.filter((_, i) => i !== bi) } : d),
  block: (d, bi, patch) => ({ ...d, blocks: d.blocks.map((b, i) => (i === bi ? { ...b, ...patch } : b)) }),
  days: (d, bi, fn) => edit.block(d, bi, { days: fn(d.blocks[bi].days) }),
  addDay: (d, bi) => edit.days(d, bi, (a) => (a.length < MAX_DAYS ? [...a, { ex: [] }] : a)),
  copyDay: (d, bi, di) => edit.days(d, bi, (a) => (a.length < MAX_DAYS ? [...a, { ex: copy(a[di].ex) }] : a)),
  removeDay: (d, bi, di) => edit.days(d, bi, (a) => (a.length > 1 ? a.filter((_, i) => i !== di) : a)),
  ex: (d, bi, di, fn) => edit.days(d, bi, (a) => a.map((x, i) => (i === di ? { ...x, ex: fn(x.ex) } : x))),
  addLifts: (d, bi, di, names) => edit.ex(d, bi, di, (ex) => [...ex, ...names.filter((n, i) => names.indexOf(n) === i && !ex.some((e) => e.n === n)).map((n, j) => newLift(n, ex.length + j))]),
  removeLift: (d, bi, di, ei) => edit.ex(d, bi, di, (ex) => ex.filter((_, i) => i !== ei)),
  moveUp: (d, bi, di, ei) => edit.ex(d, bi, di, (ex) => (ei > 0 ? [...ex.slice(0, ei - 1), ex[ei], ex[ei - 1], ...ex.slice(ei + 1)] : ex)),
  lift: (d, bi, di, ei, fn) => edit.ex(d, bi, di, (ex) => ex.map((e, i) => (i === ei ? fn(e) : e))),
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// % ↔ RPE, starting from the same effort.
export function setTarget(e, tgt) {
  if (tgt === e.tgt) return e;
  if (tgt === 'rpe') return inRpe(e);
  const pct = (reps, rpe) => clamp(Math.round((pctOfMax(parseInt(reps, 10) || 5, rpe || 8) * 100) / 2.5) * 2.5, 40, 100);
  return { ...e, tgt, pct: pct(e.reps, e.rpe), ...(eachOf(e) ? { each: e.each.map(({ rpe, ...s }) => ({ ...s, pct: pct(s.r, rpe) })) } : null) };
}

export const draftWeeks = (d) => d.blocks.reduce((a, b) => a + b.weeks, 0);
// The first block without a lift, which must have one before it can be saved, or -1.
export const draftGap = (d) => d.blocks.findIndex((b) => !b.days.some((x) => x.ex.length));

// "Squat 5×5 @ 70%" · the target only when it was set
export const liftLine = (e, mode = 'pct') => (eachOf(e) ? `${e.n} ${setsText(e, '×')}${e.tgt === 'pct' ? ` @ ${aimSpan(e, 'pct')}%` : e.rpe ? ` @ RPE ${aimSpan(e, 'rpe')}` : ''}` : `${e.n} ${e.sets}×${e.reps}${e.tgt === 'pct' && e.pct ? ` @ ${targetText(e.pct, e.reps, mode)}` : e.rpe ? ` @ RPE ${e.rpe}` : ''}`);

// Draft → program. old: the program being edited, whose days keep their keys (this week's done
// days stay done) and which keeps its place in the weeks. now: the block that is running; where
// blocks don't agree on which day is which, its days keep theirs.
export function toProgram(d, old = null, now = 0) {
  const n = Math.max(...d.blocks.map((b) => b.days.length));
  const used = Array.from({ length: n }, (_, i) => i).filter((i) => d.blocks.some((b) => b.days[i] && b.days[i].ex.length));
  const free = new Set(old ? old.days.map((x) => x.k) : []);
  const order = d.blocks[now] ? [d.blocks[now], ...d.blocks] : d.blocks;
  const keys = used.map((i) => {
    const k = order.map((b) => b.days[i] && b.days[i].k).find((x) => free.has(x));
    if (!k) return dayKey();
    free.delete(k);
    return k;
  });
  const days = used.map((i, j) => {
    // "Day 1 · Squat" when every block starts that day with the same lift.
    const firsts = new Set(d.blocks.map((b) => b.days[i] && b.days[i].ex[0] && b.days[i].ex[0].n).filter(Boolean));
    return { k: keys[j], n: `Day ${j + 1}${firsts.size === 1 ? ` · ${[...firsts][0]}` : ''}`, c: 0, ex: [] };
  });
  const p = {
    ...(old ? copy(old) : {}),
    v: 2,
    own: true,
    name: String(d.name || '').trim().slice(0, 30) || 'My program',
    periodize: false,
    sched: 'rotation',
    days,
    blocks: d.blocks.map((b, bi) => ({
      name: String(b.name || '').trim().slice(0, 20) || `Block ${bi + 1}`,
      weeks: b.weeks,
      days: Object.fromEntries(used.map((i, j) => [keys[j], ((b.days[i] && b.days[i].ex) || []).map(withBase)])),
    })),
  };
  if (d.meet) p.meet = d.meet;
  else delete p.meet;
  return compile(p);
}
export function withBase(e) {
  const { base, ...x } = e; // eslint-disable-line no-unused-vars
  if (x.tgt === 'pct') {
    const b = liftBase(x.n);
    return b ? { ...x, base: b } : inRpe(x);
  }
  return x;
}

// Start over: week 1 with new day keys.
export function freshRun(p, today) {
  const q = copy(p);
  const map = Object.fromEntries(q.days.map((d) => [d.k, dayKey()]));
  q.days = q.days.map((d) => ({ ...d, k: map[d.k] }));
  q.blocks = q.blocks.map((b) => ({ ...b, days: Object.fromEntries(Object.entries(b.days).filter(([k]) => map[k]).map(([k, v]) => [map[k], v])) }));
  delete q.did;
  q.s0 = today;
  return q;
}

// ---------- where you are in the running program ----------

const logged = (d) => !!(d && !d.live && d.ex && Object.keys(d.ex).length);

// Its week by the calendar, not wrapped: past the last week means finished.
export const rawWeek = (coach) => coach.curW() - (coach.prog().w0 > 0 ? coach.prog().w0 : 1) + 1;
export const isDone = (coach) => isOwn(coach.prog()) && rawWeek(coach) > totalWeeks(coach.prog());

// Days of the week you're in that are done, for resuming after a pause.
export function didNow(coach) {
  const p = coach.prog();
  const wk = rawWeek(coach);
  const ks = p.days.map((d) => d.k).filter((k) => coach.doneThisWeek(k, coach.curW()) || (p.did && p.did.wk === wk && p.did.ks.includes(k)));
  return ks.length ? { wk, ks } : null;
}

const COMPS = ['Squat', 'Bench press', 'Deadlift'];
export const totalAt = (coach, day) => {
  const m = COMPS.map((n) => planMax(coach, n, null, false, day));
  return m.every((v) => v > 0) ? half(m.reduce((a, v) => a + v, 0)) : null;
};

// "Program finished" (40): sessions done and the est. total from start to now.
export function doneModel(coach, today) {
  const p = coach.prog();
  const ks = new Set(p.days.map((d) => d.k));
  const s0 = p.s0 || p.t0 || today;
  return {
    kind: 'done',
    name: p.name,
    pid: p.pid,
    weeks: totalWeeks(p),
    sessions: Object.values(coach.__data().sessions || {}).filter((d) => logged(d) && ks.has(d.s)).length,
    from: totalAt(coach, addDays(s0, -1)),
    to: totalAt(coach, today),
    unit: coach.unit(),
  };
}

// "Strength · week 2 of 4"
export function ownWhere(coach) {
  const p = coach.prog();
  if (isDone(coach)) return '';
  const { b, wi } = blockAt(p, rawWeek(coach));
  return `${b.name} · week ${wi} of ${b.weeks || 1}`;
}

// The program screen, in the same shape as Kinbar's plan (plan/view.js planView).
export function ownView(coach) {
  const p = coach.prog();
  const N = totalWeeks(p);
  const cur = Math.min(N, Math.max(1, rawWeek(coach))) - 1;
  const mode = targetsOf(coach.__data().profile);
  const next = isDone(coach) ? null : coach.nextDay();
  const done = new Set(Object.values(coach.__data().sessions || {}).filter(logged).map((d) => `${d.s}|${d.wk}`));
  if (p.did) for (const k of p.did.ks) done.add(`${k}|${p.did.wk}`);
  const top = (b, n) => Math.max(0, ...Object.values(b.days).flat().filter((e) => e.n === n && e.tgt === 'pct').map((e) => e.pct || 0)) || null;
  return {
    kind: 'own',
    name: p.name,
    meet: p.meet || null,
    cur,
    prep: 0,
    runs: p.blocks.map((b) => ({ name: b.name, weeks: b.weeks || 1 })),
    bars: Array.from({ length: N }, (_, i) => {
      const { b } = blockAt(p, i + 1);
      return { n: i + 1, block: b.name, top: { Squat: top(b, 'Squat'), Bench: top(b, 'Bench press'), Deadlift: top(b, 'Deadlift') } };
    }),
    weekDays: (i) => {
      const { b, bi } = blockAt(p, i + 1);
      const days = p.days.filter((d) => (b.days[d.k] || []).length);
      const isD = (d) => done.has(`${d.k}|${i + 1}`);
      return {
        n: i + 1,
        bi,
        block: b.name,
        deload: false,
        done: days.filter(isD).length,
        total: days.length,
        days: days.map((d) => ({
          k: d.k,
          di: p.days.indexOf(d),
          dow: null,
          name: d.n,
          status: isD(d) ? 'done' : i === cur && d.k === next ? 'next' : null,
          line: b.days[d.k].map((e) => liftLine(e, mode)).join(' · '),
        })),
      };
    },
  };
}
