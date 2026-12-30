// History, worked out from the saved workouts and meet results, no drawing here: the month, one
// workout, records and search. Everything reads one list (`historyOf`), so they always agree.
import { orderOf } from '../coach/maxes';
import { LIFTS, PLAN_NAME } from '../home/bento';
import { half, liftPoints, progressOf } from '../home/lifts';
import { LB } from '../plan/scores';
import { rowName, search as findLifts } from '../program/liftLibrary';
import { maxSince } from '../program/builder';
import { num, readRows } from '../workout/logCard';

const pad2 = (n) => String(n).padStart(2, '0');
export const ymOf = (iso) => iso.slice(0, 7);
const dateOf = (iso) => new Date(iso + 'T00:00');
const s_ = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const comma = (n) => Math.round(n).toLocaleString('en-US');
const setsOf = (d) => Object.values(d.ex || {}).filter(Array.isArray).flat();
const missed = (d) => Object.values(d.miss || {}).some((x) => Array.isArray(x) && x.length);
export const minsOf = (d) => d.dur || (d.start && d.end && d.end > d.start ? Math.round((d.end - d.start) / 6e4) : 0);
export const inUnit = (v, from, to) => (!from || from === to ? +v || 0 : Math.round(((+v || 0) * (to === 'lb' ? 1 / LB : LB)) * 10) / 10);

// Saved workouts worth showing (a date and at least one set or miss, or live), newest first.
export function histRows(data) {
  return Object.entries((data && data.sessions) || {})
    .filter(([, d]) => d && d.date && (d.live || setsOf(d).length || missed(d)))
    .sort(([, a], [, b]) => (a.date < b.date ? 1 : a.date > b.date ? -1 : orderOf(b) - orderOf(a)));
}

export function nameOf(coach, d) {
  if (d.dn) return d.dn;
  const day = coach.prog().days.find((x) => x.k === d.s);
  if (day) return day.n;
  return (coach.SESS && coach.SESS[d.s] && coach.SESS[d.s][0]) || 'Workout';
}

// The set with the best estimated 1RM (or most reps when every set is body weight).
export function topSet(coach, sets) {
  let best = null;
  for (const x of sets || []) {
    if (!(+x.r > 0)) continue;
    if (!best) best = x;
    else if (+x.w > 0 || +best.w > 0) {
      if (coach.estSet(x) > coach.estSet(best)) best = x;
    } else if (+x.r > +best.r) best = x;
  }
  return best;
}
const heavySet = (sets) => (sets || []).filter((x) => +x.r > 0).reduce((a, x) => (!a || +x.w > +a.w || (+x.w === +a.w && +x.r > +a.r) ? x : a), null);

// "115 × 5", "110 missed", "10 reps".
export const setText = (x) => (+x.w ? (+x.r > 0 ? `${num(x.w)} × ${x.r}` : `${num(x.w)} missed`) : +x.r > 0 ? s_(+x.r, 'rep') : 'Missed');

// The three lifts under any of their own names ("Back squat") are one lift here.
const bigOf = (n) => (LIFTS.find(([, , exact]) => exact.test(n)) || [])[0] || '';
export const liftKey = (n) => (bigOf(n) ? PLAN_NAME[bigOf(n)] : n);
const BIG = LIFTS.map(([l]) => PLAN_NAME[l]);

// ---------- the one list ----------
const meetId = (date) => `meet-${date}`;
function meetEntry(x, unit) {
  const lifts = LIFTS.map(([l]) => ({ n: PLAN_NAME[l], k: PLAN_NAME[l], sets: ((x.lifts || {})[l] || []).filter((a) => a && +a.w > 0).map((a) => ({ w: inUnit(a.w, x.unit, unit), r: a.good ? 1 : 0, ...(a.good ? { e: 10 } : { miss: true }) })) })).filter((l) => l.sets.length);
  return { id: meetId(x.date), date: x.date, at: Infinity, meet: x, total: +x.total > 0 ? inUnit(x.total, x.unit, unit) : 0, name: x.name || 'Meet', lifts };
}

