import { routineFor } from '../routines/logic';
import { planWeek } from '../program/plans';
import { isDone } from '../program/own';
// Workout tab logic (rebuild step S5). The rules are the HTML app's (src/index.html):
// renderToday builds each exercise card, collect() turns the inputs into sets,
// startWorkout / endSession start and finish a timed workout. Those three live in event
// handlers and touch the page, so they are ported here by hand as plain functions; the
// coaching maths they call (suggest, phWeights, sessionDoc, ...) is the copied core.

import { ruleWeight } from '../program/builder';
import { atSet, eachOf } from '../program/each';
import { rpeAt, weightFor } from '../coach/rpeChart';
import { isRough } from '../coach/today';
import { targetText, targetsOf } from '../plan/targets';
import { ratingOf } from '../coach/pain';

// One exercise card. draft: what the lifter typed for this exercise ([{w, r, e}] strings),
// extra: sets added with "+ Add set". Mirrors renderToday: S5 sets and suggestions, S7
// warm-ups, plate math, the ghost race and swaps; S8 plateau fixes (deload / back-off set),
// the "add weight" hint and the PR-chance line. opts.dl / opts.bo: this lift is deloaded /
// has a back-off set today. They must match the deloadNow / backoff maps given to
// coach.set(), because the copied phWeights reads those for the placeholders.
// opts.list (the log, logCard.js): the weights are the ones you came in with, from before today's
// sets; logCard moves later sets itself. opts.out: rows that aren't the day's own sets.
export function cardModel(coach, x0, i, id, saved, draft = [], extra = 0, opts = {}) {
  const dl = !!opts.dl;
  const bo = !!opts.bo;
  // A deload is easy on purpose: RPE 6, so its sets never count toward a max.
  const x = dl ? Object.assign({}, x0, { sets: Math.ceil(x0.sets / 2), pct: undefined, rpe: 6, note: opts.ease ? 'Easing back in: ~60% weight' : 'Plateau deload: ~60% weight' }) : x0;
  const sv = (saved && saved.ex && (saved.ex[x.n] || (x.orig && saved.ex[x.orig]))) || [];
  const dr = draft || [];
  // Top single (Advanced): one set of 1 at RPE 8 before the day's sets, on a comp lift only.
  const top = !dl && x.top && x.pct && x.base === x.n ? x.top : 0;
  const n = Math.max((x.sets || 0) + (top ? 1 : 0) + (bo ? 1 : 0), sv.length, dr.length) + extra;
  const last = coach.lastFor(x.n, id, coach.__view().date);
  const pw = last && last.sets[0] ? last.sets[0].w : '';
  const val = (k, f) => (dr[k] && dr[k][f] != null ? dr[k][f] : sv[k] && sv[k][f] != null ? sv[k][f] : '');
  const todaySets = [];
  for (let k = 0; k < n; k++) {
    const w = val(k, 'w');
    const r = val(k, 'r');
    if (w !== '' && +r > 0 && !(opts.out && opts.out.includes(k))) todaySets.push({ w, r, e: val(k, 'e'), t: coach.rpeFor(x) });
  }
  // Sets logged in a deload say nothing about the full weight, so they are left out of it.
  const light = !!(saved && saved.dl && saved.dl.includes(x.n));
  // A lift's first time ever has only today's first set to go by.
  const basis = opts.list ? (last ? [] : todaySets.slice(0, 1)) : todaySets;
  const sg = coach.suggest(x0, dl || light ? [] : basis, last);
  // Builder 2.0 progression rules (% of max, weekly add, rep range) set the weight for every
  // set; Kinbar's RPE coaching (the default) stays the HTML app's phWeights.
  const full = ruleWeight(coach, x0, last);
  const cut = (w) => (+w > 0 ? coach.roundW(w * 0.6, x.n) : w);
  // A deload is 60 % of the day's full weight, whichever rule set it (Nheil 2026-12-22: it
  // did nothing on some lifts, and turning it off and on again cut the weight twice).
  const rule = full && dl ? { w: cut(full.w), why: `60% of today's ${full.w} ${coach.unit()}` } : full;
  const ph = rule
    ? Array.from({ length: n }, (_, k) => (bo && k === n - 1 ? coach.roundW(full.w * 0.82, x.n) : top && !k && rule.top ? rule.top : rule.w))
    : dl
    ? Array.from({ length: n }, (_, k) => cut(sg ? sg.w(k) : pw))
    : coach.phWeights(x, sg, n, id + '|' + x.n, pw);
  const reps0 = coach.repsFor(x, 0);
  // Sets that differ (program/each.js): every one is a lift of its own here, with the same rules.
  const mixed = eachOf(x0);
  const own = (k) => (mixed ? { ...atSet(x0, k), ...(dl ? { pct: undefined, rpe: 6 } : null) } : x);
  if (mixed) {
    for (let k = 0; k < (bo ? n - 1 : n); k++) {
      const y = atSet(x0, k);
      const r = ruleWeight(coach, y, last);
      const s = r ? null : coach.suggest(y, dl || light ? [] : basis, last);
      const w = r ? r.w : s ? s.w(0) : pw;
      ph[k] = dl ? cut(w) : w;
    }
  }
  // Kinbar's plan always says the RPE next to the % (Nheil 2026-12-27), unless you chose RPE alone.
  const picked = targetsOf(coach.__data().profile);
  const mode = picked === 'pct' && coach.prog().kinbar ? 'both' : picked;
  // Ghost: the same lift last time (or last cycle), set by set.
  const g = opts.list ? null : coach.ghostFor(x.n, id);
  const rows = [];
  for (let k = 0; k < n; k++) {
    const isB = bo && k === n - 1; // the back-off set: last row, "B", reps "max"
    const gw = val(k, 'w') !== '' ? val(k, 'w') : ph[k];
    rows.push({
      ghost: g ? coach.ghostCell(g, k, gw, val(k, 'r')) : null,
      k,
      label: isB ? 'B' : top ? (k ? String(k) : 'Top') : String(k + 1),
      w: String(val(k, 'w')),
      r: String(val(k, 'r')),
      e: String(val(k, 'e')),
      phW: ph[k] === '' || ph[k] == null ? '' : String(ph[k]),
      phR: isB ? 'max' : top && !k ? '1' : coach.repsFor(own(k), k) ? String(coach.repsFor(own(k), k)) : '',
      phE: top && !k ? String(top) : reps0 ? String((own(k).pct && rpeAt(own(k).pct, coach.repsFor(own(k), k) || reps0)) || coach.rpeFor(own(k))) : '',
      done: val(k, 'r') !== '' && +val(k, 'r') > 0,
    });
  }
  return {
    i,
    x,
    rows,
    sg,
    target: x.reps ? `${top ? `Top single @ RPE ${top}, then ` : ''}${x.sets} × ${x.reps} @ ${x.pct ? targetText(x.pct, x.reps, mode, '% of max') : 'RPE ' + coach.rpeFor(x)}` : 'Extra exercise',
    suggestion: reps0 && rule
      ? { w: rule.w, reps: reps0, multi: String(x.reps).includes(','), plates: coach.isBarbell(x.n) ? coach.plateText(top && rule.top && !todaySets.length ? rule.top : rule.w) : '', why: rule.why }
      : reps0 && sg
      ? { w: dl ? ph[0] : sg.w(0), reps: reps0, multi: String(x.reps).includes(','), plates: coach.isBarbell(x.n) ? coach.plateText(dl ? ph[0] : sg.w(0)) : '' }
      : null,
    // A plan's set weight (a % of max): a logged set is checked against it, not last time.
    planned: !!rule,
    needsFirstSet: !!reps0 && !sg && !rule,
    ghostLabel: g ? g.lab : '',
    // Warm-ups only before the first work set is logged (and not on a deload), as in the HTML app.
    warm: !dl && !x.test && !x.extra && !todaySets.length ? warmList(coach, x, rule ? (top && rule.top) || rule.w : sg ? sg.w(0) : pw, id) : null,
    // Plateau fix, or else "you hit the top of the rep range: add weight" (renderToday's hint).
    plat: platHint(coach, coach.plateau(x.n, coach.__view().date), x, { dl, bo }),
    up: rule ? '' : upHint(coach, x, last),
    pr: prChance(coach, x, sg, i),
    dl,
    bo,
    canSwap: !x.extra && !x.porig,
  };
}

