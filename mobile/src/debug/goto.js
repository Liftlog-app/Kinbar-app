// Every page, pop-up and setup step, with a believable lifter for it and the presses that lead
// there. need(data) says whether the lifter in the test profile will do; if not, `who` is loaded.
import { openerOf } from '../device/seams';
import { planOf } from '../plan/view';
import { suggested } from '../onboard/model';
import { addDays, mondayOf } from '../plan/rules';
import { appNow } from '../device/clock';
import { createCoach } from '../coach';
import { ownDraft } from './lifters';
import { pause } from './drive';
import { healthOk } from '../health/consent';

const pr = (d) => d.profile || {};
const some = (d) => Object.values(d.sessions || {}).some((x) => x && !x.live && x.ex);
const isPlan = (kind) => (d) => { const p = planOf(pr(d)); return !!p && !(pr(d).program || {}).own && some(d) && (!kind || p.kind === kind); };
const any = isPlan();
const meet = isPlan('meet');
const offs = (d) => isPlan('off')(d) && !pr(d).plan.after; // not the weeks after a meet
const own = (d) => !!(pr(d).program || {}).own;
const two = (d) => own(d) && (pr(d).plans || []).length > 0;
const never = () => false; // always load the lifter: the day has to be right

const home = ['tab-Home'];
const plan = ['tab-Workout', 'wk-p-edit', '…plan-screen'];
// The first day of the week that can still be changed, unfolded and opened.
const tapEnd = async (end) => { const { testIDs, press } = require('./drive'); const id = testIDs().filter((t) => t.startsWith('ed-') && t.endsWith(end)).pop(); if (!id) throw new Error(`Couldn’t find ${end} on this screen.`); await press(id); };
// A program that isn't the running one, by the end of its testID; the last one there.
const tapProg = async (end) => { const { testIDs, press } = require('./drive'); const id = testIDs().filter((t) => /^prog-card-/.test(t) && testIDs().includes(`prog-${t.slice(10)}${end}`)).pop(); if (!id) throw new Error('No such program here.'); await press(`prog-${id.slice(10)}${end}`); };
const cell = async () => { const { testIDs, press } = require('./drive'); await press(testIDs().filter((t) => /^ed-.*-w-0$/.test(t)).pop()); };
const menu = () => tapEnd('-menu');
const openDay = async () => { const { testIDs, press } = require('./drive'); if (testIDs().includes('plan-all')) { await press('plan-all'); await pause(320); } for (const id of testIDs().filter((t) => /^plan-day-[A-Z]\d*$/.test(t))) { await press(id); await pause(320); const e = testIDs().find((t) => t.startsWith('plan-edit-')); if (e) return press(e); } throw new Error('No day left to change this week.'); };
const free = [() => require('./acts').routines(), 'tab-Workout', 'wk-free'];
const programs = [...plan, 'plan-switch', '…programs-page'];
const ownDay = [...programs, 'programs-create', '…own-days', 'own-use', '…own-build'];
const results = ['ask-go', '…results-page'];
const day = [...plan, openDay, '…day-edit'];
const history = ['tab-More', 'more-History', '…screen-History'];
const past = [...history, '~hw-', '…hist-workout'];
const changing = [...past, 'hist-edit', '…hist-save'];
const holdSet = async () => { const { findAll, testIDs, pause: rest } = require('./drive'); const id = testIDs().find((t) => /^hws-.*-0$/.test(t)); findAll(id).find((p) => p.onLongPress).onLongPress(); await rest(60); };
const raced = (d) => (pr(d).meets || []).length > 0;
// The month with the newest meet in it, then the meet.
const findMeet = async () => { const { testIDs, press } = require('./drive'); for (let i = 0; i < 24; i++) { const id = testIDs().find((t) => t.startsWith('hw-meet-')); if (id) return press(id); await press('hist-prev'); await pause(320); } throw new Error('No meet in History.'); };
const oldMeet = [...history, findMeet, '…hist-workout'];
const settings = ['tab-More', 'more-settings', '…settings-page'];
const account = [...settings, 'settings-account', '…account-page'];
const transfer = [...settings, 'settings-impx', '…import-export'];
const strong = (bare) => [() => require('./acts').strongFile(bare), ...transfer, 'impx-strong', 'impx-choose', '…import-page'];
const added = [...strong(), 'impx-go', '…impx-last'];
// Start is a different button when the plan has something to say first (back after a break).
const start = ['tab-Workout', 'wk-p-start', '?feel-start', '…workout-session'];
const work = ['tab-Workout', '…wk-home'];
const rough = ['tab-Workout', 'wk-p-start', '…feel-sheet', 'feel-sl-2', 'feel-so-4', 'feel-en-2'];
const allSets = async () => { await require('./acts').everySet(); };
const oneDone = async (how = 'plan') => { await require('./acts').autoWorkout(how); };
const sore = async () => { await require('./acts').pain(3, 'lowback'); };
const half = async () => { await require('./acts').early(); };
const inside = [...start, () => pause(1600)]; // the lime that starts it
const summary = (how) => [() => oneDone(how), ...home, 'hero-see', '…finish-view'];
const great = ['tab-Workout', 'wk-p-start', '…feel-sheet', 'feel-sl-5', 'feel-so-5', 'feel-en-5', 'feel-start', '…workout-session', () => pause(1600)];
// Hold the first set, as you would to remove it.
const holdRow = async () => { const { findAll, pause: rest } = require('./drive'); findAll('cell-w-0-0').find((p) => p.onLongPress).onLongPress(); await rest(60); };
const missOne = ['cell-r-0-0', '…keypad', 'key-0', 'key-done'];

