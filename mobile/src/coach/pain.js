// Pain check rules on Kinbar's plans (wireframe 10e, PRD 2026-12-13). Training changes only,
// not medical advice. A spot is rated 1-5:
//   1-2  same lifts; the ones that load it get one set less, and at 2 the comp lift stays
//        at or under RPE 8
//   3    the comp lift that loads it becomes technique work (3 x 3 at 70 %); second lifts
//        and accessories are swapped for ones that spare it
//   4-5  lifts that load it are skipped
// Changes stay until the spot is marked better.
//
// Saved in profile.pain, the same record and 0-10 scale as before ({ lvl, date }), so older
// data keeps working; `n` is the 1-5 rating. The pairs below land in the older app's own
// bands (go by feel, swap, skip).
import { withCount } from '../program/each';
import { rpeAt } from './rpeChart';

const LVL = [0, 2, 3, 5, 7, 9];
export const lvlOf = (n) => LVL[n] || 0;
export const ratingOf = (v) => (!v || !(v.lvl > 0) ? 0 : v.n > 0 ? v.n : v.lvl <= 2 ? 1 : v.lvl <= 3 ? 2 : v.lvl <= 6 ? 3 : v.lvl <= 8 ? 4 : 5);

// Spots on the body: [key, name, has left and right].
export const SPOTS = [
  ['head', 'Head', false], ['neck', 'Neck', false], ['shoulder', 'Shoulder', true], ['chest', 'Chest', false],
  ['back', 'Upper back', false], ['lowback', 'Low back', false], ['abs', 'Abs', false], ['upperarm', 'Upper arm', true],
  ['elbow', 'Elbow', true], ['forearm', 'Forearm', true], ['wrist', 'Wrist', true], ['hand', 'Hand', true],
  ['hip', 'Hip', true], ['quad', 'Quad', true], ['hamstring', 'Hamstring', true], ['knee', 'Knee', true],
  ['calf', 'Calf', true], ['ankle', 'Ankle', true], ['foot', 'Foot', true],
];
export function spotName(key) {
  const [a, side] = key.split('-');
  const s = SPOTS.find((x) => x[0] === a);
  const n = s ? s[1] : a;
  return side ? `${side === 'L' ? 'Left' : 'Right'} ${n.toLowerCase()}` : n;
}

// What each spot carries. Lifts that spare a joint (a supported row for a sore low back) are
// left out on purpose, so they can be the swap.
const PRESS = /bench|dips|push-up|(larsen|spoto|pin|floor|overhead|shoulder|arnold|incline.*|chest|landmine) press/i;
const SQUAT = /squat|lunge|leg press|step-up/i;
const HINGE = /deadlift|block pull|rack pull|good morning/i;
const PULL = /row\b|pulldown|pull-up|chin/i;
const LOADS = {
  head: [],
  neck: [/squat|overhead press|shrug/i],
  shoulder: [/bench|dips|push-up|(larsen|spoto|pin|overhead|shoulder|arnold|landmine) press|incline|lateral|upright|fly|pull-up|chin-up|skull/i],
  chest: [PRESS, /fly|pec deck/i],
  back: [HINGE, /row\b|shrug/i],
  lowback: [HINGE, /squat|barbell row|pendlay|t-bar|overhead press/i],
  abs: [/leg raise|crunch|ab wheel|sit-up|twist|plank/i],
  upperarm: [/curl|skull|triceps|pushdown|close-grip|dips|chin-up/i],
  elbow: [/curl|skull|triceps|pushdown|close-grip|dips|pull-up|chin-up/i],
  forearm: [HINGE, PULL, /curl|shrug|farmer/i],
  wrist: [PRESS, /front squat|curl|skull/i],
  hand: [HINGE, PULL, /curl|shrug|farmer/i],
  hip: [HINGE, SQUAT, /hip thrust|glute|back extension/i],
  quad: [SQUAT, /leg extension|spanish/i],
  hamstring: [HINGE, /leg curl|lunge|nordic|back extension/i],
  knee: [SQUAT, /leg extension|spanish/i],
  calf: [/calf|lunge|step-up/i],
  ankle: [/squat|lunge|calf|step-up/i],
  foot: [SQUAT, HINGE, /calf/i],
};
// "Leg curl" is not an arm curl, and only the standing version of a row or raise counts.
const NOT = { upperarm: /leg curl|nordic/i, elbow: /leg curl|nordic/i, forearm: /leg curl|nordic|chest-supported/i, wrist: /leg/i, hand: /leg curl|nordic/i, lowback: /chest-supported/i, shoulder: /leg/i, chest: /leg/i };

export function loads(area, name) {
  const no = NOT[area];
  return !(no && no.test(name)) && (LOADS[area] || []).some((re) => re.test(name));
}