// Warm-up sets up to the work weight, with what to load: [{ key, w, r, bar, plates }].
// The HTML app's warmHTML. null when there are none (not a barbell lift, or too light).
export function warmList(coach, x, work, id) {
  const ws = coach.warmups(x, work);
  if (!ws.length) return null;
  const bar = coach.gear().bar;
  return {
    work: +work,
    sets: ws.map(([w, r], j) => ({ key: `${id}|${x.n}|${j}`, w, r, bar: w === bar, plates: coach.plateText(w) })),
  };
}

// Ghost race totals across the cards ("Ghost race: 2 won · 1 tied · 1 behind").
export function raceTotals(cards) {
  const t = { win: 0, tie: 0, lose: 0 };
  for (const c of cards) for (const row of (c && c.rows) || []) if (row.ghost && t[row.ghost.cls] != null) t[row.ghost.cls]++;
  return t.win + t.tie + t.lose ? t : null;
}

// Swap choices for an exercise: the alternatives for its original lift, minus the current one.
export function swapOptions(coach, x) {
  const base = x.orig || x.n;
  return coach.alts(base).filter((o) => o !== x.n).map((n) => ({ n, equip: coach.equipOf(n) || 'Exercise' }));
}

// Swap exercise x on day k to name (or back to the original when name is the original).
// Returns the profile patch to save, like the HTML app's swapgo / swapreset handler:
// the built-in PPL plan keeps swaps in profile.swaps; any other program is edited directly
// (editProg turns a PPL program into a custom copy with the swaps written in).
export function swapPatch(coach, k, x, name) {
  const base = x.orig || x.n;
  const p = coach.prog();
  if (p.ppl && coach.B1[k]) {
    const sw = { ...coach.swaps() };
    const key = k + '|' + base;
    if (name !== base) sw[key] = name;
    else delete sw[key];
    return { swaps: sw };
  }
  if (!name) return null;
  const q = JSON.parse(JSON.stringify(p));
  const di = q.days.findIndex((d) => d.k === k);
  if (di < 0) return null;
  const edit = (prog) => {
    const ex = prog.days[di].ex.find((z) => z.n === x.n);
    if (ex) ex.n = name;
  };
  if (q.ppl) {
    const sw = coach.swaps();
    q.days.forEach((d) => d.ex.forEach((e) => {
      const key = d.k + '|' + e.n;
      if (sw[key]) e.n = sw[key];
    }));
    q.ppl = false;
    q.name = 'Push Pull Legs (custom) · 15-week blocks';
    edit(q);
    return { program: q, swaps: {} };
  }
  edit(q);
  return { program: q };
}

