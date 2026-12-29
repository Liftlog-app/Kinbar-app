// Attempts (wireframe 13) and Meet results (15), bento renders bento-home/meet-day.png
// (src/attempts.html, results.html). PRD "Plan and attempt guardrails":
//  - attempts from your recent top sets and their RPE: about 91 / 96 / 100–102 % of the
//    steady estimated max (Safe / Normal / Bold)
//  - the opener is never more than you lifted in the last 3 weeks
//  - warn (never block) when a 3rd is more than ~2.5 % over your best
// Weights are in the profile's unit (kg or lb); scores use kg.
import { liftMax } from '../coach/maxes';
import { e1 } from '../coach/rpeChart';
import { RULES, addDays, checkAttempts, thirdCap } from '../plan/rules';
import { keepMaxes, maxCheck, planMax, seedMax } from '../program/builder';
import { LB, dots, ipfGL, toKg } from '../plan/scores';

export const LIFTS = [['Squat', 'Squat'], ['Bench', 'Bench press'], ['Deadlift', 'Deadlift']];
export const MODES = { safe: [0.9, 0.95, 0.99], normal: [0.91, 0.96, 1.01], bold: [0.92, 0.97, 1.02] };
export const MODE_NAMES = [['safe', 'Safe'], ['normal', 'Normal'], ['bold', 'Bold']];

export const stepOf = (unit) => (unit === 'lb' ? 5 : 2.5);
const down = (v, s) => Math.floor(v / s + 1e-9) * s;
const near = (v, s) => Math.round(v / s) * s;
// The other unit, as the render shows it under each attempt ("490.5 lb").
export const other = (v, unit) => (unit === 'lb' ? `${Math.round((v * LB) * 2) / 2} kg` : `${Math.round((v / LB) * 2) / 2} lb`);

const real = (s) => s && +s.w > 0 && +s.r > 0;
const rpeOf = (s) => +s.e || +s.t || 10;

// One lift's numbers: steady max (or the setup max), heaviest lift in the last 3 weeks, the
// best ever, and the recent top set the attempts come from (by estimated max).
export function liftFacts(coach, label, name, today) {
  const data = coach.__data();
  const sessions = Object.values(data.sessions || {}).filter((d) => d && !d.live && d.ex && d.ex[name]);
  const since = addDays(today, -7 * RULES.attemptWeeks);
  let recentBest = 0;
  let best = 0;
  let top = null;
  let heavy = null; // the heaviest set of the last 3 weeks: the opener's limit
  for (const d of sessions) {
    for (const s of d.ex[name].filter(real)) {
      const w = +s.w;
      best = Math.max(best, e1(w, +s.r, rpeOf(s)) || 0);
      if (d.date >= since && d.date <= today) {
        recentBest = Math.max(recentBest, w);
        if (!heavy || w > heavy.w) heavy = { w, r: +s.r, rpe: +s.e || null };
        const est = e1(w, +s.r, rpeOf(s)) || 0;
        if (!top || est > top.est) top = { w, r: +s.r, rpe: rpeOf(s), date: d.date, est };
      }
    }
  }
  const seed = +((data.profile || {}).maxes || {})[label] || 0;
  // The max the plan and Home use. Easy plan sets alone would put it far too low.
  const max = seedMax(coach, name) ? planMax(coach, name, null, false, today) : liftMax(Object.fromEntries(sessions.map((d, i) => [i, d])), name, today) || 0;
  const check = maxCheck(coach, name, null, today);
  return { label, name, max, recentBest, heavy, best: Math.round(Math.max(best, seed) * 2) / 2, top, rough: !!(check && !check.ok), seed: !best && !!seed };
}

