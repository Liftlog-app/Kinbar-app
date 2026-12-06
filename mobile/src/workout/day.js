// One day screen (Nheil, 2026-12-06): the program's day page and the workout's day page are
// one screen. Opening a program lands on the day that's up next; swipe or tap the title for
// the other days; tap a lift to edit it; tap the week to look ahead. Plain functions here,
// the screen is WorkoutSession in WorkoutScreen.js.
import { blockAt, isBuilder, totalWeeks, toV2 } from '../program/builder';
import { planWeek } from '../program/plans';
import { simpleEdit, dayLifts } from '../program/simple';
import { isRoutineKey, routineFor, setLift, removeLift, addLifts } from '../routines/logic';
import { keyOf } from './edits';

export const pad2 = (n) => String(n).padStart(2, '0');
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const wdOf = (iso) => WD[new Date(iso + 'T00:00').getDay()];

// Days with lifting in app week W, in plan order.
export function liftDays(coach, W = coach.curW()) {
  const wk = coach.wkOf(W);
  return coach.prog().days.filter((d) => coach.planFor(d.k, wk).length);
}

// Does this plan change week by week (so looking ahead shows something)?
export function hasWeeks(coach) {
  const p = coach.prog();
  return !!(p.ppl || p.periodize || isBuilder(p));
}

// "Week 3 of 15" (or "Week 3" for plans without a set length).
export function weekPill(coach, W = coach.curW()) {
  const p = coach.prog();
  if (p.ppl || p.periodize) return `Week ${coach.wkOf(W)} of 15`;
  if (isBuilder(p)) return `Week ${coach.wkOf(W)} of ${totalWeeks(p)}`;
  return `Week ${planWeek(coach, W)}`;
}

// The block name and what's special about a week: "Hypertrophy", "Strength · deload".
export function blockText(coach, W) {
  const p = coach.prog();
  const wk = coach.wkOf(W);
  if (p.ppl || p.periodize) return coach.BNAME[coach.blk(wk)] + (wk === 5 || wk === 10 ? ' · deload' : wk === 15 ? ' · test week' : '');
  if (isBuilder(p)) {
    const { b } = blockAt(toV2(p), wk);
    return (b && b.name) || '';
  }
  return '';
}

// A day this week: done (with its weekday), up next, or neither.
export function dayStatus(coach, k, W = coach.curW()) {
  const d = coach.doneThisWeek(k, W);
  if (d && d.live !== true) return { done: true, text: `${wdOf(d.date)} ✓`, long: `done ${wdOf(d.date)} ✓` };
  if (coach.nextDay() === k) return { next: true, text: 'Up next', long: 'up next' };
  return { text: '–', long: '' };
}

// "Pull A still to do this week": days skipped this week while a later one was done.
export function stillToDo(coach, k) {
  const W = coach.curW();
  const days = liftDays(coach, W);
  const done = days.map((d) => !!coach.doneThisWeek(d.k, W));
  const lastDone = done.lastIndexOf(true);
  if (lastDone < 0) return '';
  const left = days.filter((d, i) => i < lastDone && !done[i] && d.k !== k).map((d) => d.n);
  if (!left.length) return '';
  const names = left.length === 1 ? left[0] : left.slice(0, -1).join(', ') + ' and ' + left[left.length - 1];
  return `${names} still to do this week`;
}

// The week grid for looking ahead: groups of weeks, each { name, weeks: [{ wk, W, tag, now }] }.
export function weekGrid(coach) {
  const p = coach.prog();
  const W = coach.curW();
  const now = coach.wkOf(W);
  const appW = (wk) => W + (wk - now);
  const cell = (wk, tag) => ({ wk, W: appW(wk), tag: wk === now ? 'Now' : tag, now: wk === now });
  if (p.ppl || p.periodize) {
    return [1, 2, 3].map((b) => ({
      name: coach.BNAME[b],
      weeks: [1, 2, 3, 4, 5].map((i) => {
        const wk = (b - 1) * 5 + i;
        return cell(wk, wk === 15 ? 'Test' : i === 5 ? 'Deload' : '');
      }),
    }));
  }
  if (isBuilder(p)) {
    const q = toV2(p);
    let wk = 0;
    return q.blocks.map((b, bi) => ({
      name: b.name || `Block ${bi + 1}`,
      weeks: Array.from({ length: b.weeks || 1 }, () => cell(++wk, '')),
    }));
  }
  return [];
}

