import { allExercises } from '../program/exercises';
import { counts } from '../coach/maxes';
import { e1 } from '../coach/rpeChart';
import { matchName } from './names';
import { parseCsv, toCsv } from './csv';

// Import from Strong or Hevy and CSV export (wireframe 38, PRD 2026-12-13). Pure functions:
// the screen is ImportExport.js, the phone's file picker and share sheet are files.js.
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const p2 = (n) => String(n).padStart(2, '0');

// "2024-01-22 12:28:00" (Strong) or "28 Mar 2024, 17:29" (Hevy) → { date, ms }, phone's time zone.
export function readDate(s) {
  const t = String(s || '').trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2}))?/);
  let y, mo, d, h, mi;
  if (m) [, y, mo, d, h, mi] = m.map(Number);
  else {
    m = t.match(/^(\d{1,2}) ([A-Za-z]{3})[a-z.]* (\d{4})(?:,? (\d{1,2}):(\d{2}))?/);
    if (!m) return null;
    [d, mo, y, h, mi] = [+m[1], MON[m[2].toLowerCase()], +m[3], +m[4], +m[5]];
  }
  if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
  return { date: `${y}-${p2(mo)}-${p2(d)}`, ms: new Date(y, mo - 1, d, h || 12, mi || 0).getTime() };
}
// Strong's Duration: "1h 05m", "45m" or plain seconds → minutes.
export function readMins(s) {
  const t = String(s || '').trim();
  if (/^\d+$/.test(t)) return Math.round(+t / 60);
  const h = t.match(/(\d+)\s*h/i);
  const m = t.match(/(\d+)\s*m/i);
  return (h ? +h[1] * 60 : 0) + (m ? +m[1] : 0);
}
const num = (v) => {
  const n = parseFloat(String(v == null ? '' : v).replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};
const conv = (w, from, to) => (from === to ? w : Math.round((from === 'lb' ? w / 2.20462 : w * 2.20462) * 100) / 100);
const hash = (s) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
};

// The file's text → { app, unit, workouts: [{ title, date, ms, mins, sets: [{ raw, w, r, e }] }] }
// or { error }. unit is null when the file doesn't say (older Strong exports).
export function readFile(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) return { error: 'That file is empty.' };
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (...names) => head.findIndex((h) => names.includes(h));
  const hevy = col('exercise_title') >= 0;
  const c = hevy
    ? { date: col('start_time'), end: col('end_time'), title: col('title'), ex: col('exercise_title'), type: col('set_type'), kg: col('weight_kg'), lb: col('weight_lbs', 'weight_lb'), w: -1, r: col('reps'), e: col('rpe'), dur: -1 }
    : { date: col('date'), end: -1, title: col('workout name'), ex: col('exercise name'), type: col('set order'), kg: col('weight (kg)', 'weight (kgs)'), lb: col('weight (lb)', 'weight (lbs)'), w: col('weight'), r: col('reps'), e: col('rpe'), dur: col('duration', 'duration (sec)', 'duration (min)'), wu: col('weight unit') };
  const wCol = c.kg >= 0 ? c.kg : c.lb >= 0 ? c.lb : c.w;
  if (c.date < 0 || c.ex < 0 || c.r < 0 || wCol < 0) return { error: 'This doesn’t look like a Strong or Hevy export. Pick the CSV file that app made.', kind: 'other' };
  let unit = c.kg >= 0 ? 'kg' : c.lb >= 0 ? 'lb' : null;
  if (!unit && c.wu >= 0) {
    const u = (rows.slice(1).map((r) => r[c.wu]).find(Boolean) || '').toLowerCase();
    unit = u.startsWith('kg') ? 'kg' : u.startsWith('lb') ? 'lb' : null;
  }
  const by = new Map();
  let bad = 0;
  for (const r of rows.slice(1)) {
    const type = String(r[c.type] || '').trim().toLowerCase();
    // Warm-ups, rest timers and note rows aren't work sets.
    if (type === 'w' || type.startsWith('warm') || type === 'rest timer' || type === 'note') continue;
    const d = readDate(r[c.date]);
    const reps = Math.round(num(r[c.r]));
    const raw = String(r[c.ex] || '').trim();
    if (!d || !raw) {
      bad++;
      continue;
    }
    if (!(reps > 0)) continue; // timed and distance sets
    const title = String((c.title >= 0 && r[c.title]) || '').trim() || 'Workout';
    const key = `${r[c.date]}|${title}`;
    if (!by.has(key)) {
      const end = c.end >= 0 ? readDate(r[c.end]) : null;
      const mins = end && end.ms > d.ms ? Math.round((end.ms - d.ms) / 6e4) : c.dur >= 0 ? (head[c.dur] === 'duration (min)' ? Math.round(num(r[c.dur])) : readMins(r[c.dur])) : 0;
      by.set(key, { title: title.slice(0, 60), date: d.date, ms: d.ms, mins: Math.min(mins, 600), sets: [] });
    }
    const e = num(r[c.e]);
    by.get(key).sets.push({ raw, w: Math.max(0, num(r[wCol])), r: Math.min(reps, 999), e: e >= 1 && e <= 10 ? e : 0 });
  }
  const workouts = [...by.values()].filter((w) => w.sets.length);
  if (!workouts.length) return { error: 'No workouts with weight and reps in that file.' };
  return { app: hevy ? 'Hevy' : 'Strong', unit, workouts, bad };
}

