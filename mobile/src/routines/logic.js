import { appNow } from '../device/clock';

// Routines (Nheil, 2026-12-04): your own workouts, not in a program. Do any of them, any
// time, in any order, as often as you like. They live in profile.routines (a new field):
//   [{ id, name, ex: [{ n, sets, reps, kg? }], at, temp? }]
// kg: a weight of your own on that lift, in the app's unit; without it Kinbar picks.
// A routine's sessions are saved like any other workout, with s = "r-<id>", so the coach
// (suggestions, plateaus, ghosts, records) works on them unchanged: it looks up each lift by
// name across all sessions. Routines never touch program weeks: weekDone and nextDay only
// look at the program's own days.
// temp: an "Empty workout" not saved as a routine yet (hidden from the list).

export const R_PREFIX = 'r-';
export const DEFAULT_SETS = 3;
export const DEFAULT_REPS = '8–12';

export const isRoutineKey = (k) => typeof k === 'string' && k.startsWith(R_PREFIX);
export const routineKey = (id) => R_PREFIX + id;
const idOf = (k) => (isRoutineKey(k) ? k.slice(R_PREFIX.length) : null);

const all = (data) => (data && data.profile && Array.isArray(data.profile.routines) ? data.profile.routines : []);
export const listRoutines = (data) => all(data).filter((r) => r && !r.temp);
export const routineById = (data, id) => all(data).find((r) => r && r.id === id) || null;
export const routineFor = (data, k) => (isRoutineKey(k) ? routineById(data, idOf(k)) : null);

// The coach's plan for a routine day: its lifts with no RPE target (the coach's default).
export function routinePlan(data, k) {
  const r = routineFor(data, k);
  return r ? (r.ex || []).map((e) => ({ n: e.n, sets: +e.sets || DEFAULT_SETS, reps: e.reps || DEFAULT_REPS, rpe: null, ...(+e.kg > 0 ? { kg: +e.kg } : null) })) : [];
}

const logged = (d) => !!(d && d.ex && Object.keys(d.ex).length && d.live !== true);
export function lastDone(data, k) {
  let best = null;
  for (const d of Object.values((data && data.sessions) || {})) if (d && d.s === k && logged(d) && (!best || d.date > best)) best = d.date;
  return best;
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// "last done today", "last done Saturday" (this past week), "last done 19 days ago", "not done yet".
export function lastText(iso, todayIso) {
  if (!iso) return 'not done yet';
  const days = Math.round((new Date(`${todayIso}T00:00`) - new Date(`${iso}T00:00`)) / 864e5);
  if (days <= 0) return 'last done today';
  if (days === 1) return 'last done yesterday';
  if (days < 7) return `last done ${DOW[new Date(`${iso}T00:00`).getDay()]}`;
  return `last done ${days < 60 ? `${days} days ago` : `${MON[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`}`;
}

// The list, longest ago first (never done counts as oldest). The first one is suggested.
export function routinesModel(data, todayIso) {
  const rs = listRoutines(data)
    .map((r) => ({ r, id: r.id, k: routineKey(r.id), name: r.name, n: (r.ex || []).length, last: lastDone(data, routineKey(r.id)) }))
    .sort((a, b) => ((a.last || '') < (b.last || '') ? -1 : (a.last || '') > (b.last || '') ? 1 : 0));
  const sug = rs.length > 1 ? rs.find((r) => r.n) : null;
  return rs.map((r) => {
    const t = lastText(r.last, todayIso);
    return { ...r, suggested: r === sug, meta: r === sug ? `Suggested · ${t}` : t[0].toUpperCase() + t.slice(1) };
  });
}

// "4 lifts · 12 sets · about 30 min", '' with no lifts.
export function factLine(r) {
  const n = r.ex.length;
  const sets = r.ex.reduce((a, e) => a + (+e.sets || 0), 0);
  return n ? `${n} lift${n === 1 ? '' : 's'} · ${sets} set${sets === 1 ? '' : 's'} · about ${Math.max(10, Math.round(sets / 2) * 5)} min` : '';
}

let seq = 0;
export const newId = (now = appNow()) => now.toString(36) + (seq++ % 1296).toString(36).padStart(2, '0');

const save = (data, list) => ({ routines: list });
// Profile patches. Each returns { routines } for store.putProfile.
export function addRoutine(data, { name, ex = [], temp = false, now = appNow() }) {
  const r = { id: newId(now), name: String(name || 'Routine').slice(0, 40), ex: ex.map((n) => (typeof n === 'string' ? { n, sets: DEFAULT_SETS, reps: DEFAULT_REPS } : n)), at: now };
  if (temp) r.temp = true;
  // Only one unsaved Empty workout at a time.
  const keep = all(data).filter((x) => !(temp && x.temp));
  return { patch: save(data, [...keep, r]), routine: r };
}
export function editRoutine(data, id, fn) {
  return save(data, all(data).map((r) => (r.id === id ? fn(JSON.parse(JSON.stringify(r))) || r : r)));
}
export function removeRoutine(data, id) {
  return save(data, all(data).filter((r) => r.id !== id));
}
// Changes to one routine, saved or not yet: each takes it and gives it back changed.
export const withLifts = (r, names) => {
  const have = new Set(r.ex.map((e) => e.n));
  return { ...r, ex: [...r.ex, ...names.filter((n) => !have.has(n) && have.add(n)).map((n) => ({ n, sets: DEFAULT_SETS, reps: DEFAULT_REPS }))] };
};
export const withLift = (r, i, more) => ({ ...r, ex: r.ex.map((e, j) => (j === i ? { ...e, ...more } : e)) });
export const withKg = (r, i, v) => ({ ...r, ex: r.ex.map((e, j) => { if (j !== i) return e; const { kg, ...x } = e; return v > 0 ? { ...x, kg: v } : x; }) }); // eslint-disable-line no-unused-vars
// Another lift in its place: your own weight was for the old one.
export const withSwap = (r, i, n) => withKg(withLift(r, i, { n }), i, null);
export const without = (r, i) => ({ ...r, ex: r.ex.filter((_, j) => j !== i) });
export const withMove = (r, from, to) => {
  const ex = [...r.ex];
  ex.splice(to, 0, ...ex.splice(from, 1));
  return { ...r, ex };
};
export const addLifts = (data, id, names) => editRoutine(data, id, (r) => withLifts(r, names));
export const renameLift = (data, id, from, to) =>
  editRoutine(data, id, (r) => {
    const i = r.ex.findIndex((z) => z.n === from);
    return i < 0 ? r : withSwap(r, i, to);
  });
export const keepRoutine = (data, id, name) =>
  editRoutine(data, id, (r) => {
    delete r.temp;
    if (name && name.trim()) r.name = name.trim().slice(0, 40);
    return r;
  });

// Reps go up or down by one, keeping a range a range: "6–8" → "7–9".
export function stepReps(reps, dir) {
  const s = String(reps);
  const nums = s.match(/\d+/g);
  if (!nums) return null;
  if (nums.some((n) => +n + dir < 1 || +n + dir > Math.max(50, +n))) return null;
  return s.replace(/\d+/g, (m) => String(+m + dir));
}
