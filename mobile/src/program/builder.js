// Program Builder 2.0, part 1 (rebuild step S11): the data model, the migration from
// today's custom programs, the coach hooks that run a Builder program, and the edits.
//
// Saved shape: profile.program keeps every field it has today (name, preset, periodize,
// days[{k, n, c, ex}]) and gains, only once the lifter edits it in the Builder:
//   v: 2
//   sched: 'rotation' | 'weekdays'        rotation = next day not done this week (as today)
//   days[i].wd: [0..6]                    weekdays for that day (0 = Sunday), weekdays mode
//   blocks: [{ name, weeks, days: { [dayKey]: [ex, ...] } }]
// and each exercise in a block is today's { n, sets, reps } plus optional
//   tgt: 'rpe' | 'pct'   rpe: 5–10   pct: 30–100 (% of your best estimated max)
//   rest: seconds        note: text
//   prog: 'coach' (Kinbar's RPE coaching, default) | 'range' (add weight once every set hits
//         the top of the rep range) | 'inc' (add `inc` every week) | 'wave' (% of max per week,
//         `wave: [70, 75, 80]`, repeating)
//   inc: weight step (lb or kg)
// days[].ex is always rewritten from the first block, so anything that reads the old shape
// (the HTML app's code, older builds) still sees a valid program. Nothing is renamed or removed.

import { editProgram } from './logic';
import { eachOf } from './each';
import { weightFor } from '../coach/rpeChart';
import { CONFIRM_SETS, confirms, jumpOn, liteBest, counts, sessionBest, steadyMax } from '../coach/maxes';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const copy = (o) => JSON.parse(JSON.stringify(o));
const num = (v) => {
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
};

export const PROGS = [
  { id: 'coach', label: 'Kinbar coach', hint: 'Next weight from how hard your last sets felt (RPE).' },
  { id: 'range', label: 'Rep range', hint: 'Same weight until every set hits the top of the range, then add a step.' },
  { id: 'inc', label: 'Weekly add', hint: 'Add a fixed step to last time’s weight every week.' },
  { id: 'wave', label: '% waves', hint: 'Week-by-week % of your best estimated max, e.g. 70, 75, 80.' },
];
export const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// A Builder program: v2, and not on the built-in 15-week periodization.
export const isBuilder = (p) => !!(p && p.v === 2 && !p.ppl && !p.periodize && Array.isArray(p.blocks) && p.blocks.length);
// Programs the Builder can open: everything except the 15-week periodized plans.
export const canBuild = (p) => !!(p && !p.ppl && !p.periodize);

// Migration: today's custom program → Builder 2.0, losslessly. One block of one week that
// repeats, so the workouts stay exactly what they were. Already-v2 programs pass through.
export function toV2(p0) {
  const p = copy(p0);
  if (isBuilder(p)) return p;
  p.v = 2;
  p.periodize = false;
  delete p.ppl;
  p.sched = p.sched === 'weekdays' ? 'weekdays' : 'rotation';
  const days = {};
  for (const d of p.days || []) days[d.k] = (d.ex || []).map((e) => ({ n: e.n, sets: e.sets, reps: e.reps }));
  p.blocks = [{ name: 'Block 1', weeks: 1, days }];
  return p;
}

// Keep days[].ex = the first block's exercises in today's { n, sets, reps } shape.
export function compile(p) {
  const b = p.blocks[0];
  for (const d of p.days) d.ex = ((b && b.days[d.k]) || []).map((e) => ({ n: e.n, sets: e.sets, reps: e.reps }));
  return p;
}

export const totalWeeks = (p) => (p.blocks || []).reduce((a, b) => a + (b.weeks || 1), 0) || 1;

// Week wk (1-based, within the cycle) → { bi, b, wi } (block index, block, week in block 1-based).
export function blockAt(p, wk) {
  let w = ((wk - 1) % totalWeeks(p)) + 1;
  for (let bi = 0; bi < p.blocks.length; bi++) {
    const b = p.blocks[bi];
    const n = b.weeks || 1;
    if (w <= n) return { bi, b, wi: w };
    w -= n;
  }
  return { bi: 0, b: p.blocks[0], wi: 1 };
}

// The % of max for week wi of a block (waves repeat), or the fixed pct.
export function pctFor(e, wi) {
  if (e.prog === 'wave' && Array.isArray(e.wave) && e.wave.length) return e.wave[(wi - 1) % e.wave.length];
  return e.tgt === 'pct' && e.pct > 0 ? e.pct : null;
}