// collect(): sets with reps > 0 become { w, r, e?, t? }. A blank weight uses the
// placeholder (the suggested weight), as in the HTML app.
export function collectEx(coach, cards) {
  const ex = {};
  for (const c of cards) {
    if (!c || c.x.skip) continue;
    const sets = [];
    for (const row of c.rows) {
      const r = parseInt(row.r, 10);
      const w = parseFloat(row.w || row.phW || '0') || 0;
      const e = parseFloat(row.e);
      if (r > 0) {
        const o = { w, r };
        if (e >= 1 && e <= 10) o.e = Math.round(e * 2) / 2;
        if (coach.repsFor(c.x, 0)) o.t = coach.rpeFor(c.x);
        sets.push(o);
      }
    }
    if (sets.length) ex[c.x.n] = sets;
  }
  return ex;
}

// The week the Workout tab shows for day k today. The HTML app looks up today's session
// for a day by date only, so after "End week" the same day's workout from the week just
// ended (same calendar date) would open again, with its typed sets, and get overwritten.
// When that session is finished and from an earlier week than the current one, pick the
// current week instead, so today's workout is a fresh one.
export function todayWeek(coach, todayIso, k) {
  const ss = Object.values(coach.__data().sessions).filter((d) => d.date === todayIso && d.s === k);
  if (!ss.length || ss.some((d) => d.live === true)) return null;
  const W = coach.curW();
  // Only a week ended with End week starts this day fresh. Finishing the week's last day
  // today keeps that session, so Start workout again reopens it with its sets (Nheil,
  // 2026-12-09: it gave a clean page while the day still showed as done).
  const ended = coach.endedW();
  // A new week starts this day clean (Nheil, 2026-12-10: doing several days on one date
  // made week 2 reopen week 1's session with its sets). Only the workout that closed the
  // old week keeps its session, so Start workout again still reopens it.
  const all = Object.values(coach.__data().sessions);
  const closer = (Wo) => {
    let best = null;
    for (const x of all) if (x && !x.live && x.end && coach.sW(x) === Wo && (!best || x.end > best.end)) best = x;
    return best;
  };
  return ss.some((d) => {
    const Wo = coach.sW(d);
    if (Wo >= W) return false;
    return ended.includes(Wo) || closer(Wo) !== d;
  }) ? W : null;
}

