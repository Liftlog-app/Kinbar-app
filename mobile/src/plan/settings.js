// Plan settings (wireframes 26 / 36), Move date (09) and the plan switcher (34), in bento
// (renders bento-home/new-layouts.png: plansettings, rebuild). Every change rebuilds the weeks
// left from this week on; weeks before it stay as they were (rules.doneWeeksKept). The coach's
// week count (program.w0) is kept, so you stay in the same plan week.
import { BLOCK_NAMES, OFF_BLOCKS, blockRuns, offBlocks, toProgram } from './meet';
import { addDays, mondayOf, weeksOut } from './rules';
import { buildSpec, planOf } from './view';
import { nameOf, pausedPlans, plansModel } from '../program/plans';
import { isDone, isOwn, rawWeek } from '../program/own';
import { blockAt, totalWeeks } from '../program/builder';

const RECIPE = ['kind', 'start', 'meet', 'daysPerWeek', 'comp', 'len', 'next', 'edits', 'rec', 'after', 'split', 'gaps', 'top', 'seq', 'lens'];
const recipe = (s) => Object.fromEntries(RECIPE.filter((k) => s[k] != null).map((k) => [k, s[k]]));

// The plan week index changes take effect from (this week), or -1 once the plan has run out
// (an off-season plan past its 12 weeks, or a meet that's been): then it starts over today.
export function changeFrom(spec, today) {
  const N = buildSpec(spec).weeks.length;
  const raw = weeksOut(spec.start, today);
  return raw > N ? -1 : Math.max(0, raw - 1);
}

// The new recipe for a change ({ meet }, { daysPerWeek }, { len }, { comp }, { kind:'meet', meet },
// or End block early's { next: blockKey }: the blocks start over from that block this week).
export function changedSpec(spec, change, today) {
  const from = changeFrom(spec, today);
  const base = { ...recipe(spec), ...change };
  if (base.kind !== 'meet') delete base.meet;
  if (change.next) base.next = { k: change.next, at: Math.max(0, from) };
  else if (base.kind === 'meet' || from < 0) delete base.next;
  // A new meet date goes back to Kinbar's own block lengths.
  if (change.meet) {
    base.split = true;
    delete base.seq;
    delete base.lens;
  }
  // Turning the top single on or off keeps the blocks as they are.
  if ('top' in change) {
    if (!change.top) delete base.top;
    if (base.kind === 'meet' && from > 0 && !base.seq) base.seq = seqLeft(spec, from);
  }
  // Off-season lengths: this block carries on from where it started, then the rest follow.
  if (change.lens && from >= 0) {
    const plan = buildSpec(spec);
    const now = blockNow(spec, today);
    if (now.k) base.next = { k: now.k, at: Math.min(from, plan.weeks.length - 1) - (now.week - 1) };
  }
  if (from < 0) for (const f of ['rec', 'gaps']) delete base[f];
  // Day edits belong to a week and a day: a new week pattern or a fresh start clears them.
  if (from < 0 || (change.daysPerWeek && change.daysPerWeek !== spec.daysPerWeek)) delete base.edits;
  if (from < 0) return { ...base, start: today };
  if (from === 0) return base;
  return { ...base, prev: spec, from };
}

const KIND = { Hypertrophy: 'hyp', Volume: 'vol', Strength: 'str', Peak: 'peak', Taper: 'taper' };
// The meet plan's blocks from week index `from` on, as seqKinds reads them.
export function seqLeft(spec, from) {
  const weeks = buildSpec(spec).weeks;
  const same = (a, b) => a.block === b.block && (a.phase === 'off') === (b.phase === 'off');
  const list = [];
  for (let i = from; i < weeks.length; i++) {
    const last = list[list.length - 1];
    if (last && i > from && same(weeks[i], weeks[i - 1])) last.n++;
    else list.push({ k: KIND[weeks[i].block], n: 1, ...(weeks[i].phase === 'off' ? { off: true } : {}) });
  }
  let skip = 0;
  while (from - skip > 0 && same(weeks[from - skip - 1], weeks[from])) skip++;
  return { list, skip };
}

