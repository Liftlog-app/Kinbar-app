import { appNow } from '../device/clock';

// Routines (Nheil, 2026-12-04): your own workouts, not in a program. Do any of them, any
// time, in any order, as often as you like. They live in profile.routines (a new field):
//   [{ id, name, ex: [{ n, sets, reps }], at, temp? }]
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
  return r ? (r.ex || []).map((e) => ({ n: e.n, sets: +e.sets || DEFAULT_SETS, reps: e.reps || DEFAULT_REPS, rpe: null })) : [];
}

const logged = (d) => !!(d && d.ex && Object.keys(d.ex).length && d.live !== true);
export function lastDone(data, k) {
  let best = null;
  for (const d of Object.values((data && data.sessions) || {})) if (d && d.s === k && logged(d) && (!best || d.date > best)) best = d.date;
  return best;
}

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day0 = (iso) => new Date(iso + 'T00:00');
// "today", "yesterday", "Tue" (this past week), else "12 Nov".
export function whenText(iso, todayIso) {
  if (!iso) return '';
  const days = Math.round((day0(todayIso) - day0(iso)) / 864e5);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return DOW[day0(iso).getDay()];
  const d = day0(iso);
  return `${d.getDate()} ${MON[d.getMonth()]}`;
}
const daysAgo = (iso, todayIso) => Math.round((day0(todayIso) - day0(iso)) / 864e5);

// The Routines list: least recently done first is suggested (never done counts as oldest).
export function routinesModel(data, todayIso) {
  const rs = listRoutines(data).map((r, i) => {
    const k = routineKey(r.id);
    const last = lastDone(data, k);
    const n = (r.ex || []).length;
    return { id: r.id, k, name: r.name, n, i, last, lifts: `${n} lift${n === 1 ? '' : 's'}` };
  });
  let sug = null;
  for (const r of rs) if (r.n && (!sug || (r.last || '') < (sug.last || ''))) sug = r;
  return rs.map((r) => {
    const when = r.last ? whenText(r.last, todayIso) : '';
    const ago = r.last ? daysAgo(r.last, todayIso) : 0;
    const meta =
      r === sug && rs.length > 1
        ? `Suggested · ${r.last ? `last done ${ago >= 2 && ago < 7 ? `${ago} days ago` : when}` : 'not done yet'}`
        : `${r.lifts}${r.last ? ` · last done ${when}` : ''}`;
    return { ...r, suggested: r === sug && rs.length > 1, meta };
  });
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
export const addLifts = (data, id, names) =>
  editRoutine(data, id, (r) => {
    const have = new Set(r.ex.map((e) => e.n));
    for (const n of names) {
      if (have.has(n)) continue;
      have.add(n);
      r.ex.push({ n, sets: DEFAULT_SETS, reps: DEFAULT_REPS });
    }
    return r;
  });
export const setLift = (data, id, ei, field, v) =>
  editRoutine(data, id, (r) => {
    if (r.ex[ei]) r.ex[ei][field] = field === 'sets' ? Math.max(1, Math.min(10, +v || 1)) : v;
    return r;
  });
export const removeLift = (data, id, ei) =>
  editRoutine(data, id, (r) => {
    r.ex.splice(ei, 1);
    return r;
  });
export const renameLift = (data, id, from, to) =>
  editRoutine(data, id, (r) => {
    const e = r.ex.find((z) => z.n === from);
    if (e) e.n = to;
    return r;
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
  if (nums.some((n) => +n + dir < 1)) return null;
  let i = 0;
  return s.replace(/\d+/g, (m) => {
    i++;
    return String(Math.min(50, +m + dir));
  });
}
