// Copies the HTML app's pure coaching logic, byte for byte, from src/index.html into
// mobile/src/coach/core.js, so both apps give the same numbers.
//   cd mobile && node scripts/sync-coach.js           write core.js
//   cd mobile && node scripts/sync-coach.js --check   exit 1 if core.js is out of date
// __tests__/coach.test.js runs the check, so a change to the HTML app's logic shows up
// as a failing test until this script is re-run.
//
// Each NAME below is a top-level declaration in the HTML app's <script> (`const NAME=`,
// `let NAME=`, `function NAME(`). Its full text is copied: the declaration line plus every
// following line that is indented or starts with `}`. Order matters (consts are not hoisted).
const fs = require('fs');
const path = require('path');

const NAMES = [
  // Programs and presets
  'COLORS', 'SESS', 'ORDER', 'B1', 'B2', 'B3MAIN', 'B3W', 'RPE', 'TEST', 'MAIN', 'LOWER', 'BNAME',
  'D', 'PRESETS', 'newKey', 'fromPreset', 'ALTS', 'ALL', 'alts', 'topRep', 'blk',
  // Dates and estimates
  'iso', 'today', 'monday', 'fmtD', 'mmss', 'e1', 'estSet',
  // Profile getters and weeks
  'defProg', 'prog', 'swaps', 'startISO', 'unit', 'tm', 'wOf', 'wkOf', 'dayColor',
  'pplPlan', 'periodize', 'sidFor',
  // Pain-aware swaps
  'AREAS', 'SPOTS', 'pains', 'painLabel', 'painCol', 'painOver', 'painHits', 'painAdjust', 'curPlan',
  // Week tracking
  'sW', 'isLogged', 'doneThisWeek', 'planFor', 'endedW', 'weekDone', 'curW', 'vW', 'vid', 'nextDay', 'wkLabel',
  // Workout sessions (the saved record built from logged sets)
  'sessionDoc', 'liveSess',
  // Suggestions, readiness, plateau, ghost
  'lastFor', 'defRpe', 'deloadNow', 'readyToday', 'readyScore', 'readyAdj', 'rpeFor', 'rpeFactor',
  'plateau', 'ghostFor', 'ghostCell', 'phWeights', 'repsFor', 'barStep', 'roundW', 'bestEst', 'suggest',
  // Barbell, plates, warm-ups
  'isBarbell', 'GEAR', 'gear', 'plateText', 'warmups', 'equipOf',
  // Weekly coach report (numbers and focus lines; the HTML around it is not copied)
  'weekStartISO', 'weekReport',
  // Exercise photo ids (Free Exercise DB, public domain)
  'PHOTOS',
];

const ROOT = path.join(__dirname, '..', '..');
const HTML = path.join(ROOT, 'src', 'index.html');
const OUT = path.join(__dirname, '..', 'src', 'coach', 'core.js');

function extract(html) {
  const lines = html.split('\n');
  const start = (name) => {
    const re = new RegExp(`^(?:const|let|function|async function) ${name}\\b[=(]|^let [^\\n]*\\b${name}=`);
    const hits = lines.map((l, i) => (re.test(l) ? i : -1)).filter((i) => i >= 0);
    if (hits.length !== 1) throw new Error(`${name}: expected 1 declaration in src/index.html, found ${hits.length}`);
    return hits[0];
  };
  const seen = new Set();
  const blocks = [];
  for (const name of NAMES) {
    const i = start(name);
    if (seen.has(i)) continue; // e.g. `let deloadNow={},backoff={};` declares two names
    seen.add(i);
    let j = i + 1;
    while (j < lines.length && /^(\s|\})/.test(lines[j]) && lines[j].trim() !== '') j++;
    blocks.push(lines.slice(i, j).join('\n'));
  }
  return blocks.join('\n');
}

