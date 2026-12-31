// Ready-made lifters: each one answers setup and then trains, day by day, through the app's own
// code (sim.js), up to a day where the thing you want to look at is true. The pretend date moves
// to that day: usually this week, so weekdays look right.
import { createCoach } from '../coach';
import { createStore } from '../data';
import { emptyData } from '../data/shape';
import { addDays, dayNum, mondayOf } from '../plan/rules';
import { planMax } from '../program/builder';
import { edit, emptyDraft, toProgram } from '../program/own';
import { startPlanPatch } from '../program/plans';
import { afterMeetPatch } from '../plan/life';
import { defaults, setupPatch } from '../setup/model';
import { attemptsModel, blankResult, resultPatch } from '../meet/model';
import { localUnit } from '../onboard/Onboarding';
import { healthPatch } from '../health/consent';
import { rng, trainUntil } from './sim';

export const at = (iso, h = 10, m = 0) => new Date(`${iso}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime();
const MAXES = { kg: { Squat: 215, Bench: 142.5, Deadlift: 257.5 }, lb: { Squat: 475, Bench: 315, Deadlift: 565 } };
const breathe = () => new Promise((r) => setTimeout(r, 0));
const memory = { getItem: async () => null, setItem: async () => {} };

// A store and coach that live at a time of their own; nothing is written to the phone.
export async function bench(data, start) {
  const c = { t: start };
  const store = createStore({ storage: memory, now: () => c.t });
  await store.load();
  await store.replaceAll(data || emptyData());
  const coach = createCoach({ now: () => c.t });
  const ready = () => { coach.set({ data: store.get(), view: { tab: 'home', date: coach.iso(coach.today()), k: null, W: null } }); return coach; };
  return { c, store, ready };
}

// Your own program, for lifters who bring one.
export function ownDraft(names = {}) {
  let d = { ...emptyDraft(names.program || 'Winter strength'), blocks: [{ name: names.block || 'Volume', weeks: 4, days: [{ ex: [] }, { ex: [] }, { ex: [] }] }] };
  d = edit.addLifts(d, 0, 0, ['Squat', 'Bench press', names.lift || 'Leg curl']);
  d = edit.addLifts(d, 0, 1, ['Deadlift', 'Barbell row', 'Hanging leg raise']);
  d = edit.addLifts(d, 0, 2, ['Bench press', 'Squat', 'Triceps pushdown']);
  return edit.block(edit.copyBlock(d, 0), 1, { name: names.block2 || 'Strength', weeks: 4 });
}

export const maxesOf = (unit) => Object.fromEntries(Object.entries(MAXES[unit]).map(([k, v]) => [k, String(v)]));

// Setup on `start`, then training until the morning of `date` (not trained yet that day).
//   answers  over the setup defaults    stop  the last day trained (a break after it)
async function grow({ start, date, answers = {}, unit, how = 'plan', stop, seed = 7, hour = 10, onStep }) {
  const { c, store, ready } = await bench(null, at(start, 8));
  const a = { ...defaults(ready(), start), unit, maxes: maxesOf(unit), maxSrc: 'tested', bw: unit === 'lb' ? '205' : '93', sex: 'M', days: 4, len: 75, ...answers };
  await store.putProfile({ unit, start: mondayOf(start) });
  await store.putProfile(setupPatch(ready(), a, start));
  await trainUntil(store, at(start, 8), stop ? addDays(stop, 1) : date, {
    how,
    rnd: rng(seed),
    onStep: async (d) => {
      c.t = at(d, 19);
      if (onStep) onStep(d);
      await breathe();
    },
  });
  c.t = at(date, hour);
  return { data: store.get(), at: at(date, hour), store, c, ready };
}

// Years of training: 12-week rounds, each from the maxes of the one before. Every round only
// carries the last two weeks, so ten rounds cost ten times one round, not a hundred.
async function years({ n, today, unit, onStep }) {
  const rounds = Math.ceil((n * 52 + 6) / 12);
  const m0 = mondayOf(today);
  // The last round is half way, so Home has a running block.
  const begin = addDays(m0, -7 * (12 * rounds - 6));
  const all = {};
  let maxes = Object.fromEntries(Object.entries(MAXES[unit]).map(([k, v]) => [k, v * (n > 2 ? 0.62 : 0.86)]));
  let profile = { unit, start: begin };
  let last = null;
  const total = dayNum(today) - dayNum(begin);
  for (let i = 0; i < rounds; i++) {
    const start = addDays(begin, 84 * i);
    const end = i === rounds - 1 ? today : addDays(start, 84);
    const keep = Object.fromEntries(Object.entries(all).filter(([, d]) => d.date >= addDays(start, -14)));
    const { c, store, ready } = await bench({ ...emptyData(), profile, sessions: keep }, at(start, 8));
    const step = unit === 'lb' ? 5 : 2.5;
    const a = { ...defaults(ready(), start), kind: 'off', unit, maxes: Object.fromEntries(Object.entries(maxes).map(([k, v]) => [k, String(Math.round(v / step) * step)])), maxSrc: 'tested', bw: unit === 'lb' ? '205' : '93', sex: 'M', days: 4, len: 75 };
    await store.putProfile({ ...setupPatch(ready(), a, start), plans: [] });
    await trainUntil(store, at(start, 8), end, {
      rnd: rng(100 + i),
      // Life happens: about one week in thirteen is missed.
      skip: (d) => dayNum(mondayOf(d)) % 13 === 5 && end !== today,
      onStep: async (d) => {
        c.t = at(d, 19);
        if (onStep) onStep(d, (dayNum(d) - dayNum(begin)) / total);
        await breathe();
      },
    });
    c.t = at(end, 8);
    const coach = ready();
    maxes = { Squat: planMax(coach, 'Squat'), Bench: planMax(coach, 'Bench press'), Deadlift: planMax(coach, 'Deadlift') };
    Object.assign(all, store.get().sessions);
    profile = store.get().profile;
    // A meet result about twice a year.
    if (i % 2 === 1 && i < rounds - 1) {
      const lifts = blankResult(Object.fromEntries(attemptsModel(coach, end).lifts.map((l) => [l.label, l.att])));
      lifts.Bench[2].good = i % 4 === 1;
      const { meets } = resultPatch(profile, unit, { date: addDays(end, -2), name: `Test Open ${end.slice(0, 4)}` }, lifts);
      profile = { ...profile, meets };
    }
    last = store.get();
  }
  return { data: { ...last, profile, sessions: all }, at: at(today) };
}

// Raced last Saturday and logged it, as the Meet results page does: recovery comes next.
async function raced({ today, ...o }, to) {
  const m0 = mondayOf(today);
  const meet = addDays(m0, -2);
  const g = await grow({ ...o, start: addDays(m0, -63), date: addDays(m0, -1), stop: addDays(m0, -4), answers: { kind: 'meet', meet } });
  const coach = g.ready();
  const pr = g.store.get().profile;
  const lifts = blankResult(Object.fromEntries(attemptsModel(coach, meet).lifts.map((l) => [l.label, l.att])));
  lifts.Bench[2].good = false;
  await g.store.putProfile(resultPatch(pr, coach.unit(), { date: meet }, lifts));
  await g.store.putProfile(afterMeetPatch(g.ready(), addDays(m0, -1)));
  return { data: g.store.get(), at: at(to) };
}

const dow = (today, i) => addDays(mondayOf(today), i); // 0 Monday
const sat = 5;

// [id, name, what you see, build]. build({ today, unit, onStep }) gives { data, at }.
export const LIFTERS = [
  ['new', 'Brand new, no workouts', 'Setup done today, first session waiting', ({ today, ...o }) => grow({ ...o, start: dow(today, 0), date: dow(today, 0), answers: { kind: 'meet', meet: addDays(dow(today, 0), 75) } })],
  ['rough', 'Week 1, rough maxes', 'Guessed maxes, 2 sessions in', ({ today, ...o }) => grow({ ...o, start: dow(today, 0), date: dow(today, 3), answers: { kind: 'meet', meet: addDays(dow(today, 0), 75), maxSrc: 'est' } })],
  ['train', 'Middle of a block, training day', 'Meet plan, a session to do today', ({ today, ...o }) => grow({ ...o, start: addDays(dow(today, 0), -35), date: dow(today, 1), answers: { kind: 'meet', meet: addDays(dow(today, 0), 61) } })],
  ['rest', 'Rest day', 'Nothing planned until tomorrow', ({ today, ...o }) => grow({ ...o, start: addDays(dow(today, 0), -35), date: dow(today, 2), answers: { kind: 'meet', meet: addDays(dow(today, 0), 61) } })],
  ['last', 'Last session of the week still to do', 'Finish it to see the week close', ({ today, ...o }) => grow({ ...o, start: addDays(dow(today, 0), -35), date: dow(today, sat), answers: { kind: 'meet', meet: addDays(dow(today, 0), 61) } })],
  ['off', 'Off-season, no meet', 'Week 3 of Hypertrophy', ({ today, ...o }) => grow({ ...o, start: addDays(dow(today, 0), -14), date: dow(today, 1), answers: { kind: 'off' } })],
  ['deload', 'Deload week', 'Off-season week 5', ({ today, ...o }) => grow({ ...o, start: addDays(dow(today, 0), -28), date: dow(today, 1), answers: { kind: 'off' } })],
  ['meet5', 'Meet in 5 weeks', 'Short prep, started this week', ({ today, ...o }) => grow({ ...o, start: dow(today, 0), date: dow(today, 1), answers: { kind: 'meet', meet: addDays(dow(today, sat), 28) } })],
  ['meet20', 'Meet 20 weeks away', 'Off-season blocks first, then prep', ({ today, ...o }) => grow({ ...o, start: addDays(dow(today, 0), -7), date: dow(today, 1), answers: { kind: 'meet', meet: addDays(dow(today, sat), 133) } })],
  ['taper', 'Taper week', 'Meet on Saturday', ({ today, ...o }) => grow({ ...o, start: addDays(dow(today, 0), -56), date: dow(today, 0), answers: { kind: 'meet', meet: dow(today, sat) } })],
  ['meetday', 'Meet day', 'The meet is today', ({ today, ...o }) => grow({ ...o, start: addDays(dow(today, 0), -56), date: dow(today, sat), hour: 7, answers: { kind: 'meet', meet: dow(today, sat) } })],
  ['after', 'Day after the meet', 'Kinbar asks how it went', ({ today, ...o }) => grow({ ...o, start: addDays(dow(today, 0), -56), date: dow(today, 6), stop: dow(today, 4), answers: { kind: 'meet', meet: dow(today, sat) } })],
  ['missed', 'Missed 7+ days', '10 to 12 days without a workout', ({ today, ...o }) => grow({ ...o, start: addDays(dow(today, 0), -21), date: dow(today, 1), stop: addDays(dow(today, 1), -11), answers: { kind: 'off' } })],
  ['own', 'Using their own program', 'Week 2 of Winter strength', ({ today, ...o }) => grow({ ...o, start: addDays(dow(today, 0), -7), date: dow(today, 1), answers: { kind: 'own', own: ownDraft() } })],
  ['year', 'One year of history', 'About 200 workouts. Takes a while to make', (o) => years({ ...o, n: 1, today: dow(o.today, 1) })],
  ['years5', 'Five years, for speed testing', 'About 1,000 workouts. Takes minutes to make', (o) => years({ ...o, n: 5, today: dow(o.today, 1) })],
].map(toLifter);

// More of them, for pages and edge cases that need a very particular day.
const KIN = (unit, k) => ({ kg: { light: { Squat: '40', Bench: '22.5', Deadlift: '50' }, heavy: { Squat: '400', Bench: '260', Deadlift: '410' } }, lb: { light: { Squat: '90', Bench: '50', Deadlift: '110' }, heavy: { Squat: '880', Bench: '575', Deadlift: '905' } } }[unit][k]);
export const MORE_LIFTERS = [
  ['block', 'A block just ended', 'Off-season week 6: pick the next block', ({ today, ...o }) => grow({ ...o, start: addDays(dow(today, 0), -35), date: dow(today, 0), answers: { kind: 'off' } })],
  ['raced', 'Meet logged yesterday', 'Resting before the recovery week', (o) => raced(o, addDays(mondayOf(o.today), -1))],
  ['recovery', 'Recovery week', 'The week after a meet', (o) => raced(o, dow(o.today, 1))],
  ['recdone', 'Recovery done', 'All 3 easy sessions in, next block on Monday', async (o) => {
    const g = await raced(o, dow(o.today, 0));
    const from = dow(o.today, 0);
    const { c, store } = await bench(g.data, at(from, 8));
    await trainUntil(store, at(from, 8), dow(o.today, sat), { rnd: rng(3), onStep: async (d) => { c.t = at(d, 19); await breathe(); } });
    return { data: store.get(), at: at(dow(o.today, sat)) };
  }],
  ['missedmeet', 'Missed 7+ days before a meet', 'The meet date stays', ({ today, ...o }) => grow({ ...o, start: addDays(dow(today, 0), -35), date: dow(today, 1), stop: addDays(dow(today, 1), -11), answers: { kind: 'meet', meet: addDays(dow(today, 0), 61) } })],
  ['ready', 'Meet week, training done', 'Meet on Saturday', ({ today, ...o }) => grow({ ...o, start: addDays(dow(today, 0), -56), date: dow(today, 4), answers: { kind: 'meet', meet: dow(today, sat) } })],
  ['owndone', 'Own program finished', '8 weeks done, what next?', ({ today, ...o }) => grow({ ...o, start: addDays(dow(today, 0), -56), date: dow(today, 1), answers: { kind: 'own', own: ownDraft() } })],
  ['paused', 'Own program, Kinbar plan paused', 'Switched over this week', async ({ today, ...o }) => {
    const g = await grow({ ...o, start: addDays(dow(today, 0), -21), date: dow(today, 1), answers: { kind: 'off' } });
    await g.store.putProfile(startPlanPatch(g.ready(), toProgram(ownDraft())));
    return { data: g.store.get(), at: g.at };
  }],
  ['light', 'Very light lifts', 'Squat 40, bench 22.5, deadlift 50 kg', ({ today, ...o }) => grow({ ...o, start: addDays(dow(today, 0), -14), date: dow(today, 1), answers: { kind: 'off', maxes: KIN(o.unit, 'light') } })],
  ['heavy', 'Very heavy lifts', 'Squat 400, bench 260, deadlift 410 kg', ({ today, ...o }) => grow({ ...o, start: addDays(dow(today, 0), -14), date: dow(today, 1), answers: { kind: 'off', maxes: KIN(o.unit, 'heavy') } })],
  ['long', 'Very long program names', 'Own program with long names', ({ today, ...o }) => grow({ ...o, start: addDays(dow(today, 0), -7), date: dow(today, 1), answers: { kind: 'own', own: ownDraft({ program: 'Conjugate winter strength cycle', block: 'Accumulation and hypertrophy', block2: 'Intensification and peaking', lift: 'Single-leg Romanian deadlift' }) } })],
].map(toLifter);
function toLifter([id, title, sub, build]) {
  return { id, title, sub, build };
}

export async function makeLifter(id, { today, unit, onStep }) {
  const l = [...LIFTERS, ...MORE_LIFTERS].find((x) => x.id === id);
  const { data, at: when } = await l.build({ today, unit: unit || localUnit(), onStep });
  // They said yes to health answers, so readiness opens straight away.
  const agreed = data.profile ? { ...data, profile: { ...data.profile, ...healthPatch(true, when) } } : data;
  return { data: agreed, at: when, who: l.title };
}
