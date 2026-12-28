// What the Workout tab says today, matched to the interactive Workout design: the plan and its
// bar, the week's days with the lifts of whichever one you look at, a card when the plan needs
// something first (life.js), and a free session when one is running. Plain data, no drawing.
import { cardModel } from './logic';
import { logModel } from './logModel';
import { canGoOn } from './end';
import { missesOf } from './logCard';
import { eachOf, setsText, span } from '../program/each';
import { trimLift } from '../coach/today';
import { DAYS, LIFTS_OF, dayText, dow, gainOf, liftPoints, logged } from '../home/lifts';
import { addDays, dayNum, mondayOf, weeksOut } from '../plan/rules';
import { planOf } from '../plan/view';
import { blockRuns } from '../plan/meet';
import { blockNow } from '../plan/settings';
import { easeToday, liftDays, lifeModel, prepStartsNow } from '../plan/life';
import { attemptsModel, recentMeet } from '../meet/model';
import { isBuilder, totalWeeks } from '../program/builder';
import { isOwn, rawWeek, totalAt } from '../program/own';
import { nameOf, planWeek } from '../program/plans';
import { isRoutineKey } from '../routines/logic';

const num = (v) => String(Math.round(v * 100) / 100);
const lower = (n) => n.charAt(0).toLowerCase() + n.slice(1);
export const monthDay = (iso) => dayText(iso).slice(5);
export const sessionsOf = (coach) => Object.entries(coach.__data().sessions || {});

// ---------- lifts as rows: [name, "3 × 5", "117.5 kg"] ----------
// A top single gets a line of its own over the day's sets, which then carry no name.
export function rowsOf(coach, x, c, live) {
  if (x.skip || !c) return [{ n: x.n, sets: '', kg: 'Skipped', soft: true, skip: true }];
  const u = coach.unit();
  const mixed = eachOf(x);
  const right = (r) => (+r.phW > 0 || +r.w > 0 ? { kg: `${num(+(r.w !== '' ? r.w : r.phW))} ${u}`, w: +(r.w !== '' ? r.w : r.phW) } : { kg: coach.equipOf(x.n) === 'Bodyweight' ? 'Bodyweight' : r.phE ? `RPE ${r.phE}` : '', soft: true });
  const line = (rows, n, sets) => {
    const done = live ? rows.filter((r) => r.done).length : 0;
    const at = right(rows.find((r) => !r.done) || rows[0]);
    // Before you start, sets with different weights say from what to what.
    const all = !live && at.w && mixed ? span(rows.map((r) => r.phW), num) : '';
    return { n, sets, of: rows.length, done, ...at, ...(all ? { kg: `${all} ${u}` } : null) };
  };
  const top = c.rows.length && c.rows[0].label === 'Top' ? c.rows[0] : null;
  // The PR single and back-off set you added today aren't part of what the plan asked for.
  const rest = (top ? c.rows.slice(1) : c.rows).filter((r) => r.tag !== 'PR' && !(c.fx && c.fx.bo && c.fx.bo.k === r.k));
  const out = [];
  if (top) out.push(line([top], x.n, `1 × ${top.phR || top.r}${top.phE ? ` @ ${top.phE}` : ''}`));
  if (rest.length) {
    const reps = x.reps && !String(x.reps).includes(',') && !(mixed && / sets$/.test(setsText(x))) ? String(x.reps) : '';
    // The main and second lift say how hard, too (Nheil 2026-12-27): "3 × 3 @ 7", the RPE the log
    // suggests. Other lifts show theirs where the weight goes; your own program stays as you wrote it.
    const rpe = x.pct && coach.prog().kinbar && rest[0].phE ? ` @ ${rest[0].phE}` : '';
    out.push(line(rest, top ? '' : x.n, reps ? `${rest.length} × ${reps}${rpe}` : `${rest.length} ${rest.length === 1 ? 'set' : 'sets'}`));
  }
  return out;
}

// The lifts of day k, on a coach put on that day and week. Ends where it began.
export function onDay(coach, date, k, W, fn) {
  const v = coach.__view();
  const keep = { date: v.date, k: v.k, W: v.W };
  coach.set({ view: { date, k, W } });
  try {
    return fn(coach.vid());
  } finally {
    coach.set({ view: keep });
  }
}
export const planned = (coach, plan, id) => plan.filter((x) => !x.extra).map((x, i) => ({ x, c: x.skip ? null : cardModel(coach, x, i, id, null) }));
const setCount = (list) => list.reduce((a, l) => a + (l.c ? l.c.rows.length : 0), 0);
const linesOf = (coach, list, live) => list.flatMap((l) => rowsOf(coach, l.x, l.c, live));

