// The set logger's data: what is saved while you train, and each lift's sets as the log shows them.
//
// On the session, next to `ex` (sets with reps, as always), two optional fields older readers skip:
//   miss: { [lift]: [{ k, w }] }   a set you tried and missed: its place in the table and its weight.
//         A miss is never in `ex`, so no max, best or record can count it. A lift with only misses
//         has an empty list in `ex`, so the workout still counts as done.
//   fx:   { [lift]: {...} }        what you changed today, so it survives a closed app:
//         at: [k]          places of the logged sets, when they aren't simply the first ones
//         x: n             sets added (or, on a deloaded lift, taken away)
//         pr: { k, w }     the PR single you added     bo: { k, w, r }  the back-off set
//         nt: 1  no top single today
//         dl: 1  deloaded   up: kg  the added jump     sore: 1  "as planned" despite the pain check
//         from: k          sets before this one were done deloaded: the next ones don't follow them
//         typed: { [k]: { w?, r?, e? } }  typed ahead, not logged yet
import { cardModel } from './logic';
import { rpeAt, weightFor } from '../coach/rpeChart';
import { blockAt, isBuilder } from '../program/builder';
import { isRoutineKey } from '../routines/logic';
import { aimSpan, eachOf, setsText } from '../program/each';
import { targetText } from '../plan/targets';
import { planOf } from '../plan/view';

export const PR_RPE = 9.5;
export const BACK_RPE = 9;
export const DOWN = 0.9; // a missed or much too hard set: 10% lighter at most
export const UP = 1.025; // an easy one: 2.5% heavier at most
const SMALL = 0.025; // less than this is noise

const clean = (o) => {
  const out = {};
  for (const [k, v] of Object.entries(o || {})) if (v != null && !(typeof v === 'object' && !Object.keys(v).length) && v !== 0) out[k] = v;
  return out;
};
export const fxOf = (doc, n) => ((doc && doc.fx) || {})[n] || {};
export function withFx(doc, n, patch) {
  const fx = { ...(doc.fx || {}) };
  const one = clean({ ...(fx[n] || {}), ...patch });
  if (Object.keys(one).length) fx[n] = one;
  else delete fx[n];
  const out = { ...doc, fx };
  if (!Object.keys(fx).length) delete out.fx;
  return out;
}

// ---------- saved sets <-> rows of the table ----------
// The logged and missed sets of a lift at their places: { w, r, e, miss } or a hole.
export function readRows(doc, n) {
  const out = [];
  const at = fxOf(doc, n).at;
  for (const m of ((doc && doc.miss) || {})[n] || []) out[m.k] = { w: m.w, r: 0, miss: true };
  let k = 0;
  (((doc && doc.ex) || {})[n] || []).forEach((s, i) => {
    let p = at && at[i] != null && !out[at[i]] ? at[i] : -1;
    if (p < 0) {
      while (out[k]) k++;
      p = k;
    }
    out[p] = s;
  });
  return out;
}
// The session with a lift's sets replaced. rows: the same shape, with holes for sets not done.
export function writeRows(doc, n, rows) {
  const sets = [];
  const at = [];
  const miss = [];
  rows.forEach((s, k) => {
    if (!s) return;
    if (s.miss) miss.push({ k, w: s.w });
    else {
      sets.push(s);
      at.push(k);
    }
  });
  const ex = { ...(doc.ex || {}) };
  if (sets.length || miss.length) ex[n] = sets;
  else delete ex[n];
  const all = { ...(doc.miss || {}) };
  if (miss.length) all[n] = miss;
  else delete all[n];
  const out = { ...doc, ex, miss: all };
  if (!Object.keys(all).length) delete out.miss;
  return withFx(out, n, { at: at.every((k, i) => k === i) ? null : at });
}

// Sets logged in a workout, misses included, and how many of them were missed.
export const missesOf = (d, n) => (n ? ((d && d.miss) || {})[n] || [] : Object.values((d && d.miss) || {}).flat());

