// Kinbar's plans (PRD section 5; wireframes 01-04, 08, 32; setup render bento-home/setup-flow.png).
//   buildMeetPlan   a meet plan peaking back from the meet date
//   buildBlockPlan  off-season: Hypertrophy, Strength, Peak & test blocks, then it repeats
//   moveMeet / editPlan / stayOnSchedule   the plan changes the rules in rules.js check
//   toProgram       a plan as a Program Builder 2.0 program, so the coach runs it as is
// Plan shape: see the header of src/plan/rules.js. __tests__/plan-meet.test.js sweeps every
// distance, weekday and days-a-week through those rules.
//
// Numbers (Nheil 2026-12-19 coaching review): main lifts by % of the steady estimated max.
// Heavy squat and deadlift days sit at least 48 h apart; the other lower days stay light
// (4+ reps, under 80 %), so they never count as heavy. The last peak week has the last heavy
// single, 7-10 days out; the meet week only practises the opener.
import { eachOf } from '../program/each';
import { addDays, mondayOf, weeksOut } from './rules';

const copy = (o) => JSON.parse(JSON.stringify(o));
const r25 = (v) => Math.round(v / 2.5) * 2.5;

export const BLOCK_NAMES = { hyp: 'Hypertrophy', vol: 'Volume', str: 'Strength', peak: 'Peak', taper: 'Taper', test: 'Peak & test', rec: 'Recovery' };
const PHASE = { hyp: 'off', vol: 'build', str: 'build', peak: 'peak', taper: 'taper', test: 'peak' };

// [sets, reps, % of max] for a week wi (0-based) of a block, per role. null = left out.
const PRESC = {
  hyp: { heavy: (i) => [4, '6', Math.min(70 + 2.5 * i, 77.5)], light: () => [3, '8', 62.5], var: () => [3, '8', 57.5] },
  vol: { heavy: (i) => [4, '5', Math.min(72.5 + 2.5 * i, 77.5)], light: () => [3, '6', 65], var: () => [3, '6', 60] },
  str: { heavy: (i) => [4, '3', Math.min(80 + 2.5 * i, 87.5)], light: () => [3, '5', 70], var: () => [3, '5', 62.5] },
  peak: { heavy: (i) => [3, '2', Math.min(87.5 + 2.5 * i, 90)], light: () => [3, '4', 70], var: () => [3, '4', 65] },
  last: { heavy: () => [2, '1', 92.5], light: () => [3, '4', 70], var: () => [3, '4', 65] },
  test: { heavy: () => [1, '1', 100], light: () => [2, '4', 65], var: () => null },
  taper: { heavy: () => [1, '1', 85], light: () => [2, '4', 60], var: () => null },
  // The first of 2 taper weeks (Advanced, wireframe 27): lighter, a little more work than meet week.
  taper1: { heavy: () => [2, '2', 80], light: () => [2, '4', 65], var: () => null },
};
// The week after a meet (wireframe 29): 3 easy sessions, comp lifts around 60 %, nothing hard.
// Its days have their own keys, so they never mix with the plan's normal days.
const easy = (n, sets, pct) => ({ n, slot: 'main', sets, reps: '5', pct, base: n });
const light = (n) => ({ n, slot: 'acc', sets: 2, reps: '10–12', rpe: 6 });
export const REC_DAYS = [
  ['R1', 'Easy squat + bench', 0, () => [easy('Squat', 3, 60), easy('Bench press', 3, 60), light('Back extension')]],
  ['R2', 'Easy deadlift', 2, () => [easy('Deadlift', 3, 60), light('Lat pulldown'), light('Hanging leg raise')]],
  ['R3', 'Easy bench + squat', 4, () => [easy('Bench press', 3, 60), easy('Squat', 2, 55), light('Face pull')]],
];
// n weeks of recovery; with 2, the first is the rest of the meet's own week, with no sessions.
const recWeeks = (m0, n) =>
  Array.from({ length: n }, (_, i) => {
    const start = addDays(m0, 7 * i);
    return { n: i + 1, start, phase: 'off', block: BLOCK_NAMES.rec, days: i < n - 1 ? [] : REC_DAYS.map((d) => ({ k: d[0], date: addDays(start, d[2]), lifts: d[3]() })) };
  });
