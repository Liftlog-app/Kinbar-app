/**
 * S4 coaching logic.
 * 1. src/coach/core.js must be exactly what scripts/sync-coach.js copies from src/index.html.
 * 2. Equivalence: the real HTML app is loaded in jsdom and every ported function is called in
 *    both apps on the same generated data (several profiles, 20 weeks of workouts, pain,
 *    readiness, custom plates). The answers must be identical.
 * 3. A few hand-checked numbers, so a reader can see what the rules do.
 */
import fs from 'fs';
import path from 'path';
import { JSDOM, VirtualConsole } from 'jsdom';
import { createCoach, restFor, isPR } from '../src/coach';

const ROOT = path.join(__dirname, '..', '..');
const NOW = new Date(2026, 11, 2, 18, 30).getTime(); // Wed 2 Dec 2026, 6:30 pm local

describe('S4 core.js is an exact copy', () => {
  test('matches what sync-coach.js builds from src/index.html today', () => {
    const { build } = require('../scripts/sync-coach.js');
    const html = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8');
    const cur = fs.readFileSync(path.join(__dirname, '..', 'src', 'coach', 'core.js'), 'utf8');
    if (cur !== build(html)) throw new Error('core.js is out of date: run `node scripts/sync-coach.js` in mobile/');
  });
});

// ---------- the HTML app, with a hook that exposes its functions ----------
function loadHtmlApp() {
  let html = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8');
  const anchor = html.indexOf('\nconst PHOTOS=');
  const lineEnd = html.indexOf('\n', anchor + 1);
  const { NAMES } = require('../scripts/sync-coach.js');
  const fns = NAMES.filter((n) => !['painOver', 'deloadNow'].includes(n)).join(',');
  const hook = `\nwindow.__k={set:(s,v,o)=>{S=s;view=Object.assign({},view,v);if(o){deloadNow=o.deloadNow||{};backoff=o.backoff||{};painOver=o.painOver||{}}},${fns}};`;
  html = html.slice(0, lineEnd) + hook + html.slice(lineEnd);
  // Page errors are collected and checked; the app's own timers are stopped in afterAll.
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (e) => errors.push(e.message));
  const dom = new JSDOM(html, {
    virtualConsole,
    runScripts: 'dangerously',
    url: 'https://liftlog-app.github.io/Lift-log/',
    beforeParse(w) {
      const RD = w.Date;
      class FD extends RD {
        constructor(...a) {
          if (a.length) super(...a);
          else super(NOW);
        }
        static now() {
          return NOW;
        }
      }
      w.Date = FD;
      w.ResizeObserver = class { observe() {} disconnect() {} };
      w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
      w.HTMLCanvasElement.prototype.getContext = () => null;
      w.scrollTo = () => {};
    },
  });
  if (!dom.window.__k) throw new Error('HTML app did not expose its functions');
  if (errors.length) throw new Error('HTML app errors while loading: ' + errors.join('; '));
  dom.window.__k.close = () => dom.window.close();
  return dom.window.__k;
}

