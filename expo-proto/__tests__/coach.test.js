// Proves coach.js gives the same answers as the current app (src/index.html).
// The original functions are loaded straight from src/index.html text, so this test
// breaks if either side drifts. Fixed date, like the app's own tests.
const fs = require('fs');
const path = require('path');
const coach = require('../coach');

const HTML = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'index.html'), 'utf8');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'coach.js'), 'utf8');
const NAMES = ['e1', 'estSet', 'unit', 'tm', 'lastFor', 'defRpe', 'readyToday', 'readyScore', 'readyAdj', 'rpeFor',
  'rpeFactor', 'repsFor', 'barStep', 'roundW', 'bestEst', 'suggest', 'isBarbell', 'GEAR', 'gear', 'plateText'];
const DATE = '2026-11-28';

// Pull each statement out of the app the same way coach.js was built.
function extract(text) {
  const L = text.split('\n');
  const top = /^(const |function |let |\/\/|\s*$)/;
  return NAMES.map((n) => {
    const i = L.findIndex((l) => l.startsWith(`const ${n}=`) || l.startsWith(`function ${n}(`));
    if (i < 0) throw new Error(`${n} not found in src/index.html`);
    const blk = [L[i]];
    for (let j = i + 1; j < L.length && !top.test(L[j]); j++) blk.push(L[j]);
    return blk.join('\n');
  });
}
const ORIGINAL = extract(HTML);

// The original functions, running against their own S and view globals.
function original(ctx) {
  const f = new Function('S', 'view', `${ORIGINAL.join('\n')}\nreturn {${NAMES.join(',')}};`);
  return f({ profile: ctx.profile || {}, sessions: ctx.sessions || {} }, { date: ctx.date || '' });
}
function ported(ctx) {
  coach.setContext(ctx);
  return coach;
}

const SESSIONS = {
  a: { date: '2026-11-17', updated: 1, ex: { 'Bench press': [{ w: 175, r: 10, e: 8 }, { w: 175, r: 9, e: 9 }], 'Seated DB shoulder press': [{ w: 50, r: 12, e: 8 }] } },
  b: { date: '2026-11-24', updated: 2, ex: { 'Bench press': [{ w: 185, r: 10, e: 8 }, { w: 185, r: 8, t: 8 }], 'Triceps pushdown': [{ w: '55', r: '13' }] } },
  c: { date: '2026-12-05', updated: 3, ex: { 'Bench press': [{ w: 300, r: 5, e: 8 }] } }, // after DATE: must be ignored
};
const PROFILES = [
  {},
  { unit: 'kg' },
  { unit: 'lb', rpeDef: 7, gear: { lb: { bar: 35, plates: [45, 25, 10, 5, 1.25] } } },
  { unit: 'kg', ready: { date: DATE, sl: 2, so: 2, en: 2 } },
  { unit: 'lb', ready: { date: DATE, sl: 3, so: 3, en: 3 }, timer: { main: 200, adapt: false } },
  { unit: 'lb', ready: { date: '2026-11-01', sl: 1, so: 1, en: 1 } },
];
const PLANS = [
  { n: 'Bench press', sets: 4, reps: '8–10', rpe: 8 },
  { n: 'Seated DB shoulder press', sets: 3, reps: '10–12', rpe: 8 },
  { n: 'Triceps pushdown', sets: 3, reps: '12–15' },
  { n: 'Back squat', sets: 3, reps: '2, 2, 1', rpe: 9 },
  { n: 'Deadlift', sets: 5, reps: '3', rpe: 10, test: true },
  { n: 'Cable fly', sets: 3, reps: '', rpe: 8 },
];
const TODAY = [[], [{ w: 205, r: 8, e: 9 }], [{ w: 60, r: 10, t: 8 }, { w: 60, r: 9, e: 9.5 }], [{ w: 0, r: 5 }]];

test('every line in the copied block exists unchanged in src/index.html', () => {
  const block = SRC.split('/* ---------- COPY START')[1].split('/* ---------- COPY END')[0].split('\n').slice(1, -1);
  const appLines = new Set(HTML.split('\n'));
  const changed = block.filter((l) => !appLines.has(l));
  expect(changed).toEqual([]);
  expect(block.join('\n').trim()).toBe(ORIGINAL.join('\n').trim());
});