// Advanced → Block lengths (27). Meet: the blocks left through the meet, which must add up to
// the weeks left. Off-season: the three blocks; the cycle is as long as you make it.
//   rows [{ k, name, n, min, max }], total (null = any), first: weeks before them (off-season)
export function lengthsModel(spec, today) {
  const from = Math.max(0, changeFrom(spec, today));
  if (spec.kind !== 'meet') {
    const now = changeFrom(spec, today) < 0 ? {} : blockNow(spec, today);
    return {
      total: null,
      rows: offBlocks(spec.lens).map(([k, n]) => ({ k, name: BLOCK_NAMES[k], n, min: k === now.k ? Math.min(n, now.week) : k === 'test' ? 2 : 1, max: k === 'test' ? 4 : 8 })),
    };
  }
  const left = seqLeft(spec, from);
  const prep = left.list.filter((b) => !b.off);
  const total = prep.reduce((a, b) => a + b.n, 0);
  if (total < 2) return { total, rows: [] };
  const n = Object.fromEntries(prep.map((b) => [b.k, b.n]));
  const ORDER = ['vol', 'str', 'peak', 'taper'];
  // Blocks already behind you can't come back; a short plan stays Peak + Taper only.
  const fresh = left.list[0].off || (!left.skip && from === 0);
  const lo = fresh && total >= 6 ? 0 : ORDER.indexOf(prep[0].k);
  const running = !fresh && prep[0].k;
  return {
    total,
    rows: ORDER.slice(lo).map((k) => ({ k, name: BLOCK_NAMES[k], n: n[k] || 0, min: k === 'peak' || k === 'taper' || k === running ? 1 : 0, max: k === 'taper' ? 2 : k === 'peak' ? 5 : 10 })),
  };
}

// The change for new lengths { k: weeks }.
export function lengthsChange(spec, n, today) {
  if (spec.kind !== 'meet') return { lens: { ...n } };
  const left = seqLeft(spec, Math.max(0, changeFrom(spec, today)));
  const off = left.list.filter((b) => b.off);
  return { seq: { list: [...off, ...['vol', 'str', 'peak', 'taper'].filter((k) => n[k] > 0).map((k) => ({ k, n: n[k] }))], skip: left.skip } };
}

// The profile patch for a change: the new recipe and the rebuilt program, same plan week.
export function changePatch(coach, change, today) {
  const pr = coach.__data().profile || {};
  const spec = changedSpec(pr.plan, change, today);
  const program = toProgram(buildSpec(spec));
  const cur = pr.program || {};
  if (cur.pid) program.pid = cur.pid;
  if (cur.t0) program.t0 = cur.t0;
  if (cur.w0 > 0) program.w0 = cur.w0 + Math.max(0, weeksOut(pr.plan.start, spec.start) - 1);
  const patch = { plan: spec, program };
  if (change.comp) patch.comp = { ...change.comp };
  return patch;
}

// Your own day edits (Edit a day 23): the whole list in, the rebuilt program out, same week.
export function editsPatch(coach, edits) {
  const pr = coach.__data().profile || {};
  const plan = { ...pr.plan, edits };
  const program = toProgram(buildSpec(plan));
  for (const f of ['pid', 't0', 'w0']) if (pr.program && pr.program[f] != null) program[f] = pr.program[f];
  return { plan, program };
}
export const addEdits = (coach, more) => editsPatch(coach, [...((coach.__data().profile.plan || {}).edits || []), ...more]);

// The plan week running today (1-based), as the plan screen counts it.
export function weekNow(spec, today) {
  const N = buildSpec(spec).weeks.length;
  const raw = Math.max(1, weeksOut(spec.start, today));
  return spec.kind === 'off' ? ((raw - 1) % N) + 1 : Math.min(N, raw);
}

// Move date preview: both plans' bars (top squat %) and what changes, in words.
export function movePreview(spec, meet, today) {
  const before = buildSpec(spec);
  const next = changedSpec(spec, { kind: 'meet', meet }, today);
  const after = buildSpec(next);
  const from = Math.max(0, changeFrom(spec, today));
  return { before: barsOf(before, from), after: barsOf(after, from), lines: changeLines(before, after, from), changed: meet !== spec.meet };
}