// A block exercise as a coach plan entry ({ n, sets, reps, rpe, note } plus Builder fields).
export function planEntry(e, wi) {
  const pct = pctFor(e, wi);
  const x = { n: e.n, sets: e.sets, reps: e.reps, rpe: e.tgt === 'rpe' && e.rpe ? e.rpe : null };
  const notes = [];
  if (pct) {
    x.pct = pct;
    notes.push(`${pct}% of max`);
  }
  if (e.note) notes.push(e.note);
  if (notes.length) x.note = notes.join(' · ');
  if (e.rest > 0) x.rest = e.rest;
  if (e.prog && e.prog !== 'coach') x.prog = e.prog;
  if (e.inc > 0) x.inc = e.inc;
  if (e.base) x.base = e.base;
  if (e.top) x.top = e.top;
  if (e.kg > 0) x.kg = e.kg;
  // Sets that differ (each.js); a week's % from a wave goes for all of them.
  if (eachOf(e) && e.prog !== 'wave') x.each = e.each;
  return x;
}

// ---------- coach hooks (see scripts/sync-coach.js HOOKS); null = the HTML app's logic ----------

export const hooks = {
  // A plan's own week count (2026-12-04): w0 is the app week its week 1 fell on, so a new plan
  // starts at week 1 and a resumed one picks up where it was. Plans without w0 (all of the
  // HTML app's) count from the start date as before.
  wkOf: (p, W) => {
    const w0 = p && p.w0 > 0 ? p.w0 : 1;
    const mod = (n, m) => ((n % m) + m) % m;
    if (isBuilder(p)) return mod(W - w0, totalWeeks(p)) + 1;
    if (p && p.w0 > 0 && (p.ppl || p.periodize)) return mod(W - w0, 15) + 1;
    return null;
  },
  planFor: (p, k, wk) => {
    if (!isBuilder(p) || !p.days.some((d) => d.k === k)) return null;
    // Your own program, resumed mid-week: the days done before the pause are not asked again.
    if (p.did && p.did.wk === wk && p.did.ks.includes(k)) return [];
    const { b, wi } = blockAt(p, wk);
    return (b.days[k] || []).map((e) => (p.own ? { ...planEntry(e, wi), own: true } : planEntry(e, wi)));
  },
  // Weekdays: today's day if one is set for today, else the next set weekday's day.
  nextDay: (p, todayIso) => {
    if (!isBuilder(p) || p.sched !== 'weekdays') return null;
    const dow = new Date(todayIso + 'T00:00').getDay();
    for (let j = 0; j < 7; j++) {
      const d = p.days.find((x) => Array.isArray(x.wd) && x.wd.includes((dow + j) % 7));
      if (d) return d.k;
    }
    return null;
  },
};

// ---------- progression rules: the weight for today's sets ----------

// The weight step: the exercise's own, else the HTML app's "add weight" step.
export function stepFor(coach, x) {
  if (x.inc > 0) return x.inc;
  const kg = coach.unit() === 'kg';
  return coach.LOWER.test(x.n) ? (kg ? 5 : 10) : kg ? 2.5 : 5;
}

// Best estimated max for a lift, from every saved session.
export function bestMax(coach, name) {
  let b = 0;
  for (const d of Object.values(coach.__data().sessions || {})) if (d.ex && d.ex[name]) b = Math.max(b, coach.bestEst(d.ex[name]));
  return b;
}

// The max given in setup (profile.maxes: { Squat, Bench, Deadlift }, in the app's unit).
const seedIn = (maxes, name) => {
  const key = /squat/i.test(name) ? 'Squat' : /bench/i.test(name) ? 'Bench' : /deadlift/i.test(name) ? 'Deadlift' : null;
  return (key && +(maxes || {})[key]) || 0;
};
export const seedMax = (coach, name) => seedIn((coach.__data().profile || {}).maxes, name);