test('e1, estSet, rpeFactor, repsFor, isBarbell match', () => {
  const o = original({}), p = ported({});
  for (const [w, r, rpe] of [[100, 5, 8], [185, 10, undefined], [60, 1, 10], [0, 5, 7], [225, 3, 9.5]]) {
    expect(p.e1(w, r, rpe)).toBe(o.e1(w, r, rpe));
    expect(p.estSet({ w, r, e: rpe })).toBe(o.estSet({ w, r, e: rpe }));
    expect(p.estSet({ w: String(w), r: String(r), t: rpe })).toBe(o.estSet({ w: String(w), r: String(r), t: rpe }));
  }
  for (const e of [5, 6, 7, 7.5, 8, 8.5, 9, 9.5, 10]) expect(p.rpeFactor(e)).toBe(o.rpeFactor(e));
  for (const x of PLANS) for (const k of [0, 1, 2, 5]) expect(p.repsFor(x, k)).toBe(o.repsFor(x, k));
  for (const n of ['Bench press', 'Incline DB press', 'Hip thrust', 'Leg press', 'Overhead press', 'Smith machine squat', 'Close-grip bench'])
    expect(p.isBarbell(n)).toBe(o.isBarbell(n));
});

test('suggestions, rounding, plates, RPE targets and rest match for every profile', () => {
  let checked = 0;
  for (const profile of PROFILES) {
    const ctx = { profile, sessions: SESSIONS, date: DATE };
    const o = original(ctx), p = ported(ctx);
    expect(p.unit()).toBe(o.unit());
    expect(p.tm()).toEqual(o.tm());
    expect(p.readyAdj()).toBe(o.readyAdj());
    expect(p.barStep()).toBe(o.barStep());
    for (const x of PLANS) {
      expect(p.rpeFor(x)).toBe(o.rpeFor(x));
      const lo = o.lastFor(x.n, null, DATE), lp = p.lastFor(x.n, null, DATE);
      expect(lp).toEqual(lo);
      for (const today of TODAY) {
        const so = o.suggest(x, today, lo), sp = p.suggest(x, today, lp);
        expect(sp === null).toBe(so === null);
        if (!so) continue;
        expect(sp.est).toBe(so.est);
        expect(sp.src).toBe(so.src);
        for (let k = 0; k < 5; k++) { expect(sp.w(k)).toBe(so.w(k)); checked++; }
        expect(p.plateText(sp.w(0))).toBe(o.plateText(so.w(0)));
      }
      for (const w of [12.3, 44, 97.5, 133, 187.4, 402]) expect(p.roundW(w, x.n)).toBe(o.roundW(w, x.n));
    }
    // restFor wraps the app's inline handler rule: base = main or rest, times rpeFactor when adapt is on
    for (const [i, e] of [[0, 9], [0, 7], [1, 9.5], [2, undefined], [1, 8]]) {
      const t = o.tm(), f = t.adapt && e > 0 ? o.rpeFactor(e) : 1;
      expect(p.restFor(i, e).sec).toBe(Math.round((i === 0 ? t.main : t.rest) * f));
    }
  }
  expect(checked).toBeGreaterThan(300);
});

test('known values from the current app (default lb gear)', () => {
  const p = ported({ profile: { unit: 'lb' }, sessions: SESSIONS, date: DATE });
  const bench = PLANS[0];
  const sg = p.suggest(bench, [], p.lastFor(bench.n, null, DATE));
  expect(sg.src).toBe('last');
  expect(sg.est).toBeCloseTo(259, 6); // 185 x 10 @ RPE 8
  expect(sg.w(0)).toBe(195);
  expect(p.plateText(195)).toBe('45 + 25 + 5 per side');
  expect(p.restFor(0, 9)).toEqual({ sec: 225, why: 'longer: RPE 9 set' });
  expect(p.restFor(1, 7)).toEqual({ sec: 68, why: 'shorter: RPE 7 set' });
  expect(p.isPR({ w: 205, r: 8, e: 9 }, 259)).toBe(true);
  expect(p.isPR({ w: 195, r: 8, e: 8 }, 259)).toBe(false);
});