function barsOf(plan, cur) {
  return plan.weeks.map((w, i) => ({ n: w.n, block: w.block, state: i < cur ? 'done' : i === cur ? 'now' : 'ahead', pct: topSquat(w) }));
}
function topSquat(w) {
  let m = null;
  for (const d of w.days) for (const l of d.lifts) if (l.n === 'Squat' && l.pct) m = Math.max(m || 0, l.pct);
  return m;
}

const wk = (n) => `${n} week${n === 1 ? '' : 's'}`;
export function changeLines(before, after, from) {
  const count = (p) => {
    const m = new Map();
    for (const r of blockRuns(p)) m.set(r.name, (m.get(r.name) || 0) + r.weeks);
    return m;
  };
  const a = count(before);
  const b = count(after);
  const out = [];
  for (const [name, n] of b) {
    const was = a.get(name) || 0;
    if (!was) out.push(`Adds a ${wk(n)} ${name} block.`);
    else if (n > was) out.push(`${name} block grows from ${was} to ${wk(n)}.`);
    else if (n < was) out.push(`${name} block shrinks from ${was} to ${wk(n)}.`);
  }
  for (const [name] of a) if (!b.has(name)) out.push(`Drops the ${name} block.`);
  if (!out.length && before.weeks.length === after.weeks.length) out.push('Same blocks, same weeks.');
  if (from === 1) out.push("Week 1 you've done stays as it is.");
  else if (from > 1) out.push(`Weeks 1–${from} you've done stay as they are.`);
  return out;
}

// End block early (36) → Next block (14): the block you're in, how far you got, the three
// off-season blocks with the one after yours suggested, and the total gained so far.
const BLOCK_LINES = {
  hyp: 'More sets, lighter. Build muscle and work capacity.',
  str: 'Heavier triples and doubles.',
  test: 'Singles, then test your maxes in the gym.',
};
export function blockNow(spec, today) {
  const plan = buildSpec(spec);
  const N = plan.weeks.length;
  const cur = (Math.max(1, weeksOut(spec.start, today)) - 1) % N;
  // A block you picked starts where you picked it, also when it repeats the one before.
  const lo = spec.next && spec.next.at <= cur ? spec.next.at : 0;
  let i = cur;
  while (i > lo && plan.weeks[i - 1].block === plan.weeks[cur].block) i--;
  let j = cur;
  while (j < N - 1 && !(spec.next && spec.next.at === j + 1) && plan.weeks[j + 1].block === plan.weeks[cur].block) j++;
  const name = plan.weeks[cur].block;
  const k = (Object.entries(BLOCK_NAMES).find(([key, v]) => v === name && OFF_BLOCKS.some(([b]) => b === key)) || [])[0] || null;
  return { name, k, week: cur - i + 1, of: j - i + 1 };
}
// ended: the name of the block that just ended on its own (this week is the next one).
export function nextBlockModel(spec, today, totalUp, ended) {
  const now = blockNow(spec, today);
  const at = OFF_BLOCKS.findIndex(([k]) => k === now.k);
  const suggested = ended ? now.k || 'hyp' : OFF_BLOCKS[(at + 1) % OFF_BLOCKS.length][0];
  return {
    now,
    line: `${ended ? `${ended} is done.` : `Ends at week ${now.week} of ${now.of}.`}${totalUp ? ` Total up ${totalUp > 0 ? '+' : ''}${totalUp} so far.` : ''}`,
    suggested,
    options: offBlocks(spec.lens).map(([k, n]) => ({ k, name: BLOCK_NAMES[k], weeks: n, line: BLOCK_LINES[k] })),
  };
}

// Add a meet to an off-season plan: a Saturday about 11 weeks out.
export const defaultMeet = (today) => addDays(mondayOf(today), 7 * 10 + 5);