// Giving new maxes (setup again, a meet result, "Use these maxes") starts them over from that day.
// profile.maxLog keeps the ones before: [{ at, maxes, src }], oldest first, so your progress since
// the start doesn't. The patch to save along with the new maxes; at: the day they count from.
export function keepMaxes(pr, at) {
  const old = maxSince(pr);
  const log = (pr.maxLog || []).filter((x) => x.at < at);
  if (old && old < at && Object.values(pr.maxes || {}).some((v) => +v > 0) && !log.some((x) => x.at === old)) log.push({ at: old, maxes: { ...pr.maxes }, src: pr.maxSrc || 'tested' });
  return log.length || pr.maxLog ? { maxLog: log } : {};
}
// Every max given for a lift, oldest first, each good until the next one:
// [{ at, until, seed, guess, meet }]. meet: it was lifted on the platform, not typed.
export function maxTimes(coach, name) {
  const pr = coach.__data().profile || {};
  const now = maxSince(pr);
  const all = [...(pr.maxLog || []).filter((x) => x.at < now), { at: now, maxes: pr.maxes, src: pr.maxSrc }];
  const met = new Set((pr.meets || []).filter((m) => m.was).map((m) => m.date));
  return all
    .map((x, i) => ({ at: x.at, until: i + 1 < all.length ? all[i + 1].at : '', seed: seedIn(x.maxes, name), guess: x.src === 'est', meet: met.has(x.at) }))
    .filter((x) => x.seed > 0);
}

// The max a plan's % sets are taken from (Kinbar's plans, Nheil 2026-12-21: a light 6-rep
// set logged without an RPE used to count as a max effort and cut the rest of the day's
// weights). It starts from the setup max and moves like the steady max (maxes.js: at most
// 2.5 % a session). Only sets of 1-6 reps logged at RPE 7+ count, so an easy session leaves
// it alone, and only sessions before today, so weights never shift during a workout.
// Every session since that max was given counts: reading just the last few would lose the
// progress made before them.
// Workouts imported from another app don't count here: importing in the middle of a plan
// leaves its weights alone until you choose "Use these maxes". upTo: the max as it stood
// after that day (Home), instead of before today.
export function planMax(coach, name, todaySets, lite, upTo) {
  const seed = seedMax(coach, name);
  if (!seed) return bestMax(coach, name);
  const pr = coach.__data().profile || {};
  const today = coach.iso(coach.today());
  const ss = maxSessions(coach, name, upTo);
  const best = (sets) => sessionBest((sets || []).filter((x) => +x.e > 0 && counts(x)));
  const m = steadyMax(
    [seed, ...ss.map((d) => liteBest(d, name, best(d.ex[name]))), lite ? { v: best(todaySets), lite: true } : best(todaySets)],
    [0, ...ss.map((d) => jumpOn(pr, d.date)), jumpOn(pr, today)],
  );
  // A guessed max can drop from one heavy set, but only goes up once it is confirmed.
  const c = maxCheck(coach, name, todaySets, upTo);
  return c && !c.ok ? Math.min(seed, m) : m;
}

// The same max as planMax, after every session logged here, oldest first: [{ id, date, v, ok }].
// ok: not a guess (any more). time: one of maxTimes, for maxes from before the ones in use.
// Home and the lift pages draw it. Null without a setup max.
export function maxSeries(coach, name, time) {
  const seed = time ? time.seed : seedMax(coach, name);
  if (!seed) return null;
  const data = coach.__data();
  const pr = data.profile || {};
  const ids = new Map(Object.entries(data.sessions || {}).map(([id, d]) => [d, id]));
  const ss = maxSessions(coach, name, coach.iso(coach.today()), time);
  const bests = [seed, ...ss.map((d) => liteBest(d, name, sessionBest((d.ex[name] || []).filter((x) => +x.e > 0 && counts(x)))))];
  const ups = [0, ...ss.map((d) => jumpOn(pr, d.date))];
  const guess = time ? time.guess : pr.maxSrc === 'est';
  let proof = 0;
  return ss.map((d, i) => {
    if (!(d.lite && d.lite.includes(name))) proof += d.ex[name].filter(confirms).length;
    const m = steadyMax(bests.slice(0, i + 2), ups.slice(0, i + 2));
    const ok = !guess || proof >= CONFIRM_SETS;
    return { id: ids.get(d), date: d.date, v: ok ? m : Math.min(seed, m), ok };
  });
}

// The sessions logged here with a lift since its max was given, oldest first.
function maxSessions(coach, name, upTo, time) {
  const today = coach.iso(coach.today());
  const since = time ? time.at : maxSince(coach.__data().profile || {});
  const until = time && time.until;
  return Object.values(coach.__data().sessions || {})
    .filter((d) => d && !d.live && !d.src && (upTo ? d.date <= upTo : d.date < today) && d.date >= since && (!until || d.date < until) && d.ex && (d.ex[name] || []).length)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.updated || 0) - (b.updated || 0)));
}

