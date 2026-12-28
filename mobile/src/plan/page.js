// The plan page: how long to go, the road there, one week at a time. Every word and number on it,
// for Kinbar's meet plan, off-season and the weeks after a meet, and for your own program. The
// drawing is in PlanScreen.js. All of it is counted the way the Workout tab counts (workout/tab.js).
import { shortD, longD } from '../onboard/model';
import { rpeAt } from '../coach/rpeChart';
import { doneRows, sessionsOf, weekModel } from '../workout/tab';
import { logged } from '../home/lifts';
import { isOwn, ownView } from '../program/own';
import { blockAt, planEntry } from '../program/builder';
import { RULES, addDays, dayNum, mondayOf, weeksOut } from './rules';
import { lifeModel } from './life';
import { aimSpan, eachOf, setsText } from '../program/each';
import { rpeText, targetsOf } from './targets';
import { buildSpec, planOf, planView } from './view';

const num = (v) => String(Math.round(v * 100) / 100);
const plural = (n, w) => [n, `${w}${n === 1 ? '' : 's'}`];
export const span = (from) => {
  const to = addDays(from, 6);
  return `${shortD(from)} to ${from.slice(0, 7) === to.slice(0, 7) ? +to.slice(8, 10) : shortD(to)}`;
};

// A planned lift as rows [name, "3 × 3 @ 7", "82.5%"]: weights are only known for this week. A top
// single gets a line of its own over the sets.
export function planRows(l, mode, unit) {
  const out = [];
  if (l.top) out.push({ n: l.n, sets: '1 × 1', kg: `RPE ${l.top}`, soft: true });
  const pct = l.pct ? Math.round(l.pct * 10) / 10 : 0;
  const effort = pct ? rpeAt(pct, parseInt(String(l.reps), 10) || 1) : 0;
  const rpe = pct ? rpeText(pct, l.reps) : l.rpe ? `RPE ${l.rpe}` : '';
  const right = l.kg > 0 ? { kg: `${num(l.kg)} ${unit}` } : pct && mode !== 'rpe' ? { kg: `${num(pct)}%` } : { kg: rpe.replace(' or less', ''), soft: true };
  if (eachOf(l)) {
    const kg = aimSpan(l, 'kg', num);
    const at = aimSpan(l, 'pct', num);
    const e = aimSpan(l, 'rpe', num);
    out.push({ n: l.n, sets: setsText(l), ...(kg ? { kg: `${kg} ${unit}` } : at ? { kg: `${at}%` } : { kg: e ? `RPE ${e}` : '', soft: true }) });
    return out;
  }
  out.push({ n: l.top ? '' : l.n, sets: `${l.sets} × ${l.reps}${pct && mode !== 'rpe' && !l.own && effort >= 6 ? ` @ ${effort}` : ''}`, ...right });
  return out;
}