const NOTE = { last: 'Last heavy single before the meet', taper: 'Opener practice: smooth and fast', test: 'Test day: work up to a new max' };

// Comp style (setup step 2) picks the variations.
export const DEFAULT_COMP = { squat: 'high', bench: 'medium', dl: 'conv' };
function variation(lift, kind, comp) {
  const late = kind === 'str' || kind === 'peak' || kind === 'last' || kind === 'test';
  if (lift === 'squat') return 'Pause squat';
  if (lift === 'bench') return kind === 'hyp' || kind === 'vol' ? 'Close-grip bench' : kind === 'str' ? 'Larsen press' : 'Spoto press';
  if ((comp || DEFAULT_COMP).dl === 'sumo') return late ? 'Pause deadlift' : 'Romanian deadlift';
  return late ? 'Deficit deadlift' : 'Romanian deadlift';
}
const COMP = { squat: 'Squat', bench: 'Bench press', dl: 'Deadlift' };

// Day templates: [key, name, Monday offset, lifts], lift = [lift, role] with role heavy |
// light | var. Heavy lower days: 3 days Mon/Wed, otherwise Tue/Thu.
const DAY_SETS = {
  3: [
    ['A', 'Heavy squat · bench', 0, [['squat', 'heavy'], ['bench', 'light']], 'lower'],
    ['B', 'Deadlift · bench variation', 2, [['dl', 'heavy'], ['bench', 'var']], 'pull'],
    ['C', 'Heavy bench · squat volume', 4, [['bench', 'heavy'], ['squat', 'light']], 'upper'],
  ],
  4: [
    ['A', 'Squat · bench volume', 0, [['squat', 'light'], ['bench', 'light']], 'lower'],
    ['B', 'Deadlift · bench variation', 1, [['dl', 'heavy'], ['bench', 'var']], 'pull'],
    ['C', 'Heavy squat · bench', 3, [['squat', 'heavy'], ['bench', 'light']], 'lower'],
    ['D', 'Heavy bench · deadlift variation', 5, [['bench', 'heavy'], ['dl', 'var']], 'upper'],
  ],
};
DAY_SETS[5] = [...DAY_SETS[4].slice(0, 2), ['E', 'Bench variation · upper', 2, [['bench', 'var']], 'upper'], ...DAY_SETS[4].slice(2)];
DAY_SETS[6] = [...DAY_SETS[5].slice(0, 4), ['F', 'Squat variation · upper', 4, [['squat', 'var']], 'upper'], DAY_SETS[5][4]];

const ACC = {
  lower: ['Leg curl', 'Back extension', 'Hanging leg raise'],
  pull: ['Lat pulldown', 'Barbell row', 'Hanging leg raise'],
  upper: ['Barbell row', 'Triceps pushdown', 'Face pull'],
};
// Session length (setup step 3) sets how many accessories a day gets.
export const accCount = (len) => (len >= 90 ? 3 : len >= 75 ? 2 : 1);

export const dayTemplates = (daysPerWeek) => DAY_SETS[Math.min(6, Math.max(3, daysPerWeek || 4))];

