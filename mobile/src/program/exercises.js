// Exercise catalog for the Program tab's exercise picker: every exercise the app knows
// (swap lists, presets, the PPL plan, exercises with photos), sorted into Upper body,
// Lower body and Core, each with a few sub-groups. Names are the app's own, so photos,
// swaps, pain rules and coaching keep working for whatever is picked.

export const CATS = [
  { id: 'upper', label: 'Upper body', groups: ['Chest', 'Back', 'Shoulders', 'Arms'] },
  { id: 'lower', label: 'Lower body', groups: ['Quads', 'Hamstrings & glutes', 'Calves'] },
  { id: 'core', label: 'Core', groups: ['Core'] },
];

const CORE = /crunch|plank|leg raise|ab wheel|rollout|sit-up|twist|pallof|dead bug|hollow/i;
const LOWER = /squat|deadlift|lunge|leg press|leg curl|leg extension|hip thrust|glute|calf|rack pull|good morning|nordic|romanian|step-up|adduct|abduct/i;

// { cat, group } for one exercise name.
export function classify(n) {
  if (CORE.test(n)) return { cat: 'core', group: 'Core' };
  if (LOWER.test(n)) {
    if (/calf/i.test(n)) return { cat: 'lower', group: 'Calves' };
    if (/squat|lunge|leg press|leg extension|step-up|sissy|hack/i.test(n) && !/split squat|romanian/i.test(n)) return { cat: 'lower', group: 'Quads' };
    if (/split squat/i.test(n)) return { cat: 'lower', group: 'Quads' };
    return { cat: 'lower', group: 'Hamstrings & glutes' };
  }
  if (/curl|triceps|skull|pushdown|close-grip|diamond/i.test(n)) return { cat: 'upper', group: 'Arms' };
  if (/overhead press|shoulder|lateral|arnold|landmine|upright|face pull|rear-delt|reverse pec|pull-apart|shrug/i.test(n)) return { cat: 'upper', group: 'Shoulders' };
  if (/row|pull-up|chin|pulldown|pullover/i.test(n)) return { cat: 'upper', group: 'Back' };
  return { cat: 'upper', group: 'Chest' };
}

// Every exercise name the coach knows, plus any extra names (e.g. ones already in the plan).
export function allExercises(coach, extra = []) {
  const s = new Set(coach.ALL);
  for (const p of Object.values(coach.PRESETS)) for (const d of p.days) for (const e of d.ex) s.add(e.n);
  for (const a of [...Object.values(coach.B1), ...Object.values(coach.B2)]) for (const e of a) s.add(e[0]);
  for (const n of Object.keys(coach.PHOTOS)) s.add(n);
  for (const n of extra) if (n) s.add(n);
  s.delete('New exercise');
  return [...s].sort((a, b) => a.localeCompare(b));
}

// The picker's model: categories with counts, or one category's groups, or search results.
export function catalog(coach, extra = []) {
  const all = allExercises(coach, extra).map((n) => ({ n, ...classify(n), equip: coach.equipOf(n) }));
  return {
    all,
    cats: CATS.map((c) => ({ ...c, count: all.filter((x) => x.cat === c.id).length })),
    groups: (cat) => {
      const c = CATS.find((x) => x.id === cat);
      return c ? c.groups.map((g) => ({ name: g, items: all.filter((x) => x.cat === cat && x.group === g) })).filter((g) => g.items.length) : [];
    },
    search: (q) => {
      const s = String(q || '').trim().toLowerCase();
      return s ? all.filter((x) => x.n.toLowerCase().includes(s)) : [];
    },
  };
}
