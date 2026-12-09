import { DAY_INK } from '../theme/tokens';
// Program tab logic (rebuild step S10). Ports the HTML app's program tab (progHeadHTML,
// progTimelineHTML, progWeekHTML, progEditorHTML and their click / input handlers) as
// plain functions over the copied coach. Every edit returns a profile patch to save.

import { startPlanPatch } from './plans';

// Blocks and days have no colours of their own any more (Nheil, 2026-12-09).
export const BLOCK_COLOR = ['', DAY_INK, DAY_INK, DAY_INK];
export const progTag = (wk) => (wk === 5 || wk === 10 ? 'deload' : wk === 15 ? 'test week' : '');
export const progNext = (wk) => ({ 4: 'Deload', 5: 'Strength block', 9: 'Deload', 10: 'Peak block', 14: 'Test week', 15: 'New cycle' })[wk] || '';
export const setsText = (x) => `${x.sets} × ${x.reps}${x.pct ? ' · ' + x.pct + '% of max' : x.rpe ? ' · RPE ' + x.rpe : ''}`;
// Builder 2.0 programs (src/program/builder.js). Inlined test to avoid an import cycle.
const isB2 = (p) => !!(p && p.v === 2 && !p.ppl && !p.periodize && Array.isArray(p.blocks) && p.blocks.length);

export const isPeriodized = (p) => !!(p.ppl || p.periodize);
export const nowWeek = (coach) => coach.wkOf(coach.curW());

// The plan for one day in one program week, without pain adjustments.
export function progRows(coach, p, d, wk) {
  if (isB2(p)) return coach.planFor(d.k, wk);
  if (p.ppl && coach.B1[d.k]) return coach.pplPlan(wk, d.k);
  if (p.periodize) return coach.periodize(d.ex || [], wk);
  return (d.ex || []).map((e) => ({ n: e.n, sets: e.sets, reps: e.reps, rpe: null }));
}
const progDone = (coach, k, W) =>
  Object.values(coach.__data().sessions).find((d) => d.s === k && coach.sW(d) === W && d.live !== true && d.ex && Object.keys(d.ex).length);
const progActive = (coach, p, wk) => (wk === 15 && isPeriodized(p) ? p.days.filter((d) => progRows(coach, p, d, 15).length) : p.days);
const progWeekDone = (coach, wk, now) => {
  const W = coach.curW() - (now - wk);
  return W >= 1 && coach.weekDone(W);
};

// Top card: plan name, and for 15-week plans the week, block, progress and what's next.
export function headModel(coach) {
  const p = coach.prog();
  const name = p.name.replace(/ · 15-week blocks/, '');
  if (isB2(p)) {
    const now = nowWeek(coach);
    const total = p.blocks.reduce((a, b) => a + (b.weeks || 1), 0);
    let w = now;
    let b = p.blocks[0];
    for (const x of p.blocks) {
      if (w <= (x.weeks || 1)) { b = x; break; }
      w -= x.weeks || 1;
    }
    return {
      per: false,
      b2: true,
      name,
      meta: `${p.days.length} day${p.days.length === 1 ? '' : 's'} · ${p.sched === 'weekdays' ? 'weekday schedule' : 'rotation'} · ${total}-week cycle`,
      week: total > 1 ? `Week ${now} of ${total} · ${b.name}${(b.weeks || 1) > 1 ? `, week ${w} of ${b.weeks}` : ''}` : '',
    };
  }
  if (!isPeriodized(p)) return { per: false, name, meta: `${p.days.length} day${p.days.length === 1 ? '' : 's'} a week · same sets and reps every week` };
  const now = nowWeek(coach);
  const W = coach.curW();
  const act = progActive(coach, p, now);
  const done = act.filter((d) => progDone(coach, d.k, W)).length;
  const frac = Math.max(0, Math.min(1, (now - 1 + done / (act.length || 1)) / 15));
  const b = coach.blk(now);
  const nb = now < 5 ? { w: 5, t: 'Deload' } : now < 6 ? { w: 6, t: 'Strength block' } : now < 10 ? { w: 10, t: 'Deload' } : now < 11 ? { w: 11, t: 'Peak block' } : now < 15 ? { w: 15, t: 'Test week' } : { w: 16, t: 'New cycle' };
  const left = nb.w - now;
  return {
    per: true,
    name,
    now,
    pct: Math.round(frac * 100),
    color: BLOCK_COLOR[b],
    eyebrow: `${coach.BNAME[b]} block${progTag(now) ? ' · ' + progTag(now) : ''}`,
    meta: `${done} of ${act.length} workout${act.length === 1 ? '' : 's'} done this week`,
    next: `${nb.t} ${left === 1 ? 'next week' : 'in ' + left + ' weeks'}`,
    nextColor: BLOCK_COLOR[coach.blk(nb.w > 15 ? 1 : nb.w)],
  };
}

