// Typing in the lift editor: plain functions, no drawing. A lift here is { n, sets, cols }, and a set
//   { r, kg?, auto?, pct?, rpe? }   auto: the weight Kinbar picks for it, or words when it can't say
// Fields: w weight, r reps (a number or a range), p % of max, e RPE.
import { stepReps } from '../routines/logic';
import { fitField, keyInto, stepField } from '../workout/pad';

export const KEY = { w: 'kg', r: 'r', p: 'pct', e: 'rpe' };
export const FIELD_NAME = { w: 'weight', r: 'reps', p: 'percent of max', e: 'RPE' };
export const MAX_REPS = 50;
export const num = (v) => String(+(+v).toFixed(2));
export const maxKg = (unit) => (unit === 'lb' ? 1320 : 600);

// What a box says: { t, soft } (soft: a word standing in for a number).
export function cellText(s, f) {
  if (f !== 'w') return { t: f === 'r' ? String(s.r) : num(s[KEY[f]]), soft: false };
  if (s.kg > 0) return { t: num(s.kg), soft: false };
  if (s.kg === 0) return { t: 'BW', soft: false };
  return typeof s.auto === 'number' && s.auto > 0 ? { t: num(s.auto), soft: false } : { t: s.auto || 'Not set', soft: true };
}
export const valueOf = (s, f) => (f === 'w' ? s.kg ?? s.auto : f === 'r' ? String(s.r) : s[KEY[f]]);

// The last set that changes along with set k: the ones under it that hold the same number, up to
// the first that doesn't. A weight of your own and Kinbar's pick aren't the same.
export function runEnd(sets, k, f) {
  let end = k;
  while (sets[end + 1] && valueOf(sets[end + 1], f) === valueOf(sets[k], f) && (f !== 'w' || (sets[end + 1].kg == null) === (sets[k].kg == null))) end += 1;
  return end;
}
export const textOf = (s, f) => { const v = valueOf(s, f); return typeof v === 'number' ? (v ? num(v) : '') : f === 'r' ? v : ''; };

const RANGE = /^[1-9]\d?(–([1-9]\d?)?)?$/;
const PCT = /^[1-9]\d{0,2}(\.5?)?$/;
// The text after a key ('0'-'9', 'dot', 'to', 'del', 'minus', 'plus'). fresh: the first key replaces
// what is there. A key that doesn't fit leaves it.
export function typeKey(f, key, { txt, fresh }, set, step) {
  const dir = key === 'plus' ? 1 : key === 'minus' ? -1 : 0;
  if (f === 'r') {
    const cur = txt || String(set.r);
    if (dir) return stepReps(cur.replace(/–$/, ''), dir) || cur;
    const base = fresh && key !== 'to' ? '' : txt;
    const next = key === 'del' ? (fresh ? '' : base.slice(0, -1)) : base + (key === 'to' ? '–' : key);
    return next === '' || (key !== 'dot' && RANGE.test(next)) ? next : txt;
  }
  if (f === 'p') {
    if (dir) return num(Math.max(40, Math.min(100, (txt === '' ? +set.pct : +txt) + dir * 2.5)));
    const next = keyInto(txt, key === 'dot' ? '.' : key, fresh);
    return next === '' || (PCT.test(next) && +next <= 100) ? next : fresh ? '' : txt;
  }
  const g = f === 'w' ? 'w' : 'e';
  if (dir) return stepField(g, txt === '' ? String(typeof valueOf(set, f) === 'number' ? valueOf(set, f) : '') : txt, step, dir);
  return fitField(g, keyInto(txt, key === 'dot' ? '.' : key, fresh), fresh ? '' : txt);
}

// What was typed as a value: null (weight: Kinbar picks), or undefined when it isn't one.
export function readText(f, txt, unit) {
  if (f === 'r') {
    const a = (txt.match(/\d+/g) || []).map(Number).filter((x) => x > 0 && x <= MAX_REPS).sort((x, y) => x - y);
    return !a.length ? undefined : a[1] && a[1] !== a[0] ? `${a[0]}–${a[1]}` : String(a[0]);
  }
  if (f === 'w' && txt === '') return null;
  const v = parseFloat(txt);
  if (!Number.isFinite(v)) return undefined;
  if (f === 'w') return Math.round(Math.min(maxKg(unit), Math.max(0, v)) * 4) / 4 || null;
  const [lo, hi] = f === 'p' ? [40, 100] : [6, 10];
  return Math.round(Math.max(lo, Math.min(hi, v)) * 2) / 2;
}

// The sets with value v on set k and the ones that follow it.
export function setValue(sets, k, end, f, v) {
  return sets.map((s, j) => {
    if (j < k || j > end) return s;
    const { [KEY[f]]: _, ...x } = s; // eslint-disable-line no-unused-vars
    return v == null || (f === 'w' && v === s.auto) ? x : { ...x, [KEY[f]]: v };
  });
}
export const allAuto = (sets) => sets.map(({ kg, ...s }) => s); // eslint-disable-line no-unused-vars
// What is kept of a set: not Kinbar's pick.
export const bareSets = (sets) => sets.map(({ auto, text, ...s }) => s); // eslint-disable-line no-unused-vars
export const sameSets = (a, b) => JSON.stringify(bareSets([a])) === JSON.stringify(bareSets([b]));
export const shift = (list, from, to) => { const l = [...list]; l.splice(to, 0, ...l.splice(from, 1)); return l; };
