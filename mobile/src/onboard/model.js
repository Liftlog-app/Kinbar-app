// What onboarding shows from your answers: the calendar, the blocks, the heavy days and the
// projected total. Blocks and weeks come from the app's real plan (src/plan/meet.js), so what you
// see is what you get.
import { addDays, dayNum, mondayOf, weeksOut } from '../plan/rules';
import { OFF_BLOCKS, dayTemplates, meetKinds } from '../plan/meet';
import { LB, dots } from '../plan/scores';

export const LIFTS = ['Squat', 'Bench', 'Deadlift'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const DAYN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAYF = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const dow = (iso) => dayNum(iso) - dayNum(mondayOf(iso)); // 0 = Monday
export const shortD = (iso) => `${MON[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`; // "Mar 6"
export const longD = (iso) => `${DAYN[dow(iso)]}, ${shortD(iso)}`; // "Sat, Mar 6"
export const fullD = (iso) => `${DAYF[dow(iso)]}, ${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;

// "1,234.5" without Intl, so every phone writes it the same way.
export function fmtN(n) {
  const v = Math.round(n * 10) / 10;
  const [i, d] = String(Math.abs(v)).split('.');
  return `${v < 0 ? '−' : ''}${i.replace(/\B(?=(\d{3})+$)/g, ',')}${d ? `.${d}` : ''}`;
}
export const num = (v) => {
  const n = parseFloat(String(v == null ? '' : v).replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// ---------- calendar (screen 2): 13 months, this one first
export function monthOf(today, m) {
  const y = +today.slice(0, 4);
  const at = +today.slice(5, 7) - 1 + m;
  const Y = y + Math.floor(at / 12);
  const M = at % 12;
  const first = `${Y}-${String(M + 1).padStart(2, '0')}-01`;
  const days = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate();
  return { label: `${MON[M]}${m && !M ? ` ${Y}` : ''}`, first, lead: dow(first), days, day: (d) => addDays(first, d - 1) };
}
export const monthsBetween = (today, iso) => (+iso.slice(0, 4) - +today.slice(0, 4)) * 12 + +iso.slice(5, 7) - +today.slice(5, 7);
export const suggested = (today) => addDays(mondayOf(today), 75); // a Saturday, 11 weeks counting this one

// ---------- blocks: [[name, weeks, height of the line]]
export const OFF = [['Hypertrophy', 5, 0.4], ['Strength', 4, 0.7], ['Peak & test', 3, 1]];
const HIGH = { off: ['Off-season', 0.3], vol: ['Volume', 0.45], str: ['Strength', 0.72], peak: ['Peak', 1], last: ['Peak', 1], taper: ['Taper', 0.55] };
export function blocks(w) {
  const out = [];
  for (const x of meetKinds(w)) {
    const [n, h] = HIGH[x.off ? 'off' : x.k];
    const l = out[out.length - 1];
    if (l && l[0] === n) l[1]++;
    else out.push([n, 1, h]);
  }
  return out;
}

// ---------- the week: which days are heavy
const HEAVY_LIFT = { squat: 'squat', bench: 'bench', dl: 'deadlift' };
const heavyOf = (tpl) => {
  const h = tpl[3].find((x) => x[1] === 'heavy');
  return h ? HEAVY_LIFT[h[0]] : '';
};
export const heavyLine = (days) =>
  `Heavy ${dayTemplates(days).filter(heavyOf).map((x) => `${heavyOf(x)} ${DAYN[x[2]]}`).join(', ')}.`;

// ---------- the projection (screen 5)
// Competing lifters add roughly 0.2 % to their total a week on average (Latella 2020, 15 years
// of meets); a 12-week prep has given about 5 to 8 % per lift, or up to 0.5 % a week or more
// (2024 preseason study). So: 0.2 % low, 0.3 % shown, 0.4 % high, half speed after 16 weeks, and
// slower for lifters who are already strong.
const RATE = [0.002, 0.003, 0.004];
export const PLATES = { kg: [60, 100, 140, 180, 220, 260, 300, 340], lb: [135, 225, 315, 405, 495, 585, 675, 765] };
export const BNAME = { hyp: 'Hypertrophy', vol: 'Volume', str: 'Strength', peak: 'Peak', taper: 'Taper', test: 'Peak & test' };

// The plan's weeks: { k: block, i: week of the block, off, rest: an easy week }.
export function planWeeks(kind, W) {
  const out = [];
  if (kind === 'off') {
    for (const [k, n] of OFF_BLOCKS) for (let i = 0; i < n; i++) out.push({ k, i, off: false, rest: k !== 'test' && n >= 3 && i === n - 1 });
    return out;
  }
  for (const x of meetKinds(W)) out.push({ k: x.k === 'last' ? 'peak' : x.k, i: x.wi, off: !!x.off, rest: !!x.deload });
  return out;
}

export const dotsOf = (a, total) => {
  const kg = a.unit === 'lb' ? LB : 1;
  return num(a.bw) ? dots(a.sex, num(a.bw) * kg, total * kg) : 0;
};

export function aheadModel(a, today) {
  const g = a.kind === 'off' ? 'off' : 'meet';
  const D = a.meet;
  const u = a.unit;
  const W = g === 'off' ? 12 : weeksOut(today, D);
  const ks = planWeeks(g, W);
  const step = u === 'lb' ? 5 : 2.5;
  const R = (v) => Math.round(v / step) * step;
  const cur = LIFTS.map((k) => num(a.maxes[k]));
  const now = cur.reduce((x, y) => x + y, 0);
  const d = dotsOf(a, now);
  const slower = d > 450 ? 0.5 : d > 400 ? 0.75 : 1;
  const eff = Math.min(W, 16) + Math.max(0, W - 16) * 0.5;
  const gain = W < 2 ? [0, 0, 0] : RATE.map((x) => x * eff * slower);
  const to = cur.map((x) => x + R(x * gain[1]));
  const end = to.reduce((x, y) => x + y, 0);
  const lo = Math.min(now + R(now * gain[0]), end);
  const hi = Math.max(now + R(now * gain[2]), end);
  const wk = (i) => addDays(mondayOf(today), 7 * i);
  const prep = g === 'meet' && W > 16 ? W - 16 : 0;
  return { g, D, W, ks, cur, to, now, end, lo, hi, prep, wk, unit: u };
}

// ---------- the plan
export const WHAT = { hyp: 'Sets of 6', vol: 'Sets of 5', str: 'Sets of 3', peak: 'Doubles and singles', test: 'Up to new maxes', taper: 'Light and fresh' };

// The blocks to tap: far-off meets show the two stages, everything else its blocks.
export function planBlocks(M) {
  const out = [];
  M.ks.forEach((w, i) => {
    const id = M.prep ? (i < M.prep ? 'off' : 'prep') : w.k;
    const q = out[out.length - 1];
    if (q && q.id === id) q.b = i + 1;
    else out.push({ id, a: i, b: i + 1 });
  });
  return out;
}
