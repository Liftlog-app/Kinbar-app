// History (rebuild step S13). Ports the HTML app's History tab (renderHistory, histPRs,
// histList, histCard) as plain functions over the saved data and the copied coach,
// restyled for Kinbar (Nheil, 2026-12-07 render): month calendar (Monday first), month
// summary, workouts, one workout's sets, records and search. Read-only: deleting goes
// through the store.

const pad2 = (n) => String(n).padStart(2, '0');
const ymOf = (iso) => iso.slice(0, 7);
const dateOf = (iso) => new Date(iso + 'T00:00');
const setsOf = (d) => Object.values(d.ex || {}).filter(Array.isArray).flat();
// Missed sets (0 reps) are kept apart, so they never count as sets, volume or a best.
const missOf = (d, n) => (d.miss && Array.isArray(d.miss[n]) ? d.miss[n] : []);
const missed = (d) => Object.keys(d.miss || {}).some((n) => missOf(d, n).length);
const volOf = (d) => setsOf(d).reduce((a, x) => a + (+x.w || 0) * (+x.r || 0), 0);

// Saved workouts worth showing (a date and at least one set or miss, or live), newest first.
export function histRows(data) {
  return Object.entries((data && data.sessions) || {})
    .filter(([, d]) => d && d.date && (d.live || setsOf(d).length || missed(d)))
    .sort((a, b) => (a[1].date < b[1].date ? 1 : a[1].date > b[1].date ? -1 : (b[1].updated || 0) - (a[1].updated || 0)));
}

// PR events per workout: { id: { lift: previous best est. 1RM } }. Same rule as the HTML
// app and Home's records: beats every earlier workout by more than 0.5 %; a lift's first
// log is not a PR.
export function prEvents(coach, data) {
  const by = {};
  const ev = {};
  const list = Object.entries((data && data.sessions) || {})
    .filter(([, d]) => d && d.date && d.ex)
    .sort((a, b) => (a[1].date < b[1].date ? -1 : a[1].date > b[1].date ? 1 : (a[1].updated || 0) - (b[1].updated || 0)));
  for (const [id, d] of list) {
    for (const [n, st] of Object.entries(d.ex)) {
      const v = coach.bestEst(st);
      if (!v) continue;
      const p = by[n] || 0;
      if (p && v > p * 1.005) (ev[id] = ev[id] || {})[n] = p;
      if (v > p) by[n] = v;
    }
  }
  return ev;
}

export function nameOf(coach, d) {
  if (d.dn) return d.dn;
  const day = coach.prog().days.find((x) => x.k === d.s);
  if (day) return day.n;
  return (coach.SESS && coach.SESS[d.s] && coach.SESS[d.s][0]) || 'Workout';
}