// The date a workout belongs to: the day it was started, so one that runs past midnight stays
// one workout. id is the workout already on screen, which also stays put once it's finished.
// After 12 hours with nothing logged it was forgotten, and the day starts fresh.
const FORGOTTEN = 12 * 36e5;
export function workoutDate(coach, k, todayIso, now, id = null) {
  const ss = coach.__data().sessions || {};
  const on = (d) => !!(d && d.s === k && d.date <= todayIso && now - (d.end || Math.max(d.act || 0, d.updated || 0, d.start || 0)) < FORGOTTEN);
  const live = Object.values(ss).find((d) => d && d.live === true && on(d));
  if (live) return live.date;
  return id && on(ss[id]) ? ss[id].date : todayIso;
}

// Day chips: only the days with lifting in the week shown (the picked day always stays).
export function weekDays(coach, k) {
  const wk = coach.wkOf(coach.vW());
  return coach.prog().days.filter((d) => d.k === k || coach.planFor(d.k, wk).length);
}

// startWorkout(): the session for this day becomes live with a start time. Returns the
// [id, doc] to save. Ending another live workout first is the caller's job (liveSess).
export function startDoc(coach, now) {
  const id = coach.vid();
  const data = coach.__data();
  const old = data.sessions[id];
  const W = coach.vW();
  const view = coach.__view();
  const day = coach.prog().days.find((d) => d.k === view.k);
  const doc = Object.assign(
    { date: view.date, W, wk: coach.wkOf(W), s: view.k, dn: day ? day.n : (routineFor(data, view.k) || {}).name || view.k, ex: {} },
    W !== coach.wOf(view.date) ? { pw: W } : {},
    old || {},
    { start: now, live: true, updated: now },
  );
  delete doc.end;
  delete doc.dur;
  const rt = coach.readyToday();
  if (rt) doc.rd = { sl: rt.sl, so: rt.so, en: rt.en };
  return [id, doc];
}

// endSession(): null means "delete it" (no sets were logged). If the lifter forgot to
// end it (no change for 30 min), the end is put 5 min after the last change.
export function endDoc(d, now) {
  const hasSets = d.ex && Object.keys(d.ex).length;
  if (!hasSets) return null;
  const last = d.act || d.updated || now;
  const end = now - last > 30 * 6e4 ? Math.min(now, last + 5 * 6e4) : now;
  return Object.assign({}, d, { live: false, end, dur: Math.max(1, Math.round((end - d.start) / 6e4)) });
}

// Status line for a live workout (renderToday): elapsed time, or a nudge after 4 hours.
export function liveText(coach, startMs, now) {
  const age = now - startMs;
  return age > 4 * 36e5 ? `Started ${Math.floor(age / 36e5)}h ago, still going?` : 'In progress ' + coach.mmss(age / 1000);
}

// The week line under the day name, as in renderToday.
export function weekLine(coach, saved, isToday) {
  const p = coach.prog();
  const W = coach.vW();
  const wk = coach.wkOf(W);
  const view = coach.__view();
  let s = p.periodize
    ? `Week ${wk} · ${coach.BNAME[coach.blk(wk)]}${wk === 5 || wk === 10 ? ' deload' : wk === 15 ? ' test week' : ''}`
    : `Week ${planWeek(coach, W)}`;
  const dw = coach.doneThisWeek(view.k, W);
  if (dw && !saved) s += ' · Done ' + coach.fmtD(dw.date);
  else if (view.k === coach.nextDay() && !saved && isToday && W === coach.curW()) s += ' · up next';
  if (saved && saved.dur) s += ` · ${saved.dur} min`;
  return s;
}