// "about 70 min": your own time on this day so far, else worked out from the sets.
function minsFor(coach, k, sets) {
  const past = sessionsOf(coach).filter(([, d]) => logged(d) && d.s === k && d.dur);
  return past.length ? Math.max(5, Math.round(past.reduce((a, [, d]) => a + d.dur, 0) / past.length / 5) * 5) : Math.max(10, Math.round((sets * 2.6) / 5) * 5);
}

// A finished workout's lifts, from what was logged.
export function doneRows(coach, id, d) {
  const u = coach.unit();
  return Object.entries(d.ex).filter(([, st]) => Array.isArray(st)).flatMap(([n, st]) => {
    const missed = missesOf(d, n);
    const lost = missed.length ? [{ sets: `${missed.length} missed`, kg: +missed[0].w > 0 ? `${num(+missed[0].w)} ${u}` : '', w: +missed[0].w, soft: true }] : [];
    if (!st.length) return lost.map((r) => ({ n, gain: 0, ...r }));
    const groups = [];
    for (const s of st) {
      const g = groups[groups.length - 1];
      if (g && g.w === +s.w && g.r === +s.r) g.n++;
      else groups.push({ w: +s.w, r: +s.r, n: 1 });
    }
    const label = LIFTS_OF[n];
    const gain = label ? gainOf(liftPoints(coach, label), id) : 0;
    const kg = (w) => (w > 0 ? { kg: `${num(w)} ${u}`, w } : { kg: 'Bodyweight', soft: true });
    // Sets that all differ say less than how many there were and the heaviest one.
    const rows = groups.length <= 2 ? groups.map((g) => ({ sets: `${g.n} × ${g.r}`, ...kg(g.w) })) : [{ sets: `${st.length} sets`, ...kg(Math.max(...st.map((s) => +s.w || 0))) }];
    return rows.concat(lost).map((r, i) => ({ n: i ? '' : n, ...(i ? null : { gain }), ...r }));
  });
}

// ---------- the week ----------
const word = (n) => (/dead/i.test(n) ? 'Deadlift' : /bench|press/i.test(n) ? 'Bench' : /squat/i.test(n) ? 'Squat' : null);
// "Squat" for a tab that is a quarter of the card wide.
export function shortName(name, first) {
  const head = name.split(/ · | \+ /)[0];
  return word(head) || (/^day \d+$/i.test(head) ? word(first || '') || (first ? first.split(' ')[0] : head) : head.split(' ')[0]);
}

// The days of app week W: { k, name, date (Kinbar's plan only) }.
export function daysOf(coach, today, W) {
  const plan = planOf(coach.__data().profile || {});
  const names = Object.fromEntries((coach.prog().days || []).map((d) => [d.k, d.n]));
  if (!plan) return liftDays(coach, W).map((d) => ({ k: d.k, name: d.n, date: null }));
  const raw = weeksOut(plan.start, today) - 1 + (W - coach.wOf(today));
  const N = plan.weeks.length;
  const w = plan.weeks[plan.kind === 'off' ? ((raw % N) + N) % N : Math.max(0, Math.min(N - 1, raw))];
  // An off-season plan goes round: the same week, one or more rounds later.
  const round = plan.kind === 'off' ? Math.floor(Math.max(0, raw) / N) * N * 7 : 0;
  return w.days.map((d) => ({ k: d.k, name: names[d.k] || d.k, date: addDays(d.date, round) }));
}

const whenText = (today, date) => {
  const n = dayNum(date) - dayNum(today);
  return n === 1 ? 'Tomorrow' : n < 7 ? DAYS[dow(date)] : dayText(date);
};
const nice = (n, own) => (own ? n : lower(n.split(' · ')[0]));