let kept = null;
// Every workout and meet, newest first: { list, by }. An entry is { id, date, doc | meet, live, name,
// lifts: [{ n, k, sets }], pr, max }. pr: { lift: 'max' | 'heavy' }, what beat everything before it.
// max: { lift: your est. max after it }. Worked out again only when workouts or the profile change.
export function historyOf(coach, data) {
  const pr = data.profile || {};
  const unit = coach.unit();
  if (kept && kept.sessions === data.sessions && kept.profile === data.profile && kept.unit === unit) return kept;
  const list = histRows(data).map(([id, d]) => ({
    id, date: d.date, at: orderOf(d), doc: d, live: !!d.live, name: nameOf(coach, d),
    lifts: [...new Set([...Object.keys(d.ex || {}), ...Object.keys(d.miss || {})])].map((n) => ({ n, k: liftKey(n), sets: readRows(d, n).filter(Boolean) })).filter((l) => l.sets.length),
  }));
  for (const x of pr.meets || []) if (x && x.date && x.lifts) list.push(meetEntry(x, unit));
  list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.at - a.at));
  const by = Object.fromEntries(list.map((x) => [x.id, x]));
  // Your est. max after each workout, the same one Home and the lift pages show.
  const points = {};
  for (const [label] of LIFTS) {
    const all = liftPoints(coach, label);
    const real = progressOf(all);
    const lifted = (p) => { const l = ((by[meetId(p.date)] || {}).lifts || []).find((y) => y.k === PLAN_NAME[label]); return !!l && l.sets.some((s) => +s.r > 0 && +s.w >= p.v); };
    points[PLAN_NAME[label]] = all.map((p, i) => ({ id: p.id || (p.seed && !p.skip && lifted(p) ? meetId(p.date) : ''), date: p.date, v: p.v, up: real[i].v, typed: !!p.seed && !!p.skip })).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.typed ? 0 : 1) - (b.typed ? 0 : 1)));
  }
  // The maxes you gave are old bests too, from the day you gave them.
  const met = new Set((pr.meets || []).map((m) => m.date));
  const typed = [...(pr.maxLog || []), { at: maxSince(pr), maxes: pr.maxes }].filter((x) => x.maxes && !met.has(x.at)).sort((a, b) => ((a.at || '') < (b.at || '') ? -1 : 1));
  const est = {};
  const heavy = {};
  const top = {};
  const take = (box, k, v) => { if (v > (box[k] || 0)) box[k] = v; };
  for (const x of [...list].reverse()) {
    x.pr = {};
    x.max = {};
    while (typed.length && (typed[0].at || '') <= x.date) {
      const { maxes } = typed.shift();
      for (const [l] of LIFTS) for (const box of [heavy, top]) take(box, PLAN_NAME[l], +maxes[l] || 0);
    }
    if (x.live) continue;
    for (const { k, sets } of x.lifts) {
      const w = Math.max(0, ...sets.filter((s) => +s.r > 0).map((s) => +s.w || 0));
      if (BIG.includes(k)) {
        const p = x.meet ? null : points[k].find((q) => q.id === x.id);
        if (p) x.max[k] = p.v;
        if (heavy[k] > 0 && w > heavy[k]) x.pr[k] = 'heavy';
        else if (p && top[k] > 0 && p.v > top[k] * 1.005) x.pr[k] = 'max';
        take(top, k, p ? p.v : x.meet ? w : 0);
      } else {
        const v = coach.bestEst(sets);
        if (est[k] > 0 && v > est[k] * 1.005) x.pr[k] = 'max';
        take(est, k, v);
      }
      take(heavy, k, w);
    }
  }
  kept = { sessions: data.sessions, profile: data.profile, unit, list, by, points };
  return kept;
}

// ---------- the month ----------
// Month to open on: this month if it has workouts (or nothing is in the past), else the latest with one.
export function startMonth(coach, data, today) {
  const { list } = historyOf(coach, data);
  const cur = ymOf(today);
  const past = list.filter((x) => x.date <= today);
  return list.some((x) => ymOf(x.date) === cur) || !past.length ? cur : ymOf(past[0].date);
}
export function shiftMonth(m, k) {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 1 + k, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}
const volOf = (x) => x.lifts.reduce((a, l) => a + l.sets.reduce((b, s) => b + (+s.w || 0) * (+s.r || 0), 0), 0);
const totalText = (v, unit) => (v > 0 ? `${num(v)} ${unit} total` : 'No total');
// The lift that made it a record: only the three that count at a meet are shouted about.
const bigRecord = (x) => BIG.find((k) => x.pr && x.pr[k]);
const shown = (coach, x, l) => (x.pr[l.k] === 'heavy' ? heavySet(l.sets) : topSet(coach, l.sets));