// ---------- S8: readiness, plateau fixer, pain-aware swaps ----------

// renderToday's "add weight" hint: every set of last time reached the top of the rep range.
export function upHint(coach, x, last) {
  if (!last) return '';
  const tr = coach.topRep(x.reps);
  const hitTop = tr && !x.test && !x.note && last.sets.length >= x.sets && last.sets.every((q) => q.r >= tr);
  if (!hitTop) return '';
  const u = coach.unit();
  const inc = u === 'kg' ? (coach.LOWER.test(x.n) ? 5 : 2.5) : coach.LOWER.test(x.n) ? 10 : 5;
  return `You hit the top of the rep range last time: add ${inc} ${u}.`;
}

// The HTML app's platHint as data. t: workouts since the last best (coach.plateau).
// action: 'backoff' | 'swap' | 'deload' | null, the button under the fix.
export function platHint(coach, t, x, { dl = false, bo = false } = {}) {
  if (t < 2 || x.test || x.extra) return null;
  const u = coach.unit();
  let fix;
  let action = null;
  let actionLabel = '';
  if (t === 2) {
    const st = coach.barStep();
    fix = coach.isBarbell(x.n)
      ? `Next time add just ${st} ${u} (${st / 2} per side) instead of a full jump. Small plates count.`
      : `Next time add just ${u === 'kg' ? '1 kg' : '2.5 lb'} instead of a full jump. Small plates count.`;
  } else if (t === 3) {
    fix = 'Add a back-off set: after your work sets, drop about 18% and do as many clean reps as you can.';
    if (!bo) {
      action = 'backoff';
      actionLabel = 'Add back-off set';
    }
  } else if (t === 4) {
    fix = 'Swap to a similar variation for 3–4 weeks, then come back to it.';
    action = 'swap';
    actionLabel = 'Swap it';
  } else {
    fix = 'Deload this lift today: half the sets at about 60% weight, then build back up.';
    action = 'deload';
    actionLabel = dl ? 'Undo deload' : 'Deload it today';
  }
  const low = coach.readyScore(coach.readyToday());
  return {
    t,
    title: `Stalled for ${t} workouts.`,
    fix: fix + (low != null && low <= 3 ? ' Low readiness today too: check sleep and food first.' : ''),
    action,
    actionLabel,
  };
}

// The HTML app's prLine: on a great-readiness day (4.5+), the first lift gets one top set to try.
export function prChance(coach, x, sg, i) {
  if (i !== 0 || !sg || x.test) return null;
  const v = coach.readyScore(coach.readyToday());
  if (v == null || v < 4.5) return null;
  const work = +sg.w(0) || 0;
  const reps = coach.repsFor(x, 0);
  const raw = weightFor(sg.est, reps, 9.5); // the RPE chart, like the rest of the coach
  let top = coach.roundW(raw, x.n);
  if (top <= work) top = coach.isBarbell(x.n) ? +(work + coach.barStep()).toFixed(2) : work + (coach.unit() === 'kg' ? 2.5 : 5);
  // Coarse plates can force a big jump: no PR chance if rounding puts it over 5 % above.
  if (top > Math.max(work, raw) * 1.05) return null;
  return { w: top, reps, text: `PR chance: after your work sets, try one top set of ${top} ${coach.unit()} × ${reps} at RPE 9.5.` };
}

// The readiness chip once today's check is done: "Readiness 3.7/5 · targets −0.5 RPE".
// tone: 'good' (PR day), 'warn' (targets lowered) or 'normal'.
export function readyChip(coach) {
  const rt = coach.readyToday();
  if (!rt) return null;
  const v = coach.readyScore(rt);
  const adj = coach.readyAdj();
  // Kinbar's plan: a rough day trims the session instead of lowering RPE targets.
  if ((coach.prog() || {}).kinbar) {
    const rough = isRough(rt);
    return { score: v, adj: 0, tone: rough ? 'warn' : 'normal', text: `Readiness ${v.toFixed(1)}/5 · ${rough ? 'lighter day' : 'as planned'}` };
  }
  return {
    score: v,
    adj,
    tone: v >= 4.5 ? 'good' : adj < 0 ? 'warn' : 'normal',
    text: `Readiness ${v.toFixed(1)}/5 · ${adj < 0 ? `targets −${-adj} RPE` : v >= 4.5 ? 'PR day' : 'normal targets'}`,
  };
}