// A guessed setup max (wireframe 21): { n: heavy sets so far, of, ok: confirmed }. null when
// the max was tested or there is none. Sets left out of maxes (a deload, a rough day) don't count.
export function maxCheck(coach, name, todaySets, upTo) {
  const pr = coach.__data().profile || {};
  if (pr.maxSrc !== 'est' || !seedMax(coach, name)) return null;
  const sets = maxSessions(coach, name, upTo).filter((d) => !(d.lite && d.lite.includes(name))).flatMap((d) => d.ex[name]);
  const n = Math.min(CONFIRM_SETS, [...sets, ...(todaySets || [])].filter(confirms).length);
  return { n, of: CONFIRM_SETS, ok: n >= CONFIRM_SETS };
}

// The same count right after one workout, for its summary: { n, ok, before: confirmed already }.
export function maxProof(coach, name, id) {
  const data = coach.__data();
  const me = data.sessions[id];
  if ((data.profile || {}).maxSrc !== 'est' || !seedMax(coach, name)) return { n: CONFIRM_SETS, ok: true, before: true };
  let n = 0;
  let before = null;
  for (const d of maxSessions(coach, name, me.date)) {
    if (d === me) before = n;
    if (!(d.lite && d.lite.includes(name))) n += d.ex[name].filter(confirms).length;
    if (d === me) break;
  }
  return { n: Math.min(CONFIRM_SETS, n), ok: n >= CONFIRM_SETS, before: (before == null ? n : before) >= CONFIRM_SETS };
}

// The day the setup max was given: profile.maxAt, else the first start of this plan.
export function maxSince(pr) {
  if (pr.maxAt) return pr.maxAt;
  let s = pr.plan;
  while (s && s.prev) s = s.prev;
  return (s && s.start) || '';
}

const COMP_LIFT = /^(squat|bench press|deadlift)$/i;
// { w, why } for exercises whose rule sets the weight, else null (Kinbar coach / RPE).
export function ruleWeight(coach, x, last) {
  const u = coach.unit();
  // A weight you set on an accessory (Edit a day). After a kg/lb switch it lands on a real plate.
  if (x.kg > 0) return { w: Math.abs(x.kg * 4 - Math.round(x.kg * 4)) < 0.02 ? Math.round(x.kg * 4) / 4 : coach.roundW(x.kg, x.n), why: 'the weight you set' };
  if (x.pct > 0) {
    // Kinbar's plans (src/plan/meet.js): a variation's % is of its comp lift (base), and
    // before any logged sets the max is the one given in setup (profile.maxes).
    const m = planMax(coach, x.base || x.n);
    if (!m) return null;
    return { w: coach.roundW((m * x.pct) / 100, x.n), why: `${x.pct}% of your ${seedMax(coach, x.base || x.n) ? '' : 'best '}estimated max (${Math.round(m)} ${u})`, ...(x.top ? { top: coach.roundW(weightFor(m, 1, x.top), x.n) } : {}) };
  }
  // Your own program, a comp lift with an RPE target and nothing logged yet: from your max.
  if (x.own && x.rpe && !x.prog && !(last && last.sets && last.sets.length) && COMP_LIFT.test(x.n)) {
    const m = planMax(coach, x.n);
    const w = m && weightFor(m, coach.repsFor(x, 0), x.rpe);
    return w ? { w: coach.roundW(w, x.n), why: `RPE ${x.rpe} from your estimated max (${Math.round(m)} ${u})` } : null;
  }
  const top = last && last.sets && last.sets.length ? Math.max(...last.sets.map((s) => +s.w || 0)) : 0;
  if (!top) return null;
  const st = stepFor(coach, x);
  if (x.prog === 'inc') return { w: coach.roundW(top + st, x.n), why: `last time ${top} ${u} + ${st} ${u} weekly step` };
  if (x.prog === 'range') {
    const tr = coach.topRep(x.reps);
    const hit = tr && last.sets.length >= x.sets && last.sets.every((q) => +q.r >= tr);
    return hit
      ? { w: coach.roundW(top + st, x.n), why: `every set hit ${tr} reps last time: + ${st} ${u}` }
      : { w: top, why: `same as last time until every set hits ${tr || 'the top of the range'}` };
  }
  return null;
}