// Plan for day k in app week W, with "was 4 × 8–10" against this week's plan.
export function previewRows(coach, k, W) {
  const now = coach.planFor(k, coach.wkOf(coach.curW()));
  const then = coach.planFor(k, coach.wkOf(W));
  return then.map((x) => {
    const y = now.find((z) => z.n === x.n);
    const t = target(x);
    const was = y ? target(y) : '';
    return { n: x.n, target: t, was: was && was !== t ? was : '' };
  });
}

export function target(x) {
  if (!x) return '';
  const base = x.reps ? `${x.sets} × ${x.reps}` : `${x.sets || 1} sets`;
  return x.pct ? `${base} · ${x.pct}%` : base;
}

// Back after a break (Nheil, 2026-12-06): about 10 days without a workout. Returns the last
// workout's date, or null. Asked once per break (profile.backAt holds the date answered).
export const BREAK_DAYS = 10;
export function breakSince(coach) {
  const data = coach.__data();
  let last = '';
  for (const d of Object.values(data.sessions || {})) if (d && coach.isLogged(d) && d.live !== true && d.date > last) last = d.date;
  if (!last) return null;
  const days = Math.round((new Date(coach.iso(coach.today()) + 'T00:00') - new Date(last + 'T00:00')) / 864e5);
  if (days < BREAK_DAYS) return null;
  if ((data.profile || {}).backAt === last) return null;
  return { last, days };
}

// "Ease back in": this program week runs lighter (the plan-switch ease week).
export function easeBackPatch(coach, last) {
  const p = coach.prog();
  return { program: { ...JSON.parse(JSON.stringify(p)), ease: coach.curW() }, backAt: last };
}

// ---------- the lift island outside a workout: changes the plan (or routine) for good ----------

// Where lift x of day k lives in the saved plan: { di, ei, lift } or null.
export function liftRef(coach, data, k, x) {
  const names = [x.n, keyOf(x), x.orig].filter(Boolean);
  if (isRoutineKey(k)) {
    const r = routineFor(data, k);
    const ei = r ? (r.ex || []).findIndex((e) => names.includes(e.n)) : -1;
    return ei < 0 ? null : { ei, lift: { n: r.ex[ei].n, sets: r.ex[ei].sets, reps: r.ex[ei].reps } };
  }
  const di = coach.prog().days.findIndex((d) => d.k === k);
  if (di < 0) return null;
  const lifts = dayLifts(coach, di);
  const ei = lifts.findIndex((l) => names.includes(l.n));
  return ei < 0 ? null : { di, ei, lift: lifts[ei] };
}

export function liftFieldPatch(coach, data, k, ref, f, v) {
  if (isRoutineKey(k)) {
    const r = routineFor(data, k);
    return r ? setLift(data, r.id, ref.ei, f, v) : null;
  }
  return simpleEdit.field(coach, ref.di, ref.ei, f, String(v));
}

export function liftRemovePatch(coach, data, k, ref) {
  if (isRoutineKey(k)) {
    const r = routineFor(data, k);
    return r ? removeLift(data, r.id, ref.ei) : null;
  }
  return simpleEdit.remove(coach, ref.di, ref.ei);
}

// Add lifts at the end of day k. getCoach() gives a coach on the latest data, since each
// add builds on the last.
export async function addToDay(store, getCoach, k, names) {
  if (isRoutineKey(k)) {
    const data = store.get();
    const r = routineFor(data, k);
    if (r) await store.putProfile(addLifts(data, r.id, names));
    return;
  }
  for (const n of names) {
    const c = getCoach();
    const di = c.prog().days.findIndex((d) => d.k === k);
    if (di < 0) return;
    if (dayLifts(c, di).some((l) => l.n === n)) continue;
    const patch = simpleEdit.add(c, di, n);
    if (patch) await store.putProfile(patch);
  }
}
