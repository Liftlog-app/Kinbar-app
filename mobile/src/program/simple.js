// The simple Program page (Nheil, 2026-12-04): your days, a day's lifts, and easy edits
// (swap, sets, reps, add, remove). One adapter over the two program kinds, so the page
// doesn't care which one you have:
//   Builder programs (v2): edits go to the block running this week (src/program/builder.js).
//   Everything else: edits go to the plan's days (src/program/logic.js edits, which turn
//   the built-in 15-week PPL plan into your own copy and keep your swaps, as before).
import { planWeek } from './plans';
import { blockAt, build, isBuilder, toV2 } from './builder';
import { edits, editorDays, headModel, isPeriodized, nowWeek } from './logic';

const doneThisWeek = (coach, k) => {
  const W = coach.curW();
  return !!Object.values(coach.__data().sessions).find((d) => d.s === k && coach.sW(d) === W && d.live !== true && d.ex && Object.keys(d.ex).length);
};

// Block running this week, for Builder programs.
const curBlock = (coach) => blockAt(toV2(coach.prog()), nowWeek(coach)).bi;

// The lifts of day di as the simple page edits them.
export function dayLifts(coach, di) {
  const p = coach.prog();
  if (isBuilder(p)) {
    const d = p.days[di];
    const b = p.blocks[curBlock(coach)];
    return ((b && d && b.days[d.k]) || []).map((e, ei) => ({ ei, n: e.n, sets: e.sets, reps: e.reps }));
  }
  const d = editorDays(coach)[di];
  return ((d && d.ex) || []).map((e, ei) => ({ ei, n: e.n, sets: e.sets, reps: e.reps }));
}

export function simpleModel(coach) {
  const p = coach.prog();
  const head = headModel(coach);
  const next = coach.liveSess() ? coach.liveSess()[1].s : p.days.length ? coach.nextDay() : null;
  const eyebrow = head.per ? `Week ${head.now} of 15 · ${head.eyebrow}` : head.week || `Week ${planWeek(coach)} · Your plan`;
  const sub = head.per ? head.next : `${p.days.length} day${p.days.length === 1 ? '' : 's'} a week`;
  return {
    name: head.name,
    eyebrow,
    sub,
    auto: isPeriodized(p) || isBuilder(p),
    days: p.days.map((d, di) => {
      const n = dayLifts(coach, di).length;
      const done = doneThisWeek(coach, d.k);
      return { di, k: d.k, name: d.n, done, next: !done && d.k === next, meta: done ? 'Done' : d.k === next ? 'Next' : `${n} lift${n === 1 ? '' : 's'}` };
    }),
  };
}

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

export const simpleEdit = {
  field(coach, di, ei, f, v) {
    return isBuilder(coach.prog()) ? build.field(coach, curBlock(coach), di, ei, f, v) : edits.field(coach, di, ei, f, v);
  },
  add(coach, di, name) {
    return isBuilder(coach.prog()) ? build.addEx(coach, curBlock(coach), di, name) : edits.addEx(coach, di, name);
  },
  remove(coach, di, ei) {
    return isBuilder(coach.prog()) ? build.removeEx(coach, curBlock(coach), di, ei) : edits.removeEx(coach, di, ei);
  },
};