// The ⌄ switcher (34): what's running, then what you can switch to. Kinbar's own older plans
// aren't listed (blocks never are); while your own program runs, Kinbar's plan is.
export function switchModel(coach, today) {
  const pr = coach.__data().profile || {};
  const all = plansModel(coach);
  const saved = pausedPlans(coach);
  const kin = !planOf(pr) && pr.plan && pr.plan.kind !== 'own' ? saved.find((x) => x.program.kinbar) : null;
  const wks = (n) => `${n} week${n === 1 ? '' : 's'}`;
  const paused = [
    ...(kin ? [{ pid: kin.pid, name: "Kinbar's plan", kinbar: true, when: 'Picks up from today', line: kinbarLine(pr.plan, today) }] : []),
    ...saved.filter((x) => !x.program.kinbar).map((x) => {
      const own = isOwn(x.program);
      const total = own ? totalWeeks(x.program) : 0;
      return {
        pid: x.pid,
        name: nameOf(x.program),
        own,
        wk: x.wk,
        fin: !!x.fin,
        neu: !!x.neu,
        at: x.at,
        when: x.fin ? `Finished · ${fmtDate(x.fin)}` : x.neu ? `Not started · ${wks(total)}` : own ? `Paused at week ${x.wk} of ${total} · ${fmtDate(x.at)}` : all.paused.find((y) => y.pid === x.pid).when,
      };
    }),
  ];
  const cur = coach.prog();
  if (isOwn(cur)) {
    const total = totalWeeks(cur);
    return { now: { pid: cur.pid, name: cur.name, own: true, meta: isDone(coach) ? `Finished · ${wks(total)}` : `Week ${rawWeek(coach)} of ${total}` }, paused };
  }
  if (!planOf(pr)) return { now: all.now, paused };
  const w = kinbarWeek(pr.plan, today);
  return { now: { name: "Kinbar's plan", kinbar: true, meta: `${w.plan.kind === 'meet' ? 'Meet plan' : 'Off-season'} · week ${w.n} of ${w.of}` }, paused };
}

const fmtDate = (iso) => `${+iso.slice(8, 10)} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+iso.slice(5, 7) - 1]}`;

// Where Kinbar's plan is today, running or not: it follows the calendar.
function kinbarWeek(spec, today) {
  const plan = buildSpec(spec);
  const of = plan.weeks.length;
  const raw = weeksOut(spec.start, today);
  const n = plan.kind === 'off' ? ((raw - 1) % of) + 1 : Math.min(of, raw);
  return { plan, n, of, week: plan.weeks[n - 1] };
}
export function kinbarLine(spec, today) {
  const w = kinbarWeek(spec, today);
  if (w.plan.kind === 'meet' && today > w.plan.meet) return 'Its meet date has passed. Kinbar asks how it went.';
  return `Picks up from today: week ${w.n} of ${w.of} · ${w.week.block}.`;
}

// Switching to a program (35): what the sheet says. null when it is gone.
export function switchTo(coach, today, pid) {
  const pr = coach.__data().profile || {};
  const m = switchModel(coach, today);
  const to = m.paused.find((x) => x.pid === pid);
  if (!to) return null;
  const x = pausedPlans(coach).find((y) => y.pid === pid);
  // Leaving Kinbar's plan close to a meet: say so first.
  let warn = null;
  if (planOf(pr) && pr.plan.kind === 'meet' && today <= pr.plan.meet) {
    const w = kinbarWeek(pr.plan, today).week;
    if (w.phase === 'peak' || w.phase === 'taper') warn = `You're in ${w.block}. Switching now can cost you on meet day.`;
  }
  const from = m.now.kinbar ? "Kinbar's plan is saved and picks up from today if you switch back." : `${m.now.name} is saved where you are now.`;
  const live = !!coach.liveSess();
  if (to.kinbar) return { ...to, warn, from, live, options: null };
  const p = x.program;
  const day = (ks) => (p.days.find((d) => !ks.includes(d.k)) || p.days[0] || {}).n;
  const over = { k: 'fresh', title: to.fin ? 'Run it again' : to.neu ? 'Start' : 'Start over', text: `Week 1${day([]) ? ` · ${day([])}` : ''}.${to.neu ? '' : ' Your old sessions stay in History.'}` };
  if (to.fin || to.neu) return { ...to, warn, from, live, options: [over] };
  const wk1 = isOwn(p) ? blockAt(p, x.wk).b : null;
  const here = wk1 ? p.days.filter((d) => !(wk1.days[d.k] || []).length).map((d) => d.k) : [];
  return { ...to, warn, from, live, options: [{ k: 'resume', title: 'Resume', text: `Week ${x.wk} · ${day([...here, ...((p.did && p.did.ks) || [])])}. Where you stopped on ${fmtDate(x.at)}.` }, over] };
}