// A row of the list: { id, day, wd, name, line, up, live }.
export function rowModel(coach, x) {
  const dd = dateOf(x.date);
  const rec = bigRecord(x);
  const l = rec ? x.lifts.find((y) => y.k === rec) : x.lifts[0];
  const s = l && (shown(coach, x, l) || l.sets[0]);
  const line = x.live ? 'In progress' : x.meet ? totalText(x.total, coach.unit()) : s ? `${rec ? 'Record · ' : ''}${rowName(l.k)} ${setText(s)}` : '';
  return { id: x.id, date: x.date, day: String(dd.getDate()), wd: dd.toLocaleDateString('en-US', { weekday: 'short' }), name: x.name, live: x.live, line, up: !!rec && !x.meet, say: `${x.name}, ${dayLabel(x.date, x.date)}, ${line}` };
}

export function monthModel(coach, data, m, today) {
  const { list } = historyOf(coach, data);
  const cur = ymOf(today);
  const firstM = list.reduce((a, x) => (ymOf(x.date) < a ? ymOf(x.date) : a), cur);
  const [y, mo] = m.split('-').map(Number);
  const n = new Date(y, mo, 0).getDate();
  const lead = (new Date(y, mo - 1, 1).getDay() + 6) % 7; // Monday first
  const here = list.filter((x) => ymOf(x.date) === m);
  const name = new Date(y, mo - 1, 1).toLocaleDateString('en-US', { month: 'long' });
  const cells = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= n; d++) {
    const date = `${m}-${pad2(d)}`;
    const on = here.filter((x) => x.date === date);
    const pr = on.some((x) => !x.live && bigRecord(x));
    cells.push({ date, day: d, ids: on.map((x) => x.id), today: date === today, future: date > today, live: on.some((x) => x.live), pr, say: on.length ? `${name} ${d}, ${on.map((x) => x.name).join(' and ')}${pr ? ', record' : ''}` : '' });
  }
  const done = here.filter((x) => !x.live);
  const vol = done.reduce((t, x) => t + volOf(x), 0);
  // Against last month. For this month, last month up to the same day.
  const pm = shiftMonth(m, -1);
  const upTo = m === cur ? +today.slice(8, 10) : 31;
  const was = list.filter((x) => ymOf(x.date) === pm && !x.live && +x.date.slice(8, 10) <= upTo).reduce((t, x) => t + volOf(x), 0);
  const change = was > 0 && vol > 0 ? Math.round((vol / was - 1) * 100) : null;
  const pmName = new Date(y, mo - 2, 1).toLocaleDateString('en-US', { month: 'long' });
  return {
    m, name, year: y === +today.slice(0, 4) ? '' : String(y), canPrev: m > firstM, canNext: m < cur,
    cells, weeks: Math.ceil(cells.length / 7), count: done.length, title: s_(done.length, 'workout'),
    vol: Math.round(vol), lifted: `${comma(vol)} ${coach.unit()}`,
    change, changeLabel: m === cur ? `Same point in ${pmName}` : `Compared with ${pmName}`, changeText: change == null ? '' : `${change > 0 ? '+' : change < 0 ? '−' : ''}${Math.abs(change)}%`,
    rows: here.map((x) => rowModel(coach, x)), any: list.length > 0,
  };
}
export const dayTitle = (iso) => dateOf(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
// "Wed, Dec 9", with the year when it isn't this one.
export const dayLabel = (iso, today) => dateOf(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(iso.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}) });
const shortDay = (iso, today) => dateOf(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(iso.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}) });