export function planPage(coach, today, now) {
  const pr = coach.__data().profile || {};
  const own = isOwn(coach.prog());
  const v = own ? ownView(coach) : planView(coach, today);
  if (!v) return null;
  const plan = own ? null : planOf(pr);
  const N = v.bars.length;
  const Wt = coach.wOf(today);
  const ahead = coach.curW() - Wt; // 1 once this week's days are all done
  const raw = own ? v.cur : weeksOut(plan.start, today) - 1 + (lifeModel(coach, today) ? 0 : ahead);
  const cur = own ? v.cur : plan.kind === 'off' ? raw % N : Math.min(N - 1, raw);
  const next = ahead > 0 && (own || cur !== v.cur); // the week that is up starts on Monday
  const Wc = next ? Wt + ahead : Wt;
  const mon = addDays(mondayOf(today), next ? 7 * ahead : 0);
  const start = (i) => addDays(mon, 7 * (i - cur));
  let at = 0;
  const blocks = v.runs.map((r, i) => {
    const b = { i, name: r.name, weeks: r.weeks, from: at, to: at + r.weeks - 1 };
    at += r.weeks;
    return { ...b, past: cur > b.to, now: cur >= b.from && cur <= b.to, off: v.prep > 0 && b.from < v.prep, when: shortD(start(b.from)) };
  });
  const here = blocks.find((b) => b.now) || blocks[0];
  const rec = !own && here.name === 'Recovery';
  const last = cur === N - 1;

  let cap;
  let count;
  if (v.kind === 'meet') {
    const d = dayNum(v.meet) - dayNum(today);
    cap = last && d <= 0 ? 'Your meet is' : 'To your meet';
    count = !last ? plural(N - cur, 'week') : d > 0 ? plural(d, 'day') : [d ? 'Done' : 'Today', ''];
  } else if (rec) {
    cap = 'To your next block';
    count = plural(here.to + 1 - cur, 'week');
  } else {
    const test = own ? null : blocks.find((b) => b.to >= cur && b.name === 'Peak & test');
    cap = own ? 'To the finish' : 'To your max test';
    count = plural((test ? test.to : N - 1) + 1 - cur, 'week');
  }
  const left = v.meet ? (own ? weeksOut(today, v.meet) : N - cur) : 0; // weeks, this one included
  const mode = targetsOf(pr);

  // The week the tab shows, on the same numbers: weights, done, today or next.
  const thisWeek = weekModel(coach, today, now, Wc);
  const gaps = own ? [] : (pr.plan || {}).gaps || [];
  const wOfWeek = (i) => Wc - (cur - i) - gaps.reduce((a, g) => a + (g.at > i && g.at <= cur ? g.n : 0), 0);
  const week = (i) => {
    const w = v.weekDays(i);
    const easy = w.deload;
    const isHere = i === cur;
    const W = wOfWeek(i);
    const days = w.days.map((d, j) => {
      const m = isHere && thisWeek ? thisWeek.days.findIndex((x) => x.k === d.k) : -1;
      const t = m >= 0 ? thisWeek.days[m] : null;
      const live = m >= 0 && m === thisWeek.live;
      const up = m >= 0 && m === thisWeek.up;
      const ses = !t && i < cur ? sessionsOf(coach).find(([, s]) => logged(s) && s.s === d.k && coach.sW(s) === W) : null;
      const done = t ? t.done : !!ses || d.status === 'done';
      const rows = () => {
        if (t) return thisWeek.body(m).rows;
        if (ses) return doneRows(coach, ses[0], ses[1]);
        return liftsAt(coach, plan, i, d.k).flatMap((l) => planRows(l, mode, coach.unit()));
      };
      return {
        k: d.k,
        di: d.di,
        bi: w.bi,
        small: d.dow || (w.days.length > 4 ? String(j + 1) : `Day ${j + 1}`),
        name: d.name,
        done,
        live,
        tag: live ? 'Now' : up ? (thisWeek.rest ? 'Next' : 'Today') : '',
        now: up && !thisWeek.rest,
        here: isHere && !next,
        W: isHere ? Wc : null,
        edit: !done && !live && i >= cur,
        rows,
      };
    });
    return {
      i,
      n: i + 1,
      here: isHere,
      title: isHere ? (next ? 'Next week' : 'This week') : `Week ${i + 1}`,
      sub: `${easy ? 'Easier week' : w.block} · ${span(start(i))}`,
      days,
      tops: rec && isHere ? [] : [['Squat', 'Squat'], ['Bench', 'Bench'], ['Deadlift', 'Deadlift']].map(([k, n]) => [n, v.bars[i].top[k]]).filter(([, p]) => p && w.block !== 'Recovery'),
    };
  };
  return {
    own,
    kind: v.kind,
    title: own ? v.name : v.kind === 'meet' ? 'Meet plan' : rec ? 'After the meet' : 'Off-season plan',
    cap,
    count,
    cur,
    N,
    next,
    blocks,
    prep: v.prep ? shortD(start(v.prep)) : null,
    inPrep: v.prep > 0 && cur >= v.prep,
    end: v.meet ? { date: longD(v.meet), short: shortD(v.meet), move: !own && !last } : null,
    attempts: v.meet ? { open: left <= RULES.attemptWeeks, at: shortD(own ? addDays(mondayOf(v.meet), -7 * (RULES.attemptWeeks - 1)) : start(N - RULES.attemptWeeks)) } : null,
    results: !!v.meet && left <= 2,
    week,
  };
}

// The lifts of day k in plan week i, as the plan has them.
export function liftsAt(coach, plan, i, k) {
  if (plan) return ((plan.weeks[i].days.find((d) => d.k === k) || {}).lifts || []);
  const { b, wi } = blockAt(coach.prog(), i + 1);
  return (b.days[k] || []).map((e) => ({ ...planEntry(e, wi), own: true }));
}
export const planNow = (coach) => buildSpec(coach.__data().profile.plan);