// One week as the tab shows it. W defaults to the week the next session is in.
export function weekModel(coach, today, now, W = coach.curW()) {
  const own = isOwn(coach.prog());
  const L = coach.liveSess();
  const days = daysOf(coach, today, W);
  if (!days.length) return null;
  const found = days.map((d) => sessionsOf(coach).find(([, s]) => s && s.s === d.k && (s.live || logged(s)) && coach.sW(s) === W) || null);
  const live = L ? days.findIndex((d, i) => found[i] && found[i][0] === L[0]) : -1;
  const next = W === coach.curW() ? coach.nextDay() : null;
  let up = live;
  if (up < 0) {
    const at = Math.max(0, days.findIndex((d) => d.k === next));
    up = days.map((_, j) => (at + j) % days.length).find((i) => !found[i]);
    if (up === undefined || W !== coach.curW()) up = -1;
  }
  const trained = sessionsOf(coach).some(([, d]) => logged(d) && !d.src && d.date === today && days.concat(coach.prog().days).some((x) => x.k === d.s));
  const date = up >= 0 ? days[up].date : null;
  const rest = live < 0 && up >= 0 && (date ? date > today : trained);
  const small = (d, i) => (d.date ? DAYS[dow(d.date)].slice(0, 3) : days.length > 4 ? String(i + 1) : `Day ${i + 1}`);
  const long = (d, i) => (d.date ? DAYS[dow(d.date)] : `Day ${i + 1}`);
  const count = found.filter((f, i) => f && i !== live).length;
  const recovery = coach.prog().kinbar && /^Recovery/.test(blockOf(coach, today, W));
  return {
    W,
    up,
    live,
    rest,
    recovery,
    cap: recovery ? `${days.length} easy session${days.length === 1 ? '' : 's'}` : 'This week',
    count: `${count} of ${days.length} done`,
    full: count === days.length,
    days: days.map((d, i) => ({ k: d.k, small: small(d, i), long: long(d, i), name: d.name, short: shortName(d.name, firstLift(coach, d.k, W)), done: !!found[i] && i !== live, id: found[i] ? found[i][0] : null, date: d.date })),
    // The button that leads back to the day that is up.
    back: up < 0 ? '' : !rest ? 'Back to today' : `Back to ${days[up].date ? long(days[up], up) : `day ${up + 1}`}`,
    own,
    body: (i) => dayBody(coach, today, now, { W, days, found, live, up, rest, recovery, own, long }, i),
  };
}
// The session after the one you just did: { k, name, date, when, rows }, in the week you're on or in
// week W. Null when nothing is left.
export function coming(coach, today, now, W) {
  const w = weekModel(coach, today, now, W);
  if (!w || (w.up < 0 && (W == null || w.full))) return null;
  const i = Math.max(0, w.up);
  const { date, k, name } = w.days[i];
  return { k, name, date, when: !date ? '' : date <= today ? 'Today' : whenText(today, date), rows: w.body(i).rows };
}
const firstLift = (coach, k, W) => {
  const L = coach.planFor(k, coach.wkOf(W));
  return L.length ? L[0].n : '';
};
function blockOf(coach, today, W) {
  const plan = planOf(coach.__data().profile || {});
  if (!plan) return '';
  const N = plan.weeks.length;
  const raw = weeksOut(plan.start, today) - 1 + (W - coach.wOf(today));
  return plan.weeks[plan.kind === 'off' ? ((raw % N) + N) % N : Math.max(0, Math.min(N - 1, raw))].block;
}

// The day you look at: its words, its lifts and what its button does.
function dayBody(coach, today, now, w, i) {
  const d = w.days[i];
  const [id, s] = w.found[i] || [];
  const base = { k: d.k, title: d.name };
  if (i === w.live) return { ...base, ...liveBody(coach, id, s), cap: 'In progress', act: 'live', label: `Back to ${nice(d.name, w.own)}` };
  if (s) {
    const sets = Object.values(s.ex).reduce((a, st) => a + (Array.isArray(st) ? st.length : 0), 0) + missesOf(s).length;
    const ago = dayNum(today) - dayNum(s.date);
    return {
      ...base,
      title: s.dn || d.name,
      id,
      cap: ago <= 0 ? 'Done today' : ago === 1 ? 'Done yesterday' : ago < 7 ? `Done ${DAYS[dow(s.date)]}` : `Done ${dayText(s.date)}`,
      meta: `${sets} set${sets === 1 ? '' : 's'}${s.dur ? ` in ${s.dur} min` : ''}`,
      rows: doneRows(coach, id, s),
      act: 'see',
      more: canGoOn(coach, id, now), // sets were left: "Keep going"
    };
  }
  const up = i === w.up;
  return onDay(coach, today, d.k, w.W, (sid) => {
    const ease = up && !w.rest && easeToday(coach, today, sid);
    const list = planned(coach, up && !w.rest ? coach.curPlan() : coach.fullPlan(), sid);
    const sets = setCount(list);
    const lifts = list.filter((l) => l.c).length;
    const when = !up ? w.long(d, i) : w.rest ? (d.date ? `Up next · ${whenText(today, d.date)}` : 'Up next') : ease ? 'Today · a little lighter' : 'Today';
    return {
      ...base,
      cap: when,
      meta: `${lifts} lift${lifts === 1 ? '' : 's'} · ${sets} sets · ${w.recovery ? 'nothing above RPE 7' : `about ${minsFor(coach, d.k, sets)} min`}`,
      rows: linesOf(coach, list),
      act: !up ? 'back' : w.rest ? 'early' : 'start',
    };
  });
}