// The three readiness questions, 1–5 each (renderToday's "How ready are you today?").
export const READY_QS = [
  ['sl', 'Sleep', 'bad', 'great'],
  ['so', 'Soreness', 'very sore', 'fresh'],
  ['en', 'Energy', 'drained', 'fired up'],
];

// Profile patch for "Set my targets", or null until all three are answered.
export function readyPatch(date, r) {
  if (!r || !r.sl || !r.so || !r.en) return null;
  return { ready: { date, sl: r.sl, so: r.so, en: r.en } };
}

// Active pains, worst first: "Left knee 5/10, lower back 3/10" (the status chip).
export function painStatus(coach) {
  const act = Object.entries(coach.pains())
    .filter(([, v]) => v && v.lvl > 0)
    .sort((a, b) => b[1].lvl - a[1].lvl);
  if (!act.length) return '';
  return act
    .map(([k, v]) => {
      const l = coach.painLabel(k);
      return l[0].toUpperCase() + l.slice(1) + ((coach.prog() || {}).kinbar || (coach.prog() || {}).own ? ` ${ratingOf(v)} of 5` : ' ' + v.lvl + '/10');
    })
    .join(', ');
}

// Key for "Do it anyway" / "Ignore" on a pain-adjusted exercise (the HTML app's data-pover):
// the session id plus the planned name, so the override lasts for this workout only.
export function painKey(id, x) {
  return id + '|' + (x.porig || x.n);
}

// Start the workout for the coach's current view (day and date): any other live workout
// is ended first (or removed if it has no sets), as the HTML app's startWorkout.
export async function startWorkout(store, coach, now) {
  const id = coach.vid();
  const other = coach.liveSess();
  if (other && other[0] !== id) {
    const ended = endDoc(other[1], now);
    if (ended) await store.putSession(other[0], ended);
    else await store.delSession(other[0]);
  }
  const [sid, doc] = startDoc(coach, now);
  await store.putSession(sid, doc);
  return sid;
}

// Week done (Nheil, 2026-12-10). Weeks already roll over on their own once every day is
// done; this names the moment. W is the week of the workout just finished. Null unless
// that week is complete by its workouts (a week closed with End week doesn't celebrate).
export function weekDoneModel(coach, W) {
  if (!W || coach.endedW().includes(W) || !coach.weekDone(W)) return null;
  const p = coach.prog();
  const days = p.days.filter((d) => coach.planFor(d.k, coach.wkOf(W)).length);
  if (!days.length) return null;
  const first = p.days.find((d) => coach.planFor(d.k, coach.wkOf(W + 1)).length);
  // Lifts that went up: best estimated max this week vs the week before.
  const best = (wk) => {
    const m = {};
    for (const s of Object.values(coach.__data().sessions)) {
      if (!s || !s.ex || s.live || coach.sW(s) !== wk) continue;
      for (const [n, st] of Object.entries(s.ex)) {
        const e = coach.bestEst((st || []).filter((x) => +x.r > 0));
        if (e > (m[n] || 0)) m[n] = e;
      }
    }
    return m;
  };
  const now = best(W);
  const before = best(W - 1);
  const up = Object.keys(now).filter((n) => before[n] > 0 && now[n] > before[n] * 1.005).length;
  return {
    W,
    label: p.own ? `Week ${planWeek(coach, W)} done` : `${coach.wkLabel(W)} done`,
    days: days.map((d) => d.n),
    line: `${days.length} of ${days.length} workouts${up ? ` · ${up} lift${up === 1 ? '' : 's'} went up` : ''}`,
    next: p.own && isDone(coach) ? `That was the last week of ${p.name}.` : p.own ? `Week ${planWeek(coach, W + 1)}${first ? ` starts with ${first.n}` : ' is next'}` : first ? `${coach.wkLabel(W + 1)} starts with ${first.n}` : `${coach.wkLabel(W + 1)} is next`,
  };
}
