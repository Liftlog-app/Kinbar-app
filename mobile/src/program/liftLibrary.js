// The lift list of the add and swap pop-up, in the interactive design's order and words.
//   n      the name saved in a program: the app's own, so photos, swaps and history keep working
//   label  what the list calls it, when that is a friendlier name
//   photo  whose picture it shows, when it isn't listed under n
const L = (n, equip, more) => ({ n, equip, ...more });
export const LIB = {
  Squat: [
    L('Squat', 'Barbell', { photo: 'Back squat' }),
    L('Pause squat', 'Barbell'),
    L('Front squat', 'Barbell'),
    L('Safety-bar squat', 'Barbell'),
    L('Box squat', 'Barbell', { photo: 'Box squat (pain-free depth)' }),
    L('Pin squat', 'Barbell'),
  ],
  Bench: [
    L('Bench press', 'Barbell'),
    L('Close-grip bench', 'Barbell'),
    L('Larsen press', 'Barbell'),
    L('Spoto press', 'Barbell'),
    L('Pin press', 'Barbell'),
    L('Floor press', 'Barbell'),
  ],
  Deadlift: [
    L('Deadlift', 'Barbell'),
    L('Romanian deadlift', 'Barbell'),
    L('Pause deadlift', 'Barbell'),
    L('Deficit deadlift', 'Barbell'),
    L('Block pull', 'Barbell'),
    L('Rack pull', 'Barbell'),
    L('Trap-bar deadlift', 'Trap bar'),
    L('Good morning', 'Barbell'),
  ],
  Chest: [
    L('Incline barbell press', 'Barbell', { label: 'Incline bench press' }),
    L('DB bench press', 'Dumbbell', { label: 'Dumbbell bench press' }),
    L('Incline DB press', 'Dumbbell', { label: 'Incline dumbbell press' }),
    L('Machine chest press', 'Machine'),
    L('Neutral-grip DB press', 'Dumbbell', { label: 'Neutral-grip dumbbell press' }),
    L('Weighted dips', 'Bodyweight'),
    L('Push-up (weighted)', 'Bodyweight', { label: 'Push-ups' }),
    L('Cable fly', 'Cable'),
    L('DB fly', 'Dumbbell', { label: 'Dumbbell fly' }),
    L('Pec deck', 'Machine'),
  ],
  Back: [
    L('Barbell row', 'Barbell'),
    L('Pendlay row', 'Barbell'),
    L('T-bar row', 'Barbell'),
    L('Chest-supported DB row', 'Dumbbell', { label: 'Chest-supported row' }),
    L('Single-arm DB row', 'Dumbbell', { label: 'Single-arm row' }),
    L('Seated cable row', 'Cable'),
    L('Machine row', 'Machine'),
    L('Lat pulldown', 'Cable'),
    L('Neutral-grip pulldown', 'Cable'),
    L('Pull-up (weighted)', 'Bodyweight', { label: 'Pull-ups' }),
    L('Chin-up', 'Bodyweight', { label: 'Chin-ups' }),
    L('Assisted pull-up', 'Band', { label: 'Assisted pull-ups' }),
  ],
  Shoulders: [
    L('Overhead press', 'Barbell'),
    L('Seated DB shoulder press', 'Dumbbell', { label: 'Dumbbell shoulder press' }),
    L('Machine shoulder press', 'Machine'),
    L('Arnold press', 'Dumbbell'),
    L('Landmine press', 'Barbell'),
    L('DB lateral raise', 'Dumbbell', { label: 'Lateral raise' }),
    L('Cable lateral raise', 'Cable'),
    L('Machine lateral raise', 'Machine'),
    L('Face pull', 'Cable'),
    L('Rear-delt DB fly', 'Dumbbell', { label: 'Rear-delt fly' }),
    L('Reverse pec deck', 'Machine'),
    L('Band pull-apart', 'Band'),
    L('Upright row (wide grip)', 'Barbell', { label: 'Upright row' }),
    L('DB shrug', 'Dumbbell', { label: 'Dumbbell shrug' }),
  ],
  Arms: [
    L('Triceps pushdown', 'Cable'),
    L('Rope pushdown', 'Cable'),
    L('Overhead triceps extension', 'Cable'),
    L('Skull crusher', 'Barbell'),
    L('Diamond push-up', 'Bodyweight', { label: 'Diamond push-ups' }),
    L('Barbell curl', 'Barbell'),
    L('EZ-bar curl', 'Barbell'),
    L('Hammer curl', 'Dumbbell'),
    L('Incline DB curl', 'Dumbbell', { label: 'Incline dumbbell curl' }),
    L('Cable curl', 'Cable'),
    L('Preacher curl', 'Barbell'),
  ],
  Legs: [
    L('Leg press', 'Machine'),
    L('Hack squat', 'Machine'),
    L('Goblet squat', 'Dumbbell'),
    L('Bulgarian split squat (each leg)', 'Dumbbell', { label: 'Bulgarian split squat' }),
    L('Walking lunge', 'Dumbbell'),
    L('Leg extension', 'Machine'),
    L('Leg curl', 'Machine'),
    L('Seated leg curl', 'Machine'),
    L('Nordic curl', 'Bodyweight'),
    L('Glute-ham raise', 'Bodyweight'),
    L('Back extension', 'Bodyweight'),
    L('Reverse hyper', 'Machine'),
    L('Hip thrust', 'Barbell'),
    L('Barbell glute bridge', 'Barbell', { label: 'Glute bridge' }),
    L('Standing calf raise', 'Machine'),
    L('Seated calf raise', 'Machine'),
    L('Leg-press calf raise', 'Machine'),
    L('Single-leg calf raise', 'Bodyweight'),
    L('Sissy squat', 'Bodyweight'),
    L('Spanish squat', 'Band'),
    L('Stability-ball leg curl', 'Bodyweight', { label: 'Ball leg curl' }),
  ],
  Core: [
    L('Plank', 'Bodyweight'),
    L('Cable crunch', 'Cable'),
    L('Decline crunch', 'Bodyweight'),
    L('Hanging leg raise', 'Bodyweight'),
    L('Ab wheel rollout', 'Bodyweight'),
  ],
};

