// Guided program setup (Nheil, 2026-12-04: "a normal person wouldn't be able to keep up").
// Four plain questions pick and tune one of the built-in programs, so nobody has to know
// what blocks, RPE or % of max mean. The answers are kept in profile.setup (a new field).
//
//   goal:  'muscle' | 'strength' | 'both'
//   days:  3 | 4 | 5 | 6
//   exp:   'new' (under a year) | 'some' (1–3 years) | 'long' (3+ years)
//   place: 'gym' (full gym) | 'home' (home gym: barbell, dumbbells, bench, pull-up bar)

export const QUESTIONS = [
  {
    id: 'goal',
    title: 'What do you want most?',
    options: [
      { v: 'muscle', label: 'Build muscle', sub: 'Look bigger, more reps' },
      { v: 'strength', label: 'Get stronger', sub: 'Lift heavier, fewer reps' },
      { v: 'both', label: 'A bit of both', sub: 'Size and strength' },
    ],
  },
  { id: 'days', title: 'How many days a week can you train?', hint: 'Pick what you can keep up every week. You can change it any time.', options: [3, 4, 5, 6].map((v) => ({ v, label: String(v) })) },
  {
    id: 'exp',
    title: 'How long have you been lifting?',
    options: [
      { v: 'new', label: 'Under a year', sub: 'Still learning the main lifts' },
      { v: 'some', label: '1 to 3 years', sub: 'Comfortable with the basics' },
      { v: 'long', label: 'More than 3 years', sub: 'Gains come slower now' },
    ],
  },
  {
    id: 'place',
    title: 'Where do you train?',
    options: [
      { v: 'gym', label: 'A gym', sub: 'Machines, cables, the lot' },
      { v: 'home', label: 'Home gym', sub: 'Barbell, dumbbells, bench, pull-up bar' },
    ],
  },
];

// Machine and cable lifts a home gym usually lacks, and what to do instead.
export const HOME_SWAPS = {
  'Lat pulldown': 'Chin-up',
  'Neutral-grip pulldown': 'Chin-up',
  'Seated cable row': 'Single-arm DB row',
  'Machine row': 'Single-arm DB row',
  'Triceps pushdown': 'Overhead triceps extension',
  'Rope pushdown': 'Overhead triceps extension',
  'Leg press': 'Goblet squat',
  'Hack squat': 'Goblet squat',
  'Leg curl': 'Nordic curl',
  'Seated leg curl': 'Nordic curl',
  'Leg extension': 'Bulgarian split squat (each leg)',
  'Cable fly': 'DB fly',
  'Cable lateral raise': 'DB lateral raise',
  'Machine lateral raise': 'DB lateral raise',
  'Face pull': 'Band pull-apart',
  'Reverse pec deck': 'Rear-delt DB fly',
  'Seated calf raise': 'Single-leg calf raise',
  'Leg-press calf raise': 'Single-leg calf raise',
  'Machine chest press': 'DB bench press',
  'Machine shoulder press': 'Seated DB shoulder press',
  'Cable curl': 'Hammer curl',
  'Cable crunch': 'Hanging leg raise',
};

// Which built-in program fits. New lifters get at most 4 days: recovery, not time, is
// what limits them, and a plan they keep up beats a bigger one they drop.
export function pickPreset(a) {
  const days = Math.max(3, Math.min(6, +a.days || 3));
  const d = a.exp === 'new' ? Math.min(days, 4) : days;
  if (d <= 3) return { id: 'fb', capped: d < days };
  if (d === 4) return { id: 'ul', capped: d < days };
  if (d === 5) return { id: 'bro', capped: false };
  return { id: 'ppl', capped: false };
}

const lowReps = (reps) => {
  const top = Math.max(...(String(reps).match(/\d+/g) || ['0']).map(Number));
  return top > 8 ? reps : '4–6';
};

// The program for these answers, as a profile patch, plus a short summary for the screen.
export function makePlan(coach, a) {
  const { id, capped } = pickPreset(a);
  const p = coach.fromPreset(id);
  const swaps = {};
  if (a.place === 'home') {
    for (const d of p.days) {
      for (const e of d.ex || []) {
        const to = HOME_SWAPS[e.n];
        if (!to) continue;
        // The 15-week PPL plan changes its lifts by block, so it keeps its own lifts and
        // takes swaps (the same way a lifter's own swaps work); other plans just rename.
        if (p.ppl) swaps[d.k + '|' + e.n] = to;
        else e.n = to;
      }
    }
    if (p.ppl && coach.B1) {
      // Lifts that only appear in later blocks get swapped too.
      for (const d of p.days) for (const [from, to] of Object.entries(HOME_SWAPS)) if (!swaps[d.k + '|' + from]) swaps[d.k + '|' + from] = to;
    }
  }
  // Strength first: the first two lifts of each day go heavier (4–6 reps, at least 4 sets).
  // The 15-week PPL plan already has its own strength and peak blocks, so it stays as is.
  if (a.goal === 'strength' && !p.ppl) {
    for (const d of p.days) {
      (d.ex || []).slice(0, 2).forEach((e) => {
        e.reps = lowReps(e.reps);
        e.sets = Math.max(4, +e.sets || 0);
      });
    }
  }
  const name = p.name.replace(/ · 15-week blocks/, '');
  const days = p.days.map((d) => ({ k: d.k, n: d.n, lifts: (d.ex || []).length }));
  const lifts = days.reduce((s, d) => s + d.lifts, 0);
  const mins = Math.round(((lifts / days.length) * 3 * 2.6 + 5) / 5) * 5;
  const note = capped
    ? `We started you on ${days.length} days. Add more once this feels easy.`
    : p.ppl
      ? 'Runs in 15-week blocks with easier weeks built in.'
      : '';
  return {
    id,
    name,
    days,
    meta: `${days.length} days a week · about ${mins} min each`,
    note,
    patch: { program: p, swaps, setup: { goal: a.goal, days: +a.days, exp: a.exp, place: a.place, at: coach.iso(coach.today()) } },
  };
}
