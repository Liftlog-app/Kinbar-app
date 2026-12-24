// What onboarding shows from your answers: the blocks in the goal dock, the week line, the
// projected total with its highlights (screen 5) and how heavy each week is (screen 6). Blocks
// and weeks come from the app's real plan (src/plan/meet.js), so what you see is what you get.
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

// ---------- the week (screen 4): 7 heights and how wide each bump is
export const WIDE = { 60: 0.17, 75: 0.22, 90: 0.27 };
const HEAVY_LIFT = { squat: 'squat', bench: 'bench', dl: 'deadlift' };
const heavyOf = (tpl) => {
  const h = tpl[3].find((x) => x[1] === 'heavy');
  return h ? HEAVY_LIFT[h[0]] : '';
};
export function weekShape(days, len) {
  const h = [0, 0, 0, 0, 0, 0, 0];
  for (const x of dayTemplates(days)) h[x[2]] = heavyOf(x) ? 1 : 0.5;
  return [...h, WIDE[len] || WIDE[75]];
}
export const heavyLine = (days) =>
  `Heavy ${dayTemplates(days).filter(heavyOf).map((x) => `${heavyOf(x)} ${DAYN[x[2]]}`).join(', ')}.`;

// ---------- the total (screen 3): one stretch per lift, as steep as that lift is big
const SHARE = [0.36, 0.24, 0.4]; // a usual split, only to shape the part still to come
export function liftShape(maxes) {
  const v = LIFTS.map((k) => num(maxes[k]));
  const k = v.reduce((a, x, i) => (x ? a + SHARE[i] : a), 0);
  const s = v.reduce((a, x) => a + x, 0);
  const w = v.map((x, i) => x || (k ? s / k : 1) * SHARE[i]);
  const T = w[0] + w[1] + w[2];
  let f = 0;
  while (f < 3 && v[f]) f++;
  return [f, w[0] / T, (w[0] + w[1]) / T];
}

