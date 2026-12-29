import { appNow } from '../device/clock';

// lb / kg switch (Nheil, 2026-12-04: "it keeps the lb value and does not convert it").
// Logged weights are plain numbers in whatever unit was set when they were logged (the HTML
// app works the same way), so switching units converts every saved weight once: each
// session's set weights, and the Program Builder's weekly step. Body weights are already
// stored with their own unit (bw[].u, cut.u) and converted when shown, so they are left alone.
// Plate/bar setups are kept per unit (profile.gear.lb / .kg), so they need nothing either.
// Weights keep two decimals, so switching back and forth returns the same numbers.
export const LB_PER_KG = 2.20462;

const isObj = (x) => x != null && typeof x === 'object' && !Array.isArray(x);
const r2 = (n) => Math.round(n * 100) / 100;

export function convertWeight(w, from, to) {
  const n = +w;
  if (from === to || !Number.isFinite(n) || n === 0) return w;
  const v = r2(to === 'kg' ? n / LB_PER_KG : n * LB_PER_KG);
  // Whole numbers that come back within a hair of their start (225 → 102.06 → 225) snap back.
  const whole = Math.round(v);
  return Math.abs(v - whole) < 0.011 ? whole : v;
}

function convertSession(s, from, to, at) {
  if (!isObj(s) || !isObj(s.ex)) return s;
  let changed = false;
  const ex = {};
  for (const [name, sets] of Object.entries(s.ex)) {
    if (!Array.isArray(sets)) {
      ex[name] = sets;
      continue;
    }
    ex[name] = sets.map((st) => {
      if (!isObj(st) || st.w == null || st.w === '' || !(+st.w)) return st;
      changed = true;
      return { ...st, w: convertWeight(st.w, from, to) };
    });
  }
  // Missed sets and today's own weights (src/workout/logCard.js).
  const out = { ...s, ex };
  const w = (o, f = 'w') => (isObj(o) && +o[f] ? { ...o, [f]: typeof o[f] === 'string' ? String(convertWeight(o[f], from, to)) : convertWeight(o[f], from, to) } : o);
  if (isObj(s.miss)) {
    changed = true;
    out.miss = Object.fromEntries(Object.entries(s.miss).map(([n, l]) => [n, Array.isArray(l) ? l.map((x) => w(x)) : l]));
  }
  if (isObj(s.fx)) {
    changed = true;
    out.fx = Object.fromEntries(Object.entries(s.fx).map(([n, f]) => {
      if (!isObj(f)) return [n, f];
      const g = w(f, 'up');
      return [n, { ...g, ...(g.pr ? { pr: w(g.pr) } : {}), ...(g.bo ? { bo: w(g.bo) } : {}), ...(isObj(g.typed) ? { typed: Object.fromEntries(Object.entries(g.typed).map(([k, t]) => [k, w(t)])) } : {}) }];
    }));
  }
  return changed ? { ...out, updated: at } : s;
}

// A list of lifts: your own weight on one (kg), or on each of its sets, and its weekly step (inc).
const kgIn = (list, from, to) => list.map((s) => (isObj(s) && +s.kg > 0 ? { ...s, kg: convertWeight(s.kg, from, to) } : s));
const exIn = (list, from, to) => (Array.isArray(list) ? list.map((e) => (isObj(e) ? { ...e, ...(+e.inc > 0 ? { inc: convertWeight(e.inc, from, to) } : {}), ...(+e.kg > 0 ? { kg: convertWeight(e.kg, from, to) } : {}), ...(Array.isArray(e.each) ? { each: kgIn(e.each, from, to) } : {}) } : e)) : list);
function convertProgram(p, from, to) {
  if (!isObj(p) || !Array.isArray(p.blocks)) return p;
  return {
    ...p,
    blocks: p.blocks.map((b) => {
      if (!isObj(b) || !isObj(b.days)) return b;
      const days = {};
      for (const [k, list] of Object.entries(b.days)) days[k] = exIn(list, from, to);
      return { ...b, days };
    }),
  };
}

// Weights you set on accessories (plan/edits.js), also in the recipes a changed plan keeps.
function convertPlan(s, from, to) {
  if (!isObj(s)) return s;
  return {
    ...s,
    ...(Array.isArray(s.edits) ? { edits: s.edits.map((e) => (isObj(e) && e.op === 'kg' && +e.v > 0 ? { ...e, v: convertWeight(e.v, from, to) } : isObj(e) && e.op === 'rows' && Array.isArray(e.v) ? { ...e, v: kgIn(e.v, from, to) } : e)) } : {}),
    ...(s.prev ? { prev: convertPlan(s.prev, from, to) } : {}),
  };
}

// A number typed in `from`, in the other unit.
const typedIn = (v, from) => (+v > 0 ? Math.round((from === 'lb' ? +v / 2.20462 : +v * 2.20462) * 100) / 100 : v);
// A profile with the maxes you gave, and the ones before them (maxLog), in `to`.
export function maxesIn(pr, to) {
  const from = pr.unit === 'kg' ? 'kg' : 'lb';
  if (from === to) return pr;
  const all = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, typedIn(v, from)]));
  return {
    ...pr,
    unit: to,
    ...(pr.maxes ? { maxes: all(pr.maxes) } : {}),
    ...(Array.isArray(pr.maxLog) ? { maxLog: pr.maxLog.map((x) => (isObj(x) && isObj(x.maxes) ? { ...x, maxes: all(x.maxes) } : x)) } : {}),
  };
}

// The whole saved data with every weight in `to`, and profile.unit set to it.
export function convertUnits(data, to, at = appNow()) {
  const from = data.profile && data.profile.unit === 'kg' ? 'kg' : 'lb';
  if (to !== 'kg' && to !== 'lb') return data;
  const profile = { ...(data.profile || {}), unit: to };
  if (from === to) return { ...data, profile };
  profile.program = convertProgram(profile.program, from, to);
  if (profile.program === undefined) delete profile.program;
  if (profile.plan) profile.plan = convertPlan(profile.plan, from, to);
  if (Array.isArray(profile.plans)) profile.plans = profile.plans.map((x) => (isObj(x) && x.program ? { ...x, program: convertProgram(x.program, from, to) } : x));
  if (Array.isArray(profile.routines)) profile.routines = profile.routines.map((r) => (isObj(r) ? { ...r, ex: exIn(r.ex, from, to) } : r));
  // The setup maxes and bodyweight are typed in the app's unit, so they convert too.
  const conv = (v) => typedIn(v, from);
  Object.assign(profile, maxesIn({ ...profile, unit: from }, to));
  if (profile.bw) profile.bw = conv(profile.bw);
  delete profile.attempts; // picked in the old unit's plates; suggested again in the new one
  const sessions = {};
  for (const [id, s] of Object.entries(data.sessions || {})) sessions[id] = convertSession(s, from, to, at);
  return { ...data, profile, sessions };
}