// Program Builder 2.0 (S11) hooks. The copied code stays the HTML app's, except these three
// one-line entry points, so a Builder 2.0 program (profile.program.v === 2) can supply its
// own week count, plan and weekday schedule. Each hook returns null for every other program,
// so all other answers stay the HTML app's (coach.test.js checks that). Hooks come from
// ctx.hooks, see src/coach/index.js and src/program/builder.js.
const HOOKS = [
  ['const wkOf=W=>((W-1)%15)+1;', 'const wkOf=W=>__hook(\'wkOf\',W)||((W-1)%15)+1;'],
  ['function planFor(k,wk){', 'function planFor(k,wk){const __p=__hook(\'planFor\',k,wk);if(__p)return __p;'],
  ['function nextDay(){', 'function nextDay(){const __n=__hook(\'nextDay\',iso(today()));if(__n)return __n;'],
  // Kinbar (2026-12-09): routines repeat any time. A routine's run today is its live one,
  // else a fresh key; finished runs keep their own keys. null for every program day.
  ['const sidFor=(date,k)=>{', 'const sidFor=(date,k)=>{const __s=__hook(\'sidFor\',date,k);if(__s)return __s;'],
  // Kinbar (2026-12-11): estimated maxes from the RPE chart (src/coach/rpeChart.js), not
  // Epley, so a single at RPE 10 is exactly the weight lifted. e1 is a set's estimated max;
  // w1 is its inverse, the weight for r reps at an RPE. null = the HTML app's Epley.
  ['const e1=(w,r,rpe)=>w*(1+(r+10-(rpe||10))/30);', 'const e1=(w,r,rpe)=>{const __e=__hook(\'e1\',w,r,rpe);return __e!=null?__e:w*(1+(r+10-(rpe||10))/30)};'],
  ['return r?roundW(est/(1+(r+10-rpeFor(x))/30),x.n):\'\'', 'return r?roundW(__hook(\'w1\',est,r,rpeFor(x))||est/(1+(r+10-rpeFor(x))/30),x.n):\'\''],
  // Kinbar (2026-12-19): with no sets yet today, the weights come from a steady max over the
  // last few sessions (src/coach/maxes.js), not from the last session alone. null = HTML app.
  ["if(!est&&last){est=bestEst(last.sets);src='last'}", "if(!est&&last){est=__hook('est',x.n,last)||bestEst(last.sets);src='last'}"],
  // Kinbar (2026-12-21): on Kinbar's own plans the pain check (1-5, src/coach/pain.js) and a
  // rough day (src/coach/today.js) change today's lifts by their own rules. null = HTML app.
  ['  if(x.extra||painOver[key])return x;', "  if(x.extra||painOver[key])return x;const __q=__hook('pain',x);if(__q)return __q;"],
  ['function readyAdj(){', "function readyAdj(){const __r=__hook('readyAdj');if(__r!=null)return __r;"],
  // Kinbar (2026-12-22): weeks start at 1, so every workout from before the start date
  // (205 imported ones) counted as week 1. They get week 0. null = HTML app.
  ['const sW=d=>', "const sW=d=>__hook('sW',d)===0?0:"],
  // Kinbar (2026-12-27): the same answer, remembered. A year of workouts asked for its weeks
  // hundreds of times per logged set, which made the log answer a tap late. null = HTML app.
  ['const wOf=date=>', "const wOf=date=>__hook('wOf',date)||"],
  // Kinbar (2026-12-26): "Stalled for N workouts" has its own count (src/coach/stall.js).
  ['function plateau(name,beforeDate){', "function plateau(name,beforeDate){const __n=__hook('stall',name,beforeDate);if(__n!=null)return __n;"],
];
function hook(code) {
  for (const [from, to] of HOOKS) {
    const n = code.split(from).length - 1;
    if (n !== 1) throw new Error(`hook: expected 1 \`${from}\` in the copied code, found ${n}`);
    code = code.replace(from, to);
  }
  return code;
}

function build(html) {
  return `// GENERATED by mobile/scripts/sync-coach.js from src/index.html. Do not edit by hand.
// The code between COPY START and COPY END is the HTML app's own coaching logic, unchanged
// apart from a few Kinbar hooks (see HOOKS in scripts/sync-coach.js) that are no-ops in the HTML app.
// It reads three things the HTML app keeps as globals: S (saved data), view (the day being
// shown) and the clock. Here they come from createCoach() / coach.set(), see ./index.js.
/* eslint-disable */
import { appNow } from '../device/clock';

export function createCoach(ctx) {
  const RealDate = globalThis.Date;
  let nowFn = appNow;
  // The HTML app's today() and newKey() use new Date() / Date.now(); route them to ctx.now.
  class Date extends RealDate {
    constructor(...a) {
      if (a.length) super(...a);
      else super(nowFn());
    }
    static now() {
      return nowFn();
    }
  }
  let S = { profile: null, sessions: {} };
  let view = { tab: 'today', date: null, k: null, swap: null };
  // Program Builder 2.0 entry points (see HOOKS in the sync script): null = HTML app logic.
  const __hook = (name, ...a) => {
    const h = ctx && ctx.hooks && ctx.hooks[name];
    return h ? h(prog(), ...a) : null;
  };

  /* ---------- COPY START ---------- */
${hook(extract(html))}
  /* ---------- COPY END ---------- */

  function set(next = {}) {
    if (next.now) nowFn = next.now;
    if (next.data) S = { profile: next.data.profile || null, sessions: next.data.sessions || {} };
    if (next.view) view = { ...view, ...next.view };
    if (next.deloadNow) deloadNow = next.deloadNow;
    if (next.backoff) backoff = next.backoff;
    if (next.painOver) painOver = next.painOver;
  }
  set(ctx);

  return {
    set,
    // Read-only views of the context, for callers that port the HTML app's handlers.
    __view: () => view,
    __data: () => S,
    COLORS, SESS, ORDER, B1, B2, B3MAIN, B3W, RPE, TEST, MAIN, LOWER, BNAME, PRESETS, ALTS, ALL, AREAS, SPOTS, GEAR, PHOTOS,
    newKey, fromPreset, alts, topRep, blk, iso, today, monday, fmtD, mmss, e1, estSet,
    prog, swaps, startISO, unit, tm, wOf, wkOf, dayColor, pplPlan, periodize, sidFor,
    pains, painLabel, painCol, painHits, painAdjust, curPlan,
    sW, isLogged, doneThisWeek, planFor, endedW, weekDone, curW, vW, vid, nextDay, wkLabel, sessionDoc, liveSess,
    lastFor, defRpe, readyToday, readyScore, readyAdj, rpeFor, rpeFactor,
    plateau, ghostFor, ghostCell, phWeights, repsFor, barStep, roundW, bestEst, suggest,
    isBarbell, gear, plateText, warmups, equipOf, weekStartISO, weekReport,
  };
}
`;
}

const html = fs.readFileSync(HTML, 'utf8');
const out = build(html);
if (process.argv.includes('--check')) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (cur !== out) {
    console.error('mobile/src/coach/core.js is out of date: run `node scripts/sync-coach.js` in mobile/');
    process.exit(1);
  }
} else {
  fs.writeFileSync(OUT, out);
  console.log(`wrote ${path.relative(ROOT, OUT)} (${out.split('\n').length} lines)`);
}
module.exports = { build, extract, hook, NAMES, HOOKS };