// What an import would do, before anything is saved. fix: { file name: Kinbar name } picked
// by hand. Workouts already in Kinbar (imported before, or same day and name) are left out.
export function planImport(coach, file, { unit, fix = {} } = {}) {
  const to = coach.unit();
  const from = file.unit || unit || to;
  const known = new Set(allExercises(coach, ['Squat', 'Pause deadlift', 'Deficit deadlift', 'Larsen press', 'Spoto press', 'Pin press', 'Pin squat', 'Block pull', ...Object.values(fix)]));
  const saved = coach.__data().sessions || {};
  const have = new Set(Object.values(saved).map((d) => `${d.date}|${d.dn || ''}`));
  const names = {};
  const check = new Map();
  const sessions = {};
  const all = {}; // every workout in the file, also the ones already in Kinbar (for the maxes)
  let skipped = 0;
  for (const w of file.workouts) {
    const id = `${w.date}_imp${hash(`${file.app}|${w.ms}|${w.title}`)}`;
    const dup = !!saved[id] || have.has(`${w.date}|${w.title}`);
    const ex = {};
    for (const s of w.sets) {
      const m = names[s.raw] || (names[s.raw] = fix[s.raw] ? { n: fix[s.raw], ok: true } : matchName(s.raw, known));
      if (!m.ok) check.set(s.raw, (check.get(s.raw) || 0) + 1);
      (ex[m.n] = ex[m.n] || []).push({ w: conv(s.w, from, to), r: s.r, ...(s.e ? { e: s.e } : {}) });
    }
    all[id] = { date: w.date, ex };
    if (dup) {
      skipped++;
      continue;
    }
    const end = w.ms + Math.max(1, w.mins) * 6e4;
    sessions[id] = { date: w.date, W: coach.wOf(w.date), s: 'import', dn: w.title, ex, start: w.ms, end, dur: w.mins || 0, live: false, updated: end, act: end, src: file.app.toLowerCase() };
  }
  return {
    app: file.app,
    sessions,
    all,
    count: Object.keys(sessions).length,
    skipped,
    matched: Object.values(names).filter((m) => m.ok).length,
    check: [...check.entries()].sort((a, b) => b[1] - a[1]).map(([raw, sets]) => ({ raw, sets })),
    unitKnown: !!file.unit,
    from,
  };
}

// Best estimated squat, bench and deadlift in a set of workouts, and the set each came from:
// { Squat: { v, w, r, e, date, rough } }. A lift with no usable set is left out. Heavy sets
// (1-6 reps) from the last 12 weeks come first. Without one it takes sets of up to 10 reps,
// then older workouts, and marks the answer rough. A set without an RPE counts as all-out,
// so this errs low. In the app's unit.
export const MAX_LIFTS = [['Squat', 'Squat'], ['Bench', 'Bench press'], ['Deadlift', 'Deadlift']];
export function maxDetails(sessions, today) {
  const since = new Date(new Date(today + 'T00:00:00Z') - 84 * 864e5).toISOString().slice(0, 10);
  const out = {};
  for (const [label, n] of MAX_LIFTS) {
    const sets = [];
    for (const d of Object.values(sessions || {})) for (const x of (d && d.ex && d.ex[n]) || []) if (+x.w > 0 && +x.r > 0 && +x.r <= 10) sets.push({ x, date: d.date, now: d.date >= since });
    const tiers = [(q) => q.now && counts(q.x), (q) => q.now, (q) => counts(q.x), () => true];
    const at = tiers.findIndex((f) => sets.some(f));
    if (at < 0) continue;
    const best = sets.filter(tiers[at]).map((q) => ({ q, v: e1(+q.x.w, +q.x.r, +q.x.e || 10) })).reduce((a, b) => (b.v > a.v ? b : a));
    out[label] = { v: Math.round(best.v * 2) / 2, w: +best.q.x.w, r: +best.q.x.r, e: +best.q.x.e || 0, date: best.q.date, rough: at > 0 };
  }
  return out;
}
export const importedMaxes = (sessions, today) => Object.fromEntries(Object.entries(maxDetails(sessions, today)).map(([k, m]) => [k, m.v]));