function liveBody(coach, id, s) {
  return onDay(coach, s.date, s.s, coach.sW(s), () => {
    const m = logModel(coach, id);
    const list = m.cards.map((c) => ({ x: c.x, c: c.skipped ? null : c }));
    const of = m.sets;
    const sets = m.done;
    coach.set({ deloadNow: {}, painOver: {} }); // the tab looks at other days too
    const light = !isRoutineKey(s.s) && coach.roughToday();
    return { rows: linesOf(coach, list, true), sets, of, start: s.start, meta: `${sets} of ${of} set${of === 1 ? '' : 's'}${light ? ' · lighter day' : ''}` };
  });
}

// ---------- the plan card ----------
// at: how far the bar is filled, in weeks. last: where you stopped, when there was a break.
export function planCard(coach, today, life) {
  const pr = coach.__data().profile || {};
  const p = coach.prog();
  if (!p.days.length || (life && life.kind === 'done')) return null;
  const ahead = coach.curW() - coach.wOf(today); // 1 once this week's days are all done
  const plan = planOf(pr);
  if (plan) {
    const N = plan.weeks.length;
    const raw = weeksOut(plan.start, today) - 1 + (life ? 0 : ahead);
    const i = plan.kind === 'off' ? ((raw % N) + N) % N : Math.max(0, Math.min(N - 1, raw));
    const w = plan.weeks[i];
    const rec = w.block === 'Recovery';
    const over = life && (life.kind === 'meetday' || life.kind === 'ask'); // the plan is full on meet day
    const at = over ? N : i + (life && life.kind === 'ready' ? 0.25 : life && life.kind === 'block' ? 0.1 : life && life.kind === 'recovery' && life.done ? 0.9 : 0.5);
    return {
      name: plan.kind === 'meet' ? `Meet plan · ${monthDay(plan.meet)}` : rec ? 'After the meet' : 'Off-season',
      right: rec ? (w.days.length ? 'Recovery week' : 'Rest week') : `Week ${i + 1} of ${N}`,
      week: i + 1,
      n: N,
      blocks: blockRuns(plan).map((b) => [b.name, b.weeks]),
      at,
      last: life && life.kind === 'missed' ? Math.max(0, Math.min(at, i - (weeksOut(life.last, today) - 1) + (coach.weekDone(coach.wOf(life.last)) ? 1 : 0.5))) : null,
      prep: prepStartsNow(coach, today),
    };
  }
  const total = isBuilder(p) ? totalWeeks(p) : 0;
  const wk = isOwn(p) ? Math.max(1, Math.min(total, rawWeek(coach))) : total ? coach.wkOf(coach.curW()) : planWeek(coach);
  return {
    name: nameOf(p),
    right: total ? `Week ${wk} of ${total}` : `Week ${wk}`,
    week: wk,
    n: total,
    blocks: total > 1 ? p.blocks.map((b) => [b.name, b.weeks || 1]) : [],
    at: wk - 0.5,
    last: null,
  };
}