// 15 week buttons in three blocks.
export function timelineModel(coach, N) {
  const now = nowWeek(coach);
  return [1, 2, 3].map((b) => ({
    b,
    name: coach.BNAME[b],
    color: BLOCK_COLOR[b],
    weeks: Array.from({ length: 5 }, (_, i) => {
      const w = b * 5 - 4 + i;
      const tag = progTag(w);
      const ok = w < now && progWeekDone(coach, w, now);
      return {
        w,
        now: w === now,
        past: w < now,
        sel: w === N,
        sub: tag === 'deload' ? 'Deload' : tag ? 'Test' : w === now ? 'Now' : ok ? '✓' : '',
        label: `Week ${w}, ${coach.BNAME[b]}${tag ? ' ' + tag : ''}${w === now ? ', this week' : ok ? ', completed' : ''}`,
      };
    }),
  }));
}

// What changes from this week to next for one exercise: sets, reps, RPE, or dropped.
export function changeChips(x, nx) {
  if (!nx) return [];
  const y = nx.find((z) => z.n === x.n);
  const o = [];
  if (!y) o.push({ dir: 'out', text: 'Not in next week' });
  else {
    if (+x.sets !== +y.sets) o.push({ dir: +y.sets > +x.sets ? 'up' : 'dn', text: `Sets ${x.sets} → ${y.sets}` });
    if (String(x.reps) !== String(y.reps)) o.push({ dir: '', text: `Reps ${x.reps} → ${y.reps}` });
    if (x.rpe && y.rpe && x.rpe !== y.rpe) o.push({ dir: y.rpe > x.rpe ? 'up' : 'dn', text: `RPE ${x.rpe} → ${y.rpe}` });
    if (x.pct && y.pct && x.pct !== y.pct) o.push({ dir: y.pct > x.pct ? 'up' : 'dn', text: `${x.pct}% → ${y.pct}%` });
  }
  return o;
}

// One program week N, day by day.
export function weekViewModel(coach, N) {
  const p = coach.prog();
  const per = isPeriodized(p);
  const now = nowWeek(coach);
  const W = coach.curW();
  if (isB2(p)) {
    const total = p.blocks.reduce((a, b) => a + (b.weeks || 1), 0);
    const nxN = (now % total) + 1;
    return {
      per: false,
      N: now,
      title: total > 1 ? `Week ${now} of ${total}` : 'Your week',
      tag: `${p.days.length} day${p.days.length === 1 ? '' : 's'}`,
      banner: null,
      days: p.days.map((d, di) => {
        const rows = progRows(coach, p, d, now);
        const nx = total > 1 ? progRows(coach, p, d, nxN) : null;
        const sets = rows.reduce((a, x) => a + (+x.sets || 0), 0);
        const done = rows.length && progDone(coach, d.k, W);
        return {
          di,
          k: d.k,
          name: d.n,
          color: DAY_INK,
          meta: done ? 'Done ✓' : rows.length ? `${rows.length} lift${rows.length === 1 ? '' : 's'} · ${sets} sets` : 'Rest this week',
          done: !!done,
          empty: rows.length ? '' : 'No exercises this week. Add some in the Builder below.',
          rows: rows.map((x, ei) => ({ ei, x, text: setsText(x), chips: changeChips(x, nx) })),
          newNext: nx ? nx.filter((y) => !rows.some((x) => x.n === y.n)).map((y) => y.n) : [],
        };
      }),
    };
  }
  if (!per) N = 1;
  const nxW = N === 15 ? 1 : N + 1;
  const b = coach.blk(N);
  const t = progTag(N);
  const rel = N === now ? 'This week' : N === now + 1 ? 'Next week' : N > now ? `In ${N - now} weeks` : N === now - 1 ? 'Last week' : `${now - N} weeks ago`;
  return {
    per,
    N,
    title: per ? `Week ${N} · ${coach.BNAME[b]}${t ? ' ' + t : ''}` : 'Your week',
    tag: per ? rel : `${p.days.length} day${p.days.length === 1 ? '' : 's'}`,
    banner: per && progNext(N) ? { text: `Next week: ${progNext(N)}`, color: BLOCK_COLOR[coach.blk(nxW)] } : null,
    days: p.days.map((d, di) => {
      const rows = progRows(coach, p, d, N);
      const nx = per ? progRows(coach, p, d, nxW) : null;
      const sets = rows.reduce((a, x) => a + (+x.sets || 0), 0);
      const done = per && N === now && rows.length && progDone(coach, d.k, W);
      const testRest = per && N === 15 && !rows.length && (d.ex || []).length;
      return {
        di,
        k: d.k,
        name: d.n,
        color: DAY_INK,
        meta: done ? 'Done ✓' : testRest ? 'No lifting' : `${rows.length} lift${rows.length === 1 ? '' : 's'} · ${sets} sets`,
        done: !!done,
        empty: rows.length ? '' : testRest ? 'Test week: no lifting on this day. Do light cardio or technique work.' : 'No exercises yet. Add some below.',
        rows: rows.map((x, ei) => ({ ei, x, text: setsText(x), chips: changeChips(x, nx) })),
        newNext: nx ? nx.filter((y) => !rows.some((x) => x.n === y.n)).map((y) => y.n) : [],
      };
    }),
  };
}