export const GROUPS = Object.keys(LIB);
export const ALL = Object.values(LIB).flat();
export const labelOf = (x) => x.label || x.n;
const BY = Object.fromEntries(ALL.flatMap((x) => [[x.n, x], [labelOf(x), x]]));
export const liftOf = (n) => BY[n] || null;
export const groupOf = (n) => GROUPS.find((g) => LIB[g].some((x) => x.n === n || x.label === n)) || null;
// The name to show for a lift in a program.
export const showName = (n) => (BY[n] ? labelOf(BY[n]) : n);
// The same in a list, where the bench press is just Bench.
export const rowName = (n) => (n === 'Bench press' ? 'Bench' : showName(n));

export const COMP = ['Squat', 'Bench press', 'Deadlift'];

// What goes well with the day's main lift, and what powerlifters reach for most (shown names).
export const GOES = {
  Squat: ['Leg curl', 'Leg press', 'Back extension', 'Bulgarian split squat', 'Hanging leg raise'],
  Bench: ['Barbell row', 'Triceps pushdown', 'Lat pulldown', 'Face pull', 'Incline dumbbell press'],
  Deadlift: ['Barbell row', 'Leg curl', 'Back extension', 'Lat pulldown', 'Ab wheel rollout'],
};
export const POPULAR = ['Barbell row', 'Close-grip bench', 'Romanian deadlift', 'Lat pulldown', 'Triceps pushdown', 'Leg press'];
const LIKE = [
  ...['Squat', 'Bench', 'Deadlift'].map((g) => LIB[g].map(labelOf)),
  ['Leg curl', 'Seated leg curl', 'Nordic curl', 'Glute-ham raise', 'Romanian deadlift', 'Ball leg curl'],
  ['Back extension', 'Reverse hyper', 'Good morning', 'Glute-ham raise', 'Hip thrust'],
  ['Hip thrust', 'Glute bridge', 'Back extension'],
  ['Leg extension', 'Sissy squat', 'Spanish squat'],
  ['Leg press', 'Hack squat', 'Bulgarian split squat', 'Goblet squat', 'Walking lunge'],
  ['Standing calf raise', 'Seated calf raise', 'Leg-press calf raise', 'Single-leg calf raise'],
  ['Face pull', 'Reverse pec deck', 'Rear-delt fly', 'Band pull-apart'],
  ['Lateral raise', 'Cable lateral raise', 'Machine lateral raise', 'Upright row'],
  ['Triceps pushdown', 'Rope pushdown', 'Overhead triceps extension', 'Skull crusher', 'Diamond push-ups'],
  ['Barbell curl', 'EZ-bar curl', 'Hammer curl', 'Incline dumbbell curl', 'Cable curl', 'Preacher curl'],
  ['Hanging leg raise', 'Cable crunch', 'Ab wheel rollout', 'Decline crunch', 'Plank'],
  ['Lat pulldown', 'Pull-ups', 'Chin-ups', 'Neutral-grip pulldown', 'Assisted pull-ups'],
  ['Barbell row', 'Pendlay row', 'Seated cable row', 'Chest-supported row', 'T-bar row', 'Single-arm row', 'Machine row'],
  ['Overhead press', 'Dumbbell shoulder press', 'Machine shoulder press', 'Arnold press', 'Landmine press'],
  ['Incline bench press', 'Incline dumbbell press', 'Dumbbell bench press', 'Machine chest press', 'Weighted dips', 'Push-ups', 'Neutral-grip dumbbell press'],
  ['Cable fly', 'Dumbbell fly', 'Pec deck'],
];
// Lifts to swap one for: the first that do the same job.
export function likeOf(n) {
  const s = showName(n);
  return (LIKE.find((g) => g[0] === s) || LIKE.find((g) => g.includes(s)) || []).filter((x) => x !== s).slice(0, 5);
}