// ---------- special cards ----------
const fact = (label, value, testID) => ({ label, value, testID });
// life.js says what is going on; this adds the facts the card shows. All from saved data.
export function lifeCard(coach, today, life = lifeModel(coach, today)) {
  if (!life) return null;
  const pr = coach.__data().profile || {};
  const unit = coach.unit();
  if (life.kind === 'ready' || life.kind === 'meetday') {
    const saved = pr.attempts && pr.attempts.meet === life.meet ? pr.attempts : { meet: life.meet };
    const m = attemptsModel(coach, today, saved);
    return { ...life, unit, days: dayNum(life.meet) - dayNum(today), attempts: m.lifts.filter((l) => l.att[0] > 0).map((l) => [l.label, ...l.att]) };
  }
  if (life.kind === 'missed') {
    return {
      ...life,
      facts: [
        fact('You’re back in', `Week ${life.week}, ${life.block}`),
        fact('First session', life.light ? 'About 5% lighter' : 'As planned'),
        ...(life.meet && life.light ? [fact('Peak and Taper', 'As planned')] : []),
      ],
    };
  }
  if (life.kind === 'rest') return { ...life, unit, result: recentMeet(pr, today) };
  if (life.kind === 'recovery') return { ...life, count: weekModel(coach, today, 0, coach.wOf(today)) };
  if (life.kind === 'block') {
    const plan = planOf(pr);
    const N = plan.weeks.length;
    let j = weeksOut(plan.start, today) - 2; // the week before this one
    const at = (n) => plan.weeks[((n % N) + N) % N].block;
    let len = 0;
    while (j - len >= 0 && at(j - len) === life.ended && len < N) len++;
    const from = totalAt(coach, addDays(mondayOf(today), -7 * len - 1));
    const to = totalAt(coach, today);
    return { ...life, unit, weeks: len, from, to, nextWeeks: blockNow(pr.plan, today).of };
  }
  if (life.kind === 'done' && life.kin && pr.plan) return { ...life, kin: { ...life.kin, short: kinShort(pr.plan, today) } };
  if (life.kind === 'ask') return { ...life, late: weeksOut(life.meet, today) > 2 };
  return life;
}
// Where Kinbar's plan is now, in a few words, while another program runs.
function kinShort(spec, today) {
  if (spec.kind === 'meet') {
    if (today > spec.meet) return 'Its meet date has passed.';
    const n = weeksOut(today, spec.meet) - 1;
    return n < 1 ? 'Meet week' : `${n} week${n === 1 ? '' : 's'} to your meet`;
  }
  const b = blockNow(spec, today);
  return `${b.name} · week ${b.week} of ${b.of}`;
}

// ---------- everything ----------
export function tabModel(coach, now) {
  const today = coach.iso(coach.today());
  const L = coach.liveSess();
  const free = L && (isRoutineKey(L[1].s) || !coach.prog().days.some((d) => d.k === L[1].s));
  const life = L ? null : lifeCard(coach, today);
  // A free session done today is told on the Free session row.
  const extra = sessionsOf(coach).filter(([, d]) => logged(d) && !d.src && d.date === today && isRoutineKey(d.s)).sort(([, a], [, b]) => (b.end || 0) - (a.end || 0))[0];
  const inWeek = !life || (life.kind === 'recovery' && !life.done);
  return {
    today,
    date: dayText(today),
    unit: coach.unit(),
    empty: !coach.prog().days.length,
    plan: planCard(coach, today, life),
    life,
    week: inWeek && coach.prog().days.length ? weekModel(coach, today, now) : null,
    free: free ? { name: L[1].dn || 'Workout', temp: L[1].dn === 'Quick workout', ...liveBody(coach, L[0], L[1]) } : null,
    freeDone: extra ? extra[1].dn || 'Workout' : null,
  };
}

// ---------- readiness: today's lifts as planned, and on a lighter day ----------
export function readyModel(coach, k, today, W = null) {
  return onDay(coach, today, k, W, (id) => {
    const ease = coach.backToday();
    const full = (ease ? coach.curPlan() : coach.fullPlan()).filter((x) => !x.extra && !x.skip);
    const trims = !ease && !!coach.prog().kinbar && !isRoutineKey(k);
    const one = (x, i) => rowsOf(coach, x, cardModel(coach, x, i, id, null));
    const rows = full.flatMap((x, i) => {
      const a = one(x, i);
      const y = trims ? trimLift(x) : x;
      const b = y === x ? a : one(y, i);
      const last = b[b.length - 1];
      return a.map((r, j) => {
        if (a.length > b.length && j === 0) return { ...r, off: true };
        return { ...r, lite: { sets: last.sets, of: last.of, kg: last.kg, w: last.w } };
      });
    });
    const count = (l) => l.reduce((n, r) => n + r, 0);
    const p = coach.prog();
    const plan = planCard(coach, today, null);
    return {
      rows,
      trims,
      sets: count(rows.map((r) => r.of)),
      less: count(rows.map((r) => (r.off ? 0 : r.lite.of))),
      where: isRoutineKey(k) || !p.days.length ? '' : plan ? plan.right.replace(/ of \d+$/, '') : '',
      unit: coach.unit(),
    };
  });
}
