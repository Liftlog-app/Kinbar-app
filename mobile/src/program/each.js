// Sets of one lift with different numbers: 8, 8, 6 reps, or 80, 80, 85 kg. A lift entry in a routine,
// a program of your own or a changed plan day can have one optional field next to sets and reps:
//   each: [{ r, kg?, pct?, rpe? }]   one per set, only there when the sets differ
// The entry's own sets, reps, kg, pct and rpe stay those of the first set, so anything that doesn't
// know `each` still reads a valid lift. And `each` only counts while it agrees with them: code that
// changes only the sets or the reps gets that number on every set.
const AIMS = ['kg', 'pct', 'rpe'];
const same = (a, b) => (+a || 0) === (+b || 0);

export function eachOf(e) {
  const l = e && e.each;
  if (!Array.isArray(l) || l.length < 2 || l.length !== +e.sets || l.some((s) => !s || !s.r)) return null;
  const a = l[0];
  if (String(a.r) !== String(e.reps) || !same(a.kg, e.kg) || (a.pct && !same(a.pct, e.pct)) || (a.rpe && !same(a.rpe, e.rpe))) return null;
  return l;
}

// The lift as set k has it (past the last one: as the last).
export function atSet(e, k) {
  const l = eachOf(e);
  if (!l) return e;
  const s = l[Math.min(k, l.length - 1)];
  const { each, kg, ...x } = e; // eslint-disable-line no-unused-vars
  return { ...x, reps: s.r, ...(s.pct ? { pct: s.pct } : null), ...(s.rpe ? { rpe: s.rpe } : null), ...(+s.kg > 0 ? { kg: +s.kg } : null) };
}

// Its sets one by one: [{ r, kg?, pct | rpe }]. aim: which of the two an entry with both goes by.
export function setsOf(e, aim) {
  const pick = (x, k) => {
    const list = String(x.reps).split(/\s*,\s*/); // "5, 3, 1", from an older app
    const out = { r: list.length > 1 ? list[Math.min(k, list.length - 1)] : String(x.reps) };
    if (+x.kg > 0) out.kg = +x.kg;
    if (aim && x[aim]) out[aim] = x[aim];
    return out;
  };
  return Array.from({ length: Math.max(1, +e.sets || 1) }, (_, k) => pick(atSet(e, k), k));
}

// The entry with these sets. `each` is only written when they differ.
export function withSets(e, sets) {
  const { each, kg, ...x } = e; // eslint-disable-line no-unused-vars
  const clean = sets.map((s) => ({ r: String(s.r), ...Object.fromEntries(AIMS.filter((f) => +s[f] > 0).map((f) => [f, +s[f]])) }));
  const a = clean[0];
  const out = { ...x, sets: clean.length, reps: a.r, ...Object.fromEntries(AIMS.filter((f) => a[f]).map((f) => [f, a[f]])) };
  if (clean.some((s) => JSON.stringify(s) !== JSON.stringify(a))) out.each = clean;
  return out;
}

// n sets: the last ones go, or more like the last one come.
export function withCount(e, n) {
  const l = eachOf(e);
  const { each, ...x } = e; // eslint-disable-line no-unused-vars
  return l ? withSets(e, Array.from({ length: n }, (_, k) => l[Math.min(k, l.length - 1)])) : { ...x, sets: n };
}
// The same reps on every set.
export const withReps = (e, reps) => {
  const { each, ...x } = e; // eslint-disable-line no-unused-vars
  return { ...x, reps };
};
// Without your own weights: they were for another lift, or Kinbar picks again.
export function withoutKg(e) {
  const l = eachOf(e);
  const { each, kg, ...x } = e; // eslint-disable-line no-unused-vars
  return l ? withSets(x, l.map(({ kg: _, ...s }) => s)) : x; // eslint-disable-line no-unused-vars
}

// ---------- words ----------
// "80–85" of a list of numbers, "80" when they are all the same, '' when there are none.
export function span(list, text = (v) => String(v)) {
  const l = list.filter((v) => +v > 0).map(Number);
  if (!l.length) return '';
  const [a, b] = [Math.min(...l), Math.max(...l)];
  return a === b ? text(a) : `${text(a)}–${text(b)}`;
}
// "3 × 8", or "4 sets" when the reps differ.
export function setsText(e, x = ' × ') {
  const l = eachOf(e);
  return l && l.some((s) => s.r !== l[0].r) ? `${l.length} sets` : `${e.sets}${x}${e.reps}`;
}
// The aims of its sets: 'kg', 'pct' or 'rpe' as "70–80", or '' when the entry has none.
export const aimSpan = (e, f, text) => span((eachOf(e) || [e]).map((s) => s[f]), text);