// ---------- later sets follow the ones before them ----------
// The share of its own planned weight the next set gets, from the set before it. Worked out from
// the plan every time, so undoing or editing a set always adds up.
//   - a weight you changed by hand carries over as it is
//   - effort off plan (your RPE, or reps short): by estimated max, -10% to +2.5%, under 2.5% ignored
//   - a miss: 10% lighter
//   - heavier for fewer reps than asked: its weight doesn't carry over
//   - after a top single nothing goes up by more than 2.5%, and nothing goes up on a lighter day
export function shareAfter(coach, r, { effort, calm }) {
  const tw = +r.tw;
  const hand = +r.w / tw;
  if (!r.done) return hand;
  // Heavier for fewer reps than asked (a single you added to a set of 5) is a set of its own: that
  // weight doesn't carry over. The next ones stay as planned, or get lighter if it showed less.
  if (!r.miss && hand > 1 && +r.r < +r.phR) {
    const e = +r.e > 0 && +r.e !== +r.phE ? +r.e : 10;
    const can = weightFor(coach.estSet({ w: +r.w, r: +r.r, e }), +r.phR, +r.phE || 8) / tw;
    return can > 1 - SMALL ? 1 : Math.max(DOWN, can);
  }
  let f = 1;
  if (r.miss) f = DOWN;
  else if (effort && +r.phR > 0) {
    const short = +r.r < +r.phR;
    const own = +r.e > 0 && +r.e !== +r.phE; // an RPE left as suggested says nothing new
    const e = own ? +r.e : short ? 10 : 0;
    if (e) {
      f = coach.estSet({ w: tw, r: +r.r, e }) / coach.estSet({ w: tw, r: +r.phR, e: +r.phE || 8 });
      f = !(f > 0) || Math.abs(f - 1) < SMALL ? 1 : Math.max(DOWN, Math.min(calm ? 1 : UP, f));
    }
  }
  return r.tag === 'Top' ? Math.min(calm ? 1 : UP, hand * f) : hand * f;
}
export function adapt(coach, name, rows, how) {
  let f = 1;
  for (const r of rows) {
    if (!(+r.tw > 0) || r.tag === 'PR') continue;
    if (!r.done && Math.abs(f - 1) > 1e-9) r.phW = String(coach.roundW(+r.tw * f, name));
    if (r.k < (how.from || 0)) continue;
    if (r.done ? r.w !== '' : +r.w > 0 && r.tag !== 'Top') f = shareAfter(coach, r, how);
  }
  return rows;
}

// Weeks where nothing goes up: recovery, taper and a block's deload.
export function easyWeek(coach) {
  const p = coach.prog();
  if (!isBuilder(p) || p.own || isRoutineKey(coach.__view().k)) return false;
  const wk = coach.wkOf(coach.vW());
  if (/recovery|taper/i.test(blockAt(p, wk).b.name || '')) return true;
  const plan = planOf(coach.__data().profile);
  const w = plan && plan.weeks[plan.kind === 'off' ? (wk - 1) % plan.weeks.length : wk - 1];
  return !!(w && w.deload);
}

// The whole day is a light one: nothing goes up. Asked once a day, not once a lift: with a year of
// workouts it is the slowest question there is.
export const calmDay = (coach) => !!(coach.roughToday() || coach.backToday() || easyWeek(coach));

// One lift of today's workout: cardModel's, with its sets as the log shows them.
// doc: the session (or null before it starts). ease: this week is eased back into.
export function logCard(coach, x00, i, id, doc, { ease = false, light = calmDay(coach) } = {}) {
  if (x00.skip) return { i, x: x00, skipped: true };
  const n = x00.n;
  const f = fxOf(doc, n);
  let x0 = x00;
  if (f.nt && x0.top) {
    x0 = { ...x00 }; // you took the top single out
    delete x0.top;
  }
  const dl = !!(f.dl || (ease && f.dl !== false));
  const sv = readRows(doc, n);
  const plain = (dl ? Math.ceil(x0.sets / 2) : +x0.sets || 0) + (!dl && x0.top && x0.pct && x0.base === n ? 1 : 0);
  const extra = [f.pr, f.bo].filter(Boolean);
  const total = Math.max(1, plain + (f.x || 0) + extra.length, sv.length, ...extra.map((s) => s.k + 1));
  const draft = Array.from({ length: total }, (_, k) => (sv[k] && !sv[k].miss ? { w: sv[k].w, r: sv[k].r, e: sv[k].e != null ? sv[k].e : '' } : { w: '', r: '', e: '' }));
  const c = cardModel(coach, x0, i, id, null, draft, 0, { list: true, dl, ease: ease && !f.dl, out: extra.map((s) => s.k) });
  const typed = f.typed || {};
  const first = !draft.some((s) => +s.r > 0);
  let no = 0;
  const rows = c.rows.slice(0, total).map((r, k) => {
    const pr = f.pr && f.pr.k === k;
    const bo = f.bo && f.bo.k === k;
    const miss = !!(sv[k] && sv[k].miss);
    const tag = pr ? 'PR' : r.label === 'Top' ? 'Top' : '';
    if (!tag) no++;
    const up = !pr && !bo && f.up && first && +r.phW > 0 ? f.up : 0;
    const plan = pr ? f.pr.w : bo ? f.bo.w : up ? +(+r.phW + up).toFixed(2) : r.phW;
    const t = !r.done && !miss ? typed[k] || {} : {};
    return {
      ...r,
      k,
      tag,
      label: tag || String(no),
      phW: String(plan),
      tw: String(plan),
      phR: pr ? '1' : bo ? String(f.bo.r) : r.phR,
      phE: pr ? String(PR_RPE) : bo ? String(BACK_RPE) : r.phE,
      w: miss ? String(sv[k].w) : r.done ? r.w : t.w || '',
      r: miss ? '0' : r.done ? r.r : t.r || '',
      e: r.done ? r.e : t.e || '',
      done: r.done || miss,
      miss,
    };
  });
  const rule = c.planned;
  const calm = !!(dl || x0.pain || (doc && doc.lite && doc.lite.includes(n)) || light);
  adapt(coach, n, rows, { calm, from: f.from, effort: !(rule && (x0.own || isRoutineKey(coach.__view().k))) });
  // Every rep hit last time, and the coach isn't already asking for more: how much to add.
  const last = c.up ? coach.lastFor(n, id, coach.__view().date) : null;
  const jump = last && +rows[0].phW > 0 && +rows[0].phW <= +last.sets[0].w ? (/(\d[\d.]*) (?:kg|lb)\.$/.exec(c.up) || [])[1] : 0;
  return { ...c, rows, dl, bo: !!f.bo, fx: f, calm, jump: +jump || 0, tagline: tagline(coach, c.x, rows) };
}