// Search forgives short names, word order and typos, and also finds equipment and body parts.
const NICK = {
  rdl: 'romanian deadlift',
  ohp: 'overhead press',
  ssb: 'safety bar squat',
  cgbp: 'close grip bench',
  bss: 'bulgarian split squat',
  ghr: 'glute ham raise',
  db: 'dumbbell',
  bb: 'barbell',
  dl: 'deadlift',
  bp: 'bench',
  dips: 'dips',
  abs: 'core',
  tricep: 'triceps',
  biceps: 'curl',
  bicep: 'curl',
  military: 'overhead',
  pullup: 'pull ups',
  pullups: 'pull ups',
  chinup: 'chin ups',
  chinups: 'chin ups',
  pushup: 'push ups',
  pushups: 'push ups',
  hamstring: 'leg curl',
  hamstrings: 'leg curl',
  glutes: 'glute',
  quads: 'leg',
};
const SAME = { 'bench press': 'Bench press', 'back squat': 'Squat', bench: 'Bench press', squat: 'Squat' };
export const plain = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const words = (x) => plain(`${labelOf(x)} ${x.n} ${x.n === 'Squat' ? 'back squat' : ''} ${x.equip} ${groupOf(x.n) || ''}`).split(' ');
// One or two letters off: a swap, a miss or an extra.
function near(a, b) {
  const max = a.length > 6 ? 2 : 1;
  if (Math.abs(a.length - b.length) > max) return false;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  let pp = null;
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) {
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], pp[j - 2] + 1);
    }
    pp = p;
    p = c;
  }
  return p[b.length] <= max;
}
// own: names the lifter typed in before.
export function search(q, own = []) {
  const raw = plain(q);
  if (!raw) return [];
  const t = raw.split(' ').flatMap((w) => (NICK[w] || w).split(' '));
  const list = [...own.map((n) => L(n, 'Your own lift')), ...ALL];
  const all = (f) => list.filter((x) => { const h = words(x); return t.every((w) => f(w, h, h.join(''))); });
  let hits = all((w, h, j) => h.some((v) => v.startsWith(w)) || (w.length > 3 && j.includes(w)));
  if (!hits.length) hits = all((w, h) => h.some((v) => v.startsWith(w) || (w.length > 3 && (near(w, v) || near(w, v.slice(0, w.length))))));
  const rank = (x) => {
    const n = plain(labelOf(x));
    if (n === raw || SAME[raw] === x.n) return 0;
    if (n.startsWith(t.join(' '))) return 1;
    return t.every((w) => n.split(' ').some((v) => v.startsWith(w))) ? 2 : 3;
  };
  return hits.map((x, i) => [rank(x), i, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
}
// Is this text already a lift, so it can't be added as your own?
export const known = (q, own = []) => !plain(q) || !!NICK[plain(q)] || !!SAME[plain(q)] || [...ALL.flatMap((x) => [x.n, labelOf(x)]), ...own].some((n) => plain(n) === plain(q));
// No lift has every word ("Incline DB press 30°"): the ones that share the most of them.
const TOOL = ['barbell', 'dumbbell', 'machine', 'cable', 'smith', 'kettlebell', 'band', 'bodyweight', 'ez', 'bar'];
function nearest(raw) {
  const t = [...new Set(plain(raw).split(' ').flatMap((w) => (NICK[w] || w).split(' ')))].filter((w) => w.length > 1 && !/^\d+$/.test(w));
  const scored = ALL.map((x, i) => {
    const name = plain(labelOf(x)).split(' ');
    const tool = plain(x.equip).split(' ');
    const hit = t.filter((w) => name.some((v) => v.startsWith(w)));
    const what = hit.filter((w) => !TOOL.includes(w)).length;
    return { x, i, n: what ? what * 2 + (hit.length - what) + t.filter((w) => !hit.includes(w) && tool.includes(w)).length : 0 };
  }).sort((a, b) => b.n - a.n || a.i - b.i);
  const top = scored[0].n;
  return top < 3 ? [] : scored.filter((s) => s.n >= Math.max(3, top - 2)).map((s) => s.x);
}
// The lifts a strange name from a file most likely means, then ones like the first of them.
export function guesses(raw) {
  const found = search(raw);
  const hits = (found.length ? found : nearest(raw)).slice(0, 5).map(labelOf);
  return hits.length ? [...new Set([...hits, ...likeOf(hits[0])])].slice(0, 6) : null;
}