// ---------- one workout ----------
const minText = (m) => (m > 59 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`);
// "1 h · 13 sets · 6,820 kg lifted", also while it is being changed. lifts: [{ sets }].
export function headOf(coach, x, lifts) {
  const sets = lifts.flatMap((l) => l.sets);
  if (x.meet) {
    const best = BIG.map((k) => Math.max(0, ...((lifts.find((l) => l.k === k) || { sets: [] }).sets.filter((s) => +s.r > 0).map((s) => +s.w))));
    return { bold: totalText(best.every(Boolean) ? best.reduce((a, b) => a + b, 0) : 0, coach.unit()), rest: `${sets.filter((s) => +s.r > 0).length} of ${sets.length} good` };
  }
  const mins = minsOf(x.doc);
  const vol = volOf({ lifts });
  return { bold: mins ? minText(mins) : '', rest: [s_(sets.length, 'set'), vol ? `${comma(vol)} ${coach.unit()} lifted` : ''].filter(Boolean).join(' · ') };
}
// How a lift went against the last workout of the same kind. A light day is never held against a
// harder one, and a meet isn't compared at all.
function versus(coach, list, x, l) {
  const no = { text: '', dir: '' };
  if (x.meet || (x.doc.lite || []).includes(l.n)) return no;
  const i = list.indexOf(x);
  const past = list.slice(i + 1).find((y) => !y.meet && !y.live && y.name === x.name && y.lifts.some((z) => z.k === l.k));
  const was = past && past.lifts.find((z) => z.k === l.k).sets;
  const a = topSet(coach, l.sets);
  const b = past && topSet(coach, was);
  if (!a || !b) return no;
  const dw = Math.round(((+a.w || 0) - (+b.w || 0)) * 100) / 100;
  const dr = +a.r - +b.r;
  // Less, but easy (under RPE 7, which never counts against a max) or easier than last time: it was
  // meant to be light, so it isn't a loss.
  if ((dw < 0 || (!dw && dr < 0)) && +a.e > 0 && (+a.e < 7 || +a.e < +b.e)) return no;
  if (dw) return { text: `${dw > 0 ? '+' : '−'}${num(Math.abs(dw))} ${coach.unit()}`, dir: dw > 0 ? 'up' : 'down' };
  if (dr) return { text: `${dr > 0 ? '+' : '−'}${s_(Math.abs(dr), 'rep')}`, dir: dr > 0 ? 'up' : 'down' };
  return no;
}
function weekOf(coach, d) {
  if (d.src) return `From ${d.src === 'hevy' ? 'Hevy' : 'Strong'}`;
  if (typeof d.s === 'string' && d.s.startsWith('r-')) return '';
  if (d.wk > 0) return `Week ${d.wk}`;
  const W = coach.sW(d);
  return W ? coach.wkLabel(W) : '';
}
export function workoutModel(coach, data, id, today) {
  const { list, by } = historyOf(coach, data);
  const x = by[id];
  if (!x) return null;
  let versusAny = false;
  const lifts = x.lifts.map((l) => {
    const rec = x.pr && x.pr[l.k];
    let right = { text: '', dir: '' };
    if (rec && !x.meet && BIG.includes(l.k)) right = { text: rec === 'max' || x.max[l.k] >= heavySet(l.sets).w ? `Est. max ${num(half(x.max[l.k]))}` : 'Heaviest ever', dir: 'up' };
    else {
      right = versus(coach, list, x, l);
      if (right.text) versusAny = true;
    }
    const top = rec ? shown(coach, x, l) : null;
    return { n: l.n, k: l.k, name: rowName(l.k), record: !!rec, right, sets: l.sets.map((s) => ({ src: s, text: x.meet ? num(s.w) : setText(s), out: !!x.meet && !(+s.r > 0), best: s === top, say: x.meet && !(+s.r > 0) ? `${num(s.w)} missed` : undefined })) };
  });
  const head = headOf(coach, x, x.lifts);
  const u = coach.unit();
  return {
    id, x, date: x.date, name: x.name, meet: !!x.meet, live: !!x.live,
    meta: [dayLabel(x.date, today), x.meet ? '' : weekOf(coach, x.doc)].filter(Boolean).join(' · '),
    head, cap: `${x.meet ? 'Attempts' : 'Sets'} · ${u}`, versus: versusAny, lifts,
    scores: x.meet && x.total > 0 && x.meet.dots ? [['DOTS', x.meet.dots], ['IPF GL', x.meet.gl]].filter(([, v]) => v).map(([a, v]) => [a, (+v).toFixed(1)]) : null,
  };
}

// ---------- records ----------
export const MODES = [['heavy', 'Heaviest'], ['max', 'Est. max'], ['reps', 'Most reps']];
// The heaviest set, the best estimated max or the most reps of every lift: { big, more }. A row is
// { k, name, v, unit, x, id, date, sub, dir, fresh }.
export function recordsModel(coach, data, today, mode) {
  const { list, points, by } = historyOf(coach, data);
  const cutD = dateOf(today);
  cutD.setDate(cutD.getDate() - 30);
  const cut = coach.iso(cutD);
  const u = coach.unit();
  const R = {};
  for (const x of list) {
    if (x.live) continue;
    for (const { k, sets } of x.lifts) {
      const r = (R[k] = R[k] || { k, c: 0, at: '', best: null, now: 0, was: 0 });
      if (r.at !== x.id) r.c++;
      r.at = x.id;
      for (const s of sets) {
        if (!(+s.r > 0)) continue;
        const v = coach.estSet(s) || 0;
        if (x.date >= cut) r.now = Math.max(r.now, v);
        else r.was = Math.max(r.was, v);
        const b = r.best;
        // Newest first, so of two equal ones the earlier wins: a record is the day it was set.
        const better = !b || (mode === 'heavy' ? +s.w > +b.s.w || (+s.w === +b.s.w && +s.r >= +b.s.r) : mode === 'max' ? v >= b.v : +s.r > +b.s.r || (+s.r === +b.s.r && +s.w >= +b.s.w));
        if (better) r.best = { s, v, id: x.id };
      }
    }
  }
  // The three lifts' est. max is the one your plan and Home use.
  if (mode === 'max') for (const k of BIG) {
    const ps = points[k].filter((p) => by[p.id]);
    if (!R[k] || !ps.length) continue;
    const b = ps.reduce((a, p) => (p.v > a.v ? p : a));
    const upOf = (f) => Math.max(0, ...points[k].filter(f).map((p) => p.up));
    Object.assign(R[k], { best: { s: { w: b.v, r: 1 }, v: b.v, id: b.id }, now: upOf((p) => p.date >= cut), was: upOf((p) => p.date < cut) });
  }
  const weekAgo = dateOf(today);
  weekAgo.setDate(weekAgo.getDate() - 7);
  const fresh = coach.iso(weekAgo);
  const row = (r) => {
    const { s, v, id } = r.best;
    const x = by[id];
    const w = +s.w || 0;
    const [n, unit, more] = !w || mode === 'reps' ? [+s.r, +s.r === 1 ? 'rep' : 'reps', w ? `at ${num(w)} ${u}` : ''] : mode === 'max' ? [half(v), u, ''] : [w, u, `× ${s.r}`];
    const d = mode === 'max' && r.now && r.was ? half(r.now - r.was) : 0;
    return { k: r.k, name: rowName(r.k), v: n, unit: `${unit}${more ? ` ${more}` : ''}`, id, date: x.date, fresh: mode !== 'reps' && x.date >= fresh, sub: d ? `${d > 0 ? '+' : '−'}${num(Math.abs(d))} ${u} in 30 days` : `${x.meet ? 'Meet · ' : ''}${shortDay(x.date, today)}`, dir: d > 0 ? 'up' : d < 0 ? 'down' : '' };
  };
  const all = Object.values(R).filter((r) => r.best);
  return { big: BIG.map((k) => all.find((r) => r.k === k)).filter(Boolean).map(row), more: all.filter((r) => !BIG.includes(r.k)).sort((a, b) => b.c - a.c || a.k.localeCompare(b.k)).map(row) };
}

// ---------- search ----------
// Your lifts first: { lifts: [{ k, name }] }. One match, or the one you picked: { one, name, hits }.
export function searchModel(coach, data, q, pick, today, limit = 30) {
  const { list } = historyOf(coach, data);
  const C = {};
  for (const x of list) for (const k of new Set(x.lifts.map((l) => l.k))) C[k] = (C[k] || 0) + 1;
  const big = (k) => (BIG.includes(k) ? BIG.indexOf(k) : 9);
  const mine = Object.keys(C).sort((a, b) => big(a) - big(b) || C[b] - C[a] || a.localeCompare(b));
  const t = (q || '').trim();
  let hit = mine;
  if (t) {
    const got = findLifts(t, mine).map((l) => l.n).filter((k, i, a) => C[k] && a.indexOf(k) === i);
    hit = [...got, ...mine.filter((k) => !got.includes(k) && `${k} ${rowName(k)}`.toLowerCase().includes(t.toLowerCase()))];
  }
  const one = pick || (t && hit.length === 1 ? hit[0] : '');
  if (!one) return { lifts: hit.map((k) => ({ k, name: rowName(k) })), none: t && !hit.length ? t : '' };
  const all = list.filter((x) => x.lifts.some((l) => l.k === one));
  const hits = all.slice(0, limit).map((x) => {
    const l = x.lifts.find((y) => y.k === one);
    const top = x.pr[one] ? shown(coach, x, l) : null;
    return { id: x.id, day: dayLabel(x.date, today), sets: l.sets.map((s) => ({ text: x.meet && !(+s.r > 0) ? num(s.w) : setText(s), out: !!x.meet && !(+s.r > 0), best: s === top })) };
  });
  return { one, name: rowName(one), hits, more: all.length > limit };
}