// ---------- editor model and edits (each returns a profile patch, or null for no change) ----------

// What the Builder shows: the program as v2 (migrated in memory, nothing saved yet).
// The PPL plan opens with your swaps written into the names (as the old editor does).
const source = (coach) => (coach.prog().ppl ? editProgram(coach, () => {}).program : coach.prog());

export function builderModel(coach, bi = 0) {
  const p = toV2(source(coach));
  const i = clamp(bi, 0, p.blocks.length - 1);
  const b = p.blocks[i];
  return {
    p,
    bi: i,
    sched: p.sched,
    total: totalWeeks(p),
    blocks: p.blocks.map((x, j) => ({ name: x.name, weeks: x.weeks || 1, i: j })),
    block: b,
    days: p.days.map((d, di) => ({ di, k: d.k, n: d.n, c: d.c, wd: d.wd || [], ex: (b.days[d.k] || []).map((e) => ({ ...e })) })),
  };
}

export function editV2(coach, fn) {
  const p = toV2(source(coach));
  if (fn(p) === false) return null;
  compile(p);
  return { program: p, ...(coach.prog().ppl ? { swaps: {} } : {}) };
}

const exAt = (p, bi, di, ei) => {
  const b = p.blocks[bi];
  const d = p.days[di];
  return b && d && b.days[d.k] ? b.days[d.k][ei] : null;
};