// Per lift (Nheil 2026-12-20: the Squat / Bench / Deadlift chart should differ a little):
// deadlift takes longest to recover, so its heavy work sits 2.5 % lower from Strength on, its
// last heavy single is 90 % (10-14 days out on most layouts) and meet week has no heavy pull;
// bench recovers fastest, so it peaks 2.5 % higher and practises a heavier opener.
function forLift(lift, kind, role, p) {
  if (!p || role !== 'heavy') return p;
  const [sets, reps, pct] = p;
  if (lift === 'dl') {
    if (kind === 'taper') return PRESC.taper.light();
    if (kind === 'last') return [2, '1', 90];
    if (kind === 'taper1') return [2, '2', 77.5];
    if (kind === 'str' || kind === 'peak') return [sets, reps, pct - 2.5];
  }
  if (lift === 'bench') {
    if (kind === 'taper') return [1, '1', 87.5];
    if (kind === 'peak') return [sets, reps, Math.min(pct + 2.5, 92.5)];
  }
  return p;
}

// Top single at RPE 8 (Advanced): on the heavy lift of Volume and Strength weeks, before the
// day's sets. Not in deloads; Peak has its own singles.
export const TOP_RPE = 8;

function dayLifts(tpl, kind, wi, { comp, len, deload, top }) {
  const out = [];
  for (const [lift, role] of tpl[3]) {
    const p = forLift(lift, kind, role, PRESC[kind][role](wi));
    if (!p) continue;
    let [sets, reps, pct] = p;
    if (deload) {
      sets = Math.max(2, Math.ceil(sets / 2));
      pct = r25(pct - 10);
    }
    const base = COMP[lift];
    const e = { n: role === 'var' ? variation(lift, kind, comp) : base, slot: role === 'var' ? 'second' : 'main', sets, reps, pct, base };
    if (role === 'heavy' && NOTE[kind]) e.note = NOTE[kind];
    if (top && role === 'heavy' && !deload && (kind === 'vol' || kind === 'str')) e.top = TOP_RPE;
    out.push(e);
  }
  const taper = kind === 'taper' || kind === 'taper1' || kind === 'test';
  const n = taper ? 1 : accCount(len);
  for (const a of ACC[tpl[4]].slice(0, n)) out.push({ n: a, slot: 'acc', sets: taper || deload ? 2 : 3, reps: '8–12', rpe: 7 });
  return out;
}

function makeWeek(n, ws, kind, wi, opts, { deload = false, until = null, off = false } = {}) {
  const days = dayTemplates(opts.daysPerWeek)
    .map((t) => ({ k: t[0], date: addDays(ws, t[2]), lifts: dayLifts(t, kind, wi, { ...opts, deload }) }))
    .filter((d) => !until || d.date < until)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const phaseKind = kind === 'last' ? 'peak' : kind === 'taper1' ? 'taper' : kind;
  return { n, start: ws, phase: off ? 'off' : PHASE[phaseKind], block: BLOCK_NAMES[phaseKind], ...(deload ? { deload: true } : {}), days };
}

// Week kinds for R weeks to the meet (meet week last): taper 1; peak 3 (everything before the
// taper when under 6); off-season first when over 16; the rest Volume then Strength.
// split: the off-season weeks alternate Hypertrophy and Strength blocks of about 4 weeks
// (wireframes 18 / 33). Plans made before build 18 keep one long Hypertrophy block.
export function meetKinds(R, split = true) {
  if (R <= 0) return [];
  const peak = R < 6 ? R - 1 : 3;
  const off = R > 16 ? R - 16 : 0;
  const build = R - 1 - peak - off;
  const vol = build >= 4 ? Math.ceil(build / 2) : 0;
  const ks = [];
  const run = (k, n, isOff) => {
    for (let i = 0; i < n; i++) ks.push({ k, wi: i, deload: k !== 'peak' && n >= 4 && i === n - 1, ...(isOff ? { off: true } : {}) });
  };
  const parts = split && off ? Math.max(1, Math.round(off / 4)) : off ? 1 : 0;
  for (let j = 0; j < parts; j++) run(j % 2 ? 'str' : 'hyp', Math.floor(off / parts) + (j < off % parts ? 1 : 0), true);
  run('vol', vol);
  run('str', build - vol);
  run('peak', peak);
  if (peak) ks[ks.length - 1].k = 'last';
  ks.push({ k: 'taper', wi: 0, deload: false });
  return ks;
}

