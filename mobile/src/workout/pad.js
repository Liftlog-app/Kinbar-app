// Typing on the number pad: plain functions, no drawing.
import { stepWeight } from './focusLog';

// Typing a key into a field value. fresh: the first key replaces what was there.
export function keyInto(val, key, fresh) {
  const s = fresh ? '' : String(val || '');
  if (key === 'del') return s.slice(0, -1);
  if (key === '.') return s.includes('.') ? s : (s || '0') + '.';
  return (s === '0' ? '' : s) + key;
}

// −/+ on the field being typed: weight by the plate step, reps by 1, RPE by 0.5 (6–10).
export function stepField(f, val, step, dir) {
  if (f === 'w') return stepWeight(val, step, dir);
  if (f === 'r') return String(Math.max(0, (+val || 0) + dir));
  const e = (+val || 8) + dir * 0.5;
  return String(Math.min(10, Math.max(6, e)));
}

// An RPE that can be logged: 6 to 10 in half points, else ''.
export function rpeOk(e) {
  const n = parseFloat(e);
  return n >= 6 && n <= 10 && Number.isInteger(n * 2) ? String(n) : '';
}

// What a field can hold, so a long number never breaks the table: weight up to 4 digits and
// 2 decimals (6 characters in all), reps up to 2 digits, RPE 6-10 in half points. A key that
// doesn't fit is ignored; on RPE a new digit starts over (8 then 9 is 9). "1" is kept while
// typing because it can become 10; it is never logged on its own (rpeOk).
export function fitField(f, next, prev) {
  const s = String(next);
  if (s === '') return s;
  if (f === 'w') return s.length <= 6 && /^\d{1,4}(\.\d{0,2})?$/.test(s) ? s : prev;
  if (f === 'r') return /^\d{1,2}$/.test(s) ? String(+s) : prev;
  const fits = (x) => /^(1|10|[6-9](\.[05]?)?)$/.test(x);
  if (fits(s)) return s;
  const last = s.slice(-1);
  return s.length > 1 && fits(last) ? last : prev;
}

