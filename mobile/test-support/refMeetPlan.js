// A small reference meet plan, for tests only (not app code). It follows every rule in
// src/plan/rules.js in the simplest way, so the rule sweeps in __tests__/plan-meet.test.js
// have something real to run on before the app's meet plan exists, and so we know the rules
// can all hold at once. The numbers are placeholders, not coaching advice.
import { addDays, mondayOf, weeksOut } from '../src/plan/rules';

const copy = (o) => JSON.parse(JSON.stringify(o));
const MAIN = { off: [4, '6', 70], build: [5, '4', 78], peak: [4, '2', 88], taper: [2, '1', 90] };
const BLOCK = { off: 'Off-season', build: 'Strength', peak: 'Peak', taper: 'Taper' };

const main = (n, ph, slot = 'main') => {
  const [sets, reps, pct] = MAIN[ph];
  return { n, slot, sets: slot === 'main' ? sets : Math.max(2, sets - 2), reps, pct: slot === 'main' ? pct : pct - 10 };
};
const acc = (n) => ({ n, slot: 'acc', sets: 3, reps: '8–12', rpe: 7 });
// Day templates in the order days are added (3 days = A B C …). Offsets from Monday.
// Heavy squat Monday, heavy deadlift Thursday: 72 h and 96 h apart, never under 48.
const DAYS = [
  { k: 'A', off: 0, lifts: (ph) => [main('Squat', ph), main('Bench press', ph, 'second'), acc('Leg press')] },
  { k: 'B', off: 1, lifts: (ph) => [main('Bench press', ph), acc('Barbell row')] },
  { k: 'C', off: 3, lifts: (ph) => [main('Deadlift', ph), acc('Pull-up (weighted)')] },
  { k: 'D', off: 5, lifts: (ph) => [main('Bench press', ph), { n: 'Pause squat', slot: 'second', sets: 3, reps: '5', pct: 65 }, acc('Triceps pushdown')] },
  { k: 'E', off: 2, lifts: (ph) => [main('Larsen press', ph), acc('Face pull')] },
  { k: 'F', off: 4, lifts: (ph) => [main('Spoto press', ph), acc('Barbell curl')] },
];

// Phases for the R weeks being built: 1 taper; 3 peak (all but the taper when under 6);
// off-season first when over 16; strength in between, every 5th strength week a deload.
function phases(R) {
  const peak = R < 6 ? R - 1 : 3;
  const off = R > 16 ? R - 16 : 0;
  const build = R - 1 - peak - off;
  return [...Array(off).fill('off'), ...Array(build).fill('build'), ...Array(peak).fill('peak'), 'taper'];
}

export function buildMeetPlan({ start, meet, daysPerWeek }, { from = 0, keep = [] } = {}) {
  const N = weeksOut(start, meet);
  const m0 = mondayOf(start);
  const ph = phases(N - from);
  const weeks = [];
  for (let i = 0; i < N; i++) {
    if (i < from && keep[i]) {
      weeks.push(copy(keep[i]));
      continue;
    }
    const phase = ph[i - from];
    const ws = addDays(m0, 7 * i);
    const deload = phase === 'build' && (i - from) % 5 === 4;
    const days = DAYS.slice(0, daysPerWeek)
      .map((t) => ({ k: t.k, date: addDays(ws, t.off), lifts: t.lifts(phase) }))
      .filter((d) => d.date < meet)
      .sort((a, b) => (a.date < b.date ? -1 : 1));
    if (deload) days.forEach((d) => d.lifts.forEach((l) => { l.sets = Math.ceil(l.sets / 2); }));
    weeks.push({ n: i + 1, start: ws, phase, block: BLOCK[phase], ...(deload ? { deload: true } : {}), days });
  }
  return { start, meet, daysPerWeek, weeks };
}

// Moving the meet: weeks before today's week are done and stay; the rest is rebuilt.
export function moveMeet(plan, { today, meet }) {
  const from = Math.max(0, weeksOut(plan.start, today) - 1);
  return buildMeetPlan({ ...plan, meet }, { from, keep: plan.weeks });
}

// An edit, written independently of rules.editCells so the check is not circular.
// change: { sets } (a set edit) or { n } (a swap).
export function editPlan(plan, edit, change) {
  const p = copy(plan);
  const at = p.weeks.find((w) => w.n === edit.week);
  const capBlock = edit.kind === 'sets' && edit.slot !== 'acc';
  for (const w of p.weeks) {
    if (w.n < edit.week) continue;
    if (edit.scope === 'today' && w.n !== edit.week) break;
    if (capBlock && edit.scope !== 'today' && w.block !== at.block) break;
    for (const d of w.days) {
      if (edit.scope !== 'everywhere' && d.k !== edit.k) continue;
      for (const l of d.lifts) if (l.n === edit.lift) Object.assign(l, change);
    }
  }
  return p;
}

// 7+ days missed, "Stay on schedule": the meet date and the weeks ahead stay as they were;
// the missed days are simply not done (never added to later weeks).
export const stayOnSchedule = (plan) => copy(plan);
