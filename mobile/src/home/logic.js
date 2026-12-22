import { DAY_INK } from '../theme/tokens';
import { planWeek } from '../program/plans';
// Home tab logic (rebuild step S9). Ports the HTML app's renderHome, endWeek / reopenWeek
// and the weekly report numbers as plain functions over the copied coach.

const logged = (coach) => Object.values(coach.__data().sessions).filter((d) => Object.keys(d.ex || {}).length);

// Plan for day k today, without changing the coach's view for good.
export function planOn(coach, date, k) {
  const v = coach.__view();
  const keep = { date: v.date, k: v.k, W: v.W };
  coach.set({ view: { date, k, W: null } });
  const P = coach.curPlan().filter((x) => !x.skip && !x.extra);
  coach.set({ view: keep });
  return P;
}

// Today card: no program, a workout in progress, or the next day due (with time estimate).
export function heroModel(coach, now) {
  const p = coach.prog();
  const td = coach.iso(coach.today());
  const all = logged(coach);
  const L = coach.liveSess();
  if (!p.days.length) return { kind: 'empty' };
  if (L) {
    const day = p.days.find((d) => d.k === L[1].s);
    return {
      kind: 'live',
      k: L[1].s,
      color: coach.dayColor(L[1].s),
      name: L[1].dn || (day && day.n) || 'Workout',
      start: L[1].start,
      sets: Object.values(L[1].ex || {}).flat().length,
      age: now - L[1].start,
    };
  }
  const k = coach.nextDay();
  const day = p.days.find((d) => d.k === k);
  const P = planOn(coach, td, k);
  const sets = P.reduce((a, x) => a + (+x.sets || 0), 0);
  const past = all.filter((d) => d.s === k && d.dur);
  const mins = past.length ? Math.round(past.reduce((a, d) => a + d.dur, 0) / past.length / 5) * 5 : Math.max(20, Math.round((sets * 2.6) / 5) * 5);
  const todayDone = all.filter((d) => d.date === td && !d.live);
  const done = todayDone.length ? todayDone[todayDone.length - 1] : null;
  const wk = coach.wkOf(coach.curW());
  const photo = P.find((x) => coach.PHOTOS[x.n]);
  return {
    kind: 'today',
    k,
    color: DAY_INK,
    name: day.n,
    eyebrow:
      (done ? 'Done today ✓ · up next' : 'Today') +
      (p.periodize ? ` · Week ${wk} ${coach.BNAME[coach.blk(wk)]}${wk === 5 || wk === 10 ? ' deload' : wk === 15 ? ' test' : ''}` : ''),
    meta: `${P.length} exercises · ${sets} sets · about ${mins} min`,
    names: P.slice(0, 3).map((x) => x.n).join(' · ') + (P.length > 3 ? ` · +${P.length - 3}` : ''),
    photo: photo ? photo.n : null,
    doneLine: done ? `Today you did ${done.dn || 'a workout'}${done.dur ? ' in ' + done.dur + ' min' : ''}.` : '',
  };
}

// This week: the 7-day strip, workouts done, streak, volume and minutes.
export function weekModel(coach) {
  const p = coach.prog();
  const td = coach.iso(coach.today());
  const cW = coach.wOf(td);
  const W = coach.curW();
  const all = logged(coach);
  const ws = coach.weekStartISO(cW);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(ws + 'T00:00');
    d.setDate(d.getDate() + i);
    const date = coach.iso(d);
    return {
      date,
      letter: d.toLocaleDateString(undefined, { weekday: 'narrow' }),
      num: d.getDate(),
      today: date === td,
      future: date > td,
      dots: all.filter((s) => s.date === date).slice(0, 2).map((s) => coach.dayColor(s.s)),
    };
  });
  const weekLogs = all.filter((d) => coach.sW(d) === W && !d.live);
  // Streak: weeks in a row (ending this week or last) with at least min(3, days) workouts.
  const need = Math.min(3, p.days.length || 3);
  let streak = 0;
  for (let w = cW - (weekLogs.length >= need ? 0 : 1); w >= 1; w--) {
    if (all.filter((d) => d.date >= coach.startISO() && coach.wOf(d.date) === w).length >= need) streak++;
    else break;
  }
  const vol = weekLogs.reduce((t, d) => t + Object.values(d.ex).flat().reduce((x, q) => x + (+q.w || 0) * (+q.r || 0), 0), 0);
  return {
    W,
    label: coach.wkLabel(W),
    count: weekLogs.length,
    planned: p.days.length,
    days,
    streak,
    vol: Math.round(vol),
    mins: weekLogs.reduce((a, d) => a + (d.dur || 0), 0),
  };
}

// End week / Undo (profile.endW), as the HTML app's endWeek / reopenWeek.
export function endWeekModel(coach, W) {
  const e = coach.endedW();
  const last = e.length ? Math.max(...e) : 0;
  return {
    W,
    endLabel: `End ${coach.wkLabel(W)} → start ${coach.wkLabel(W + 1)}`,
    armedLabel: `Tap again: end ${coach.wkLabel(W)}, start ${coach.wkLabel(W + 1)}`,
    undo: last && last === W - 1 ? { W: last, label: `Undo · reopen ${coach.wkLabel(last)}` } : null,
  };
}
export function endWeekPatch(coach, W) {
  const e = coach.endedW().filter((x) => x !== W);
  e.push(W);
  e.sort((a, b) => a - b);
  return { patch: { endW: e }, msg: `${coach.wkLabel(W)} ended. You're on ${coach.wkLabel(W + 1)} now.` };
}
export function reopenWeekPatch(coach, W) {
  return { patch: { endW: coach.endedW().filter((x) => x !== W) }, msg: `${coach.wkLabel(W)} reopened. You're back on it.` };
}