// Your own block lengths (Advanced): seq = { list: [{ k, n, off? }], skip }, the blocks from the
// week you changed them through the meet. skip = weeks of the first one already done, so it
// carries on where it was. Counted back from the meet, so later changes keep them.
export function seqKinds(seq, R) {
  const ks = [];
  seq.list.filter((b) => b.n > 0).forEach(({ k, n, off }, j) => {
    const skip = j ? 0 : seq.skip || 0;
    for (let i = 0; i < n; i++) {
      const last = i === n - 1;
      const kind = k === 'peak' && last ? 'last' : k === 'taper' && !last ? 'taper1' : k;
      ks.push({ k: kind, wi: skip + i, deload: k !== 'peak' && k !== 'taper' && skip + n >= 4 && last, ...(off ? { off: true } : {}) });
    }
  });
  return ks.length >= R ? ks.slice(ks.length - R) : null;
}

const optsOf = (o) => ({ daysPerWeek: o.daysPerWeek, comp: o.comp || DEFAULT_COMP, len: o.len || 75, ...(o.top ? { top: true } : {}) });

export function buildMeetPlan(o, { from = 0, keep = [] } = {}) {
  const { start, meet } = o;
  const opts = optsOf(o);
  const N = weeksOut(start, meet);
  const m0 = mondayOf(start);
  const kinds = (o.seq && seqKinds(o.seq, N - from)) || meetKinds(N - from, o.split !== false);
  const weeks = [];
  for (let i = 0; i < N; i++) {
    if (i < from && keep[i]) {
      weeks.push(copy(keep[i]));
      continue;
    }
    const { k, wi, deload, off } = kinds[i - from];
    weeks.push(makeWeek(i + 1, addDays(m0, 7 * i), k, wi, opts, { deload, until: meet, off }));
  }
  return { kind: 'meet', start, meet, ...opts, weeks };
}

// Off-season (wireframe 32): Hypertrophy 5 wk (last a deload), Strength 4 wk (last a deload),
// Peak & test 3 wk (test day in the last). 12 weeks, then it starts over from your new maxes.
export const OFF_BLOCKS = [
  ['hyp', 5],
  ['str', 4],
  ['test', 3],
];
// The same blocks with your own lengths (Advanced): lens = { hyp, str, test }.
export const offBlocks = (lens) => OFF_BLOCKS.map(([k, n]) => [k, (lens && lens[k]) || n]);
// End block early (wireframes 36 → 14): o.next = { k, at } starts the blocks over from block k
// at plan week index at; the weeks before it stay as they were.
export function buildBlockPlan(o, { from = 0, keep = [] } = {}) {
  const opts = optsOf(o);
  const m0 = mondayOf(o.start);
  const weeks = [];
  if (o.rec) weeks.push(...recWeeks(m0, o.rec));
  const nx = o.next && OFF_BLOCKS.some(([k]) => k === o.next.k) ? o.next : null;
  const blocks = offBlocks(o.lens);
  let order = blocks;
  if (nx) {
    const i = OFF_BLOCKS.findIndex(([k]) => k === nx.k);
    order = [...blocks.slice(i), ...blocks.slice(0, i)];
    weeks.length = 0;
    const base = buildBlockPlan({ ...o, next: null }, { from, keep }).weeks;
    for (let i2 = 0; i2 < nx.at; i2++) weeks.push(i2 < from && keep[i2] ? copy(keep[i2]) : base[i2]);
  }
  for (const [k, n] of order) {
    for (let wi = 0; wi < n; wi++) {
      if (weeks.length < from && keep[weeks.length]) {
        weeks.push(copy(keep[weeks.length]));
        continue;
      }
      const kind = k === 'test' ? (wi === n - 1 ? 'test' : 'peak') : k;
      const w = makeWeek(weeks.length + 1, addDays(m0, 7 * weeks.length), kind, wi, opts, { deload: k !== 'test' && n >= 3 && wi === n - 1 });
      weeks.push({ ...w, phase: 'off', block: BLOCK_NAMES[k] });
    }
  }
  return { kind: 'off', start: o.start, ...opts, weeks };
}