export const build = {
  sched: (coach, v) => editV2(coach, (p) => {
    if (v !== 'rotation' && v !== 'weekdays') return false;
    p.sched = v;
  }),
  toggleWd: (coach, di, wd) => editV2(coach, (p) => {
    const d = p.days[di];
    if (!d || !(wd >= 0 && wd <= 6)) return false;
    // One day per weekday: taking a weekday moves it off any other day.
    const on = !(d.wd || []).includes(wd);
    for (const x of p.days) x.wd = (x.wd || []).filter((w) => w !== wd);
    if (on) d.wd = [...d.wd, wd].sort();
  }),
  dayName: (coach, di, v) => {
    v = String(v).trim().slice(0, 30);
    return v ? editV2(coach, (p) => { p.days[di].n = v; }) : null;
  },
  addDay: (coach) => editV2(coach, (p) => {
    const k = coach.newKey();
    p.days.push({ k, n: 'Day ' + (p.days.length + 1), c: coach.COLORS[p.days.length % coach.COLORS.length], ex: [] });
    for (const b of p.blocks) b.days[k] = [];
  }),
  removeDay: (coach, di) => editV2(coach, (p) => {
    const d = p.days[di];
    if (!d) return false;
    p.days.splice(di, 1);
    for (const b of p.blocks) delete b.days[d.k];
  }),
  // A new block starts as a copy of the last one, which is what most programs do next.
  addBlock: (coach) => editV2(coach, (p) => {
    if (p.blocks.length >= 12) return false;
    const last = p.blocks[p.blocks.length - 1];
    p.blocks.push({ name: 'Block ' + (p.blocks.length + 1), weeks: last.weeks || 1, days: copy(last.days) });
  }),
  removeBlock: (coach, bi) => editV2(coach, (p) => {
    if (p.blocks.length < 2 || !p.blocks[bi]) return false;
    p.blocks.splice(bi, 1);
  }),
  blockName: (coach, bi, v) => {
    v = String(v).trim().slice(0, 30);
    return v ? editV2(coach, (p) => { p.blocks[bi].name = v; }) : null;
  },
  blockWeeks: (coach, bi, delta) => editV2(coach, (p) => {
    const b = p.blocks[bi];
    if (!b) return false;
    const n = clamp((b.weeks || 1) + delta, 1, 16);
    if (n === (b.weeks || 1)) return false;
    b.weeks = n;
  }),
  addEx: (coach, bi, di, n = 'New exercise') => editV2(coach, (p) => {
    const d = p.days[di];
    if (!d || !p.blocks[bi]) return false;
    (p.blocks[bi].days[d.k] = p.blocks[bi].days[d.k] || []).push({ n: String(n).slice(0, 60), sets: 3, reps: '8–12' });
  }),
  removeEx: (coach, bi, di, ei) => editV2(coach, (p) => {
    const a = p.blocks[bi] && p.days[di] && p.blocks[bi].days[p.days[di].k];
    if (!a || !a[ei]) return false;
    a.splice(ei, 1);
  }),
  move: (coach, bi, di, ei, dir) => editV2(coach, (p) => {
    const a = p.blocks[bi] && p.days[di] && p.blocks[bi].days[p.days[di].k];
    const j = ei + dir;
    if (!a || j < 0 || j >= a.length) return false;
    [a[ei], a[j]] = [a[j], a[ei]];
  }),
  // One field of one exercise, with input rules. Returns null when the value is not valid.
  field: (coach, bi, di, ei, f, v) => {
    const s = String(v == null ? '' : v).trim();
    const set = (fn) => editV2(coach, (p) => {
      const e = exAt(p, bi, di, ei);
      if (!e) return false;
      return fn(e);
    });
    switch (f) {
      case 'n':
        return s ? set((e) => { e.n = s.slice(0, 60); }) : null;
      case 'sets': {
        const n = parseInt(s, 10);
        return n > 0 ? set((e) => { e.sets = Math.min(10, n); }) : null;
      }
      case 'reps':
        return /\d/.test(s) ? set((e) => { e.reps = s.slice(0, 12); }) : null;
      case 'tgt':
        return s === 'rpe' || s === 'pct'
          ? set((e) => {
              e.tgt = s;
              if (s === 'rpe' && !e.rpe) e.rpe = 8;
              if (s === 'pct' && !e.pct) e.pct = 75;
            })
          : null;
      case 'rpe': {
        const n = num(s);
        return n >= 5 && n <= 10 ? set((e) => { e.rpe = Math.round(n * 2) / 2; e.tgt = 'rpe'; }) : null;
      }
      case 'pct': {
        const n = num(s);
        return n >= 30 && n <= 100 ? set((e) => { e.pct = Math.round(n); e.tgt = 'pct'; }) : null;
      }
      case 'rest': {
        if (s === '') return set((e) => { delete e.rest; });
        const n = parseInt(s, 10);
        return n >= 0 && n <= 900 ? set((e) => { if (n) e.rest = n; else delete e.rest; }) : null;
      }
      case 'note':
        return set((e) => { if (s) e.note = s.slice(0, 80); else delete e.note; });
      case 'prog':
        return PROGS.some((x) => x.id === s)
          ? set((e) => {
              if (s === 'coach') delete e.prog;
              else e.prog = s;
              if (s === 'wave' && !(Array.isArray(e.wave) && e.wave.length)) e.wave = [70, 75, 80];
            })
          : null;
      case 'inc': {
        if (s === '') return set((e) => { delete e.inc; });
        const n = num(s);
        return n > 0 && n <= 100 ? set((e) => { e.inc = n; }) : null;
      }
      case 'wave': {
        const a = s.split(/[^\d.]+/).filter(Boolean).map(Number).filter((n) => n >= 30 && n <= 100).map(Math.round).slice(0, 8);
        return a.length ? set((e) => { e.wave = a; }) : null;
      }
      default:
        return null;
    }
  },
};

// One-line summary of an exercise for the collapsed row: "3 × 8–12 · RPE 8 · 120 s rest".
export function exSummary(e, unit) {
  const bits = [`${e.sets} × ${e.reps}`];
  if (e.prog === 'wave' && e.wave) bits.push(e.wave.join('/') + '%');
  else if (e.tgt === 'pct' && e.pct) bits.push(`${e.pct}%`);
  else if (e.tgt === 'rpe' && e.rpe) bits.push(`RPE ${e.rpe}`);
  if (e.prog === 'range') bits.push('rep range');
  if (e.prog === 'inc') bits.push(`+${e.inc || 'step'}${e.inc ? ' ' + unit : ''}/wk`);
  if (e.rest) bits.push(`${e.rest} s rest`);
  return bits.join(' · ');
}

// Swap from the Program tab's week view: rename that lift in the block running this week.
export function builderSwapPatch(coach, di, ei, name) {
  const p = toV2(coach.prog());
  if (!name) return null;
  const { bi } = blockAt(p, coach.wkOf(coach.curW()));
  return build.field(coach, bi, di, ei, 'n', name);
}

// "Open in Program Builder" for a 15-week periodized plan: same days and lifts (your swaps
// written in), the automatic blocks turned off.
export const convertPatch = (coach) => editV2(coach, () => {});