// 15-week plan progress (periodized programs only).
export function blockModel(coach) {
  const p = coach.prog();
  if (!p.periodize) return null;
  const wk = coach.wkOf(coach.curW());
  const nb = wk < 5 ? { w: 5, t: 'Deload' } : wk < 6 ? { w: 6, t: 'Strength block' } : wk < 10 ? { w: 10, t: 'Deload' } : wk < 11 ? { w: 11, t: 'Peak block' } : wk < 15 ? { w: 15, t: 'Test week' } : { w: 16, t: 'New cycle' };
  const left = nb.w - wk;
  return {
    wk,
    phase: coach.BNAME[coach.blk(wk)] + (wk === 5 || wk === 10 ? ' deload' : wk === 15 ? ' test week' : ''),
    bars: Array.from({ length: 15 }, (_, i) => ({ blk: coach.blk(i + 1), state: i + 1 < wk ? 'past' : i + 1 === wk ? 'now' : 'next' })),
    next: `${nb.t} ${left === 1 ? 'next week' : 'in ' + left + ' weeks'}`,
  };
}

// New estimated-1RM bests in the last 21 days, newest first, one per lift.
export function recentRecords(coach, max = 3) {
  const cutD = coach.today();
  cutD.setDate(cutD.getDate() - 21);
  const cut = coach.iso(cutD);
  const prs = [];
  const byLift = {};
  for (const d of [...logged(coach)].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    for (const [n, st] of Object.entries(d.ex)) {
      const v = coach.bestEst(st);
      if (!v) continue;
      const prev = byLift[n] || 0;
      if (prev && v > prev * 1.005 && d.date >= cut) prs.push({ n, v, prev, date: d.date });
      if (v > prev) byLift[n] = v;
    }
  }
  prs.sort((a, b) => (a.date < b.date ? 1 : -1));
  const seen = new Set();
  const keep = [];
  for (const r of prs) {
    if (!seen.has(r.n)) {
      seen.add(r.n);
      keep.push({ ...r, when: coach.fmtD(r.date), est: Math.round(r.v), pct: ((r.v / r.prev - 1) * 100).toFixed(1) });
    }
  }
  return keep.slice(0, max);
}

// Shortcut tiles under the week.
export function tilesModel(coach) {
  const p = coach.prog();
  const W = coach.curW();
  const rw = W - 1;
  const act = Object.entries(coach.pains()).filter(([, v]) => v && v.lvl > 0);
  return {
    body: act.length ? act.map(([k, v]) => coach.painLabel(k) + ' ' + v.lvl + '/10').join(', ') : 'No pain logged',
    report: rw >= 1 && logged(coach).some((d) => coach.sW(d) === rw) ? { RW: rw, label: `Week ${planWeek(coach, rw)} is ready` } : { RW: W, label: 'See your weekly summary' },
    program: p.name.replace(/ · 15-week blocks/, ''),
    history: `${logged(coach).length} workouts logged`,
  };
}

// The weekly coach report for week RW, as the HTML app's reportHTML shows it.
export function reportModel(coach, RW) {
  const r = coach.weekReport(RW);
  const cur = coach.curW();
  const vch = r.pv ? Math.round((r.v / r.pv - 1) * 100) : null;
  const endD = new Date(coach.weekStartISO(RW + 1) + 'T00:00');
  endD.setDate(endD.getDate() - 1);
  return {
    RW,
    title: `Week ${planWeek(coach, RW)} report`,
    range: `${coach.fmtD(r.ws)} – ${RW === cur ? 'today' : coach.fmtD(coach.iso(endD))}`,
    canPrev: RW > 1,
    canNext: RW < cur,
    stats: [
      { k: 'Workouts', v: `${r.done}${r.planned ? '/' + r.planned : ''}`, s: `${r.sets} set${r.sets === 1 ? '' : 's'}${r.mins ? ' · ' + r.mins + ' min' : ''}` },
      { k: 'Volume', v: Math.round(r.v).toLocaleString(), s: `${coach.unit()}${vch == null || RW === cur ? '' : ` · ${vch > 0 ? '+' : ''}${vch}% vs week before`}` },
      { k: 'New bests', v: String(r.prs.length), s: r.prs[0] ? `${r.prs[0].n} +${r.prs[0].pct.toFixed(1)}%` : 'est. 1RM records' },
      { k: 'Readiness', v: r.rAvg == null ? '–' : r.rAvg.toFixed(1), s: 'average out of 5' },
    ],
    focus: r.focus,
    lifts: [...r.lifts]
      .sort((a, b) => (b.pct ?? -999) - (a.pct ?? -999))
      .slice(0, 6)
      .map((l) => ({
        n: l.n,
        best: `${Math.round(l.bt)} ${coach.unit()}`,
        vs: l.pct == null ? 'first time' : (l.pct > 0 ? '+' : '') + l.pct.toFixed(1) + '%',
        dir: l.pct == null ? '' : l.pct > 0.5 ? 'up' : l.pct < -0.5 ? 'down' : '',
      })),
  };
}

// More tab (Nheil, 2026-12-03): the short detail beside Program and History.
export function moreModel(coach) {
  const p = coach.prog();
  const W = coach.curW();
  const n = logged(coach).length;
  return {
    program: p.periodize ? `Week ${coach.wkOf(W)} of 15` : `Week ${planWeek(coach, W)}`,
    history: `${n} workout${n === 1 ? '' : 's'}`,
  };
}