// Moving the meet: weeks before today's week are done and stay; the rest is rebuilt.
export function moveMeet(plan, { today, meet }) {
  const from = Math.max(0, weeksOut(plan.start, today) - 1);
  return buildMeetPlan({ ...plan, meet }, { from, keep: plan.weeks });
}

// An edit (rules.editCells): Just today = this day; From now on = this day in this and later
// weeks; Everywhere = every day with the lift. Main and Second set edits stop at the end of
// the block. change: { sets } or { n } (a swap).
export function editPlan(plan, edit, change) {
  const p = copy(plan);
  const at = p.weeks.find((w) => w.n === edit.week);
  if (!at) return p;
  const capBlock = edit.kind === 'sets' && edit.slot !== 'acc';
  for (const w of p.weeks) {
    if (w.n < edit.week) continue;
    if (edit.scope === 'today' && w.n !== edit.week) continue;
    if (capBlock && edit.scope !== 'today' && w.block !== at.block) continue;
    for (const d of w.days) {
      if (edit.scope !== 'everywhere' && d.k !== edit.k) continue;
      for (const l of d.lifts) if (l.n === edit.lift) Object.assign(l, change);
    }
  }
  return p;
}

// 7+ days missed, "Stay on schedule": the weeks ahead and the meet stay; missed days are skipped.
export const stayOnSchedule = (plan) => copy(plan);

// ---------- the plan as a Program Builder 2.0 program (src/program/builder.js) ----------

// One block per plan week, so the coach's week count (w0, calendar weeks) walks the plan.
export function toProgram(plan) {
  const has = (k) => plan.weeks.some((w) => w.days.some((d) => d.k === k));
  const tpl = [...REC_DAYS.filter((d) => has(d[0])), ...dayTemplates(plan.daysPerWeek)];
  const blocks = plan.weeks.map((w) => ({
    name: w.block,
    weeks: 1,
    days: Object.fromEntries(
      tpl.map((t) => {
        const d = w.days.find((x) => x.k === t[0]);
        return [t[0], d ? d.lifts.map(toEx) : []];
      }),
    ),
  }));
  const p = {
    v: 2,
    name: plan.kind === 'meet' ? 'Meet plan' : 'Off-season',
    periodize: false,
    sched: 'rotation',
    kinbar: plan.kind,
    days: tpl.map((t) => ({ k: t[0], n: t[1], c: 0, ex: [] })),
    blocks,
  };
  for (const d of p.days) d.ex = ((blocks.find((b) => b.days[d.k].length) || blocks[0]).days[d.k] || []).map((e) => ({ n: e.n, sets: e.sets, reps: e.reps }));
  return p;
}
export function toEx(l) {
  const e = { n: l.n, sets: l.sets, reps: l.reps };
  if (l.kg > 0) e.kg = l.kg; // your own weight (edits.js)
  if (l.pct) Object.assign(e, { tgt: 'pct', pct: l.pct, base: l.base });
  else if (l.rpe) Object.assign(e, { tgt: 'rpe', rpe: l.rpe });
  if (l.note) e.note = l.note;
  if (l.top) e.top = l.top;
  if (eachOf(l)) e.each = l.each; // sets that differ (program/each.js)
  return e;
}

// The blocks of a plan in order, for the setup summary and plan screens: [{ name, weeks }].
export function blockRuns(plan) {
  const out = [];
  for (const w of plan.weeks) {
    const last = out[out.length - 1];
    if (last && last.name === w.block) last.weeks++;
    else out.push({ name: w.block, weeks: 1 });
  }
  return out;
}
