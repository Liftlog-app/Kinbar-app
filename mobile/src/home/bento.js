// Bento Home (Nheil, 2026-12-18/19, render bento-home/overview-jakarta.png): the numbers
// behind the cards under today's session. Worked out on the phone from saved workouts.
//   maxes   the max your plan uses for squat, bench and deadlift, and its change over 30 days
//           (or since you gave it, `since`). Without a setup max: the steady max from every
//           saved workout
//   total   their sum (only when all three are known), DOTS and IPF GL when the profile
//           has a bodyweight (profile.bw, in the app's unit) and sex (profile.sex)
//   days    the last 30 days, oldest first: trained or not, today marked
//   ready   today's readiness answers as 0..1 bars, or null
//   pain    how many body spots have pain logged now
import { active, spotName } from '../coach/pain';
import { liftMax } from '../coach/maxes';
import { maxCheck, maxSince, planMax } from '../program/builder';
import { dots, ipfGL, toKg } from '../plan/scores';

const LIFTS = [
  ['Squat', /squat/i, /^(back )?squat$/i],
  ['Bench', /bench/i, /^bench( press)?$/i],
  ['Deadlift', /deadlift/i, /^(conventional |sumo )?deadlift$/i],
];
const PLAN_NAME = { Squat: 'Squat', Bench: 'Bench press', Deadlift: 'Deadlift' };
const half = (v) => Math.round(v * 2) / 2;

function isoMinus(coach, days) {
  const d = coach.today();
  d.setDate(d.getDate() - days);
  return coach.iso(d);
}

// The saved exercise name used for a comp lift: an exact comp name first, else the most
// logged name that matches (so "Back squat" wins over "Pause squat").
function liftName(sessions, loose, exact) {
  const count = {};
  for (const d of Object.values(sessions)) {
    if (!d || d.live || !d.ex) continue;
    for (const n of Object.keys(d.ex)) if (loose.test(n) && d.ex[n].length) count[n] = (count[n] || 0) + 1;
  }
  const names = Object.keys(count);
  return names.find((n) => exact.test(n)) || names.sort((a, b) => count[b] - count[a])[0] || null;
}

export function bentoModel(coach) {
  const data = coach.__data();
  const pr = data.profile || {};
  const sessions = Object.fromEntries(Object.entries(data.sessions || {}).filter(([, d]) => d && !d.live));
  const td = coach.iso(coach.today());
  const ago = isoMinus(coach, 30);
  const unit = coach.unit();

  const maxes = LIFTS.map(([label, loose, exact]) => {
    const n = liftName(sessions, loose, exact);
    // The setup max (profile.maxes), moved by what you've logged here since. The same number
    // the plan's weights come from; workouts from another app don't move it.
    if (+((pr.maxes || {})[label]) > 0) {
      const at = planMax(coach, PLAN_NAME[label], null, false, td);
      const was = planMax(coach, PLAN_NAME[label], null, false, ago);
      return { label, n, max: half(at), delta: half(at - was), seed: true, check: maxCheck(coach, PLAN_NAME[label], null, td) };
    }
    const now = n ? liftMax(sessions, n, td) : null;
    const then = n ? liftMax(sessions, n, ago) : null;

    return { label, n, max: now ? half(now) : null, delta: now && then ? half(now - then) : now ? 0 : null };
  });
  const from = maxes.some((m) => m.seed) ? maxSince(pr) : '';
  const since = from > ago ? from : null;
  const known = maxes.every((m) => m.max);
  const total = known ? half(maxes.reduce((a, m) => a + m.max, 0)) : null;
  const totalDelta = known ? half(maxes.reduce((a, m) => a + (m.delta || 0), 0)) : null;
  // Guessed setup maxes show as rough (~) until 2 heavy sets confirm them (wireframe 21).
  const rough = known && maxes.some((m) => m.check && !m.check.ok);
  let scores = null;
  const bw = +pr.bw;
  if (total && bw > 0) {
    const sex = pr.sex === 'F' ? 'F' : 'M';
    const kg = (v) => toKg(v, unit);
    const was = total - totalDelta;
    const d = dots(sex, kg(bw), kg(total));
    const g = ipfGL({ sex, bw: kg(bw), total: kg(total) });
    scores = {
      dots: Math.round(d * 10) / 10,
      dotsDelta: Math.round((d - dots(sex, kg(bw), kg(was))) * 10) / 10,
      gl: Math.round(g * 10) / 10,
      glDelta: Math.round((g - ipfGL({ sex, bw: kg(bw), total: kg(was) })) * 10) / 10,
    };
  }

  const trained = new Set(Object.values(sessions).filter((d) => d.ex && Object.keys(d.ex).length).map((d) => d.date));
  const days = Array.from({ length: 30 }, (_, i) => {
    const d = coach.today();
    d.setDate(d.getDate() - (29 - i));
    const date = coach.iso(d);
    return { date, done: trained.has(date), today: date === td };
  });
  const sessions30 = Object.values(sessions).filter((d) => d.date > ago && d.date <= td && d.ex && Object.keys(d.ex).length).length;

  const r = coach.readyToday();
  const ready = r
    ? {
        sl: (r.sl || 0) / 5,
        so: (r.so || 0) / 5,
        en: (r.en || 0) / 5,
        word: (() => {
          const v = coach.readyScore(r);
          return v >= 4 ? 'Good' : v > 3 ? 'Okay' : 'Low';
        })(),
      }
    : null;
  const sore = active(coach);
  const pain = sore.length;
  // Kinbar asks again after 3 days (wireframe 10e).
  const old = sore.find((p) => p.date && daysSince(coach, p.date) >= 3);
  const painLine = old ? `${spotName(old.key)} still sore?` : pain ? sore.slice(0, 2).map((p) => `${spotName(p.key)} ${p.n}`).join(', ') + (pain > 2 ? ` +${pain - 2}` : '') : 'Nothing logged';

  return { unit, maxes, rough, total, totalDelta, since, scores, days, sessions30, ready, pain, painLine };
}

const daysSince = (coach, iso) => Math.round((new Date(coach.iso(coach.today()) + 'T00:00:00Z') - new Date(iso + 'T00:00:00Z')) / 864e5);