// "Top single @ 8, then 3 × 3", "3 × 5 @ 7". The RPE is in it unless you wrote a % yourself or
// chose % in Advanced; then both say what they are.
export function tagline(coach, x, rows) {
  const top = rows[0] && rows[0].tag === 'Top' ? rows[0] : null;
  const work = rows.filter((r) => !r.tag);
  const reps = x.reps ? String(x.reps).replace(/\s*,\s*/g, ', ') : '';
  const sets = +x.sets || work.length;
  if (!reps) return work.length === 1 ? '1 set' : `${work.length} sets`;
  const pr = coach.__data().profile || {};
  const said = pr.targets === 'pct' || pr.targets === 'both' || (x.own && x.pct);
  // Sets that differ: only what they share, the table has the rest.
  if (eachOf(x)) return `${setsText(x)}${x.pct ? ` @ ${aimSpan(x, 'pct')}%` : ''}${x.orig ? ` · swapped from ${x.orig}` : ''}`;
  const r0 = work[0] || rows[0];
  const at = x.pct && said ? targetText(x.pct, x.reps, x.own && !pr.targets ? 'pct' : 'both') : x.pct ? `${rpeAt(x.pct, coach.repsFor(x, 0)) || (r0 && r0.phE)}` : `${r0 ? r0.phE : coach.rpeFor(x)}`;
  const line = `${sets} × ${reps}`;
  return `${top ? `Top single @ ${top.phE}, then ${line}` : `${line}${at && at !== 'undefined' ? ` @ ${at}` : ''}`}${x.orig ? ` · swapped from ${x.orig}` : ''}`;
}

// ---------- words ----------
export const num = (v) => String(+(+v).toFixed(2));
const reps = (n) => `${n} rep${n === 1 ? '' : 's'}`;
export const setName = (r, cap = true) => (r.tag === 'Top' ? `${cap ? 'T' : 't'}op single` : r.tag === 'PR' ? 'PR single' : `${cap ? 'S' : 's'}et ${r.label}`);

// "3 sets · best 195 kg × 3 @ 8 · 1 missed": a lift with all its sets in, folded.
export function doneLine(card, unit) {
  const ok = card.rows.filter((r) => !r.miss);
  const m = card.rows.length - ok.length;
  if (!ok.length) return `${m} missed`;
  const b = ok.reduce((a, r) => (+r.w > +a.w ? r : a));
  return `${reps(card.rows.length).replace(/rep/, 'set')} · best ${+b.w ? `${num(b.w)} ${unit} × ${b.r}` : reps(+b.r)}${+b.e ? ` @ ${num(b.e)}` : ''}${m ? ` · ${m} missed` : ''}`;
}

// The set just logged against what it asked for. tone: gain | drop | ''. e: the RPE you typed.
export function verdict(r, { w, r: did, e }, unit) {
  if (+did === 0) return { text: 'Missed', tone: 'drop' };
  const tr = /^\d+$/.test(r.phR) ? +r.phR : 0;
  const dw = +r.phW > 0 ? +(+w - +r.phW).toFixed(2) : 0;
  const dr = tr ? +did - tr : 0;
  const say = (a, b) => [a ? `${num(Math.abs(dw))} ${unit}` : '', b ? reps(Math.abs(dr)) : ''].filter(Boolean).join(', ');
  if (dw < 0 || dr < 0) return { text: `▼ ${say(dw < 0, dr < 0)} under target`, tone: 'drop' };
  if (dw > 0 || dr > 0) return { text: `▲ ${say(dw > 0, dr > 0)} over target`, tone: 'gain' };
  const d = +e > 0 && +r.phE > 0 ? +e - +r.phE : 0;
  if (d >= 1) return { text: 'Harder than planned', tone: '' };
  if (d <= -1) return { text: 'Easier than planned', tone: '' };
  return { text: +r.phW > 0 || tr ? 'On target' : '', tone: '' };
}

// The weights that moved by themselves between two versions of a lift: { text, ks } or null.
export function moved(before, after, unit) {
  if (!before || !after || before.skipped || after.skipped) return null;
  const open = after.rows.filter((r) => !r.done && r.w === '' && +r.phW > 0 && r.tag !== 'PR');
  const ch = open.filter((r) => { const b = before.rows[r.k]; return b && b.phW !== '' && +b.phW !== +r.phW; });
  if (!ch.length) return null;
  const to = ch[0];
  return { text: `Next ${open.length > 1 ? 'sets' : 'set'} ${num(to.phW)} ${unit}, was ${num(before.rows[to.k].phW)}`, ks: ch.map((r) => r.k) };
}