// ---------- the projection (screen 5)
// Competing lifters add roughly 0.2 % to their total a week on average (Latella 2020, 15 years
// of meets); a 12-week prep has given about 5 to 8 % per lift, or up to 0.5 % a week or more
// (2024 preseason study). So: 0.2 % low, 0.3 % shown, 0.4 % high, half speed after 16 weeks, and
// slower for lifters who are already strong.
const RATE = [0.002, 0.003, 0.004];
const PLATES = { kg: [60, 100, 140, 180, 220, 260, 300, 340], lb: [135, 225, 315, 405, 495, 585, 675, 765] };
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
  // How the gain is spread: easy weeks add little, heavier blocks more.
  const pace = ks.map((w) => (w.rest ? 0.25 : { hyp: 0.8, vol: 0.85, str: 1.1, peak: 1.3, test: 1.3, taper: 1.1 }[w.k]));
  const sum = pace.reduce((x, y) => x + y, 0);
  let run = 0;
  const frac = [0, ...pace.map((x) => (run += x) / sum)];
  const wk = (i) => addDays(mondayOf(today), 7 * i);
  const load = (i, p) => R((cur[i] * p) / 100);
  const H = [];
  const add = (i, t, s, when) => H.push({ i, x: Math.min(W - 0.4, i + 0.5), t, s, when: when || `Week ${i + 1} · ${shortD(wk(i))}` });

  const prep = g === 'meet' && W > 16 ? W - 16 : 0;
  if (prep) add(prep, 'Meet prep starts', 'Kinbar switches over by itself and tells you.');
  const s0 = ks.findIndex((w, i) => w.k === 'str' && i >= prep);
  if (s0 > 0) add(s0, 'The weights get heavy', `Squat 4 × 3 at ${fmtN(load(0, 80))} ${u} and climbing.`);
  const lastPk = g === 'meet' && W > 1 ? W - 2 : -1;
  if (lastPk >= 0) add(lastPk, `${fmtN(load(2, 90))} ${u} deadlift single`, 'Your last heavy pull before the meet.');
  // A number worth chasing: a new plate a side if one is in reach, otherwise a round number.
  let best = null;
  let onDay = '';
  for (const i of [2, 0, 1]) {
    const p = PLATES[u].find((x) => x > cur[i] && x <= to[i]);
    if (p) {
      best = [i, p, u === 'lb' ? (p - 45) / 90 : (p - 20) / 40];
      break;
    }
  }
  if (!best) {
    const q = u === 'lb' ? 25 : 10;
    for (const i of [2, 0, 1]) {
      const p = Math.floor(to[i] / q) * q;
      if (p > cur[i] && p <= to[i]) {
        best = [i, p, 0];
        break;
      }
    }
  }
  if (best) {
    const [i, p, n] = best;
    const need = (p - cur[i]) / (to[i] - cur[i]);
    const k = Math.max(0, Math.min(W - 1, frac.findIndex((f) => f >= need - 1e-9) - 1));
    const lift = LIFTS[i].toLowerCase();
    if (g === 'meet' && k === W - 1) onDay = n ? `${plural(n, 'plate')} on the ${lift}?` : `A ${p} ${u} ${lift}?`;
    else add(k, n ? `${plural(n, 'plate')} on the ${lift}` : `${p} ${u} ${lift}`, n ? `${p} ${u} could be within reach by now.` : 'Could be within reach by now.');
  }
  if (g === 'meet' && W === 1) add(0, 'Opener practice', `Squat 1 × ${fmtN(load(0, 85))} ${u}. Smooth and fast.`, 'This week');
  H.sort((x, y) => x.i - y.i);
  const go = to.map(fmtN).join(' / ');
  H.push({
    i: W - 1,
    x: W,
    end: true,
    when: g === 'off' ? `Week 12 · ${shortD(wk(11))}` : onDay ? `Meet day · ${shortD(D)}` : longD(D),
    t: g === 'off' ? 'Test your new maxes' : onDay || 'Meet day',
    s: end > now ? `${g === 'off' ? 'Aim for' : 'Go for'} ${go}.` : `Show what you have: ${go}.`,
  });
  return { g, D, W, ks, cur, to, now, end, lo, hi, frac, H, prep, wk, unit: u };
}

// The total at week x (0 … W) on the way to `end`.
export function totalAt(M, x, end = M.end) {
  const i = Math.min(M.W - 1, Math.floor(x));
  return M.now + (end - M.now) * (M.frac[i] + (M.frac[i + 1] - M.frac[i]) * (x - i));
}

// ---------- the plan (screen 6): the main lifts' weight each week, % of max. The heavy sets of
// PRESC in src/plan/meet.js (squat's numbers); easy weeks are 10 % lighter.
const HEAVY = {
  hyp: (i) => Math.min(70 + 2.5 * i, 77.5),
  vol: (i) => Math.min(72.5 + 2.5 * i, 77.5),
  str: (i) => Math.min(80 + 2.5 * i, 87.5),
  peak: (i) => Math.min(87.5 + 2.5 * i, 90),
  test: (i) => (i === 2 ? 100 : Math.min(87.5 + 2.5 * i, 90)),
  taper: () => 85,
};
export const WHAT = { hyp: 'Sets of 6', vol: 'Sets of 5', str: 'Sets of 3', peak: 'Doubles and singles', test: 'Up to new maxes', taper: 'Light and fresh' };
export const loads = (M) => M.ks.map((w, n) => (w.k === 'peak' && n === M.W - 2 ? 92.5 : HEAVY[w.k](w.i) - (w.rest ? 10 : 0)));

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
export const weekRows = (M, days, today) =>
  dayTemplates(days).slice().sort((a, b) => a[2] - b[2]).filter((x) => M.g === 'off' || addDays(mondayOf(today), x[2]) < M.D).map((x) => [DAYN[x[2]], x[1]]);
