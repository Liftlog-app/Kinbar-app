// Ending a workout, going on with it, and keeping what you changed.
import { isRoutineKey, keepRoutine, listRoutines, removeRoutine, routineFor } from '../routines/logic';
import { addEdits, weekNow } from '../plan/settings';
import { keepEdits, planKeep } from '../plan/edits';

import { changesFor, keepPatch } from './edits';
import { endDoc } from './logic';
import { fxOf } from './logCard';
import { logModel } from './logModel';

const LATE = 3 * 36e5; // past midnight you can still go on for as long as Home shows the result

// "<date>_r-<id>_2", "_3", …: where a finished routine run is kept, so the routine is ready again.
export function againId(sessions, id) {
  let n = 2;
  while (sessions[`${id}_${n}`]) n++;
  return `${id}_${n}`;
}

// What changed today that the plan (or routine) could keep: { rows, final, wk } or null.
function changed(coach, m, k) {
  const routine = isRoutineKey(k) ? routineFor(coach.__data(), k) : null;
  if (routine && routine.temp) return null;
  const p = coach.prog();
  const fixed = !routine && !!(p.ppl || p.periodize); // 15-week plans set sets per week
  const at = (n) => m.cards.find((c) => c.x.n === n);
  const own = (n) => { const c = at(n); return c && !c.skipped ? c.rows.filter((r) => r.done && r.tag !== 'PR' && !(c.fx.bo && c.fx.bo.k === r.k)).length : 0; };
  const ch = changesFor(m.raw, m.plan.map((x) => (x.top && fxOf(m.doc, x.n).nt ? { ...x, top: null } : x)), own, (n) => { const c = at(n); return fixed || !!(c && c.dl); }, m.doc.ed);
  const all = !routine && p.kinbar && (coach.__data().profile || {}).plan ? planKeep(ch) : ch;
  return all.rows.length ? { ...all, k, wk: coach.wkOf(coach.vW()) } : null;
}

// Ends the running workout. Returns { id, changes }, or null when nothing was logged.
export async function endWorkout(store, coach, id, now) {
  coach.set({ data: store.get() });
  const m = logModel(coach, id);
  if (!m.doc || !m.doc.live) return null;
  const k = m.doc.s;
  const changes = changed(coach, m, k);
  const doc = endDoc(m.doc, now);
  if (!doc) {
    await store.delSession(id);
    return null;
  }
  const left = m.sets - m.done;
  if (left > 0) doc.left = left;
  else delete doc.left;
  const routine = isRoutineKey(k) ? routineFor(store.get(), k) : null;
  let sid = id;
  // Routines repeat any time: the finished run gets a key of its own (once).
  if (routine && !routine.temp && id === `${doc.date}_${k}`) {
    sid = againId(store.get().sessions, id);
    await store.putSession(sid, doc);
    await store.delSession(id);
  } else await store.putSession(id, doc);
  return { id: sid, changes };
}

// Sets were left, nothing was started since, and it is still the same evening.
export function canGoOn(coach, id, now) {
  const { sessions } = coach.__data();
  const d = sessions[id];
  if (!d || d.live || !(d.left > 0) || !d.start || !d.end) return false;
  if (d.date !== coach.iso(coach.today()) && now - d.end > LATE) return false;
  if (isRoutineKey(d.s) ? !routineFor(coach.__data(), d.s) : !(coach.prog().days || []).some((x) => x.k === d.s)) return false;
  return !Object.entries(sessions).some(([i, s]) => i !== id && s && !s.src && (s.live || s.start > d.end));
}

// The same sets again, and the clock goes on from where it stood. The day is no longer done, so
// the maxes and the week are worked out without it until it is ended again.
export async function goOn(store, id, now) {
  const { end, dur, left, ...d } = store.get().sessions[id];
  await store.putSession(id, { ...d, live: true, start: now - Math.max(0, end - d.start), act: now });
  return d.s;
}

// "Keep": today's changes go into the plan, program or routine. The session then has none of its own.
export async function keepChanges(store, coach, id, ch, today) {
  const data = store.get();
  coach.set({ data });
  const pr = data.profile || {};
  const plan = !isRoutineKey(ch.k) && (coach.prog() || {}).kinbar && pr.plan;
  const patch = plan ? addEdits(coach, keepEdits(ch.final, weekNow(pr.plan, today), ch.k)) : keepPatch(coach, data, ch.k, ch.wk, ch.final, ch.rows);
  if (patch) await store.putProfile(patch);
  const cur = store.get().sessions[id];
  if (cur && cur.ed) {
    const { ed, ...doc } = cur;
    await store.putSession(id, doc);
  }
}

export const nextRoutineName = (data) => `Routine ${listRoutines(data).length + 1}`;
export async function saveRoutine(store, rid, name, id) {
  const n = name.trim() || nextRoutineName(store.get());
  await store.putProfile(keepRoutine(store.get(), rid, n));
  const d = store.get().sessions[id];
  if (d) await store.putSession(id, { ...d, dn: n });
}
export const dropRoutine = (store, rid) => store.putProfile(removeRoutine(store.get(), rid));
