// Workout tab logic (rebuild step S5). The rules are the HTML app's (src/index.html):
// renderToday builds each exercise card, collect() turns the inputs into sets,
// startWorkout / endSession start and finish a timed workout. Those three live in event
// handlers and touch the page, so they are ported here by hand as plain functions; the
// coaching maths they call (suggest, phWeights, sessionDoc, ...) is the copied core.

// One exercise card. draft: what the lifter typed for this exercise ([{w, r, e}] strings),
// extra: sets added with "+ Add set". Mirrors renderToday: S5 sets and suggestions, S7
// warm-ups, plate math, the ghost race and swaps. Plateau hints, deload and back-off are S8.
export function cardModel(coach, x, i, id, saved, draft = [], extra = 0) {
  const sv = (saved && saved.ex && (saved.ex[x.n] || (x.orig && saved.ex[x.orig]))) || [];
  const dr = draft || [];
  const n = Math.max(x.sets || 0, sv.length, dr.length) + extra;
  const last = coach.lastFor(x.n, id, coach.__view().date);
  const pw = last && last.sets[0] ? last.sets[0].w : '';
  const val = (k, f) => (dr[k] && dr[k][f] != null ? dr[k][f] : sv[k] && sv[k][f] != null ? sv[k][f] : '');
  const todaySets = [];
  for (let k = 0; k < n; k++) {
    const w = val(k, 'w');
    const r = val(k, 'r');
    if (w !== '' && +r > 0) todaySets.push({ w, r, e: val(k, 'e'), t: coach.rpeFor(x) });
  }
  const sg = coach.suggest(x, todaySets, last);
  const ph = coach.phWeights(x, sg, n, id + '|' + x.n, pw);
  const reps0 = coach.repsFor(x, 0);
  // Ghost: the same lift last time (or last cycle), set by set.
  const g = coach.ghostFor(x.n, id);
  const rows = [];
  for (let k = 0; k < n; k++) {
    const gw = val(k, 'w') !== '' ? val(k, 'w') : ph[k];
    rows.push({
      ghost: g ? coach.ghostCell(g, k, gw, val(k, 'r')) : null,
      k,
      w: String(val(k, 'w')),
      r: String(val(k, 'r')),
      e: String(val(k, 'e')),
      phW: ph[k] === '' || ph[k] == null ? '' : String(ph[k]),
      phR: coach.repsFor(x, k) ? String(coach.repsFor(x, k)) : '',
      phE: reps0 ? String(coach.rpeFor(x)) : '',
      done: val(k, 'r') !== '' && +val(k, 'r') > 0,
    });
  }
  return {
    i,
    x,
    rows,
    sg,
    target: x.reps ? `${x.sets} × ${x.reps} @ RPE ${coach.rpeFor(x)}` : 'Extra exercise',
    suggestion: reps0 && sg
      ? { w: sg.w(0), reps: reps0, multi: String(x.reps).includes(','), plates: coach.isBarbell(x.n) ? coach.plateText(sg.w(0)) : '' }
      : null,
    needsFirstSet: !!reps0 && !sg,
    ghostLabel: g ? g.lab : '',
    // Warm-ups only before the first work set is logged, as in the HTML app.
    warm: !x.test && !x.extra && !todaySets.length ? warmList(coach, x, sg ? sg.w(0) : pw, id) : null,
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
    { date: view.date, W, wk: coach.wkOf(W), s: view.k, dn: day ? day.n : view.k, ex: {} },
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
    : `Week ${W}`;
  const dw = coach.doneThisWeek(view.k, W);
  if (dw && !saved) s += ' · Done ' + coach.fmtD(dw.date);
  else if (view.k === coach.nextDay() && !saved && isToday && W === coach.curW()) s += ' · up next';
  if (saved && saved.dur) s += ` · ${saved.dur} min`;
  return s;
}