// Suggested attempts for one lift and mode. The opener is capped at the heaviest weight of the
// last 3 weeks (when there is one), and the 2nd and 3rd never go below it.
export function suggest(f, mode, unit) {
  const s = stepOf(unit);
  const [a, b, c] = MODES[mode] || MODES.normal;
  let o = down(f.max * a, s);
  if (f.recentBest > 0) o = Math.min(o, down(f.recentBest, s));
  const two = Math.max(o, near(f.max * b, s));
  // A guessed max isn't proven yet, so its 3rd stops at the guess (wireframe 21).
  const three = Math.max(two, Math.min(near(f.max * c, s), f.rough ? down(f.max, s) : thirdCap(f.best || f.max, s)));
  return [o, two, three];
}

// The Attempts screen: each lift's attempts (saved edits win over the suggestion), warnings,
// and the total if the 3rds go with DOTS / IPF GL.
export function attemptsModel(coach, today, saved = {}) {
  const pr = coach.__data().profile || {};
  const unit = coach.unit();
  const mode = saved.mode || 'normal';
  const lifts = LIFTS.map(([label, name]) => {
    const f = liftFacts(coach, label, name, today);
    const picked = (saved.edits && saved.edits[label]) || suggest(f, mode, unit);
    const check = checkAttempts({ opener: picked[0], second: picked[1], third: picked[2] }, { recentBest: f.recentBest, best: f.best });
    const kept = (saved.kept && saved.kept[label]) || {};
    const s = stepOf(unit);
    // Warnings with a one-tap fix (22). "Keep" quiets one for that weight.
    const flags = [];
    if (f.recentBest > 0 && picked[0] > f.recentBest) {
      const use = down(f.recentBest, s);
      flags.push({ i: 0, w: picked[0], use, text: `Your opener is more than you’ve lifted in the last ${RULES.attemptWeeks} weeks.` });
    }
    const cap = thirdCap(f.best, s);
    if (f.best > 0 && picked[2] > cap) {
      flags.push({ i: 2, w: picked[2], use: cap, text: `Your 3rd is ${Math.max(3, Math.round((picked[2] / f.best - 1) * 100))}% over your best.` });
    }
    // The opener was held down by the 3-week rule.
    const locked = f.recentBest > 0 && !(saved.edits && saved.edits[label]) && picked[0] < down(f.max * (MODES[mode] || MODES.normal)[0], s);
    return { ...f, att: picked, edited: !!(saved.edits && saved.edits[label]), warnings: [...check.errors, ...check.warnings], flags: flags.map((x) => ({ ...x, kept: kept[x.i] === x.w })), locked };
  });
  const total = lifts.reduce((t, l) => t + (l.att[2] || 0), 0);
  return { unit, mode, lifts, total, ...scoresOf(pr, unit, total) };
}

export function scoresOf(pr, unit, total) {
  const bw = +pr.bw;
  if (!(bw > 0) || !(total > 0)) return { dots: null, gl: null };
  const sex = pr.sex === 'F' ? 'F' : 'M';
  const kgBw = toKg(bw, unit);
  const kgTotal = toKg(total, unit);
  return { dots: Math.round(dots(sex, kgBw, kgTotal) * 10) / 10, gl: Math.round(ipfGL({ sex, bw: kgBw, total: kgTotal }) * 10) / 10 };
}

// One attempt at another weight; the ones before it never go above it, the later ones never below.
export const useWeight = (att, i, w) => att.map((x, j) => (j === i ? w : j < i ? Math.min(x, w) : Math.max(x, w)));

// ---------- results ----------

// A fresh result sheet from the attempts: every attempt "good" until marked.
export function blankResult(att) {
  return Object.fromEntries(LIFTS.map(([label]) => [label, (att[label] || [0, 0, 0]).map((w) => ({ w, good: true }))]));
}