// Swaps by kind of lift, best first. The first one that no sore spot (3+) carries is used.
const KINDS = [
  [/leg curl|nordic/i, ['Hip thrust', 'Back extension', 'Leg extension']],
  [/leg extension/i, ['Leg curl', 'Hip thrust']],
  [HINGE, ['Back extension', 'Hip thrust', 'Leg curl', 'Leg extension']],
  [/back extension|hip thrust|glute/i, ['Leg curl', 'Leg extension', 'Plank']],
  [SQUAT, ['Leg press', 'Leg extension', 'Hip thrust', 'Leg curl']],
  [/triceps|pushdown|skull/i, ['Face pull', 'Cable lateral raise']],
  [PRESS, ['Machine chest press', 'Pec deck', 'Triceps pushdown', 'Face pull']],
  [PULL, ['Chest-supported DB row', 'Neutral-grip pulldown', 'Face pull', 'Reverse pec deck']],
  [/curl/i, ['Hammer curl', 'Face pull']],
  [/leg raise|crunch|ab wheel|sit-up|twist|plank/i, ['Back extension', 'Leg curl']],
];

export function active(coach) {
  return Object.entries((coach.__data().profile || {}).pain || {})
    .map(([key, v]) => ({ key, n: ratingOf(v), date: v && v.date }))
    .filter((p) => p.n > 0)
    .sort((a, b) => b.n - a.n);
}

const hitBy = (pains, name) => pains.filter((p) => loads(p.key.split('-')[0], name));

export function spare(pains, name) {
  const sore = pains.filter((p) => p.n >= 3);
  const kind = KINDS.find(([re]) => re.test(name));
  return ((kind && kind[1]) || []).find((n) => n !== name && !hitBy(sore, n).length) || null;
}

const reNote = (x, pct) => (x.note ? x.note.replace(`${x.pct}% of max`, `${pct}% of max`) : x.note);
const withPct = (x, pct) => ({ ...x, pct, note: reNote(x, pct) });

// One planned lift with today's pain applied: the same object when nothing loads a sore spot.
export function painLift(pains, x) {
  const hit = hitBy(pains, x.n)[0];
  if (!hit) return x;
  const lab = spotName(hit.key).toLowerCase();
  const main = !!x.base && x.base === x.n;
  // A sore lift skips its top single.
  if (x.top) {
    const { top, ...rest } = x;
    x = rest;
  }
  if (hit.n >= 4) return { ...x, skip: true, pain: `Skipped: it loads your ${lab} (${hit.n} of 5).` };
  if (hit.n === 3) {
    if (main) {
      const reps = parseInt(x.reps, 10) < 3 ? x.reps : '3';
      return { ...withPct(x, Math.min(x.pct || 70, 70)), sets: Math.min(x.sets, 3), reps, pain: `Technique only: your ${lab} is at 3 of 5. Stop if the pain goes up.`, mild: true };
    }
    const alt = spare(pains, x.n);
    if (!alt) return { ...x, skip: true, pain: `Skipped: it loads your ${lab} (3 of 5).` };
    return { n: alt, sets: x.sets, reps: x.pct ? '8–12' : x.reps, rpe: 7, porig: x.n, pain: `Swapped from ${x.n} to spare your ${lab} (3 of 5).` };
  }
  if (main) {
    if (hit.n < 2) return { ...x, pain: `Your ${lab} is at 1 of 5: go by feel and stop if it gets worse.`, mild: true };
    let pct = x.pct;
    while (pct > 50 && rpeAt(pct, parseInt(x.reps, 10) || 1) > 8) pct -= 2.5;
    return { ...(pct ? withPct(x, pct) : x), pain: `Your ${lab} is at 2 of 5: stay at or under RPE 8.`, mild: true };
  }
  return { ...withCount(x, Math.max(1, x.sets - 1)), pain: `One set less: your ${lab} is at ${hit.n} of 5.`, mild: true };
}

// "What changes next" on the pain check: one line per sore spot, from the lifts in the plan.
export function changeLines(pains, plan) {
  return pains.map((p) => {
    const seen = new Set();
    const bits = [];
    let covered = false; // a worse spot already decides these lifts
    for (const x of plan) {
      if (seen.has(x.n)) continue;
      seen.add(x.n);
      const hit = hitBy(pains, x.n);
      if (hit[0] !== p) {
        covered = covered || hit.includes(p);
        continue;
      }
      const y = painLift(pains, x);
      const main = x.base === x.n;
      if (y.skip) bits.push(`${x.n} skipped`);
      else if (y.porig) bits.push(`${x.n} swapped for ${y.n.toLowerCase()}`);
      else if (main) bits.push(p.n === 3 ? `${x.n} is technique only, up to 3 × 3 at 70%` : p.n === 2 ? `${x.n} stays at or under RPE 8` : `${x.n} stays`);
      else bits.push(`${x.n} one set less`);
    }
    return { key: p.key, n: p.n, name: spotName(p.key), text: bits.length ? bits.join(', ') + '.' : covered ? 'the changes above already cover it.' : 'no lifts in your plan change.' };
  });
}

// Profile patch from the pain check's picks ({ key: 0-5 }), 0 = better. Logged like before.
export function painPatch(coach, picks) {
  const pr = coach.__data().profile || {};
  const d = coach.iso(coach.today());
  const pain = { ...(pr.pain || {}) };
  const log = (pr.painLog || []).slice(-150);
  for (const [k, n] of Object.entries(picks)) {
    const old = ratingOf(pain[k]);
    if (!n && !old) continue;
    pain[k] = { ...(pain[k] || {}), lvl: lvlOf(n), n, date: d };
    if (n !== old) log.push({ d, k, l: lvlOf(n) });
  }
  return { pain, painLog: log };
}