// "5 × 180 kg on 3 Dec" (with the year when it isn't this one), shown in unit `to`.
const MONTH = Object.keys(MON).map((m) => m[0].toUpperCase() + m.slice(1));
export const toUnit = (v, from, to) => (from === to ? v : Math.round(conv(v, from, to) * 2) / 2);
export function setLine(m, from, to, today) {
  const [y, mo, d] = m.date.split('-').map(Number);
  return `${m.r} × ${Math.round(toUnit(m.w, from, to) * 2) / 2} ${to} on ${d} ${MONTH[mo - 1]}${y === +today.slice(0, 4) ? '' : ` ${y}`}`;
}

// The stored data with the import added, and a note of it on the profile.
export function withImport(data, imp, today) {
  const profile = { ...(data.profile || {}), lastImport: { app: imp.app, date: today, sessions: imp.count, matched: imp.matched, check: imp.check.length } };
  return { ...data, profile, sessions: { ...data.sessions, ...imp.sessions } };
}

// Workouts imported again after being removed: drop their delete records, and make them newer
// than the delete so the backup takes them back too.
export function undelete(data, ids) {
  const del = { ...(data.del || {}) };
  const sessions = { ...data.sessions };
  for (const id of ids) {
    const at = del[id] || 0;
    if (at && sessions[id] && (sessions[id].updated || 0) <= at) sessions[id] = { ...sessions[id], updated: at + 1 };
    delete del[id];
  }
  return { ...data, sessions, del };
}

// ---------- export ----------
// Workout columns are named like Strong's, so other apps (and Kinbar) can read the file.
export function workoutsCsv(data, unit) {
  const rows = [['Date', 'Workout Name', 'Duration (min)', 'Exercise Name', 'Set Order', `Weight (${unit})`, 'Reps', 'RPE']];
  const list = Object.values(data.sessions || {}).filter((d) => d && d.date && d.ex && !d.live).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.start || 0) - (b.start || 0)));
  for (const d of list) {
    const s = d.start ? new Date(d.start) : null;
    const when = `${d.date} ${s ? `${p2(s.getHours())}:${p2(s.getMinutes())}` : '12:00'}:00`;
    for (const [n, sets] of Object.entries(d.ex)) sets.forEach((x, i) => rows.push([when, d.dn || 'Workout', d.dur || '', n, i + 1, +x.w || 0, +x.r || 0, x.e || '']));
  }
  return toCsv(rows);
}

// Every attempt of every saved meet.
export function meetsCsv(profile) {
  const rows = [['Date', 'Meet', 'Bodyweight', 'Unit', 'Lift', 'Attempt', 'Weight', 'Result', 'Total', 'DOTS', 'IPF GL']];
  const r1 = (v) => (+v > 0 ? Math.round(v * 100) / 100 : '');
  for (const m of [...((profile && profile.meets) || [])].reverse()) {
    for (const [lift, tries] of Object.entries(m.lifts || {})) {
      (tries || []).forEach((a, i) => rows.push([m.date, m.name || 'Meet', r1(m.bw), m.unit || '', lift, i + 1, +a.w || 0, a.good ? 'Good' : 'No lift', r1(m.total), r1(m.dots), r1(m.gl)]));
    }
  }
  return toCsv(rows);
}

export const imported = (data) => Object.keys(data.sessions || {}).filter((id) => data.sessions[id] && data.sessions[id].src);

// Takes imported workouts out again: all of them, or `ids` when an import is undone. last: what the
// profile then says was imported last. Your own workouts stay.
export function withoutImport(data, now, ids = imported(data), last) {
  const sessions = { ...data.sessions };
  const del = { ...(data.del || {}) };
  for (const id of ids) {
    if (!sessions[id]) continue;
    del[id] = Math.max(now, sessions[id].updated || 0);
    delete sessions[id];
  }
  const profile = { ...(data.profile || {}) };
  if (last) profile.lastImport = last;
  else delete profile.lastImport;
  return { ...data, profile, sessions, del };
}
// What Remove took out, back in place.
export function putImportBack(data, sessions, last) {
  return undelete({ ...data, profile: { ...(data.profile || {}), ...(last ? { lastImport: last } : {}) }, sessions: { ...data.sessions, ...sessions } }, Object.keys(sessions));
}

// The maxes your workouts point to, when they are not the plan's: [{ k, was, v }]. Only for a week
// after an import, so it doesn't stand there for good.
export function newMaxes(data, today) {
  const { maxes, lastImport } = data.profile || {};
  if (!maxes || !lastImport || !imported(data).length) return [];
  const left = new Date(`${today}T00:00:00Z`) - new Date(`${lastImport.date}T00:00:00Z`);
  if (!(left < 7 * 864e5)) return [];
  const best = maxDetails(data.sessions, today);
  const list = Object.keys(best).map((k) => ({ k, was: +maxes[k] || 0, v: best[k].v }));
  return list.some((x) => Math.abs(x.v - x.was) >= 1) ? list : [];
}