// Best good attempt per lift, the total (0 when a lift has no good attempt: bombed out),
// good count, and the PR against earlier meets (which may have been saved in the other unit).
export function resultModel(pr, unit, lifts) {
  const made = (label) => (lifts[label] || []).filter((a) => a.good && +a.w > 0);
  const best = Object.fromEntries(LIFTS.map(([label]) => [label, Math.max(0, ...made(label).map((a) => +a.w))]));
  const out = (LIFTS.find(([label]) => !best[label]) || [null])[0];
  const total = out ? 0 : LIFTS.reduce((t, [label]) => t + best[label], 0);
  const good = LIFTS.reduce((n, [label]) => n + made(label).length, 0);
  const prev = (pr.meets || []).reduce((m, x) => Math.max(m, inUnit(+x.total || 0, x.unit, unit)), 0);
  return { best, bombed: !!out, out, total, good, prev, pr: prev > 0 && total > prev ? Math.round((total - prev) * 10) / 10 : null, ...scoresOf(pr, unit, total) };
}
const inUnit = (v, from, to) => (!from || from === to ? v : Math.round((to === 'lb' ? v / LB : v * LB) * 10) / 10);

// The meet as it was saved, in the unit used now, or null.
export function savedResult(pr, unit, date) {
  const old = (pr.meets || []).find((x) => x.date === date);
  if (!old || !old.lifts) return null;
  return Object.fromEntries(LIFTS.map(([label]) => [label, [0, 1, 2].map((i) => {
    const a = (old.lifts[label] || [])[i] || { w: 0, good: false };
    return { ...a, w: inUnit(+a.w || 0, old.unit, unit) };
  })]));
}
// The maxes from before this meet was saved: saving it again starts from them, so a lift corrected
// to a miss doesn't leave its weight behind. A max that has changed since stays.
function maxesBefore(pr, unit, date) {
  const old = (pr.meets || []).find((x) => x.date === date);
  const maxes = { ...(pr.maxes || {}) };
  if (!old || !old.was || old.unit !== unit) return maxes;
  for (const [label, [was, to]] of Object.entries(old.was)) if (+maxes[label] === to) maxes[label] = was;
  return maxes;
}
// What a lift has to beat to be a new max: your max now, or the one from before this meet was saved.
export function maxesToBeat(coach, today, date) {
  const pr = coach.__data().profile || {};
  const old = (pr.meets || []).find((x) => x.date === date);
  return Object.fromEntries(LIFTS.map(([label, name]) => {
    const w = old && old.unit === coach.unit() && old.was && old.was[label];
    return [label, w ? +w[0] || 0 : liftFacts(coach, label, name, today).max];
  }));
}

// Saving a result: it joins profile.meets (newest first), and a lift done on the platform
// raises the setup max when it is heavier (tested maxes). was: [before, after] of the maxes raised.
export function resultPatch(pr, unit, meet, lifts) {
  const others = (pr.meets || []).filter((x) => x.date !== meet.date);
  const m = resultModel({ ...pr, meets: others }, unit, lifts);
  const maxes = maxesBefore(pr, unit, meet.date);
  const was = {};
  for (const [label] of LIFTS) {
    if (!(m.best[label] > (+maxes[label] || 0))) continue;
    was[label] = [maxes[label] == null ? null : maxes[label], m.best[label]];
    maxes[label] = m.best[label];
  }
  const entry = { date: meet.date, name: meet.name || 'Meet', bw: +pr.bw || null, unit, lifts, total: m.total, dots: m.dots, gl: m.gl, was };
  return { meets: [entry, ...others], maxes, maxSrc: 'tested', maxAt: meet.date, ...keepMaxes(pr, meet.date) };
}

// ---------- after the meet ----------

// One saved meet for Home (homepost) and More → Meets: total, PR against the meets before it,
// good count, best lifts and scores.
export function meetSummary(pr, x) {
  const older = (pr.meets || []).filter((m) => m.date < x.date);
  const r = resultModel({ ...pr, bw: x.bw || pr.bw, meets: older }, x.unit, x.lifts || {});
  return { date: x.date, name: x.name || 'Meet', unit: x.unit, ...r };
}

// Home shows the last meet for 4 weeks after it.
export function recentMeet(pr, today) {
  const x = (pr.meets || [])[0];
  if (!x || !x.date || x.date > today || addDays(x.date, 28) < today) return null;
  return meetSummary(pr, x);
}