const minsOf = (d) => d.dur || (d.start && d.end && d.end > d.start ? Math.round((d.end - d.start) / 6e4) : 0);
const fmtNum = (n) => Math.round(n).toLocaleString('en-US');
export const short = (n) => (n >= 1e5 ? Math.round(n / 1000) + 'k' : n >= 10000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : fmtNum(n));
const longDate = (iso) => dateOf(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');

// Month to open on: this month if it has workouts (or nothing is in the past), else the
// latest month that has one. Same as the HTML app.
export function startMonth(data, todayISO) {
  const all = histRows(data);
  const cur = ymOf(todayISO);
  const past = all.filter(([, d]) => d.date <= todayISO);
  return all.some(([, d]) => ymOf(d.date) === cur) || !past.length ? cur : ymOf(past[0][1].date);
}

export function shiftMonth(m, k) {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 1 + k, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

// One month: calendar cells, summary numbers and the month's workouts.
export function monthModel(coach, data, m, todayISO, prs = prEvents(coach, data)) {
  const all = histRows(data);
  const cur = ymOf(todayISO);
  const firstM = all.reduce((a, [, d]) => (ymOf(d.date) < a ? ymOf(d.date) : a), cur);
  const [y, mo] = m.split('-').map(Number);
  const n = new Date(y, mo, 0).getDate();
  const lead = (new Date(y, mo - 1, 1).getDay() + 6) % 7; // Monday first
  const inM = all.filter(([, d]) => ymOf(d.date) === m);
  const byDay = {};
  for (const [id, d] of inM) (byDay[d.date] = byDay[d.date] || []).push(id);
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let dn = 1; dn <= n; dn++) {
    const date = `${m}-${pad2(dn)}`;
    const ids = byDay[date] || [];
    cells.push({ date, day: dn, ids, today: date === todayISO, future: date > todayISO, live: ids.some((id) => data.sessions[id].live) });
  }
  const done = inM.filter(([, d]) => !d.live);
  const vol = done.reduce((t, [, d]) => t + volOf(d), 0);
  // Change in volume vs last month. For this month, last month up to the same day.
  const pm = shiftMonth(m, -1);
  const upTo = m === cur ? Number(todayISO.slice(8, 10)) : 31;
  const pv = all.filter(([, d]) => ymOf(d.date) === pm && !d.live && Number(d.date.slice(8, 10)) <= upTo).reduce((t, [, d]) => t + volOf(d), 0);
  const change = pv > 0 && vol > 0 ? Math.round((vol / pv - 1) * 100) : null;
  const pmName = new Date(y, mo - 2, 1).toLocaleDateString('en-US', { month: 'long' });
  const prN = inM.reduce((t, [id]) => t + (prs[id] ? Object.keys(prs[id]).length : 0), 0);
  return {
    m,
    name: new Date(y, mo - 1, 1).toLocaleDateString('en-US', { month: 'long' }),
    year: String(y),
    canPrev: m > firstM,
    canNext: m < cur,
    cells,
    count: done.length,
    vol: Math.round(vol),
    volShort: short(vol),
    prN,
    change,
    changeLabel: `vs ${pmName}`,
    rows: inM.map(([id, d]) => rowModel(coach, id, d, prs[id])),
  };
}

function prText(coach, d, names) {
  const b = topSet(coach, (d.ex[names[0]] || []).filter((x) => +x.r > 0));
  return `PR ${names[0]}${b ? ` ${+b.w ? b.w : 'BW'}×${b.r}` : ''}${names.length > 1 ? ` · ${names.length - 1} more` : ''}`;
}

export function rowModel(coach, id, d, pr) {
  const sets = setsOf(d);
  const mins = minsOf(d);
  const pn = pr ? Object.keys(pr).length : 0;
  const dd = dateOf(d.date);
  return {
    id,
    day: pad2(dd.getDate()),
    wd: dd.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(),
    name: nameOf(coach, d),
    live: !!d.live,
    k: d.s,
    meta: [d.live ? 'In progress' : null, mins ? `${mins} min` : null, `${sets.length} set${sets.length === 1 ? '' : 's'}`, `${fmtNum(volOf(d))} ${coach.unit()}`].filter(Boolean).join(' · '),
    prs: pn ? `${pn} PR${pn > 1 ? 's' : ''}` : '',
    // "PR Bench press 140×2", the first PR lift's best set, and how many more.
    pr: pn ? prText(coach, d, Object.keys(pr)) : '',
  };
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

export const setText = (x) => `${+x.w ? x.w : 'BW'} × ${x.r || 0}`;

// How a lift went vs the last time it was done before this workout.
function changeVs(coach, cur, prev) {
  if (!prev) return { text: 'First time', dir: '' };
  const dw = Math.round(((+cur.w || 0) - (+prev.w || 0)) * 100) / 100;
  const dr = (+cur.r || 0) - (+prev.r || 0);
  const u = coach.unit();
  if (dw) return { text: `${dw > 0 ? '+' : '−'}${Math.abs(dw)} ${u}`, dir: dw > 0 ? 'up' : 'down' };
  if (dr) return { text: `${dr > 0 ? '+' : '−'}${Math.abs(dr)} rep${Math.abs(dr) === 1 ? '' : 's'}`, dir: dr > 0 ? 'up' : 'down' };
  return { text: 'Same', dir: '' };
}

// One workout: every lift with its sets, PR sets marked, and the change since last time.
// A lift's sets in the order they were done, each miss back in its place with 0 reps.
function withMisses(st, misses) {
  const out = [...st];
  for (const m of [...misses].sort((a, b) => a.k - b.k)) out.splice(m.k, 0, { w: m.w, r: 0 });
  return out;
}

export function workoutModel(coach, data, id, prs = prEvents(coach, data)) {
  const d = data.sessions[id];
  if (!d) return null;
  const pr = prs[id] || {};
  const earlier = histRows(data)
    .filter(([oid, o]) => oid !== id && !o.live && (o.date < d.date || (o.date === d.date && (o.updated || 0) < (d.updated || 0))))
    .map(([, o]) => o);
  const lifts = Object.entries(d.ex || {})
    .filter(([n, st]) => Array.isArray(st) && (st.length || missOf(d, n).length))
    .map(([n, st]) => {
      const p = pr[n];
      const last = earlier.find((o) => o.ex && Array.isArray(o.ex[n]) && o.ex[n].length);
      const top = topSet(coach, st);
      const ch = top ? changeVs(coach, top, last && topSet(coach, last.ex[n])) : { text: '', dir: '' };
      return {
        n,
        pr: !!p,
        change: p ? { text: `PR · ${ch.text}`.replace(' · First time', ''), dir: 'up' } : ch,
        sets: withMisses(st, missOf(d, n)).map((x) => ({ text: setText(x), w: +x.w ? String(x.w) : 'BW', r: String(x.r || 0), rpe: +x.e ? String(x.e) : '', pr: !!p && coach.estSet(x) > p * 1.005 && +x.w > 0 && +x.r > 0 })),
      };
    });
  const sets = setsOf(d);
  const mins = minsOf(d);
  const W = coach.sW(d);
  const routine = typeof d.s === 'string' && d.s.startsWith('r-');
  return {
    id,
    date: d.date,
    eyebrow: [longDate(d.date), d.src ? `From ${d.src === 'hevy' ? 'Hevy' : 'Strong'}` : routine ? 'Routine' : W ? coach.wkLabel(W) : null].filter(Boolean).join(' · '),
    name: nameOf(coach, d),
    live: !!d.live,
    k: d.s,
    stats: [
      { k: 'Time', v: mins ? String(mins) : '–', u: mins ? 'min' : '' },
      { k: 'Sets', v: String(sets.length), u: '' },
      { k: 'Volume', label: `Vol · ${coach.unit()}`, v: short(volOf(d)), u: '' },
    ],
    lifts,
  };
}

// Records: one per lift, most-trained first, with a sparkline of each workout's best
// est. 1RM and the change over the last 30 days. mode: 'best' (best set), 'e1rm'
// (estimated 1-rep max) or 'reps' (most reps in one set).
export function recordsModel(coach, data, todayISO, mode = 'best', prs = prEvents(coach, data)) {
  const rows = histRows(data).filter(([, d]) => !d.live).reverse(); // oldest first
  const lifts = {};
  for (const [id, d] of rows) {
    for (const [n, st] of Object.entries(d.ex || {})) {
      if (!Array.isArray(st) || !st.length) continue;
      const L = (lifts[n] = lifts[n] || { n, count: 0, pts: [], best: null, bestEst: 0, reps: null });
      L.count++;
      const v = coach.bestEst(st);
      if (v) L.pts.push({ date: d.date, v, id });
      const top = topSet(coach, st);
      if (top && (!L.best || (+top.w > 0 ? coach.estSet(top) > (+L.best.w > 0 ? coach.estSet(L.best) : 0) : !(+L.best.w > 0) && +top.r > +L.best.r))) L.best = top;
      if (v > L.bestEst) L.bestEst = v;
      for (const x of st) if (+x.r > 0 && (!L.reps || +x.r > +L.reps.r || (+x.r === +L.reps.r && +x.w > +L.reps.w))) L.reps = x;
    }
  }
  const cutD = dateOf(todayISO);
  cutD.setDate(cutD.getDate() - 30);
  const cut = coach.iso(cutD);
  const u = coach.unit();
  const list = Object.values(lifts)
    .filter((L) => L.best || L.reps)
    .sort((a, b) => b.count - a.count || a.n.localeCompare(b.n))
    .map((L) => {
      const before = Math.max(0, ...L.pts.filter((p) => p.date < cut).map((p) => p.v));
      const recent = Math.max(0, ...L.pts.filter((p) => p.date >= cut).map((p) => p.v));
      let change = { text: '', dir: '' };
      if (recent && before) {
        const dv = Math.round(recent - before);
        change = dv ? { text: `${dv > 0 ? '+' : '−'}${Math.abs(dv)} ${u} in 30 days`, dir: dv > 0 ? 'up' : 'down' } : { text: 'Same in 30 days', dir: '' };
      } else if (recent) change = { text: 'New this month', dir: 'up' };
      const set = mode === 'reps' ? L.reps : L.best || L.reps;
      return {
        n: L.n,
        count: L.count,
        value: mode === 'e1rm' ? (L.bestEst ? String(Math.round(L.bestEst)) : setText(L.reps)) : set ? (+set.w ? String(set.w) : 'BW') : '–',
        sub: mode === 'e1rm' ? (L.bestEst ? u : '') : set ? `× ${set.r}` : '',
        unit: mode !== 'e1rm' && set && +set.w ? u : '',
        pts: L.pts.slice(-8).map((p) => p.v),
        change,
      };
    });
  // Newest record (PR event), else the most-trained lift's best.
  let hero = null;
  const byDate = rows.slice().reverse();
  for (const [id, d] of byDate) {
    const ev = prs[id];
    if (!ev) continue;
    const n = Object.keys(ev).sort((a, b) => coach.bestEst(d.ex[b]) / ev[b] - coach.bestEst(d.ex[a]) / ev[a])[0];
    const top = topSet(coach, d.ex[n]);
    hero = { fresh: true, n, w: +top.w ? String(top.w) : 'BW', r: String(top.r), unit: +top.w ? u : '', when: `New record · ${longDate(d.date)}`, pct: ((coach.bestEst(d.ex[n]) / ev[n] - 1) * 100).toFixed(1) };
    break;
  }
  if (!hero && list.length) {
    const L = lifts[list[0].n];
    const top = L.best || L.reps;
    hero = { fresh: false, n: L.n, w: +top.w ? String(top.w) : 'BW', r: String(top.r), unit: +top.w ? u : '', when: 'Your most-trained lift' };
  }
  return { hero, lifts: list };
}

// Search by lift name: matching lifts first, then every workout with that lift (newest
// first), capped at limit.
export function searchModel(coach, data, q, limit = 30) {
  const s = (q || '').trim().toLowerCase();
  if (!s) return { q: s, lifts: [], hits: [], more: 0 };
  const rows = histRows(data);
  const lifts = {};
  const hits = [];
  for (const [id, d] of rows) {
    for (const [n, st] of Object.entries(d.ex || {})) {
      if (!Array.isArray(st) || !st.length || !n.toLowerCase().includes(s)) continue;
      const L = (lifts[n] = lifts[n] || { n, count: 0, best: null });
      L.count++;
      const top = topSet(coach, st);
      if (top && (!L.best || (+top.w > 0 ? coach.estSet(top) > (+L.best.w > 0 ? coach.estSet(L.best) : 0) : +top.r > +L.best.r))) L.best = top;
      hits.push({ id, key: `${id}|${n}`, n, eyebrow: `${longDate(d.date)} · ${nameOf(coach, d)}`, sets: st.map(setText) });
    }
  }
  const ls = Object.values(lifts)
    .sort((a, b) => b.count - a.count)
    .map((L) => ({ n: L.n, meta: `${L.count} workout${L.count === 1 ? '' : 's'}${L.best ? ' · best ' + setText(L.best) : ''}` }));
  return { q: s, lifts: ls, hits: hits.slice(0, limit), more: Math.max(0, hits.length - limit) };
}