// One step of setup, already filled in. The steps are pages of one flow, so Back goes back.
export function setupAt(to, extra = {}) {
  return async () => {
    for (let i = 0; i < 100 && !openerOf('onboard'); i++) await pause(40);
    const f = openerOf('onboard');
    if (!f) throw new Error('Setup isn’t open.');
    const c = createCoach({ now: appNow });
    const today = c.iso(c.today());
    const lb = extra.unit === 'lb';
    const maxes = lb ? { Squat: '475', Bench: '315', Deadlift: '565' } : { Squat: '215', Bench: '142.5', Deadlift: '257.5' };
    f({ to, answers: { kind: 'meet', meet: extra.soon ? addDays(mondayOf(today), 26) : suggested(today), unit: 'kg', maxes, maxSrc: 'tested', bw: lb ? '205' : '93', sex: 'M', days: 4, ...extra }, own: extra.kind === 'own' ? ownDraft() : undefined });
  };
}
const setup = (to, extra) => ({ who: 'out', path: [setupAt(to, extra)] });

// [name, { who, need, path, trial, email }]
export const PAGES = [
  ['Home', [
    ['Home', { who: 'train', need: any, path: home }],
    ['Squat page', { who: 'train', need: any, path: [...home, 'max-Squat', '…lift-page'] }],
    ['Bench press page', { who: 'train', need: any, path: [...home, 'max-Bench', '…lift-page'] }],
    ['Deadlift page', { who: 'train', need: any, path: [...home, 'max-Deadlift', '…lift-page'] }],
    ['Pain check', { who: 'train', need: (d) => any(d) && healthOk(pr(d)), path: [...home, 'pain-row', '…pain-check'] }],
    ['Use your health answers? (pop-up)', { who: 'train', need: any, path: [() => require('./acts').unasked(), ...home, 'pain-row', '…health-ask'] }],
    ['How did the meet go? (pop-up)', { who: 'after', need: never, path: [...home, '…ask-sheet'] }],
    ['Meet day card', { who: 'meetday', need: never, path: home }],
    ['Back after a break', { who: 'missed', need: never, path: home }],
    ['Next block is ready', { who: 'block', need: never, path: home }],
    ['Recovery week', { who: 'recovery', need: never, path: home }],
    ['Your program is finished', { who: 'owndone', need: never, path: home }],
    ['Home after a meet', { who: 'raced', need: never, path: home }],
  ]],
  ['Workout', [
    ['Workout tab', { who: 'train', need: any, path: ['tab-Workout', '…wk-home'] }],
    ['How are you today? (readiness)', { who: 'train', need: never, path: ['tab-Workout', 'wk-p-start', '…feel-sheet'] }],
    ['Use your health answers?, at Start', { who: 'train', need: never, path: [() => require('./acts').unasked(), 'tab-Workout', 'wk-p-start', '…health-ask'] }],
    ['Readiness, lighter day', { who: 'train', need: never, path: rough }],
    ['Start, from readiness', { who: 'train', need: never, path: start }],
    ['Start a lighter day', { who: 'train', need: never, path: [...rough, 'feel-start', '…workout-session'] }],
    ['Start, from Home', { who: 'train', need: never, path: [...home, 'hero-start', '?feel-start', '…workout-session'] }],
    ['Workout, logging sets', { who: 'train', need: never, path: inside }],
    ['Number pad for a set', { who: 'train', need: never, path: [...inside, '~cell-w-', '…keypad'] }],
    ['Rest running', { who: 'train', need: never, path: [...inside, 'log-next', '…rest-bar'] }],
    ['A missed set', { who: 'train', need: never, path: [...inside, ...missOne, '…log-verdict'] }],
    ['Remove a set (pop-up)', { who: 'train', need: never, path: [...inside, () => holdRow(), '…remove-sheet'] }],
    ['A sore spot in the log', { who: 'train', need: never, path: [() => sore(), ...inside, '…lnote-0'] }],
    ['A stalled lift in the log', { who: 'off', need: never, path: [...inside, '…lnote-3-btn'] }],
    ['A great day: chance at a PR', { who: 'train', need: never, path: [...great, '…lnote-0-btn'] }],
    ['Every set in, not finished', { who: 'train', need: never, path: [...home, () => allSets(), '…finish'] }],
    ['Swap a lift', { who: 'train', need: never, path: [...inside, 'lswap-0', '…lib-sheet'] }],
    ['How to do this lift', { who: 'train', need: never, path: [...inside, 'lname-0', '…cues-sheet'] }],
    ['Add a lift during a workout', { who: 'train', need: never, path: [...inside, 'focus-add', '…lib-sheet'] }],
    ['Workout done', { who: 'train', need: never, path: [...home, () => allSets(), 'finish', '…finish-view'] }],
    ['Summary, harder than planned', { who: 'train', need: never, path: summary('hard') }],
    ['Summary, week done', { who: 'last', need: never, path: summary() }],
    ['Summary, first workout', { who: 'new', need: never, path: summary() }],
    ['Summary, ended early', { who: 'train', need: never, path: [() => half(), ...home, 'hero-see', '…keep-going'] }],
    ['Keep going after the end', { who: 'train', need: never, path: [() => half(), ...home, 'hero-see', 'keep-going', '…workout-session', '…log-next'] }],
    ['Summary of a free session', { who: 'train', need: never, path: ['tab-Workout', 'wk-free', 'edit-add', '…lib-sheet', 'lib-search=Leg curl', 'lib-Leg curl', 'lib-add', 'edit-update', '…workout-session', () => pause(1600), 'cell-w-0-0', 'key-4', 'key-0', 'key-done', 'end-top', '?end-top', '…finish-view'] }],
    ['Free session, no routines yet', { who: 'train', need: never, path: ['tab-Workout', 'wk-free', '…edit-add'] }],
    ['Free session, your routines', { who: 'train', need: never, path: [...free, '…wk-routines'] }],
    ['Change a routine', { who: 'train', need: never, path: [...free, '~wk-r-', 'wk-r-edit', '…wk-routine'] }],
    ['New routine', { who: 'train', need: never, path: [...free, 'wk-r-new', '…wk-routine'] }],
  ]],
  // What the Workout tab shows on particular days.
  ['Workout tab, day by day', [
    ['First day of a new plan', { who: 'new', need: never, path: work }],
    ['Session in progress', { who: 'train', need: never, path: [...inside, '~tick-0-', 'focus-exit', '…wk-home'] }],
    ['Session done today', { who: 'train', need: never, path: [() => oneDone(), ...work] }],
    ['Rest day, next one up', { who: 'rest', need: never, path: work }],
    ['Your own program', { who: 'own', need: never, path: work }],
    ['Missed days, no meet', { who: 'missed', need: never, path: work }],
    ['Missed days, meet coming', { who: 'missedmeet', need: never, path: work }],
    ['Meet week, training done', { who: 'ready', need: never, path: work }],
    ['Meet day', { who: 'meetday', need: never, path: work }],
    ['Day after the meet', { who: 'after', need: never, path: ['?ask-dim', ...work] }],
    ['Rest up after the meet', { who: 'raced', need: never, path: work }],
    ['Recovery week sessions', { who: 'recovery', need: never, path: work }],
    ['Recovery done', { who: 'recdone', need: never, path: work }],
    ['Block done', { who: 'block', need: never, path: work }],
    ['Program done', { who: 'owndone', need: never, path: work }],
  ]],
  ['Plan', [
    ['Your plan', { who: 'train', need: any, path: plan }],
    ['Your plan, meet week', { who: 'ready', need: never, path: plan }],
    ['Your plan, meet far away', { who: 'meet20', need: never, path: plan }],
    ['Your plan, no meet', { who: 'off', need: offs, path: plan }],
    ['Edit a day', { who: 'train', need: any, path: day }],
    ['Edit a day, from the Workout tab', { who: 'train', need: never, path: ['tab-Workout', 'wk-edit', '…day-edit'] }],
    ['Edit a day, number pad', { who: 'train', need: never, path: [...day, cell, '…keypad'] }],
    ['Keep these changes? (pop-up)', { who: 'train', need: any, path: [...day, () => tapEnd('-more'), 'edit-update', '…keep-sheet'] }],
    ['Discard changes? (pop-up)', { who: 'train', need: any, path: [...day, () => tapEnd('-more'), 'edit-cancel', '…discard-sheet'] }],
    ['A lift’s menu (pop-up)', { who: 'train', need: any, path: [...day, menu, '…edit-menu'] }],
    ['A lift’s own note (pop-up)', { who: 'train', need: any, path: [...day, menu, 'edit-note', '…edit-note-sheet'] }],
    ['Taper week question (pop-up)', { who: 'taper', need: never, path: [...day, () => tapEnd('-more'), '…taper-sheet'] }],
    ['Add lifts to a day', { who: 'train', need: any, path: [...day, 'edit-add', '…lib-sheet'] }],
    ['Swap a lift in a day', { who: 'train', need: never, path: [...day, menu, 'edit-swap', '…lib-sheet'] }],
    ['Plan settings', { who: 'train', need: any, path: [...plan, 'plan-settings', '…plan-settings-page'] }],
    ['Advanced', { who: 'train', need: any, path: [...plan, 'plan-settings', 'ps-advanced', '…advanced-page'] }],
    ['Move the meet', { who: 'train', need: meet, path: [...plan, 'plan-settings', 'ps-meet', '…move-page'] }],
    ['Attempts', { who: 'ready', need: never, path: [...work, 'life-attempts', '…attempts-page'] }],
    ['Attempts, one is too heavy', { who: 'taper', need: never, path: [() => require('./acts').bigThird(), '…att-Squat-flag-2'] }],
    ['Attempts, number pad', { who: 'ready', need: never, path: [...work, 'life-attempts', 'att-Squat-1', '…keypad'] }],
    ['Meet results', { who: 'after', need: never, path: results }],
    ['Meet results, some missed', { who: 'after', need: never, path: [...results, 'res-Squat-2', 'res-Bench-2'] }],
    ['Meet results, no total', { who: 'after', need: never, path: [...results, 'res-Bench-0', 'res-Bench-1', 'res-Bench-2', '…res-need'] }],
    ['Meet results, saved', { who: 'after', need: never, path: [...results, 'res-save', '…life-meet-total'] }],
    ['Meet date, none set yet', { who: 'off', need: offs, path: [...plan, 'plan-settings', 'ps-meet', '…move-page'] }],
    ['Next block', { who: 'off', need: offs, path: [...plan, 'plan-settings', 'ps-end', '…next-page'] }],
    ['Next block, when a block is done', { who: 'block', need: never, path: [...work, 'life-next', '…next-page'] }],
    ['Next block, after a meet', { who: 'recdone', need: never, path: [...work, 'life-skip', '…next-page'] }],
    ['The meet moved', { who: 'after', need: never, path: ['ask-move', 'ask-go', '…move-page'] }],
    ['Your programs', { who: 'train', need: any, path: programs }],
    ['Your programs, another one picked', { who: 'paused', need: two, path: [...programs, () => tapProg(''), '…prog-go'] }],
    ['Program options (pop-up)', { who: 'own', need: own, path: [...programs, () => tapProg('-more'), '…prog-sheet'] }],
    ['Create a program: days a week', { who: 'train', need: any, path: [...programs, 'programs-create', '…own-days'] }],
    ['Create a program: the week', { who: 'train', need: any, path: ownDay }],
    ['Create a program: a day', { who: 'train', need: any, path: [...ownDay, 'own-day-0', '…own-day'] }],
    ['Create a program: a day, number pad', { who: 'train', need: any, path: [...ownDay, 'own-day-0', '…own-day', () => tapEnd('-r-0'), '…keypad'] }],
    ['Create a program: meet date (pop-up)', { who: 'train', need: any, path: [...ownDay, 'own-meet', '…own-sheet'] }],
    ['Save your program? (pop-up)', { who: 'train', need: any, path: [...ownDay, 'own-week-more', 'own-build-back', '…own-leave'] }],
    ['Edit your own program', { who: 'own', need: own, path: [...plan, 'plan-settings', '…own-build'] }],
    ['Your meet is close (pop-up)', { who: 'taper', need: never, path: [...ownDay, 'own-save', '…programs-page', () => tapProg(''), 'prog-go', '…prog-warn'] }],
    ['New plan (setup from inside the app)', { who: 'train', need: any, path: [...plan, 'plan-switch', 'programs-kinbar', '…plan-setup'] }],
  ]],
  ['History', [
    ['Calendar', { who: 'train', need: any, path: history }],
    ['Month total', { who: 'train', need: any, path: [...history, 'hist-count', '…hist-lifted'] }],
    ['Last workout', { who: 'train', need: any, path: past }],
    ['Edit a workout', { who: 'train', need: any, path: changing }],
    ['Edit a workout: number pad', { who: 'train', need: any, path: [...changing, 'he-w-0-0', '…keypad'] }],
    ['Edit a workout: add a lift (pop-up)', { who: 'train', need: any, path: [...changing, 'he-lift', '…lib-sheet'] }],
    ['Remove a set (pop-up)', { who: 'train', need: any, path: [...past, holdSet, '…hist-hold-sheet'] }],
    ['Save your changes? (pop-up)', { who: 'train', need: any, path: [...changing, 'he-add-0', 'hist-cancel-edit', '…hist-ask-sheet'] }],
    ['Delete a workout (menu)', { who: 'train', need: any, path: [...past, 'hist-menu', '…hist-menu-sheet'] }],
    ['Past meet', { who: 'raced', need: raced, path: oldMeet }],
    ['Edit a past meet', { who: 'raced', need: raced, path: [...oldMeet, 'hist-edit', '…hist-save'] }],
    ['Records', { who: 'train', need: any, path: [...history, 'hist-records', '…hist-records-page'] }],
    ['Records: Est. max', { who: 'train', need: any, path: [...history, 'hist-records', 'rec-mode-max'] }],
    ['Records: Most reps', { who: 'train', need: any, path: [...history, 'hist-records', 'rec-mode-reps'] }],
    ['Search', { who: 'train', need: any, path: [...history, 'hist-search', '…hist-q'] }],
    ['Search a lift', { who: 'train', need: any, path: [...history, 'hist-search', '…hist-q', 'hist-q=squat', () => pause(120), '?hq-lift-Squat', '…hist-hits'] }],
    ['Search: nothing found', { who: 'train', need: any, path: [...history, 'hist-search', '…hist-q', 'hist-q=zzz', '…hist-noresults'] }],
  ]],
  ['More and Settings', [
    ['More', { who: 'train', need: any, path: ['tab-More'] }],
    ['Meets', { who: 'raced', need: raced, path: ['tab-More', 'more-meets', '…meets-page'] }],
    ['Next meet, from Meets', { who: 'train', need: meet, path: ['tab-More', 'more-meets', '…meets-page', 'meets-next', '…plan-screen'] }],
    ['A past meet, from Meets', { who: 'raced', need: raced, path: ['tab-More', 'more-meets', '…meets-page', 'meet-0', '…hist-workout'] }],
    ['Settings', { who: 'train', need: any, path: settings }],
    ['Settings: rest timer unfolded', { who: 'train', need: any, path: [...settings, 'set-main', '…set-main-180'] }],
    ['Import and export', { who: 'train', need: any, path: transfer }],
    ['Import: choose a file (pop-up)', { who: 'train', need: any, path: [...transfer, 'impx-strong', '…impx-choose'] }],
    ['Import: what’s in the file', { who: 'train', need: any, path: strong() }],
    ['Import: match a lift', { who: 'train', need: any, path: [...strong(), '~impx-match-', '…lib-sheet'] }],
    ['Import: estimated maxes', { who: 'train', need: any, path: [...strong(), 'impx-maxes-row', '…impx-found-Squat'] }],
    ['Import: file without kg or lb', { who: 'train', need: any, path: [...strong(true), '…impx-unit-kg'] }],
    ['Import done', { who: 'train', need: never, path: [...added, 'impx-last-row', '…impx-undo'] }],
    ['Remove an import (pop-up)', { who: 'train', need: never, path: [...added, 'impx-last-row', 'impx-undo', '…impx-remove'] }],
    ['Same file again', { who: 'train', need: never, path: [...added, 'impx-strong', 'impx-choose', '…impx-all-here'] }],
    ['Account', { who: 'train', need: any, path: account }],
    ['Delete account (question)', { who: 'train', need: any, path: [...account, 'delete-account', '…delete-ask'] }],
    ['Delete all data (question)', { who: 'train', need: any, path: [...account, 'wipe', '…wipe-ask'] }],
  ]],
  ['Login and setup', [
    ['Login', { who: 'out', path: ['…login'] }],
    ['18 and over (pop-up)', { who: 'out', path: ['login-google', '…age-sheet'], age: true }],
    ['Email login', { who: 'out', path: ['login-email', '…email-in'], email: true }],
    ['1 Goal', setup('goal', { kind: null })],
    ['2 Meet date', setup('date')],
    ['3 Units', setup('units')],
    ['4 Your lifts', setup('lifts')],
    ['5 Style', setup('style')],
    ['6 Days', setup('days')],
    ['7 Bodyweight', setup('weight')],
    ['8 Meet-day number', setup('made')],
    ['9 Your plan', setup('program')],
    ['Off-season: meet-day number', setup('made', { kind: 'off' })],
    ['Off-season: your plan', setup('program', { kind: 'off' })],
    ['Use your own program', setup('own', { kind: 'own' })],
    ['One day of your own program', setup('oday', { kind: 'own' })],
    ['Import maxes (pop-up)', { who: 'out', path: [setupAt('lifts'), 'setup-import', '…import-sheet'] }],
    ['Lift by lift (pop-up)', { who: 'out', path: [setupAt('made'), () => pause(5200), 'made-more', '…lift-sheet'] }],
    ['Meet very soon (pop-up)', { who: 'out', path: [setupAt('date', { soon: true }), 'setup-next', '…short-sheet'] }],
    ['Welcome back', { who: 'back', path: ['login-google', '?age-ok', '…step-back'] }],
    ['Free trial', { ...setup('trial'), trial: true }],
    ['Trial reminder', { ...setup('remind'), trial: true }],
    ['Trial ended: total went up', { ended: 'up' }],
    ['Trial ended: no gain yet', { ended: 'flat' }],
    ['Trial ended: hardly trained', { ended: 'idle' }],
  ]],
];
export const ALL_PAGES = PAGES.flatMap(([group, items]) => items.map(([title, p]) => ({ group, title, ...p })));

// Presses that depend on what this lifter has.
export function resolve(step, data, has) {
  if (step === 'paused') {
    const q = (pr(data).plans || [])[0];
    return q ? `switch-${q.pid}` : 'switch-all';
  }
  return step;
}