// ---------- generated data ----------
function rng(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

function makeData(variant, seed) {
  const r = rng(seed);
  const k = createCoach({ now: () => NOW, html: true });
  const presets = ['ppl', 'ul', 'fb', 'bro'];
  const program = k.fromPreset(presets[variant % presets.length]);
  // make day keys stable (fromPreset uses random keys for non-PPL days)
  program.days.forEach((d, i) => { if (!/^(push|pull|legs)[AB]$/.test(d.k)) d.k = 'd' + i; });
  const unit = variant % 3 === 2 ? 'kg' : 'lb';
  const profile = {
    start: '2026-08-17', // a Monday, so today is in week 16
    unit,
    swaps: variant % 2 ? { 'pushA|Bench press': 'DB bench press' } : {},
    program,
    timer: { rest: 90, main: 180, auto: true, sound: true, adapt: variant % 2 === 0 },
    rpeDef: variant % 4 === 3 ? 7.5 : undefined,
    endW: variant % 3 === 1 ? [3] : [],
    ready: { date: '2026-12-02', sl: 1 + (variant % 5), so: 2, en: 1 + ((variant * 2) % 5) },
    pain: variant % 2
      ? { 'shoulder-R': { lvl: 5 }, 'knee-L': { lvl: 3 } }
      : variant % 3 === 0 ? { lowback: { lvl: 8 } } : {},
    gear: variant === 5 ? { [unit]: { bar: 15, plates: [20, 10, 5, 1.25] } } : undefined,
  };
  // variant 8: a profile with no saved program (the app falls back to the PPL preset)
  if (variant === 8) delete profile.program;
  const sessions = {};
  const start = new Date(2026, 7, 17);
  for (let w = 0; w < 15; w++) {
    program.days.forEach((d, di) => {
      if (r() < 0.2) return; // skipped workouts
      const day = new Date(start);
      day.setDate(day.getDate() + w * 7 + (di % 6));
      const date = k.iso(day);
      const ex = {};
      for (const e of d.ex.slice(0, 4)) {
        const base = 40 + (e.n.length * 7) % 120;
        const growth = r() < 0.7 ? w * 2.5 : 0; // some lifts stall
        const sets = [];
        const n = 2 + Math.floor(r() * 3);
        for (let s = 0; s < n; s++) {
          const set = { w: Math.round((base + growth) / 2.5) * 2.5, r: 5 + Math.floor(r() * 6) };
          if (r() < 0.7) set.e = 7 + Math.round(r() * 6) / 2;
          sets.push(set);
        }
        ex[e.n] = sets;
      }
      const id = `${date}_${d.k}`;
      sessions[id] = {
        date, W: w + 1, wk: ((w) % 15) + 1, s: d.k, dn: d.n, ex,
        updated: day.getTime() + 3600e3, act: day.getTime() + 3600e3, dur: 50 + Math.floor(r() * 30),
        ...(r() < 0.5 ? { rd: { sl: 1 + Math.floor(r() * 5), so: 3, en: 4 } } : {}),
      };
    });
  }
  // today: one live workout in progress
  const d0 = program.days[0];
  sessions[`2026-12-02_${d0.k}`] = {
    date: '2026-12-02', W: 16, wk: 1, s: d0.k, dn: d0.n, live: true, start: NOW - 1800e3,
    ex: { [d0.ex[0].n]: [{ w: 135, r: 8, e: 8 }] }, updated: NOW - 600e3,
  };
  return { profile, sessions };
}

// Everything is compared as JSON so functions in results are evaluated first.
const J = (v) => JSON.parse(JSON.stringify(v === undefined ? null : v));

describe('S4 equivalence with the HTML app', () => {
  let H;
  beforeAll(() => {
    const t = Date.now();
    H = loadHtmlApp();
    if (process.env.COACH_TIMING) console.log('html load ms', Date.now() - t);
  });
  afterAll(() => H && H.close());

  const variants = process.env.COACH_ONE ? [0] : [0, 1, 2, 3, 4, 5, 6, 7, 8];
  for (const variant of variants) {
    test(`profile variant ${variant}: same answers`, () => {
      const data = makeData(variant, 1000 + variant);
      const K = createCoach({ now: () => NOW, data, html: true });
      const days = K.prog().days;
      let checks = 0;
      const same = (label, a, b) => {
        checks++;
        const x = JSON.stringify(J(a));
        const y = JSON.stringify(J(b));
        if (x !== y) throw new Error(`${label} differs\n  Kinbar: ${x.slice(0, 400)}\n  HTML:   ${y.slice(0, 400)}`);
      };
      for (const view of [
        { date: '2026-12-02', k: days[0].k, W: null },
        { date: '2026-12-02', k: days[days.length - 1].k, W: null },
        { date: '2026-11-18', k: days[1 % days.length].k, W: null },
        { date: '2026-12-02', k: days[0].k, W: 18 },
      ]) {
        const extra = { deloadNow: {}, backoff: {}, painOver: {} };
        H.set(JSON.parse(JSON.stringify(data)), view, extra);
        K.set({ data, view, ...extra });
        const tag = `${view.date}/${view.k}/W${view.W}`;
        same(`${tag} today`, K.iso(K.today()), H.iso(H.today()));
        same(`${tag} monday`, K.monday(), H.monday());
        same(`${tag} curW`, K.curW(), H.curW());
        same(`${tag} vW`, K.vW(), H.vW());
        same(`${tag} vid`, K.vid(), H.vid());
        same(`${tag} nextDay`, K.nextDay(), H.nextDay());
        same(`${tag} wkLabel`, K.wkLabel(K.vW()), H.wkLabel(H.vW()));
        same(`${tag} readyAdj`, K.readyAdj(), H.readyAdj());
        same(`${tag} gear`, K.gear(), H.gear());
        same(`${tag} barStep`, K.barStep(), H.barStep());
        for (let W = 1; W <= 18; W++) {
          same(`${tag} weekDone ${W}`, K.weekDone(W), H.weekDone(W));
          same(`${tag} report ${W}`, K.weekReport(W), H.weekReport(W));
        }
        for (const d of days) {
          for (let wk = 1; wk <= 15; wk++) same(`${tag} planFor ${d.k} ${wk}`, K.planFor(d.k, wk), H.planFor(d.k, wk));
        }
        const kp = K.curPlan();
        same(`${tag} curPlan`, kp, H.curPlan());
        same(`${tag} liveSess`, K.liveSess(), H.liveSess());
        const exSample = { [kp[0] ? kp[0].n : 'Bench press']: [{ w: 100, r: 8, e: 8, t: 8 }] };
        same(`${tag} sessionDoc`, K.sessionDoc(exSample), H.sessionDoc(exSample));
        const id = K.vid();
        kp.forEach((x, i) => {
          const todaySets = (data.sessions[id] && data.sessions[id].ex && data.sessions[id].ex[x.n]) || [];
          const kl = K.lastFor(x.n, id, view.date);
          const hl = H.lastFor(x.n, id, view.date);
          same(`${tag} lastFor ${x.n}`, kl, hl);
          same(`${tag} rpeFor ${x.n}`, K.rpeFor(x), H.rpeFor(x));
          const ks = K.suggest(x, todaySets, kl);
          const hs = H.suggest(x, todaySets, hl);
          same(`${tag} suggest ${x.n}`, ks && [ks.est, ks.src, ks.w(0), ks.w(1), ks.w(2)], hs && [hs.est, hs.src, hs.w(0), hs.w(1), hs.w(2)]);
          const work = ks ? ks.w(0) : 185;
          same(`${tag} warmups ${x.n}`, K.warmups(x, work), H.warmups(x, work));
          same(`${tag} plateText ${work}`, K.plateText(work), H.plateText(work));
          same(`${tag} plateau ${x.n}`, K.plateau(x.n, view.date), H.plateau(x.n, view.date));
          const kg = K.ghostFor(x.n, id);
          same(`${tag} ghostFor ${x.n}`, kg, H.ghostFor(x.n, id));
          for (let s = 0; s < 3; s++) same(`${tag} ghostCell ${x.n} ${s}`, K.ghostCell(kg, s, work, 6), H.ghostCell(H.ghostFor(x.n, id), s, work, 6));
          same(`${tag} phWeights ${x.n}`, K.phWeights(x, ks, 4, id + '|' + x.n, 100), H.phWeights(x, hs, 4, id + '|' + x.n, 100));
          same(`${tag} alts ${x.n}`, K.alts(x.n), H.alts(x.n));
          same(`${tag} isBarbell ${x.n}`, K.isBarbell(x.n), H.isBarbell(x.n));
          same(`${tag} equipOf ${x.n}`, K.equipOf(x.n), H.equipOf(x.n));
          same(`${tag} painHits ${x.n}`, K.painHits(x.n).map((h) => [h.k, h.lvl]), H.painHits(x.n).map((h) => [h.k, h.lvl]));
          if (i === 0) {
            // deload and back-off buttons change the placeholder weights
            const key = id + '|' + x.n;
            K.set({ deloadNow: { [key]: true }, backoff: { [key]: true } });
            H.set(JSON.parse(JSON.stringify(data)), view, { deloadNow: { [key]: true }, backoff: { [key]: true }, painOver: {} });
            same(`${tag} phWeights deload ${x.n}`, K.phWeights(x, ks, 4, key, 100), H.phWeights(x, hs, 4, key, 100));
            K.set({ deloadNow: {}, backoff: {} });
            H.set(JSON.parse(JSON.stringify(data)), view, extra);
          }
        });
        for (const w of [0, 20, 44, 45, 46, 60, 95, 102.5, 135, 137.5, 225, 315.25, 405, 600]) {
          same(`${tag} plateText ${w}`, K.plateText(w), H.plateText(w));
          same(`${tag} roundW bar ${w}`, K.roundW(w, 'Back squat'), H.roundW(w, 'Back squat'));
          same(`${tag} roundW db ${w}`, K.roundW(w, 'DB fly'), H.roundW(w, 'DB fly'));
        }
      }
      expect(checks).toBeGreaterThan(500);
    });
  }

  test('pain swaps and skips match for every pain area and level', () => {
    const data = makeData(0, 77);
    const K = createCoach({ now: () => NOW });
    for (const area of Object.keys(K.AREAS)) {
      for (const lvl of [2, 4, 6, 7, 9]) {
        const key = K.AREAS[area].pair ? `${area}-L` : area;
        const d = { ...data, profile: { ...data.profile, pain: { [key]: { lvl } } } };
        H.set(JSON.parse(JSON.stringify(d)), { date: '2026-12-02', k: 'pushA', W: null }, { deloadNow: {}, backoff: {}, painOver: {} });
        K.set({ data: d, view: { date: '2026-12-02', k: 'pushA', W: null }, painOver: {} });
        for (const n of K.ALL) {
          const x = { n, sets: 3, reps: '8–10', rpe: 8 };
          expect(JSON.stringify(J(K.painAdjust(x, 'id|' + n)))).toBe(JSON.stringify(J(H.painAdjust(x, 'id|' + n))));
        }
        for (const dk of K.ORDER) {
          K.set({ view: { k: dk } });
          H.set(JSON.parse(JSON.stringify(d)), { date: '2026-12-02', k: dk, W: null });
          expect(JSON.stringify(J(K.curPlan()))).toBe(JSON.stringify(J(H.curPlan())));
        }
      }
    }
  });
});

describe('S4 hand-checked rules', () => {
  const k = createCoach({ now: () => NOW, data: { profile: { unit: 'lb' }, sessions: {} }, view: { date: '2026-12-02' } });

  // Kinbar uses the RPE chart (src/coach/rpeChart.js, 2026-12-11); the HTML app keeps Epley.
  test('estimated 1RM: 200 × 5 at RPE 8 is 200 / 81.1 % on the RPE chart', () => {
    expect(k.e1(200, 5, 8)).toBeCloseTo(200 / 0.811, 6);
    expect(k.estSet({ w: 200, r: 5 })).toBeCloseTo(200 / 0.863, 6); // no RPE counts as 10
    expect(k.e1(200, 1, 10)).toBe(200); // a true max single is the max
    const html = createCoach({ html: true, now: () => NOW, data: { profile: { unit: 'lb' }, sessions: {} }, view: { date: '2026-12-02' } });
    expect(html.e1(200, 5, 8)).toBeCloseTo(246.667, 3); // HTML app: 200 × (1 + 7/30)
  });

  test('next weight: from a 200 × 5 @ 8 set, 8 reps at RPE 8 rounds to 180 lb', () => {
    const sg = k.suggest({ n: 'Back squat', reps: '8', rpe: 8 }, [{ w: 200, r: 5, e: 8 }], null);
    expect(sg.src).toBe('today');
    expect(sg.w(0)).toBe(180); // 246.6 × 73.9 % = 182.2, rounded to the 5 lb bar step
  });

  test('plates and warm-ups for 225 lb', () => {
    expect(k.plateText(225)).toBe('45 + 45 per side');
    expect(k.plateText(45)).toBe('Just the bar');
    expect(k.warmups({ n: 'Bench press' }, 225)).toEqual([[45, 10], [90, 5], [135, 3], [180, 2]]);
    expect(k.warmups({ n: 'DB bench press' }, 225)).toEqual([]);
  });

  test('PPL plan: week 5 is a deload, week 15 is test week', () => {
    const p = k.pplPlan(5, 'pushA');
    expect(p[0]).toMatchObject({ n: 'Bench press', sets: 2, rpe: 6 });
    expect(k.pplPlan(15, 'pushA').every((x) => x.test)).toBe(true);
  });

  test('rest after a set, and the PR test', () => {
    const c = createCoach({ data: { profile: { timer: { adapt: true } }, sessions: {} } });
    expect(restFor(c, 0, '9.5')).toEqual({ sec: 270, why: 'Longer rest after an RPE 9.5 set.' });
    expect(restFor(c, 2, '7')).toEqual({ sec: 68, why: 'Shorter rest after an RPE 7 set.' });
    expect(restFor(c, 1, '')).toEqual({ sec: 90, why: '' });
    expect(isPR(c, { w: 205, r: 5 }, 233.333)).toBe(true);
    expect(isPR(c, { w: 200, r: 5 }, 233.333)).toBe(false);
  });

  test('two coaches do not share state', () => {
    const a = createCoach({ data: { profile: { unit: 'kg' }, sessions: {} } });
    const b = createCoach({ data: { profile: { unit: 'lb' }, sessions: {} } });
    expect(a.unit()).toBe('kg');
    expect(b.unit()).toBe('lb');
  });
});