// The HTML app's editProg: edit a deep copy; the built-in PPL plan turns into a custom
// copy with your swaps written in (as before, so swaps are kept).
export function editProgram(coach, fn) {
  const p = JSON.parse(JSON.stringify(coach.prog()));
  if (p.ppl) {
    const sw = coach.swaps();
    p.days.forEach((d) => (d.ex || []).forEach((e) => {
      const key = d.k + '|' + e.n;
      if (sw[key]) e.n = sw[key];
    }));
    p.ppl = false;
    p.name = 'Push Pull Legs (custom) · 15-week blocks';
    fn(p);
    return { program: p, swaps: {} };
  }
  fn(p);
  return { program: p };
}

// Swap row ei of day di (as shown in week N) to name, or back to the original.
export function programSwapPatch(coach, di, x, ei, name) {
  const p = coach.prog();
  const d = p.days[di];
  if (!d || !x) return null;
  const base = x.orig || x.n;
  if (p.ppl && coach.B1[d.k]) {
    const sw = { ...coach.swaps() };
    const key = d.k + '|' + base;
    if (name !== base) sw[key] = name;
    else delete sw[key];
    return { swaps: sw };
  }
  if (!name) return null;
  return editProgram(coach, (q) => {
    const a = q.days[di].ex;
    const z = a[ei] && a[ei].n === x.n ? a[ei] : a.find((o) => o.n === x.n);
    if (z) z.n = name;
  });
}

// Editor: the days with your swaps shown in the names (PPL plan).
export function editorDays(coach) {
  const p = coach.prog();
  const sw = coach.swaps();
  return p.days.map((d) => ({ ...d, ex: (d.ex || []).map((e) => ({ ...e, n: (p.ppl && sw[d.k + '|' + e.n]) || e.n })) }));
}

// Editor changes, with the HTML app's input rules.
export const edits = {
  dayName: (coach, di, v) => {
    v = String(v).trim().slice(0, 30);
    return v ? editProgram(coach, (p) => { p.days[di].n = v; }) : null;
  },
  field: (coach, di, ei, f, v) => {
    v = String(v).trim();
    if (f === 'n') return v ? editProgram(coach, (p) => { p.days[di].ex[ei].n = v.slice(0, 60); }) : null;
    if (f === 'sets') {
      const n = parseInt(v, 10);
      return n > 0 ? editProgram(coach, (p) => { p.days[di].ex[ei].sets = Math.min(10, n); }) : null;
    }
    return /\d/.test(v) ? editProgram(coach, (p) => { p.days[di].ex[ei].reps = v.slice(0, 12); }) : null;
  },
  move: (coach, di, ei, dir) =>
    editProgram(coach, (p) => {
      const a = p.days[di] && p.days[di].ex;
      const j = ei + dir;
      if (a && j >= 0 && j < a.length) [a[ei], a[j]] = [a[j], a[ei]];
    }),
  removeEx: (coach, di, ei) => editProgram(coach, (p) => { p.days[di].ex.splice(ei, 1); }),
  addEx: (coach, di, n = 'New exercise') => editProgram(coach, (p) => { p.days[di].ex.push({ n: String(n).slice(0, 60), sets: 3, reps: '8–12' }); }),
  removeDay: (coach, di) => editProgram(coach, (p) => { p.days.splice(di, 1); }),
  addDay: (coach) =>
    editProgram(coach, (p) => {
      p.days.push({ k: coach.newKey(), n: 'Day ' + (p.days.length + 1), c: coach.COLORS[p.days.length % coach.COLORS.length], ex: [] });
    }),
};

// Switch to a preset (Settings in the HTML app): new program, swaps cleared, dates kept.
export function presetList(coach) {
  return Object.entries(coach.PRESETS).map(([id, p]) => ({ id, name: p.name, blurb: p.blurb, color: DAY_INK }));
}
// 2026-12-04: the new plan starts at week 1 and the old one is paused (src/program/plans.js).
export function switchPatch(coach, id) {
  return startPlanPatch(coach, coach.fromPreset(id), {});
}

// Rename the plan or a day. Only the name changes: the plan keeps its type (the 15-week PPL
// plan stays the PPL plan) and everything else, so renaming never changes your workouts.
export function renamePlanPatch(coach, v) {
  v = String(v).trim().slice(0, 40);
  if (!v) return null;
  const p = JSON.parse(JSON.stringify(coach.prog()));
  p.name = v;
  return { program: p };
}
export function renameDayPatch(coach, di, v) {
  v = String(v).trim().slice(0, 30);
  const p = JSON.parse(JSON.stringify(coach.prog()));
  if (!v || !p.days[di]) return null;
  p.days[di].n = v;
  return { program: p };
}
