// The running workout as the log shows it: its cards, its totals, and saving a change to it.
// Everything is written to the session at once, so a closed app comes back exactly as it was.
import { easeWeek } from '../program/plans';
import { isRoutineKey } from '../routines/logic';
import { applyEdits, listOf } from './edits';
import { calmDay, fxOf, logCard } from './logCard';

const eased = (coach) => !isRoutineKey(coach.__view().k) && !!easeWeek(coach, coach.vW());

// Lifts deloaded today, and planned lifts you do despite the pain check, in the coach's own words.
function tellCoach(coach, id, doc, ease) {
  const dl = {};
  const over = {};
  for (const [n, f] of Object.entries((doc && doc.fx) || {})) {
    if (f.dl != null) dl[`${id}|${n}`] = !!f.dl;
    if (f.sore) over[`${id}|${n}`] = true;
  }
  coach.set({ deloadNow: ease ? new Proxy(dl, { get: (m, k) => (k in m ? m[k] : typeof k === 'string' && k.includes('|')) }) : dl, painOver: over });
}

export function logModel(coach, id) {
  const doc = coach.__data().sessions[id] || null;
  const ease = eased(coach);
  tellCoach(coach, id, doc, ease);
  const raw = coach.curPlan();
  const plan = applyEdits(raw, doc && doc.ed);
  const light = calmDay(coach);
  const cards = plan.map((x, i) => logCard(coach, x, i, id, doc, { ease, light }));
  const on = cards.filter((c) => !c.skipped);
  const rows = on.flatMap((c) => c.rows.map((r) => ({ c, r })));
  const done = rows.filter((x) => x.r.done);
  return {
    id,
    doc,
    ease,
    light,
    raw,
    plan,
    list: () => listOf(plan, doc && doc.ed),
    cards,
    on,
    skipped: cards.filter((c) => c.skipped),
    sets: rows.length,
    done: done.length,
    volume: done.reduce((a, { r }) => a + (+r.w || 0) * (+r.r || 0), 0),
    up: rows.find((x) => !x.r.done) || null,
  };
}

// Save `next` (a changed copy of the running session). sets: a set was logged, missed or taken out.
export function saveLog(store, coach, id, next, sets, now) {
  const cur = store.get().sessions[id];
  if (!cur || !cur.live) return null;
  coach.set({ data: store.get() });
  tellCoach(coach, id, next, eased(coach));
  const [, doc] = coach.sessionDoc(next.ex || {});
  for (const f of ['ed', 'fx', 'miss']) {
    if (next[f]) doc[f] = next[f];
    else delete doc[f];
  }
  if (sets) doc.act = now;
  const saved = store.putSession(id, doc);
  coach.set({ data: store.get() });
  return saved || true;
}

export { fxOf };
