// Meet plan (08) and block plan (32) screen model: the whole plan from profile.plan, the top
// set % per week for each comp lift (the bar chart), and a week's days with done / today / next.
import { setsText } from '../program/each';
import { buildBlockPlan, buildMeetPlan, blockRuns } from './meet';
import { weeksOut } from './rules';
import { applyEdits } from './edits';
import { targetText, targetsOf } from './targets';

export const CHART_LIFTS = [['Squat', 'Squat'], ['Bench', 'Bench press'], ['Deadlift', 'Deadlift']];
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dowOf = (iso) => DOW[(new Date(iso + 'T00:00:00Z').getUTCDay() + 6) % 7];

// profile.plan is the plan's recipe. After a change (Plan settings, Move date) it carries the
// recipe before it in prev and the week the change took effect in from: weeks before that are
// rebuilt from prev, so the weeks you've done stay as they were.
export function buildSpec(s) {
  const o = { start: s.start, daysPerWeek: s.daysPerWeek, comp: s.comp, len: s.len, next: s.next, rec: s.rec, split: !!s.split, top: s.top, seq: s.seq, lens: s.lens };
  const keep = s.prev && s.from > 0 ? { from: s.from, keep: buildSpec(s.prev).weeks } : {};
  const plan = s.kind === 'meet' ? buildMeetPlan({ ...o, meet: s.meet }, keep) : buildBlockPlan(o, keep);
  return applyEdits(plan, s.edits, keep.from || 0);
}

// Kinbar's plan, while it is the program running (not after "Use your own").
export function planOf(profile) {
  const s = profile && profile.plan;
  if (!s || (s.kind !== 'meet' && s.kind !== 'off')) return null;
  if (profile.program && !profile.program.kinbar) return null;
  return buildSpec(s);
}

// Highest % for the comp lift's own sets in a week (null when it isn't trained that week).
export function topPct(week, comp) {
  let m = null;
  for (const d of week.days) for (const l of d.lifts) if (l.n === comp && l.pct) m = Math.max(m || 0, l.pct);
  return m;
}

const setLine = (l, mode) => `${l.n} ${l.top ? `1 @ RPE ${l.top}, ` : ''}${setsText(l, '×')}${l.pct ? ` @ ${targetText(Math.round(l.pct), l.reps, mode)}` : ''}`;

export function planView(coach, today) {
  const data = coach.__data();
  const plan = planOf(data.profile || {});
  if (!plan) return null;
  const N = plan.weeks.length;
  // Off-season repeats its 12 weeks; a meet plan stays on its last week after the meet.
  const raw = weeksOut(plan.start, today);
  const cur = plan.kind === 'off' ? (raw - 1) % N : Math.min(N, raw) - 1;
  // By the calendar, like cur. Days done early for next week are next week's.
  const W = coach.wOf(today);
  const prog = coach.prog();
  const names = Object.fromEntries((prog.days || []).map((d) => [d.k, d.n]));
  const next = coach.nextDay();
  const nextAt = cur + (coach.curW() - W); // the week that day belongs to
  const gaps = (data.profile.plan || {}).gaps || [];
  const prep = plan.kind === 'meet' && plan.weeks[0].phase === 'off' ? plan.weeks.findIndex((w) => w.phase !== 'off') : 0;

  const weekDays = (i) => {
    const w = plan.weeks[i];
    const Wi = W - (cur - i) - gaps.reduce((a, g) => a + (g.at > i ? g.n : 0), 0);
    const done = new Set(
      Object.values(data.sessions || {})
        .filter((d) => d && !d.live && d.ex && Object.keys(d.ex).length && coach.sW(d) === Wi)
        .map((d) => d.s),
    );
    const left = w.days.filter((d) => !done.has(d.k)).length;
    return {
      n: w.n,
      block: w.block,
      deload: !!w.deload,
      done: w.days.length - left,
      total: w.days.length,
      days: w.days.map((d) => {
        let status = null;
        if (done.has(d.k)) status = 'done';
        else if (i === nextAt && d.k === next) status = d.date === today ? 'today' : 'next';
        return { k: d.k, dow: dowOf(d.date), name: names[d.k] || d.k, status, line: d.lifts.map((l) => setLine(l, targetsOf(data.profile))).join(' · ') };
      }),
    };
  };

  return {
    kind: plan.kind,
    meet: plan.meet || null,
    weeksLeft: plan.kind === 'meet' ? Math.max(0, N - cur) : null,
    cur,
    // Over 16 weeks out: off-season blocks first, meet prep from this week index (0 = none).
    prep,
    prepStart: prep ? plan.weeks[prep].start : null,
    runs: blockRuns(plan),
    bars: plan.weeks.map((w) => ({ n: w.n, block: w.block, top: Object.fromEntries(CHART_LIFTS.map(([lab, n]) => [lab, topPct(w, n)])) })),
    weekDays,
  };
}
